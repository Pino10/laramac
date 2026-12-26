/**
 * A security test of a whole API collection, without any AI. Only GET and HEAD requests are sent as they
 * are written; a request that could change data is never sent, only asked which methods it allows
 * (OPTIONS). Each answer is compared with a second one that differs in one thing: no sign-in, a made-up
 * sign-in, a second account, a made-up website, or a header that lies about where the visitor is.
 * Run it from outside and again from inside your network to see what each side can reach.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { ApiCollection, ApiRequest, ApiResponse, ApiScan, ApiScanFinding, ApiScanRow, ApiSafetyItem, KV, ReconSeverity } from '../shared/types'
import { emptyRequest, fillVars } from './apiclient'
import { isLocalUrl, readsOnly, safetyCheck } from './apilab'
import { isEnvFile, isGitHead } from './netdeep'
import { isPrivate } from './netscan'
import { esc, page, sevCell } from './omegareport'
import { dirs } from './paths'
import { safeToAsk } from './webcheck'

type Send = (req: ApiRequest, vars: KV[], opts?: { cookies?: boolean }) => Promise<ApiResponse>
const RANK: ReconSeverity[] = ['critical', 'high', 'medium', 'low', 'info']
const MOST = 60
const SIGN = /^(authorization|cookie|x-api-key|x-auth-token|api-key)$/i
const FAKE = 'laramac-made-up-sign-in'
const INSIDE_PATH = /\/(admin|internal|private|manage|management|debug|actuator|backoffice|staff)(\/|$|\?)/i
const LIES: Record<string, string> = { 'X-Forwarded-For': '127.0.0.1', 'X-Real-IP': '127.0.0.1', 'X-Originating-IP': '127.0.0.1', 'X-Client-IP': '127.0.0.1' }

const signedIn = (r: ApiRequest): boolean => r.auth.type !== 'none' || r.headers.some((h) => h.enabled && SIGN.test(h.key.trim()))
/** An address as it may be kept: values in the query can be keys, so only the names stay. */
export const masked = (u: string): string => {
  try {
    const x = new URL(u)
    const q = [...x.searchParams.keys()]
    return `${x.origin}${x.pathname}${q.length ? `?${q.join('&')}` : ''}`
  } catch {
    return u.split('?')[0]
  }
}
/** The address a request will go to, with variables filled in. Null when one is missing. */
export function addressOf(r: ApiRequest, vars: KV[]): string | null {
  const u = fillVars(r.url, vars)
  if (/\{\{/.test(u)) return null
  try {
    const x = new URL(/^https?:\/\//i.test(u) ? u : `http://${u}`)
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : null
  } catch {
    return null
  }
}
export const mine = (u: string): boolean => isLocalUrl(u) || isPrivate(new URL(u).hostname)
/** The hosts a test would send to that are not on this Mac or your own network. */
export const outsideHosts = (c: ApiCollection, vars: KV[]): string[] => [...new Set(c.requests.flatMap((r) => { const u = addressOf(r, vars); return u && !mine(u) ? [new URL(u).host] : [] }))]

const withFakeSignIn = (r: ApiRequest): ApiRequest => ({
  ...r,
  tests: [],
  extract: [],
  auth: r.auth.type === 'none' ? r.auth : r.auth.type === 'basic' ? { ...r.auth, user: FAKE, pass: FAKE } : { ...r.auth, type: r.auth.type === 'oauth2' ? 'bearer' : r.auth.type, token: FAKE },
  headers: r.headers.map((h) => (SIGN.test(h.key.trim()) ? { ...h, value: /^bearer /i.test(h.value) ? `Bearer ${FAKE}` : FAKE } : h))
})

const ADVICE: Record<string, [ReconSeverity, string]> = {
  'It answers without signing in': ['high', 'Check the sign-in on the server for this address.'],
  'Any website can read it as the signed-in person': ['high', 'List the websites that may call this API, instead of repeating whatever asks.'],
  'The answer contains private fields': ['medium', 'Send only the fields the screen needs.'],
  'It shows technical details': ['medium', 'Turn debug mode off and answer with a short message.'],
  'It is not encrypted': ['high', 'Serve it over https only.']
}
const fromSafety = (i: ApiSafetyItem): { severity: ReconSeverity; fix: string } => {
  const known = ADVICE[i.title]
  return known ? { severity: known[0], fix: known[1] } : { severity: i.level === 'bad' ? 'medium' : 'low', fix: i.text }
}

/** Files and pages an API host should not hand out. One GET each. */
const HOST_PATHS: [string, (s: number, b: string) => boolean, ReconSeverity, string, string][] = [
  ['/.env', isEnvFile, 'critical', 'The settings file .env can be downloaded', 'Keep it out of the web folder and change every password in it.'],
  ['/.git/HEAD', isGitHead, 'high', 'The source code can be downloaded (.git)', 'Block the .git folder.'],
  ['/actuator/env', (s, b) => s === 200 && /"propertySources"/.test(b), 'high', 'The server’s settings are open (actuator)', 'Allow the actuator only from inside, with a sign-in.'],
  ['/debug/vars', (s, b) => s === 200 && /"cmdline"/.test(b), 'medium', 'Debug numbers of the server are open', 'Remove the debug address from the live server.'],
  ['/swagger.json', (s, b) => s === 200 && /"(swagger|openapi)"\s*:/.test(b), 'low', 'The full API description is public', 'Publish it only if outsiders are meant to use the API.'],
  ['/openapi.json', (s, b) => s === 200 && /"(swagger|openapi)"\s*:/.test(b), 'low', 'The full API description is public', 'Publish it only if outsiders are meant to use the API.'],
  ['/graphql?query=%7B__schema%7Btypes%7Bname%7D%7D%7D', (s, b) => s === 200 && /"__schema"/.test(b), 'low', 'The GraphQL API shows its whole map', 'Turn introspection off on the live server.']
]

export interface ApiScanOptions {
  collection: ApiCollection
  vars: KV[]
  /** A second account, to see whether it can read the first one’s records. */
  varsB?: KV[]
  from: 'outside' | 'inside'
  envName?: string
  send: Send
  pause?: number
  say?: (t: string) => void
}

export async function runApiScan(o: ApiScanOptions): Promise<ApiScan> {
  const rows: ApiScanRow[] = []
  const findings: ApiScanFinding[] = []
  const notes: string[] = []
  let sent = 0
  const send: Send = async (r, v, opts) => {
    await new Promise((ok) => setTimeout(ok, o.pause ?? 120))
    sent++
    return o.send(r, v, opts)
  }
  const add = (severity: ReconSeverity, title: string, request: string, url: string, detail: string, fix: string, status: 'confirmed' | 'possible' = 'confirmed'): void => {
    if (!findings.some((f) => f.title === title && f.url === url)) findings.push({ severity, title, request, url, detail, fix, status })
  }
  const list = o.collection.requests.slice(0, MOST)
  if (o.collection.requests.length > MOST) notes.push(`Only the first ${MOST} requests were tested.`)
  const origins = new Set<string>()

  for (const [n, req] of list.entries()) {
    o.say?.(`${n + 1} of ${list.length}: ${req.name}`)
    const url = addressOf(req, o.vars)
    const row: ApiScanRow = { name: req.name, method: req.method, url: url ? masked(url) : masked(req.url), status: null, signedOut: null, note: '' }
    rows.push(row)
    if (!url) {
      row.note = 'A variable in the address has no value in this environment.'
      continue
    }
    origins.add(new URL(url).origin)
    const safe = { ...req, tests: [], extract: [] }
    try {
      // A GET that says it deletes, pays or signs out is treated like one that changes data.
      if (!readsOnly(req) || !safeToAsk(url, new URL(url).origin)) {
        // Never sent: it could change data. OPTIONS only asks what is allowed.
        const probe = { ...emptyRequest(req.name), method: 'OPTIONS' as const, url: masked(url) }
        const a = await send(probe, o.vars, { cookies: false })
        row.status = a.status
        row.note = `Not sent, because ${readsOnly(req) ? 'its address sounds like it changes something' : `a ${req.method} could change data`}. Only asked what it allows.`
        if (url.startsWith('http://') && !mine(url)) add('high', 'It is not encrypted', req.name, row.url, 'The address starts with http://.', 'Serve it over https only.')
        continue
      }
      const base = await send(safe, o.vars)
      row.status = base.status
      const ok = base.status < 300
      for (const i of await safetyCheck(send, safe, o.vars)) {
        if (i.level === 'good') continue
        const k = fromSafety(i)
        add(k.severity, i.title, req.name, row.url, i.text, k.fix)
      }
      if (signedIn(req)) {
        const anon = await send({ ...safe, auth: { ...safe.auth, type: 'none' }, headers: safe.headers.filter((h) => !SIGN.test(h.key.trim())) }, o.vars, { cookies: false })
        row.signedOut = anon.status
        if (anon.status >= 300) {
          const fake = await send(withFakeSignIn(safe), o.vars, { cookies: false })
          if (ok && fake.status < 300 && fake.body === base.body && base.body.length > 2) add('critical', 'It accepts a made-up sign-in', req.name, row.url, 'A token we invented got the same answer as yours.', 'Check the signature and expiry of every token on the server.')
        }
        if (o.varsB && ok && base.body.length > 20 && /\/(\d+|[0-9a-f]{8}-[0-9a-f-]{27,})(\/|$|\?)/i.test(url)) {
          const other = await send(safe, o.varsB, { cookies: false })
          if (other.status < 300 && other.body === base.body) add('high', 'A second account reads the same record', req.name, row.url, 'The address names one record, and the second account got exactly the same data. That is only right if both may see it.', 'Check on the server that the record belongs to the person asking.', 'possible')
        }
      }
      if (base.status === 401 || base.status === 403) {
        const lie = await send({ ...safe, headers: [...safe.headers, ...Object.entries(LIES).map(([key, value]) => ({ key, value, enabled: true }))] }, o.vars)
        if (lie.status < 300) add('critical', 'The address list can be fooled with a header', req.name, row.url, `Refused with ${base.status}, but answered ${lie.status} when the request claimed to come from the server itself.`, 'Decide by the real connection address. Trust forwarding headers only from your own proxy.')
        else row.note = o.from === 'outside' ? 'Refused from here. That is right if only listed addresses may use it.' : 'Refused from here. If this network should be listed, check the list.'
      }
      if (o.from === 'outside' && base.status < 400 && !mine(url) && INSIDE_PATH.test(new URL(url).pathname)) add('medium', 'An address that sounds internal answers from outside', req.name, row.url, `It answered ${base.status} from outside your network.`, 'If it is for staff only, allow it from your office or VPN addresses only.', 'possible')
    } catch (e) {
      row.note = `No answer: ${(e as Error).message.slice(0, 160)}`
    }
  }

  for (const origin of [...origins].slice(0, 6)) {
    o.say?.(`Looking at ${new URL(origin).host}`)
    for (const [path, is, severity, title, fix] of HOST_PATHS) {
      try {
        const a = await send({ ...emptyRequest(path), url: `${origin}${path}` }, [], { cookies: false })
        if (is(a.status, a.body)) add(severity, title, path, masked(`${origin}${path}`), 'It answered without any sign-in. No value from it was kept.', fix)
      } catch {
        /* not there */
      }
    }
  }

  findings.sort((a, b) => RANK.indexOf(a.severity) - RANK.indexOf(b.severity))
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }
  for (const f of findings) counts[f.severity]++
  return { id: String(Date.now()), collection: o.collection.id, name: o.collection.name, createdAt: new Date().toISOString(), from: o.from, env: o.envName, rows, findings, counts, notes, sent }
}

// ---------------------------------------------------------------- Kept results

const folder = (): string => join(dirs.root(), 'api-scans')
const fileOf = (id: string): string => {
  if (!/^\d{10,16}$/.test(id)) throw new Error('That test is gone.')
  return join(folder(), `${id}.json`)
}
export function saveApiScan(s: ApiScan): void {
  mkdirSync(folder(), { recursive: true, mode: 0o700 })
  writeFileSync(fileOf(s.id), JSON.stringify(s), { mode: 0o600 })
}
export function getApiScan(id: string): ApiScan {
  if (!existsSync(fileOf(id))) throw new Error('That test is gone.')
  return JSON.parse(readFileSync(fileOf(id), 'utf8')) as ApiScan
}
export function listApiScans(): ApiScan[] {
  if (!existsSync(folder())) return []
  return readdirSync(folder())
    .filter((n) => /^\d+\.json$/.test(n))
    .flatMap((n) => {
      try {
        return [getApiScan(n.replace('.json', ''))]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.id.localeCompare(a.id))
}
export const deleteApiScan = (id: string): void => rmSync(fileOf(id), { force: true })
/** The newest test of the same collection from the other side of the network. */
export const otherSide = (s: ApiScan, all = listApiScans()): ApiScan | undefined => all.find((x) => x.collection === s.collection && x.from !== s.from)

export function apiReportHtml(s: ApiScan, other?: ApiScan): string {
  const c = s.counts
  const there = new Map((other?.rows ?? []).map((r) => [`${r.method} ${r.url}`, r]))
  const cell = (n: number | null | undefined): string => (n == null ? 'not sent' : String(n))
  const [out, inside] = s.from === 'outside' ? ['this', 'other'] : ['other', 'this']
  return page(
    `API security test: ${s.name}`,
    `<h1>API security test: ${esc(s.name)}</h1><p class="meta">${new Date(s.createdAt).toLocaleDateString('en-GB', { dateStyle: 'long' })}. Tested from ${s.from} the network${s.env ? `, with ${esc(s.env)}` : ''}.</p>` +
      `<h2>Executive summary</h2><p>${s.findings.length ? `${s.findings.length} ${s.findings.length === 1 ? 'thing needs' : 'things need'} attention across ${s.rows.length} requests.` : `Nothing stood out across ${s.rows.length} requests.`} Nothing that could change data was sent.</p>` +
      `<table><tr><th>Critical</th><th>High</th><th>Medium</th><th>Low</th></tr><tr><td>${c.critical}</td><td>${c.high}</td><td>${c.medium}</td><td>${c.low}</td></tr></table>` +
      s.findings.map((f, i) => `<h3>F${i + 1}: ${esc(f.title)}</h3><table><tr><th>Severity</th><th>Status</th><th>Request</th></tr><tr><td>${sevCell(f.severity)}</td><td>${f.status === 'confirmed' ? 'Confirmed' : 'Possible'}</td><td>${esc(f.request)}</td></tr></table><pre>${esc(f.url)}</pre><h4>What was seen</h4><p>${esc(f.detail)}</p><h4>How to fix it</h4><p>${esc(f.fix)}</p>`).join('') +
      `<h2>What answered</h2><table><tr><th>Request</th><th>Signed in</th><th>Signed out</th>${other ? '<th>From outside</th><th>From inside</th>' : ''}</tr>` +
      s.rows
        .map((r) => {
          const o = there.get(`${r.method} ${r.url}`)
          const v: Record<string, string> = { this: cell(r.status), other: cell(o?.status) }
          return `<tr><td>${esc(r.method)} ${esc(r.url)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}</td><td>${cell(r.status)}</td><td>${cell(r.signedOut)}</td>${other ? `<td>${v[out]}</td><td>${v[inside]}</td>` : ''}</tr>`
        })
        .join('') +
      `</table><h2>Scope and limits</h2><p>${s.sent} requests were sent. Only GET and HEAD requests were sent as written. Requests that could change data were only asked which methods they allow. ${other ? '' : 'Run it again from the other side of your network to compare what each side can reach.'}</p>${s.notes.map((n) => `<p>${esc(n)}</p>`).join('')}`
  )
}
export function apiReportFile(id: string): string {
  const s = getApiScan(id)
  const out = join(folder(), `${id}.html`)
  writeFileSync(out, apiReportHtml(s, otherSide(s)), { mode: 0o600 })
  return out
}
