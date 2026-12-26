/**
 * The part of the domain check that goes into each site it found, the way an outside tester does: tries
 * the names people really use (fuzzing), reads the API's own documentation and asks its addresses as a
 * stranger, looks for hidden parameters, then runs the web scan's stranger tests on all of it.
 *
 * Only ordinary GET requests to the domain being checked, at a gentle pace. A site that asks to slow down
 * or starts refusing everything is left alone. Every hit is asked for twice before it counts.
 */
import { createHash } from 'crypto'
import { promises as dns } from 'dns'
import { connect as tlsConnect } from 'tls'
import { isIP } from 'net'
import type { ReconFindingInfo, ReconSeverity, SiteDetail, SitePath } from '../shared/types'
import { INSIDE, ownFolders, PARAMS, variantsOf, wordsFor } from './fuzzwords'
import { smartTests } from './smarttests'
import { alike, cleanUrl, refused, runWebCheck, safeToAsk, showing, Stopped, WebClient, type Answer } from './webcheck'

export interface DeepHost {
  host: string
  ips: string[]
  url: string
  status: number
  title?: string
  tech: string[]
  /** Addresses on this host seen elsewhere: archives, scripts, the crawl. */
  known: string[]
}
export interface DeepContext {
  cancelled: () => boolean
  line: (t: string) => void
  progress: (t: string) => void
  look?: Parameters<typeof smartTests>[2]
  /** Milliseconds between requests of one worker. Tests use 0. */
  pause?: number
}

const fid = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)
const titleOf = (b: string): string => (/<title[^>]*>([^<]{1,160})/i.exec(b)?.[1] ?? '').replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------- Fuzzing

interface Miss {
  status: number
  body: string
  location: string
}
/** A page often repeats the address it was asked for. That says nothing about the page. */
const without = (body: string, p: string): string => [p, p.replaceAll('/', '\\/'), encodeURIComponent(p), p.split('/').pop() ?? p].filter((x) => x.length > 2).reduce((b, x) => b.replaceAll(x, ' '), body)

/** What the site says to names that cannot exist, one for each shape of name. */
async function misses(c: WebClient, origin: string): Promise<Record<string, Miss>> {
  const r = Math.random().toString(36).slice(2, 11)
  const one = async (p: string): Promise<Miss> => {
    const a = await c.get(`${origin}/${p}`, 'out', {}, 200_000)
    return { status: a.status, body: without(a.body, p), location: (a.headers.get('location') ?? '').replaceAll(p, '*') }
  }
  return { plain: await one(r), php: await one(`${r}.php`), dot: await one(`.${r}`), file: await one(`${r}.zip`), deep: await one(`${r}/${r}`) }
}
const shape = (p: string): string => (p.startsWith('.') ? 'dot' : /\.(php|aspx|jsp)$/i.test(p) ? 'php' : /\.[a-z0-9]{2,5}(\.gz)?~?$/i.test(p) ? 'file' : p.includes('/') ? 'deep' : 'plain')

export function isMiss(p: string, a: Answer, m: Miss): boolean {
  if (a.status === 404 || a.status === 410 || a.status === 400 || a.status >= 500) return true
  if (a.status !== m.status) return false
  const to = (a.headers.get('location') ?? '').replaceAll(p, '*')
  if (a.status >= 300 && a.status < 400) return to === m.location || to.replace(/\/$/, '') === m.location.replace(/\/$/, '')
  // The same status as a name that cannot exist: a hit only when the page itself is different.
  const same = alike(without(a.body, p), m.body)
  return same > 0.85 || (same > 0.6 && Math.abs(without(a.body, p).length - m.body.length) < 40)
}

/** What a found path turned out to be. */
export function kindOf(a: Answer): SitePath['kind'] {
  if (a.status === 401 || a.status === 403) return 'refused'
  if (a.status >= 300 && a.status < 400) return /login|sign-?in|auth|account/i.test(a.headers.get('location') ?? '') ? 'sign-in' : 'moves on'
  if (/<input\b[^>]*type\s*=\s*["']?password/i.test(a.body)) return 'sign-in'
  return 'opens'
}

/** Paths that are ordinary on any site. Listed, never a finding. */
const ORDINARY = /^(index|home|main|default|about|contact|news|blog|help|faq|support|search|privacy|terms|robots\.txt|sitemap.*|manifest\.json|humans\.txt|images?|img|assets|static|public|media|css|js|favicon.*|\.well-known\/.*|service-worker\.js|events?|gallery|careers|shop|cart|login|signin|sign-in|register|signup|account|profile|forgot.*)(\.php|\.aspx|\.html)?$/i

interface Judge {
  severity: ReconSeverity
  title: string
  fix: string
  why: string
}
/** Turns a hit into a finding when the content proves what it is. Null: it only goes in the list. */
export function judge(path: string, a: Answer): Judge | null {
  const b = a.body
  const type = a.headers.get('content-type') ?? ''
  const html = /<html|<!doctype/i.test(b.slice(0, 2000))
  if (a.status === 200) {
    if (/\.(zip|rar|7z|tar\.gz|gz|tgz)$/i.test(path) && !html && (/^PK\x03\x04|^Rar!|^7z/.test(b) || /zip|gzip|x-tar|octet-stream/i.test(type)) && b.length > 100) return { severity: 'high', title: `An archive can be downloaded: ${path}`, fix: 'Remove it from the web folder. Treat everything in it as public, and change any password or key it held.', why: 'Archives left on a server often hold the source code, settings or customer data.' }
    if (/\.(sql|dump)(\.gz)?$/i.test(path) && !html && (/(CREATE TABLE|INSERT INTO|MySQL dump|PostgreSQL database dump)/i.test(b) || /gzip/i.test(type))) return { severity: 'critical', title: `A database copy can be downloaded: ${path}`, fix: 'Remove it now, find out since when it was there, and treat the data in it as leaked.', why: 'Anyone with the address has the data.' }
    if (/\.(csv|xlsx?)$/i.test(path) && !html && (/csv|excel|spreadsheet/i.test(type) || /^[^\n,;]{1,60}[,;]/.test(b)) && b.length > 60) return { severity: 'high', title: `A data file can be downloaded: ${path}`, fix: 'Remove it from the web folder and check whether it held personal data.', why: 'Exports like this often hold names, e-mail addresses and phone numbers.' }
    if (/\.(log|txt)$|(^|\/)(error_log|errorlog|access_log|debug_log)$/i.test(path) && !/robots|humans|security\.txt|readme/i.test(path) && !html && /\b(error|warning|exception|stack trace|GET \/|POST \/|\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2})/i.test(b)) return { severity: 'medium', title: `A log can be read by anyone: ${path}`, fix: 'Move logs out of the web folder and block them in the web server.', why: 'Logs show folders, errors, visitors and sometimes passwords.' }
    if (/password|passwd|credential|secret/i.test(path) && !html && b.length > 4) return { severity: 'high', title: `A file named like a secret can be opened: ${path}`, fix: 'Remove it, and change what it holds.', why: 'Its name says what is in it.' }
    if (/phpinfo|(^|\/)(info|i|pi|php|phpversion)\.php$/i.test(path) && /<title>\s*phpinfo\(\)|PHP Version \d/i.test(b)) return { severity: 'medium', title: `${path} shows how the server is set up`, fix: 'Delete the file.', why: 'It lists versions, folders and settings, and sometimes keys.' }
    if (/(^|\/)(install|installer|installation|setup|wizard|upgrade)(\.php|\/|$)/i.test(path) && html && /\b(install|set ?up|database (host|name|user)|step 1|next step)\b/i.test(b) && /<form/i.test(b)) return { severity: 'high', title: `A set-up page is still open: ${path}`, fix: 'Delete the installer after setting up, or block it in the web server.', why: 'Whoever opens it may be able to set the site up again as their own.' }
    if (/adminer|phpmyadmin|pma|pgadmin|mongo-express/i.test(path) && html && /adminer|phpmyadmin|pgadmin|mongo.?express/i.test(b)) return { severity: 'medium', title: `A database tool is open to the internet: ${path}`, fix: 'Remove it, or allow only your own addresses.', why: 'It is a door straight to the database, with a password as the only lock.' }
    if (/jenkins|grafana|kibana|portainer|sonarqube|rabbitmq|solr|airflow|jupyter|hangfire|argocd|minio|telescope|horizon|log-viewer|h2-console|druid/i.test(path) && html && new RegExp(path.split('/')[0].replace(/[^a-z0-9]/gi, '.?'), 'i').test(b)) return { severity: refused(a) ? 'low' : 'high', title: `${refused(a) ? 'The sign-in of an internal tool' : 'An internal tool'} is open to the internet: ${path}`, fix: 'Put it behind a VPN, or allow only your own addresses.', why: refused(a) ? 'Tools like this get a new weakness every year, and passwords can be guessed.' : 'It opened without a sign-in.' }
    if (/(^|\/)(composer\.lock|package-lock\.json|yarn\.lock|Gemfile\.lock|requirements\.txt|pom\.xml)$/i.test(path) && !html && b.length > 40) return { severity: 'low', title: `The list of packages and versions is public: ${path}`, fix: 'Block it in the web server. Only the public folder should be reachable.', why: 'It tells exactly which known weaknesses to try.' }
    if (/(^|\/)(terraform\.tfstate|docker-compose\.ya?ml|\.vscode\/sftp\.json|sftp-config\.json|appsettings.*\.json|web\.config.*|.*\.(bak|old|save|orig|swp)|.*~)$/i.test(path) && !html && b.length > 20) return { severity: 'high', title: `A settings file or old copy can be read: ${path}`, fix: 'Remove it, and change every password or key in it.', why: 'The server shows it as text instead of running it.' }
  }
  if (/(^|\/)(admin|administrator|adminpanel|admin-panel|backoffice|backend|cpanel|manage|manager|cms\/admin|wp-admin|admin\/login|administrator\/index\.php)(\.php|\.aspx)?$/i.test(path) && kindOf(a) === 'opens' && html && /\b(users|settings|dashboard|manage|log ?out)\b/i.test(b)) return { severity: 'medium', title: `An admin page opened without a sign-in: ${path}`, fix: 'Check the sign-in on the server for every admin page.', why: 'It answered a stranger with a page, not with a sign-in.' }
  if (/(^|\/)(admin|administrator|adminpanel|backoffice|wp-login\.php|wp-admin|admin\/login|cms)(\.php|\.aspx)?$/i.test(path) && kindOf(a) === 'sign-in') return { severity: 'info', title: `The admin sign-in is public: ${path}`, fix: 'Allow only your own addresses, or add a second step to the sign-in.', why: 'Anyone can try passwords on it.' }
  return null
}

async function fuzz(c: WebClient, h: DeepHost, words: string[], full: boolean, ctx: DeepContext, found: SitePath[], findings: ReconFindingInfo[]): Promise<string> {
  const origin = new URL(h.url).origin
  const base = await misses(c, origin)
  const hits: string[] = []
  let refusedInRow = 0
  let blocked = false
  const queue = [...words]
  /** Folders that say yes to every name have their own idea of “not found”. */
  const inner = new Map<string, Miss>()
  const ask = async (p: string): Promise<void> => {
    let a: Answer
    try {
      a = await c.get(`${origin}/${p}`, 'out', {}, 300_000)
    } catch (e) {
      if (e instanceof Stopped) throw e
      return
    }
    const m = [...inner].find(([f]) => p.startsWith(`${f}/`))?.[1] ?? base[shape(p)]
    refusedInRow = a.status === 403 && m.status !== 403 ? refusedInRow + 1 : 0
    if (refusedInRow >= 25) blocked = true
    if (blocked || isMiss(p, a, m)) return
    const again = await c.get(`${origin}/${p}`, 'out', {}, 300_000)
    if (again.status !== a.status || isMiss(p, again, m)) return
    if (found.length >= 200) return
    const kind = kindOf(again)
    found.push({ path: `/${p}`, status: again.status, kind, bytes: again.body.length, title: titleOf(again.body) || undefined })
    hits.push(p)
    ctx.line(`${h.host}/${p}: ${kind} (${again.status})`)
    const j = judge(p, again)
    if (j) findings.push({ id: fid('fz', h.host, p), kind: 'found', severity: j.severity, title: `${j.title} (${h.host})`, url: `${origin}/${p}`, description: j.why, fix: j.fix, confidence: 'confirmed', proof: showing({ ...again, body: again.body.slice(0, 2000) }, [`Answer ${again.status}, ${again.headers.get('content-type') ?? 'no type given'}`, 'A made-up name next to it gets a different answer', 'Asked twice with the same result']) })
  }
  const work = async (): Promise<void> => {
    for (let p = queue.shift(); p !== undefined && !blocked && !ctx.cancelled(); p = queue.shift()) await ask(p)
  }
  const crew = async (): Promise<void> => void (await Promise.all([0, 1, 2, 3].map(work)))
  await crew()
  const asked = new Set(words)
  const more = (list: string[]): void => void queue.push(...list.filter((p) => !asked.has(p) && !!asked.add(p)))
  /** Goes into folders that exist, after learning what each says to a name that cannot. */
  const into = async (folders: string[]): Promise<void> => {
    for (const f of folders) {
      if (blocked || ctx.cancelled()) return
      const n = Math.random().toString(36).slice(2, 11)
      const a = await c.get(`${origin}/${f}/${n}`, 'out', {}, 200_000)
      inner.set(f, { status: a.status, body: without(a.body, n), location: (a.headers.get('location') ?? '').replaceAll(`${f}/${n}`, '*') })
    }
    more(folders.flatMap((f) => INSIDE.map((n) => `${f}/${n}`)))
    await crew()
  }
  const isFolder = (p: string): boolean => !/\.[a-z0-9]+$/i.test(p) && !ORDINARY.test(p)
  // The folders that answered, then the ones this site is known to use from archives and its own scripts.
  const own = ownFolders(h.known, h.host, full ? 16 : 6)
  await into([...new Set([...hits.filter(isFolder).slice(0, full ? 12 : 6), ...own])])
  // In a deep look, one level further down.
  if (full) await into(hits.filter((p) => p.includes('/') && isFolder(p) && !inner.has(p)).slice(0, 6))
  // Copies left beside the files that exist, or that the site is known to have had.
  if (!blocked) {
    const known = h.known.flatMap((k) => { try { const u = new URL(k, origin); return u.hostname === new URL(origin).hostname ? [u.pathname.slice(1)] : [] } catch { return [] } })
    more(variantsOf([...hits, ...known], full ? 320 : 80))
    await crew()
  }
  if (blocked) return 'The firewall began to refuse everything, so the search for hidden pages stopped there.'
  return ''
}

// ---------------------------------------------------------------- The API's own documentation

/** Addresses an OpenAPI or Swagger file lists that only read. A number stands in for an id. */
export function docPaths(text: string): string[] {
  let j: { paths?: Record<string, Record<string, { parameters?: { in?: string; required?: boolean; name?: string }[] }>>; basePath?: string; servers?: { url?: string }[] }
  try {
    j = JSON.parse(text)
  } catch {
    return []
  }
  if (!j || typeof j.paths !== 'object') return []
  const server = j.servers?.[0]?.url ?? ''
  const base = (j.basePath ?? (server.startsWith('/') ? server : '')).replace(/\/$/, '')
  return Object.entries(j.paths ?? {})
    .filter(([, ops]) => ops && typeof ops === 'object' && 'get' in ops)
    .map(([p]) => `${base}${p}`.replace(/\{[^}]+\}/g, '1'))
    .filter((p) => /^\/[\w\-./~]*$/.test(p))
    .slice(0, 200)
}

const PERSONAL = /"(e-?mail|email_?address|phone|phone_?number|mobile|msisdn|first_?name|last_?name|full_?name|surname|date_?of_?birth|dob|national_?id|ghana_?card|passport|address|salary|account_?number|iban|password|password_?hash)"\s*:\s*"?[^"\s,}]/gi

/** Asks data addresses as a stranger. Says which kinds of fields came back, never their values. */
async function askData(c: WebClient, h: DeepHost, paths: string[], ctx: DeepContext, found: SitePath[], findings: ReconFindingInfo[]): Promise<number> {
  const origin = new URL(h.url).origin
  const nothing = await c.get(`${origin}/laramac-check-${Math.random().toString(36).slice(2, 9)}`)
  let open = 0
  for (const p of paths) {
    if (ctx.cancelled()) break
    if (!safeToAsk(origin + p, origin)) continue
    let a: Answer
    try {
      a = await c.get(origin + p)
    } catch (e) {
      if (e instanceof Stopped) throw e
      continue
    }
    const json = /json/i.test(a.headers.get('content-type') ?? '') || /^\s*[[{]/.test(a.body)
    if (a.status !== 200 || !json || refused(a) || a.body.trim().length < 5 || (nothing.status === 200 && alike(a.body, nothing.body) > 0.85)) continue
    open++
    if (!found.some((f) => f.path === p)) found.push({ path: p.slice(0, 200), status: 200, kind: 'opens', bytes: a.body.length, title: 'Data' })
    const fields = [...new Set([...a.body.matchAll(PERSONAL)].map((m) => m[1].toLowerCase()))]
    ctx.line(`${h.host}${p}: answers a stranger with data`)
    if (!fields.length) continue
    const again = await c.get(origin + p)
    if (again.status !== 200) continue
    const many = (a.body.match(PERSONAL) ?? []).length
    findings.push({ id: fid('api', h.host, p), kind: 'access', severity: /password|national|ghana|passport|salary|account|iban|birth|dob/.test(fields.join()) || many > 10 ? 'high' : 'medium', title: `${p.split('?')[0]} gives personal details to a stranger (${h.host})`, url: cleanUrl(origin + p), description: `The address answers without a sign-in. The answer holds these kinds of fields: ${fields.join(', ')}. We looked at the field names and kept no values. If this is meant to be public, such as a staff directory, accept it.`, fix: '1. Ask for a sign-in on the server before anything is loaded.\n2. Send only the fields the page really shows.\n3. Check the other addresses of this API the same way.', confidence: 'confirmed', proof: showing({ ...again, body: '' }, [`Answer 200 with ${a.body.length.toLocaleString('en-GB')} characters of data`, `Fields: ${fields.join(', ')}`, 'No cookie and no key was sent. Asked twice with the same result.']) })
  }
  return open
}

/** Parameters a page uses without showing them: offered in bunches, and the ones that come back are kept. */
async function hiddenParams(c: WebClient, pages: string[], ctx: DeepContext): Promise<string[]> {
  const out: string[] = []
  for (const u of pages) {
    const plain = await c.get(u).catch(() => null)
    if (!plain || plain.status !== 200 || !/html/i.test(plain.headers.get('content-type') ?? '')) continue
    for (let i = 0; i < PARAMS.length && !ctx.cancelled(); i += 30) {
      const x = new URL(u)
      const names = PARAMS.slice(i, i + 30).filter((n) => !x.searchParams.has(n))
      names.forEach((n, k) => x.searchParams.set(n, `lmq${i + k}z`))
      const r = await c.get(x.href).catch((e) => { if (e instanceof Stopped) throw e; return null })
      if (!r || r.status !== 200) continue
      // A page that prints its whole address shows them all: that is no parameter.
      const back = names.filter((_n, k) => r.body.includes(`lmq${i + k}z`))
      if (!back.length || back.length > 8) continue
      for (const n of back) {
        const y = new URL(u)
        y.searchParams.set(n, 'test')
        out.push(y.href)
      }
    }
  }
  return [...new Set(out)].slice(0, 40)
}

// ---------------------------------------------------------------- The connection and the owner

export function certificateOf(host: string, port = 443): Promise<SiteDetail['certificate'] | null> {
  return new Promise((done) => {
    const s = tlsConnect({ host, port, servername: host, rejectUnauthorized: false, timeout: 8000 }, () => {
      const c = s.getPeerCertificate()
      const one = (v: unknown): string => String(Array.isArray(v) ? v[0] : (v ?? ''))
      done(c && c.valid_to ? { issuer: one(c.issuer?.O ?? c.issuer?.CN).slice(0, 80), ends: new Date(c.valid_to).toISOString(), days: Math.floor((Date.parse(c.valid_to) - Date.now()) / 86_400_000), protocol: s.getProtocol() ?? '', valid: s.authorized, problem: s.authorized ? undefined : String(s.authorizationError ?? '').slice(0, 120) } : null)
      s.destroy()
    })
    s.on('error', () => done(null))
    s.on('timeout', () => { s.destroy(); done(null) })
  })
}
/** Whether the server still agrees to encryption from before 2018 (TLS 1.0 or 1.1). Only a handshake. */
export function oldTls(host: string, port = 443): Promise<boolean> {
  return new Promise((done) => {
    const ask = (extra: { ciphers?: string }): void => {
      const s = tlsConnect({ host, port, ...(isIP(host) ? {} : { servername: host }), rejectUnauthorized: false, minVersion: 'TLSv1', maxVersion: 'TLSv1.1', timeout: 8000, ...extra }, () => {
        done(true)
        s.destroy()
      })
      s.on('error', () => done(false))
      s.on('timeout', () => {
        s.destroy()
        done(false)
      })
    }
    try {
      // OpenSSL only offers these versions when told to. Electron's library does not know the words, and needs none.
      ask({ ciphers: 'DEFAULT@SECLEVEL=0' })
    } catch {
      try {
        ask({})
      } catch {
        done(false)
      }
    }
  })
}
/** Who runs the network an address is in, from Team Cymru's public DNS list. */
async function networkOf(ip?: string): Promise<string | undefined> {
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip) || /^(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ip)) return undefined
  const asn = await dns.resolveTxt(`${ip.split('.').reverse().join('.')}.origin.asn.cymru.com`).then((r) => /^\s*(\d+)/.exec(r[0]?.join('') ?? '')?.[1]).catch(() => undefined)
  if (!asn) return undefined
  return dns.resolveTxt(`AS${asn}.asn.cymru.com`).then((r) => r[0]?.join('').split('|').pop()?.trim().slice(0, 80)).catch(() => undefined)
}

// ---------------------------------------------------------------- One site after another

export function pickHosts(all: DeepHost[], most: number): DeepHost[] {
  const seen = new Set<string>()
  const odd = (h: DeepHost): number => (/(^|[.-])(dev|stag|test|qa|uat|beta|old|admin|api|portal|internal|demo|vms|app)/i.test(h.host) ? 0 : 1)
  return all
    .filter((h) => {
      // Several names for one and the same page are one site.
      const k = `${h.ips[0] ?? h.host}|${h.status}|${h.title ?? h.host}`
      return !seen.has(k) && !!seen.add(k)
    })
    .sort((a, b) => odd(a) - odd(b))
    .slice(0, most)
}

export async function lookDeep(all: DeepHost[], depth: 'standard' | 'deep', ctx: DeepContext): Promise<{ sites: SiteDetail[]; findings: ReconFindingInfo[] }> {
  const full = depth === 'deep'
  const hosts = pickHosts(all, full ? 25 : 8)
  const findings: ReconFindingInfo[] = []
  const sites: SiteDetail[] = []
  let done = 0
  const queue = [...hosts]
  const one = async (h: DeepHost): Promise<void> => {
    const origin = new URL(h.url).origin
    const site: SiteDetail = { host: h.host, url: h.url, status: h.status, title: h.title, tech: h.tech, ip: h.ips[0], paths: [], params: [], forms: [], pages: 0, requests: 0, notes: [] }
    sites.push(site)
    const mine: ReconFindingInfo[] = []
    const c = new WebClient({ url: h.url }, {}, { cap: full ? 4200 : 1500, pause: ctx.pause ?? 350, cancelled: ctx.cancelled })
    try {
      const [cert, net] = await Promise.all([origin.startsWith('https:') ? certificateOf(h.host) : null, networkOf(h.ips[0])])
      site.network = net
      if (cert) {
        site.certificate = cert
        if (cert.days < 0) mine.push({ id: fid('cert', h.host), kind: 'transport', severity: 'medium', title: `The certificate of ${h.host} has expired`, url: h.url, description: `It ended ${-cert.days} days ago. Browsers warn every visitor, and people learn to click warnings away.`, fix: 'Renew it, and let it renew by itself from now on.', confidence: 'confirmed' })
        else if (!cert.valid) mine.push({ id: fid('cert', h.host), kind: 'transport', severity: 'low', title: `Browsers do not trust the certificate of ${h.host}`, url: h.url, description: `The reason given: ${cert.problem || 'not said'}.`, fix: 'Install a certificate for exactly this name, together with the certificates between it and the issuer.', confidence: 'possible' })
        else if (cert.days < 15) mine.push({ id: fid('cert', h.host), kind: 'transport', severity: 'low', title: `The certificate of ${h.host} ends in ${cert.days} days`, url: h.url, description: 'If nobody renews it, every visitor gets a warning.', fix: 'Check that it renews by itself.', confidence: 'confirmed' })
        if (await oldTls(h.host)) mine.push({ id: fid('tls', h.host), kind: 'transport', severity: 'low', title: `${h.host} still accepts old encryption (TLS 1.0 or 1.1)`, url: h.url, description: 'These versions have known weaknesses and modern browsers refuse them. Only old or hostile software uses them.', fix: 'Allow only TLS 1.2 and 1.3 in the web server or the CDN.', confidence: 'confirmed' })
      }
      const words = wordsFor(h.host, h.tech, full)
      ctx.progress(`${done} of ${hosts.length} sites done. ${h.host}: trying ${words.length} names`)
      const stopped = await fuzz(c, h, words, full, ctx, site.paths, mine)
      if (stopped) site.notes.push(stopped)

      // The API: its own documentation first, then the addresses its scripts name.
      const docs = [...site.paths.filter((p) => p.status === 200 && /(swagger|openapi|api-docs)/i.test(p.path)).map((p) => p.path), '/swagger/v1/swagger.json', '/v3/api-docs', '/openapi.json', '/swagger.json', '/api/swagger.json']
      const data = new Set<string>()
      for (const p of [...new Set(docs)].slice(0, 10)) {
        const r = await c.get(origin + p).catch((e) => { if (e instanceof Stopped) throw e; return null })
        const list = r?.status === 200 ? docPaths(r.body) : []
        if (!list.length) continue
        list.forEach((x) => data.add(x))
        mine.push({ id: fid('docs', h.host), kind: 'found', severity: 'low', title: `The API’s documentation is public (${h.host})`, url: origin + p, description: `It lists ${list.length} addresses that read data. Fine for a public API. For an internal one, it is a map for strangers.`, fix: 'Turn it off in production, or ask for a sign-in.', confidence: 'confirmed', proof: showing({ ...r!, body: r!.body.slice(0, 2000) }, [`${list.length} addresses are listed`]) })
        break
      }
      for (const k of h.known) if (/\/(api|rest|v\d|services?|json|ajax|data)\b/i.test(k) || /\.json(\?|$)/i.test(k)) data.add(k.startsWith('http') ? new URL(k).pathname + new URL(k).search : k)
      const askable = [...data].filter((p) => p.startsWith('/')).slice(0, full ? 150 : 50)
      if (askable.length) {
        ctx.progress(`${done} of ${hosts.length} sites done. ${h.host}: asking ${askable.length} data addresses as a stranger`)
        site.api = { asked: askable.length, open: await askData(c, h, askable, ctx, site.paths, mine) }
      }

      // Hidden parameters, then the stranger's tests of the web scan over everything that was found.
      const pages = [h.url, ...site.paths.filter((p) => p.kind === 'opens' && p.title && p.title !== 'Data').map((p) => origin + p.path)].slice(0, full ? 8 : 4)
      const hidden = await hiddenParams(c, pages, ctx)
      site.params = [...new Set(hidden.map((u) => [...new URL(u).searchParams.keys()].pop()!))]
      const seeds = [...hidden, ...h.known.filter((k) => /^https?:/.test(k)), ...site.paths.filter((p) => p.kind === 'opens').map((p) => origin + p.path)].filter((u) => safeToAsk(u, origin)).slice(0, 120)
      ctx.progress(`${done} of ${hosts.length} sites done. ${h.host}: testing it as a stranger`)
      const w = await runWebCheck({ url: h.url }, { people: {}, depth: full ? 'full' : 'quick', seeds }, { step: () => undefined, line: (t) => ctx.line(`${h.host} ${t}`), cancelled: ctx.cancelled, pause: ctx.pause ?? 120 })
      ctx.progress(`${done} of ${hosts.length} sites done. ${h.host}: smarter tests`)
      const t = await smartTests(w, { line: (x) => ctx.line(`${h.host} ${x}`), cancelled: ctx.cancelled, most: full ? 100 : 40 }, ctx.look)
      w.findings.push(...t.findings.filter((f) => !w.findings.some((x) => x.id === f.id)))
      for (const u of t.opened) if (site.paths.length < 250 && !site.paths.some((p) => p.path === new URL(u).pathname)) site.paths.push({ path: new URL(u).pathname, status: 200, kind: 'opens', bytes: 0, title: 'Named in a script' })
      site.pages = w.pages.filter((p) => p.out === '200').length
      site.requests = c.sent + w.client.sent
      site.forms = [...new Map(w.infos.flatMap((p) => p.forms).map((f) => [`${f.method} ${new URL(f.action).pathname}`, { to: `${f.method.toUpperCase()} ${new URL(f.action).pathname}`, fields: f.inputs.map((i) => i.name).slice(0, 12), signIn: f.password }])).values()].slice(0, 20)
      site.notes.push(...w.notes)
      mine.push(...w.findings.map((f) => ({ ...f, id: `${f.id}-${fid(h.host).slice(0, 4)}`, title: f.title.includes(h.host) ? f.title : `${f.title} (${h.host})` })))
    } catch (e) {
      site.notes.push((e as Error).message.slice(0, 200))
    }
    site.requests ||= c.sent
    findings.push(...mine)
    site.findings = mine.filter((f) => f.severity !== 'info').length
    done++
    ctx.progress(`${done} of ${hosts.length} sites done`)
  }
  await Promise.all([0, 1, 2].map(async () => {
    for (let h = queue.shift(); h && !ctx.cancelled(); h = queue.shift()) await one(h)
  }))
  return { sites: sites.sort((a, b) => (b.findings ?? 0) - (a.findings ?? 0) || a.host.localeCompare(b.host)), findings }
}

/** The shallow steps and the deep one see some of the same things. One of each is enough, the one with proof first. */
export function dedupe(list: ReconFindingInfo[]): ReconFindingInfo[] {
  const hostOf = (f: ReconFindingInfo): string => {
    try {
      return new URL(f.url ?? '').hostname
    } catch {
      return f.url ?? ''
    }
  }
  const key = (f: ReconFindingInfo): string => (['exposure', 'found'].includes(f.kind) && f.url ? `file|${f.url.replace(/\/$/, '')}` : ['headers', 'cors', 'errorpage'].includes(f.kind) ? `${f.kind}|${hostOf(f)}` : `${f.id}`)
  const best = new Map<string, ReconFindingInfo>()
  for (const f of list) {
    const k = key(f)
    const was = best.get(k)
    if (!was || (!was.proof && f.proof)) best.set(k, f)
  }
  return [...best.values()]
}
