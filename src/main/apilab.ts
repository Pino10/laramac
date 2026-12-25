/**
 * The API client's lab: speed, what changed since last time, checks written from a real answer, a
 * safety look, and a readable page of a collection. The speed and safety runs only send requests
 * that read (GET and HEAD), so testing never changes data.
 */
import type { ApiAssertion, ApiChange, ApiCollection, ApiRequest, ApiResponse, ApiSafetyItem, ApiSpeed, KV } from '../shared/types'

type Send = (req: ApiRequest, vars: KV[], opts?: { cookies?: boolean }) => Promise<ApiResponse>
export const readsOnly = (r: ApiRequest): boolean => r.method === 'GET' || r.method === 'HEAD'
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$|\.(test|localhost)$/
export const isLocalUrl = (u: string): boolean => {
  try {
    return LOCAL.test(new URL(u).hostname)
  } catch {
    return false
  }
}
/** A plain copy of a request that never saves values or runs checks. */
const bare = (r: ApiRequest): ApiRequest => ({ ...r, tests: [], extract: [] })

// ------------------------------------------------------------------ speed

export function summarise(times: number[], statuses: number[], failed: number): ApiSpeed {
  const s = [...times].sort((a, b) => a - b)
  const at = (p: number): number => (s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : 0)
  return { sent: times.length + failed, failed, errors: statuses.filter((x) => x >= 500 || x === 429).length, fastest: s[0] ?? 0, typical: at(0.5), slow: at(0.95), slowest: s.at(-1) ?? 0, times }
}

/** Sends the same request a few times. Gentle on servers that are not yours to load: fewer, one at a time. */
export async function speedRun(send: Send, req: ApiRequest, vars: KV[], url: string, wanted: number, tick: (done: number, of: number) => void): Promise<ApiSpeed> {
  if (!readsOnly(req)) throw new Error('The speed check only sends GET requests, so it never creates or changes anything.')
  const local = isLocalUrl(url)
  const total = Math.min(Math.max(5, Math.round(wanted) || 20), local ? 100 : 20)
  const atOnce = local ? 5 : 1
  const times: number[] = []
  const statuses: number[] = []
  let failed = 0
  let next = 0
  let stop = false
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      while (next < total && !stop) {
        next++
        try {
          const r = await send(bare(req), vars)
          times.push(r.ms)
          statuses.push(r.status)
          // The server says it is too much: stop rather than push on.
          if (r.status === 429 || r.status === 503) stop = true
        } catch {
          if (++failed >= 3) stop = true
        }
        tick(times.length + failed, total)
      }
    })
  )
  return { ...summarise(times, statuses, failed), stopped: stop }
}

// ------------------------------------------------------------------ what changed

const kind = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v)
const shown = (v: unknown): string => {
  const t = typeof v === 'string' ? `"${v}"` : JSON.stringify(v)
  return (t ?? 'nothing').slice(0, 120)
}

/** The differences between two JSON answers, by path. Lists are compared item by item. */
export function diffJson(a: unknown, b: unknown, path = '', out: ApiChange[] = []): ApiChange[] {
  if (out.length >= 200) return out
  if (kind(a) !== kind(b)) {
    out.push({ path: path || 'the answer', kind: 'type', before: `${kind(a)} ${shown(a)}`, after: `${kind(b)} ${shown(b)}` })
    return out
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push({ path: `${path || 'the list'} (length)`, kind: 'changed', before: String(a.length), after: String(b.length) })
    for (let i = 0; i < Math.min(a.length, b.length, 50); i++) diffJson(a[i], b[i], `${path}[${i}]`, out)
    return out
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const x = a as Record<string, unknown>
    const y = b as Record<string, unknown>
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const p = path ? `${path}.${k}` : k
      if (!(k in y)) out.push({ path: p, kind: 'removed', before: shown(x[k]), after: '' })
      else if (!(k in x)) out.push({ path: p, kind: 'added', before: '', after: shown(y[k]) })
      else diffJson(x[k], y[k], p, out)
      if (out.length >= 200) break
    }
    return out
  }
  if (a !== b) out.push({ path: path || 'the answer', kind: 'changed', before: shown(a), after: shown(b) })
  return out
}

// ------------------------------------------------------------------ checks from a real answer

const VOLATILE = /(^|\.)(id|uuid|token|.*_at|.*At|date|time|timestamp|nonce|expires?(_in)?|page|count|total)$/i

/** Sensible checks for this request, written from what it just answered. No AI needed. */
export function suggestTests(r: ApiResponse): ApiAssertion[] {
  const t = (source: ApiAssertion['source'], path: string, op: ApiAssertion['op'], value = ''): ApiAssertion => ({ enabled: true, source, path, op, value })
  const out = [t('status', '', 'eq', String(r.status)), t('time', '', 'lt', String(Math.max(500, Math.ceil((r.ms * 3) / 100) * 100)))]
  const type = r.contentType.split(';')[0].trim()
  if (type) out.push(t('header', 'content-type', 'contains', type))
  let j: unknown
  try {
    j = JSON.parse(r.body)
  } catch {
    return out
  }
  const walk = (v: unknown, path: string, depth: number): void => {
    if (out.length >= 12 || depth > 3) return
    if (Array.isArray(v)) {
      if (path) out.push(t('json', `${path}.length`, 'exists'))
      if (v.length) walk(v[0], `${path}[0]`, depth + 1)
    } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (!/^[A-Za-z_][\w-]*$/.test(k)) continue
      const p = path ? `${path}.${k}` : k
      if (x && typeof x === 'object') walk(x, p, depth + 1)
      else if (x === null) continue
      else if (typeof x === 'boolean' && !VOLATILE.test(p)) out.push(t('json', p, 'eq', String(x)))
      else out.push(t('json', p, 'exists'))
      if (out.length >= 12) return
    }
  }
  walk(j, '', 0)
  return out
}

// ------------------------------------------------------------------ safety look

const PRIVATE_KEYS = /^(password|passwd|password_hash|pwd|pin|secret|client_secret|api_?key|private_?key|remember_token|two_factor_secret|otp|cvv|card_number|ssn)$/i
export function privateFields(v: unknown, path = '', out: string[] = [], depth = 0): string[] {
  if (depth > 6 || out.length > 10) return out
  if (Array.isArray(v)) v.slice(0, 3).forEach((x, i) => privateFields(x, `${path}[${i}]`, out, depth + 1))
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      const p = path ? `${path}.${k}` : k
      if (PRIVATE_KEYS.test(k) && x !== null && x !== '' && typeof x !== 'boolean' && typeof x !== 'object') out.push(p)
      else privateFields(x, p, out, depth + 1)
    }
  return out
}
const TRACE = /(Stack trace:|Traceback \(most recent call last\)|at [\w.$<>]+ \((?:\/|[A-Z]:\\)|vendor\/laravel\/framework|SQLSTATE\[|You have an error in your SQL syntax|\/var\/www\/|node_modules\/)/

const header = (r: ApiResponse, n: string): string | undefined => r.headers.find(([k]) => k.toLowerCase() === n)?.[1]
const signedIn = (r: ApiRequest): boolean => r.auth.type !== 'none' || r.headers.some((h) => h.enabled && /^(authorization|cookie|x-api-key|x-auth-token)$/i.test(h.key.trim()))
const signedOut = (r: ApiRequest): ApiRequest => ({ ...bare(r), auth: { ...r.auth, type: 'none' }, headers: r.headers.filter((h) => !/^(authorization|cookie|x-api-key|x-auth-token)$/i.test(h.key.trim())) })

/** What an answer says about safety without sending anything else. */
export function readSafety(r: ApiResponse): ApiSafetyItem[] {
  const out: ApiSafetyItem[] = []
  const local = isLocalUrl(r.url)
  if (r.url.startsWith('http://') && !local) out.push({ level: 'bad', title: 'It is not encrypted', text: 'The address starts with http://, so anyone on the way can read the request and the answer. Use https://.' })
  let j: unknown
  try {
    j = JSON.parse(r.body)
  } catch {
    j = null
  }
  const fields = privateFields(j)
  if (fields.length) out.push({ level: 'bad', title: 'The answer contains private fields', text: `${fields.slice(0, 5).join(', ')}. Leave these out on the server: hiding them in the page is not enough.` })
  if (TRACE.test(r.body)) out.push({ level: 'bad', title: 'It shows technical details', text: 'The answer includes an error trace, a database error or a folder on the server. Turn debug mode off and return a short message instead.' })
  const server = [header(r, 'server'), header(r, 'x-powered-by')].filter((x) => x && /\d/.test(x))
  if (server.length) out.push({ level: 'care', title: 'It tells everyone its version', text: `${server.join(', ')}. Hide this so attackers cannot look up known problems for that exact version.` })
  if (r.url.startsWith('https://') && !local && !header(r, 'strict-transport-security')) out.push({ level: 'care', title: 'No Strict-Transport-Security header', text: 'Add it so browsers always use the encrypted address.' })
  if (/json/.test(r.contentType) && !/nosniff/i.test(header(r, 'x-content-type-options') ?? '')) out.push({ level: 'care', title: 'No X-Content-Type-Options: nosniff', text: 'Add it so a browser never treats data as a page.' })
  return out
}

/** The safety look: the same request signed out, and once from a made-up website. */
export async function safetyCheck(send: Send, req: ApiRequest, vars: KV[]): Promise<ApiSafetyItem[]> {
  const first = await send(bare(req), vars, readsOnly(req) ? undefined : { cookies: false }).catch((e: Error) => {
    throw new Error(e.message)
  })
  const out = readSafety(first)
  if (signedIn(req)) {
    const anon = await send(signedOut(req), vars, { cookies: false })
    if (first.status < 300 && anon.status < 300 && anon.body.length > 2) {
      const same = anon.body === first.body
      out.unshift({ level: 'bad', title: 'It answers without signing in', text: `The same request with no sign-in still answers ${anon.status}${same ? ' with exactly the same data' : ''}. If this is meant to be private, the check is missing on the server.` })
    } else if (anon.status === 401 || anon.status === 403 || anon.status === 302) out.push({ level: 'good', title: 'It refuses people who are not signed in', text: `Without the sign-in it answers ${anon.status}.` })
  }
  const origin = 'https://laramac-check.invalid'
  const cors = await send({ ...bare(req), headers: [...req.headers.filter((h) => !/^origin$/i.test(h.key.trim())), { key: 'Origin', value: origin, enabled: true }] }, vars)
  const allow = header(cors, 'access-control-allow-origin')
  const creds = /true/i.test(header(cors, 'access-control-allow-credentials') ?? '')
  if (allow === origin && creds) out.unshift({ level: 'bad', title: 'Any website can read it as the signed-in person', text: 'The server repeats back whatever site asks and allows cookies. List your own sites instead.' })
  else if (allow === origin) out.push({ level: 'care', title: 'Any website can read it', text: 'The server repeats back whatever site asks. That is fine for public data only.' })
  else out.push({ level: 'good', title: 'Other websites cannot read it with a sign-in', text: allow === '*' ? 'It is open to every site, but without cookies.' : 'A made-up website was not allowed.' })
  if (!out.some((x) => x.level !== 'good')) out.push({ level: 'good', title: 'Nothing stood out', text: 'This is a quick look at one request. Omega review tests the whole project.' })
  return out
}

// ------------------------------------------------------------------ a readable page

const SECRET_HEADER = /^(authorization|cookie|x-api-key|x-auth-token)$/i
/** Documentation for a collection, in Markdown. Real tokens never go into it: only {{variables}} do. */
export function docsMarkdown(c: ApiCollection): string {
  const safe = (v: string): string => (/\{\{[^}]+\}\}/.test(v) ? v : v ? '(secret, not shown)' : '')
  const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const out = [`# ${c.name}`, `${c.requests.length} ${c.requests.length === 1 ? 'request' : 'requests'}. Names in {{double braces}} are filled in from the environment.`]
  let folder: string | undefined
  for (const r of c.requests) {
    if ((r.folder ?? '') !== (folder ?? '')) {
      folder = r.folder
      if (folder) out.push(`## ${folder}`)
    }
    out.push(`### ${r.name}`, `\`${r.method} ${r.url}\``)
    const q = r.query.filter((x) => x.enabled && x.key)
    if (q.length) out.push(`| Parameter | Example |\n| --- | --- |\n${q.map((x) => `| ${cell(x.key)} | ${/token|key|secret|pass/i.test(x.key) ? safe(x.value) : cell(x.value)} |`).join('\n')}`)
    if (r.auth.type !== 'none') out.push(`Sign-in: ${{ bearer: 'a bearer token', basic: 'a user name and password', apikey: `an API key in ${r.auth.keyName || 'a header'}`, oauth2: 'OAuth 2 client credentials' }[r.auth.type]}.`)
    const h = r.headers.filter((x) => x.enabled && x.key)
    if (h.length) out.push(`| Header | Value |\n| --- | --- |\n${h.map((x) => `| ${cell(x.key)} | ${SECRET_HEADER.test(x.key.trim()) ? safe(x.value) : cell(x.value)} |`).join('\n')}`)
    if (r.body.type !== 'none' && r.body.text.trim()) out.push(`Body:\n\n\`\`\`${r.body.type === 'json' ? 'json' : r.body.type === 'graphql' ? 'graphql' : ''}\n${r.body.text.replace(/("(?:password|secret|token|api_?key)"\s*:\s*)"(?!\{\{)[^"]*"/gi, '$1"..."')}\n\`\`\``)
    const f = r.body.form.filter((x) => x.enabled && x.key)
    if (['form', 'urlencoded'].includes(r.body.type) && f.length) out.push(`Form fields: ${f.map((x) => x.key).join(', ')}.`)
    const t = (r.tests ?? []).filter((x) => x.enabled)
    if (t.length) out.push(`Checked: ${t.map((x) => (x.source === 'status' ? `status ${x.value}` : x.source === 'time' ? `under ${x.value} ms` : `${x.path || x.source}${x.op === 'exists' ? '' : ` ${x.op === 'eq' ? 'is' : x.op} ${x.value}`}`)).join(', ')}.`)
  }
  return `${out.join('\n\n')}\n`
}
