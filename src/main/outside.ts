/**
 * The parts of the domain check that look at a domain the way an outside assessor does, on top of the
 * shared recon engine: whether strangers can send e-mail in its name, how its pages protect visitors,
 * how its cookies travel, and whether the plain http address still answers. Then the report, written to
 * be handed over as it is. Only ordinary DNS questions and page reads: nothing is attacked or changed.
 */
import { promises as dns } from 'dns'
import { createHash } from 'crypto'
import type { ReconDetail, ReconFindingInfo, ReconSeverity, SiteDetail } from '../shared/types'
import { proofOf } from './seckit/confirm'
import type { PageInfo } from './seckit/recon'
import { esc, page, sevCell } from './omegareport'

type Finding = ReconFindingInfo
type Proof = NonNullable<Finding['proof']>

export interface Lookup {
  mx(h: string): Promise<{ exchange: string }[]>
  txt(h: string): Promise<string[][]>
  caa(h: string): Promise<unknown[]>
}
const system: Lookup = { mx: (h) => dns.resolveMx(h), txt: (h) => dns.resolveTxt(h), caa: (h) => dns.resolveCaa(h) }

const fid = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)

/** The answer, an empty list when the name has no such record, or null when nobody answered. Null never becomes a finding. */
async function ask<T>(p: Promise<T[]>): Promise<T[] | null> {
  try {
    return await p
  } catch (e) {
    return ['ENOTFOUND', 'ENODATA'].includes((e as NodeJS.ErrnoException).code ?? '') ? [] : null
  }
}

const dnsProof = (type: string, name: string, shows: string[], seen = ''): Proof => ({ request: `DNS ${type} ${name}`, reproduce: `dig +short ${type} ${name}`, status: 0, bytes: Buffer.byteLength(seen), sha256: createHash('sha256').update(seen).digest('hex'), at: new Date().toISOString(), shows: shows.map((s) => s.slice(0, 200)) })

/** The names above this one that could hold its DMARC and CAA records: the name itself, then its parents. */
const upward = (domain: string): string[] => {
  const p = domain.split('.')
  return p.slice(0, -1).map((_, i) => p.slice(i).join('.'))
}

export async function mailFindings(domain: string, look: Lookup = system): Promise<{ findings: Finding[]; note: string }> {
  const out: Finding[] = []
  const add = (key: string, severity: ReconSeverity, title: string, description: string, fix: string, proof: Proof): void => {
    out.push({ id: fid('mail', domain, key), kind: 'mail', severity, title, url: domain, description, fix, confidence: 'confirmed', proof })
  }
  const flat = async (h: string): Promise<string[] | null> => (await ask(look.txt(h)))?.map((x) => x.join('')) ?? null
  const mx = (await ask(look.mx(domain)))?.filter((m) => m.exchange && m.exchange !== '.') ?? null
  const txt = await flat(domain)
  const spf = txt?.find((t) => /^v=spf1\b/i.test(t))
  const mails = !!mx?.length || (!!spf && !/^v=spf1\s+-all$/i.test(spf.trim()))

  let dmarc: string | undefined
  let dmarcAt = ''
  let unsure = false
  for (const name of upward(domain)) {
    const r = await flat(`_dmarc.${name}`)
    if (!r) unsure = true
    dmarc = r?.find((t) => /^v=DMARC1/i.test(t))
    dmarcAt = `_dmarc.${name}`
    if (dmarc) break
  }
  if (!dmarc && !unsure)
    add('dmarc', mails ? 'medium' : 'low', `Anyone can send e-mail that looks like it comes from ${domain}`, `There is no DMARC record, so mail providers get no instruction to refuse forged messages.${mails ? '' : ' The domain does not seem to use e-mail itself, which does not stop others from forging it.'}`, `1. Publish a TXT record at _dmarc.${domain}: v=DMARC1; p=none; rua=mailto:an-address-you-read.\n2. Read the reports for two to four weeks and fix any real sender that fails.\n3. Change p=none to p=quarantine, then to p=reject.`, dnsProof('TXT', `_dmarc.${domain}`, ['No TXT record there starts with v=DMARC1']))
  else if (dmarc) {
    const tag = (k: string): string => new RegExp(`(?:^|;)\\s*${k}\\s*=\\s*([^;\\s]+)`, 'i').exec(dmarc!)?.[1].toLowerCase() ?? ''
    // A record found on a parent speaks for this name through sp when it has one.
    const policy = dmarcAt === `_dmarc.${domain}` ? tag('p') : tag('sp') || tag('p')
    if (policy === 'none') add('dmarc-none', mails ? 'medium' : 'low', `Forged e-mail from ${domain} is reported but still delivered`, 'The DMARC record is there, with a policy of none. That only watches: forged messages still arrive.', '1. Read the DMARC reports and fix any real sender that fails.\n2. Change the policy to quarantine, then to reject.', dnsProof('TXT', dmarcAt, [dmarc], dmarc))
    else if (policy && Number(tag('pct') || 100) < 100) add('dmarc-pct', 'low', `DMARC protects only ${tag('pct')}% of the e-mail from ${domain}`, 'The policy applies to a share of the messages. The rest are treated more softly.', 'Remove pct from the DMARC record once the reports look clean.', dnsProof('TXT', dmarcAt, [dmarc], dmarc))
  }
  if (mx?.length && txt && !spf) add('spf', 'low', `${domain} does not say which servers may send its e-mail`, 'The domain receives e-mail and has no SPF record. Receivers cannot tell your own servers from a stranger’s.', 'Publish one TXT record that names your mail provider and ends in -all, for example: v=spf1 include:your-provider -all.', dnsProof('TXT', domain, [`${mx.length} mail ${mx.length === 1 ? 'server is' : 'servers are'} published`, 'No TXT record starts with v=spf1']))
  else if (spf && /\s\+?all\s*$/i.test(spf)) add('spf-open', 'medium', `The SPF record of ${domain} approves every server in the world`, 'The record ends in all without a minus sign, which tells receivers that any sender is fine.', 'End the record with -all, after checking that every real sender is listed.', dnsProof('TXT', domain, [spf], spf))
  if (mx?.length) {
    const rpt = await flat(`_smtp._tls.${domain}`)
    const sts = await flat(`_mta-sts.${domain}`)
    if (rpt && sts && !rpt.some((t) => /^v=TLSRPTv1/i.test(t)) && !sts.some((t) => /^v=STSv1/i.test(t))) add('mta-sts', 'info', `${domain} does not ask other mail servers to encrypt`, 'There is no MTA-STS policy and no TLS report address, so nobody notices if e-mail on its way to you is sent without encryption.', 'Publish an MTA-STS policy and a TLS-RPT record. Your mail provider’s help pages have the exact values.', dnsProof('TXT', `_mta-sts.${domain}`, ['No record starts with v=STSv1', `No record at _smtp._tls.${domain} starts with v=TLSRPTv1`]))
  }
  let caa = false
  let caaUnsure = false
  for (const name of upward(domain)) {
    const r = await ask(look.caa(name))
    if (!r) caaUnsure = true
    if (r?.length) {
      caa = true
      break
    }
  }
  if (!caa && !caaUnsure) add('caa', 'info', `Any certificate company may issue a certificate for ${domain}`, 'There is no CAA record. One limits which companies may create certificates in your name.', 'Publish a CAA record for the company you use, for example: 0 issue "letsencrypt.org".', dnsProof('CAA', domain, ['No CAA record on the domain or above it']))
  const silent = !mx || !txt || unsure
  return { findings: out, note: `${mails ? 'The domain uses e-mail' : mx ? 'No mail servers' : 'Mail servers unknown'}, DMARC ${dmarc ? 'is published' : unsure ? 'unknown' : 'is missing'}${silent ? '. Some DNS questions got no answer, so nothing is claimed about those' : ''}` }
}

const HEADER_WORDS: Record<string, string> = {
  'content-security-policy': 'Content-Security-Policy (limits what injected script can do)',
  'strict-transport-security': 'Strict-Transport-Security (keeps browsers on https)',
  'x-frame-options': 'X-Frame-Options (stops other sites from framing the page)',
  'x-content-type-options': 'X-Content-Type-Options (stops browsers from guessing file types)'
}
const headersOf = (p: PageInfo): { get(n: string): string | null } => ({ get: (n) => p.headers.find((h) => h.name === n)?.value ?? (n === 'content-type' ? p.type : null) })
/** Real pages only: a redirect or an error page is no measure of how a site protects its visitors. */
const realPages = (pages: PageInfo[]): Map<string, PageInfo[]> => {
  const m = new Map<string, PageInfo[]>()
  for (const p of pages) if (p.status >= 200 && p.status < 300 && /html/i.test(p.type)) m.set(new URL(p.url).host, [...(m.get(new URL(p.url).host) ?? []), p])
  return m
}
export function missingHeaders(p: PageInfo): string[] {
  const csp = p.headers.find((h) => h.name === 'content-security-policy')?.value ?? ''
  return Object.keys(HEADER_WORDS).filter((n) => {
    if (n === 'strict-transport-security' && !p.url.startsWith('https:')) return false
    if (n === 'x-frame-options' && /frame-ancestors/i.test(csp)) return false
    return !p.headers.find((h) => h.name === n)?.present
  })
}

export function pageFindings(pages: PageInfo[]): Finding[] {
  const out: Finding[] = []
  for (const [host, list] of realPages(pages)) {
    const p = list[0]
    const miss = missingHeaders(p)
    const proof = (shows: string[], q = p): Proof => proofOf({ url: q.url, status: q.status, headers: headersOf(q), body: '', shows })
    if (miss.length) out.push({ id: fid('hdr', host), kind: 'headers', severity: miss.length > 1 ? 'low' : 'info', title: `${host} leaves out ${miss.length === 1 ? 'a header that protects' : `${miss.length} headers that protect`} visitors`, url: p.url, description: `The answer does not send: ${miss.map((n) => HEADER_WORDS[n]).join(', ')}.`, fix: 'Add them in the web server or the framework. Start Content-Security-Policy in report-only mode, so nothing breaks while you tune it.', confidence: 'confirmed', proof: proof(miss.map((n) => `No ${n} header in the answer`)) })
    const seen = new Set<string>()
    const weak: string[] = []
    let from = p
    for (const q of list) for (const c of q.cookies) {
      if (seen.has(c.name)) continue
      seen.add(c.name)
      // The form token must be readable by the page's own script, so only session-like names are held to HttpOnly.
      const session = /sess|sid|auth|token|login|jwt/i.test(c.name) && !/xsrf|csrf/i.test(c.name)
      const lacks = [!c.secure && q.url.startsWith('https:') ? 'Secure' : '', session && !c.httpOnly ? 'HttpOnly' : ''].filter(Boolean)
      if (lacks.length) {
        weak.push(`${c.name} without ${lacks.join(' and ')}`)
        from = q
      }
    }
    if (weak.length) out.push({ id: fid('ck', host), kind: 'cookies', severity: weak.some((w) => /sess|sid|auth|login|jwt/i.test(w)) ? 'medium' : 'low', title: `${host} sets ${weak.length === 1 ? 'a cookie' : `${weak.length} cookies`} without the usual protection`, url: from.url, description: `${weak.slice(0, 8).join('. ')}. Secure keeps a cookie off unencrypted connections. HttpOnly keeps it away from injected script.`, fix: 'Set Secure on every cookie, and HttpOnly on every cookie the page’s own script does not read.', confidence: 'confirmed', proof: proof(weak.slice(0, 8), from) })
  }
  return out
}

/** Whether the plain http address sends visitors on to https. One GET per host. */
export async function plainHttpFindings(hosts: { host: string; live?: { url: string; status: number } }[], fetcher: typeof fetch = fetch, stop: () => boolean = () => false): Promise<Finding[]> {
  const out: Finding[] = []
  for (const h of hosts.filter((x) => x.live && x.live.status < 400).slice(0, 25)) {
    if (stop()) break
    const url = `http://${h.host}/`
    if (h.live!.url.startsWith('http:')) {
      out.push({ id: fid('nohttps', h.host), kind: 'transport', severity: 'medium', title: `${h.host} answered over http and not over https`, url, description: 'The https address did not work when Laramac tried it. The certificate may be missing, expired or for another name.', fix: 'Set up a certificate for this name and send every http request on to https.', confidence: 'possible' })
      continue
    }
    try {
      const r = await fetcher(url, { redirect: 'manual', headers: { 'User-Agent': 'Laramac recon (read-only)' }, signal: AbortSignal.timeout(10000) })
      void r.body?.cancel().catch(() => undefined)
      if (r.status === 200) out.push({ id: fid('http', h.host), kind: 'transport', severity: 'low', title: `${h.host} still answers without encryption`, url, description: 'The http address shows a page instead of sending visitors on to https, so what they read and send can be seen on the way.', fix: 'Send every http request on to https with a 301, then add Strict-Transport-Security.', confidence: 'confirmed', proof: proofOf({ url, status: r.status, headers: r.headers, body: '', shows: [`Status ${r.status}, with no redirect`] }) })
    } catch {
      // Port 80 is closed: nothing travels unencrypted.
    }
  }
  return out
}

// ---------------------------------------------------------------- The report

/** What each kind of finding is worth to someone who means harm, and why it matters. General on purpose: it never claims this was done. */
const VIEW: Record<string, [attacker: string, risk: string]> = {
  mail: ['A message can carry your address as its sender. Staff, customers and suppliers have no easy way to tell.', 'Fake invoices, fake password resets and damage to your name.'],
  headers: ['These headers are the second line of defence. Without them, any other mistake on the page goes further.', 'A small flaw elsewhere can become a bigger one.'],
  cookies: ['A sign-in cookie that travels unencrypted, or that script can read, is a sign-in that can be taken over.', 'Someone else can act as a signed-in visitor.'],
  transport: ['Anyone on the same network can read or change what passes.', 'Visitors’ data and what they see can be altered on the way.'],
  takeover: ['Whoever registers the abandoned service next decides what this address shows.', 'A convincing fake page under your own name.'],
  secret: ['Every visitor receives this file, so the key is already public.', 'The key can be used until it is replaced. Removing it from the file is not enough.'],
  sourcemap: ['The original source shows how the front end works, with its comments and hidden routes.', 'It makes every other weakness easier to find.'],
  exposure: ['These file names are among the first that automated scanners ask for.', 'What the file holds is public until it is removed.'],
  listing: ['A folder listing hands over every file name, including the ones nobody linked to.', 'Backups and uploads can be found without guessing.'],
  errorpage: ['Error details name folders, versions and sometimes queries.', 'It shortens the work of finding a real weakness.'],
  cors: ['A page on another site can ask this one for data in a visitor’s name and read the answer.', 'Data meant for one visitor can reach someone else.'],
  version: ['Known flaws for a known version can be looked up in minutes.', 'If the flaw applies here, ready-made attacks may exist.'],
  access: ['The address is enough. It can be guessed, found in history or copied from a colleague’s screen.', 'People see or change what belongs to somebody else.'],
  xss: ['A link in a message is enough to run script as whoever opens it.', 'Someone else can act as a signed-in visitor.'],
  sql: ['This is one of the first things automated tools look for, and it leads straight to the data.', 'The whole database can be read, and sometimes changed.'],
  redirect: ['The link starts with your real address, so people trust it.', 'Fake sign-in pages that look like yours.'],
  hosthdr: ['Someone can ask for another person’s password reset and choose where the link points.', 'An account can be taken over with one click in a real e-mail from you.'],
  privacy: ['Shared computers, history and logs keep more than people think.', 'Personal pages or sign-ins can be picked up later by somebody else.'],
  csrf: ['A page on another site can send this form in the name of a signed-in visitor.', 'Changes nobody meant to make.'],
  found: ['Automated scanners try these same names on every site, all day.', 'Whatever is there will be found by somebody.'],
  known: ['Published problems come with ready-made ways to use them.', 'It depends on the version and the settings: check it first.'],
  subdomain: ['Test and admin systems are often older, less watched and connected to real data.', 'A forgotten system can be the easiest way in.']
}

const listOrPara = (s: string): string => {
  const steps = s.split('\n').map((x) => x.replace(/^\d+\.\s*/, '').trim()).filter(Boolean)
  return steps.length > 1 ? `<ol>${steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p>${esc(s)}</p>`
}
const ORDER: ReconSeverity[] = ['critical', 'high', 'medium', 'low', 'info']

/** Findings worth a section of their own, worst first. The rest is information and goes in a table. */
export function reportFindings(d: Pick<ReconDetail, 'findings'>): { main: Finding[]; notes: Finding[] } {
  const f = d.findings.filter((x) => x.verdict !== 'false-positive').sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || Number(b.confidence === 'confirmed') - Number(a.confidence === 'confirmed'))
  return { main: f.filter((x) => x.severity !== 'info'), notes: f.filter((x) => x.severity === 'info') }
}

const state = (f: Finding): string => (f.confidence === 'confirmed' ? 'Confirmed' : 'Possible')
const finding = (f: Finding, i: number, place: string): string => {
  const v = VIEW[f.kind]
  return (
    `<h3>F${i + 1}: ${esc(f.title)}</h3><table><tr><th>Severity</th><th>Status</th><th>Where</th></tr><tr><td>${sevCell(f.severity)}</td><td>${state(f)}</td><td>${esc(f.url ?? place)}</td></tr></table>` +
    `<h4>Observation</h4><p>${esc(f.description ?? f.title)}</p>` +
    `<h4>Evidence captured</h4>${f.proof ? `<pre>${esc([f.proof.request, f.proof.status ? `Answer: status ${f.proof.status}` : '', ...f.proof.shows, `Seen: ${f.proof.at}`].filter(Boolean).join('\n'))}</pre>` : '<p>No single answer proves this. Treat it as something to check.</p>'}` +
    (v ? `<h4>Attacker view</h4><p>${esc(v[0])}</p><h4>Risk</h4><p>${esc(v[1])}</p>` : '') +
    (f.proof ? `<h4>How to reproduce</h4><pre>${esc(f.proof.reproduce)}</pre>` : '') +
    `<h4>Remediation</h4>${f.fix ? listOrPara(f.fix) : '<p>Check it with the person who runs this system.</p>'}`
  )
}
export const findingSections = (list: Finding[], place: string): string => list.map((f, i) => finding(f, i, place)).join('')
export const resultsTable = (main: Finding[]): string =>
  main.length ? `<h2>Results</h2><table><tr><th>ID</th><th>Finding</th><th>Severity</th><th>Status</th></tr>${main.map((f, i) => `<tr><td>F${i + 1}</td><td>${esc(f.title)}</td><td>${sevCell(f.severity)}</td><td>${state(f)}</td></tr>`).join('')}</table><p><b>Confirmed</b>: the answer itself shows it. <b>Possible</b>: the signs point to it, and a person should check.</p>` : ''

/** One site, with everything a stranger could learn about it. */
function siteSection(s: SiteDetail): string {
  const row = (k: string, v: string | undefined): string => (v ? `<tr><th style="width:26%">${k}</th><td>${esc(v)}</td></tr>` : '')
  const c = s.certificate
  return (
    `<h3>${esc(s.host)}</h3><table>` +
    row('Answers', `${s.status}${s.title ? `, “${s.title}”` : ''}`) +
    row('Runs', s.tech.join(', ')) +
    row('Address', [s.ip, s.network].filter(Boolean).join(', ')) +
    row('Certificate', c ? `${c.issuer}, ${c.days < 0 ? 'expired' : `${c.days} days left`}, ${c.protocol}${c.valid ? '' : `, not trusted (${c.problem ?? 'reason not given'})`}` : undefined) +
    row('Read as a stranger', `${s.pages} pages, ${s.requests.toLocaleString('en-GB')} requests`) +
    row('Its API', s.api ? `${s.api.open} of ${s.api.asked} addresses answered without a sign-in` : undefined) +
    row('Hidden parameters', s.params.join(', ')) +
    row('Forms (never sent)', s.forms.map((f) => `${f.to}${f.signIn ? ', a sign-in' : ''}: ${f.fields.join(', ')}`).join('. ')) +
    row('Notes', s.notes.join(' ')) +
    `</table>` +
    (s.paths.length ? `<table><tr><th>Found by trying names</th><th>Answer</th><th>What it does</th></tr>${s.paths.slice(0, 60).map((p) => `<tr><td>${esc(p.path)}</td><td>${p.status}</td><td>${esc(`${p.kind}${p.title ? `: ${p.title}` : ''}`)}</td></tr>`).join('')}</table>${s.paths.length > 60 ? `<p>And ${s.paths.length - 60} more in Laramac.</p>` : ''}` : '')
  )
}

export function outsideReportHtml(d: ReconDetail, pages: PageInfo[]): string {
  const { main, notes } = reportFindings(d)
  const n = (s: ReconSeverity): number => main.filter((f) => f.severity === s).length
  const proven = main.filter((f) => f.confidence === 'confirmed').length
  const live = d.hosts.filter((h) => h.live)
  const skipped = d.steps.filter((s) => s.status === 'failed' || s.status === 'skipped')
  const quiet = d.depth === 'passive'
  const hosts = realPages(pages)
  const yes = (p: PageInfo, h: string): string => (missingHeaders(p).includes(h) ? 'No' : h === 'strict-transport-security' && !p.url.startsWith('https:') ? 'Not on http' : 'Yes')
  return page(
    `External assessment: ${d.domain}`,
    `<h1>External assessment: ${esc(d.domain)}</h1><p class="meta">${new Date(d.createdAt).toLocaleDateString('en-GB', { dateStyle: 'long' })}. Seen from outside, with no account. Prepared with Laramac.</p>` +
      `<h2>Executive summary</h2><p>${main.length ? `${main.length} ${main.length === 1 ? 'finding needs' : 'findings need'} attention, ${proven} of them confirmed.` : 'Nothing that needs attention was seen from outside.'} ${d.hosts.length} ${d.hosts.length === 1 ? 'name was' : 'names were'} found for this domain${quiet ? '' : ` and ${live.length} answered`}.</p>` +
      (main.length ? `<p>Start with: ${esc(main.slice(0, 3).map((f) => f.title).join('. '))}.</p>` : '') +
      `<p>We did not exploit anything, sign in, guess a password or change any data. Everything here comes from public records and ordinary page requests.</p>` +
      `<table><tr><th>Critical</th><th>High</th><th>Medium</th><th>Low</th></tr><tr><td>${n('critical')}</td><td>${n('high')}</td><td>${n('medium')}</td><td>${n('low')}</td></tr></table>` +
      resultsTable(main) +
      (main.length ? `<h2>Findings</h2>${findingSections(main, d.domain)}` : '') +
      (live.length ? `<h2>What answers on this domain</h2><table><tr><th>Address</th><th>Status</th><th>Title</th><th>Runs</th></tr>${live.slice(0, 80).map((h) => `<tr><td>${esc(h.live!.url)}</td><td>${h.live!.status}</td><td>${esc((h.live!.title ?? '').slice(0, 80))}</td><td>${esc(h.live!.tech.slice(0, 5).join(', '))}</td></tr>`).join('')}</table>` : '') +
      (d.sites?.length ? `<h2>Site by site</h2>${d.sites.map(siteSection).join('')}` : '') +
      (hosts.size ? `<h2>Protective headers</h2><table><tr><th>Host</th><th>CSP</th><th>HSTS</th><th>Framing</th><th>File types</th></tr>${[...hosts].slice(0, 60).map(([h, [p]]) => `<tr><td>${esc(h)}</td>${Object.keys(HEADER_WORDS).map((k) => `<td>${yes(p, k)}</td>`).join('')}</tr>`).join('')}</table>` : '') +
      (notes.length ? `<h2>For your information</h2><table><tr><th>What was seen</th><th>Where</th></tr>${notes.slice(0, 60).map((f) => `<tr><td>${esc(f.title)}</td><td>${esc(f.url ?? '')}</td></tr>`).join('')}</table>${notes.length > 60 ? `<p>And ${notes.length - 60} more in Laramac.</p>` : ''}` : '') +
      `<h2>What was checked</h2><table><tr><th>Step</th><th>Result</th></tr>${d.steps.filter((s) => s.status === 'done').map((s) => `<tr><td>${esc(s.label)}</td><td>${esc(s.detail ?? 'Done')}</td></tr>`).join('')}</table>` +
      `<h2>Scope and limits</h2><p>${quiet ? 'Only public records were read. The sites themselves were not contacted.' : 'Pages were read without an account, so nothing behind a sign-in was seen.'} An outside look finds what is visible from outside. It does not replace a review of the code or a full penetration test.</p>` +
      (skipped.length ? `<ul>${skipped.map((s) => `<li>${esc(`${s.label}: ${s.status === 'failed' ? `did not finish${s.detail ? ` (${s.detail})` : ''}` : 'skipped'}`)}</li>`).join('')}</ul>` : '')
  )
}
