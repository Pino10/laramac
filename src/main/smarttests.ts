/**
 * The cleverer half of the web scan: what an experienced tester tries once the obvious is done. It reads
 * the site's own scripts for addresses nobody links to, tries closed pages under other spellings, counts
 * through numbered records, and offers values that a careless query, template or file reader reacts to.
 *
 * Same rules as the web scan: GET only, only the site itself, harmless values, slow, and a finding is
 * Confirmed only when the answer shows it twice and a control answer does not.
 */
import { createHash } from 'crypto'
import type { ReconFindingInfo, ReconSeverity } from '../shared/types'
import { corsReflection, dirListing, TEST_ORIGIN } from './seckit/confirm'
import { endpointsIn, secretsIn, sourceMapUrl } from './seckit/recon'
import { sluice } from './jsluice'
import { alike, cleanUrl, pathOf, refused, safeToAsk, shapeOf, showing, Stopped, type Answer, type WebClient, type WebOutcome, type Who } from './webcheck'

const fid = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)
export const PERSONAL = /"(e-?mail|email_?address|phone|phone_?number|mobile|msisdn|first_?name|last_?name|full_?name|surname|date_?of_?birth|dob|national_?id|ghana_?card|passport|address|salary|account_?number|iban|password|password_?hash)"\s*:\s*"?[^"\s,}]/gi

export interface SmartResult {
  findings: ReconFindingInfo[]
  /** Addresses the scripts name that answered a stranger. */
  opened: string[]
  notes: string[]
  tried: { scripts: number; hidden: number; closed: number; records: number; values: number }
  /** Calls the scripts make that change something: named, never sent. */
  writes?: string[]
}
export interface SmartContext {
  line: (t: string) => void
  cancelled: () => boolean
  most?: number
}
const get = async (c: WebClient, u: string, who: Who = 'out', h: Record<string, string> = {}): Promise<Answer | null> => {
  try {
    return await c.get(u, who, h)
  } catch (e) {
    if (e instanceof Stopped) throw e
    return null
  }
}

// ---------------------------------------------------------------- The site's own scripts

export const scriptsIn = (html: string, base: string, origin: string): string[] =>
  [...html.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']?([^"'\s>]+)/gi), ...html.matchAll(/<link\b[^>]*rel=["']?modulepreload["']?[^>]*href=["']?([^"'\s>]+)/gi)].flatMap((m) => {
    try {
      const u = new URL(m[1].replace(/&amp;/g, '&'), base)
      return u.origin === origin ? [u.href] : []
    } catch {
      return []
    }
  })

/** Known libraries and their versions, from file names and the note at the top of the file. */
export function librariesIn(url: string, js: string): { name: string; version: string }[] {
  const out = new Map<string, string>()
  const KNOWN = 'jquery-ui|jquery|bootstrap|angular|vue|react|lodash|moment|handlebars|underscore|dompurify|axios|chart\\.js|datatables|ckeditor|tinymce|select2|swiper|summernote|jquery-validation|knockout|backbone|ember|mustache|highlight\\.js|marked|pdfjs-dist|video\\.js'
  const file = new RegExp(`(?:^|[/@])(${KNOWN})(?:\\.min)?(?:[-@/.]v?)(\\d+\\.\\d+(?:\\.\\d+)?)`, 'i').exec(url)
  if (file) out.set(file[1].toLowerCase(), file[2])
  const head = js.slice(0, 1200)
  for (const [re, name] of [[/jQuery (?:JavaScript Library )?v(\d+\.\d+\.\d+)/, 'jquery'], [/jQuery UI - v(\d+\.\d+\.\d+)/, 'jquery-ui'], [/Bootstrap(?:\.js)? v(\d+\.\d+\.\d+)/, 'bootstrap'], [/AngularJS v(\d+\.\d+\.\d+)/, 'angular'], [/Vue\.js v(\d+\.\d+\.\d+)/, 'vue'], [/Lodash <[^>]*>[\s\S]{0,400}?(\d+\.\d+\.\d+)/, 'lodash'], [/DOMPurify (\d+\.\d+\.\d+)/, 'dompurify'], [/axios v?(\d+\.\d+\.\d+)/i, 'axios'], [/moment\.js[\s\S]{0,80}?version : (\d+\.\d+\.\d+)/, 'moment'], [/DataTables (\d+\.\d+\.\d+)/, 'datatables.net'], [/Handlebars v?(\d+\.\d+\.\d+)/i, 'handlebars']] as [RegExp, string][]) {
    const v = re.exec(head)?.[1]
    if (v) out.set(name, v)
  }
  return [...out].map(([name, version]) => ({ name: name === 'datatables' ? 'datatables.net' : name, version }))
}

async function readScripts(w: WebOutcome, ctx: SmartContext, r: SmartResult): Promise<{ paths: string[]; libs: { name: string; version: string; url: string }[] }> {
  const c = w.client
  const files = new Set<string>()
  for (const who of ['out', 'a', 'b'] as const) for (const [u, a] of w.read[who]) if (a.status < 400) scriptsIn(a.body, u, c.origin).forEach((x) => files.add(x))
  const paths = new Set<string>()
  const libs: { name: string; version: string; url: string }[] = []
  const queue = [...files].slice(0, 40)
  for (const u of queue) {
    if (ctx.cancelled()) break
    const a = await get(c, u)
    if (!a || a.status !== 200 || /^\s*</.test(a.body)) continue
    r.tried.scripts++
    // Pieces a bundler loads later are named inside the first piece.
    if (queue.length < 60) for (const m of a.body.matchAll(/["'`]((?:\.{0,2}\/)?[\w\-/.]*?[\w-]+\.(?:m?js))["'`]/g)) {
      try {
        const n = new URL(m[1], u)
        if (n.origin === c.origin && !files.has(n.href) && /chunk|assets|static|_next|build|dist|js\//i.test(n.pathname)) {
          files.add(n.href)
          queue.push(n.href)
        }
      } catch {
        // Not an address.
      }
    }
    for (const l of librariesIn(u, a.body)) if (!libs.some((x) => x.name === l.name && x.version === l.version)) libs.push({ ...l, url: u })
    // Addresses the shared list of names does not know: pages with an ending, and what is handed to fetch.
    const own = [...a.body.matchAll(/["'`](\/?(?:[\w-]+\/)*[\w-]+\.(?:php|aspx|ashx|jsp|do|json)(?:\?[^"'`\s<>]*)?)["'`]/g), ...a.body.matchAll(/(?:fetch|axios(?:\.get)?|\$\.(?:get|getJSON)|\.get)\(\s*["'`](\/[^"'`\s<>]+)["'`]/g)].map((m) => (m[1].startsWith('/') ? m[1] : `/${m[1]}`))
    for (const e of [...endpointsIn(a.body), ...own]) {
      try {
        // A ${id} or :id in a script stands for a number.
        const n = new URL(e.replace(/\$\{[^}]*\}|:[a-z_]\w*/gi, '1'), c.origin)
        if (n.origin === c.origin && safeToAsk(n.href, c.origin)) paths.add(n.href)
      } catch {
        // Not an address.
      }
    }
    const js = await sluice(a.body)
    for (const e of js?.reads ?? []) {
      try {
        const n = new URL(e, c.origin)
        if (n.origin === c.origin && safeToAsk(n.href, c.origin)) paths.add(n.href)
      } catch {
        // Not an address.
      }
    }
    for (const w of js?.writes ?? []) if (!(r.writes ??= []).includes(w) && r.writes.length < 80) r.writes.push(w)
    const keys = secretsIn(a.body)
    // What only jsluice saw.
    for (const k of js?.secrets ?? []) if (!keys.length) r.findings.push({ id: fid('jskey', u, k.kind), kind: 'secret', severity: 'medium', title: `A ${k.kind} is in a public script`, url: cleanUrl(u), description: 'Everybody who opens the site can read its scripts. Some keys are meant to be public and limited to your site; others are not.', fix: '1. Check what the key may do.\n2. If it is not meant for browsers, replace it and keep the new one on the server.', confidence: 'possible', proof: showing({ ...a, body: '' }, [`${k.kind}: ${k.masked}`]) })
    for (const k of keys.slice(0, 5)) r.findings.push({ id: fid('jskey', u, k.kind), kind: 'secret', severity: k.severity, title: `A ${k.kind} is in a public script`, url: cleanUrl(u), description: 'Everybody who opens the site can read its scripts. Some keys are meant to be public and limited to your site; others are not.', fix: '1. Check what the key may do.\n2. If it is not meant for browsers, replace it and keep the new one on the server.', confidence: 'possible', proof: showing({ ...a, body: '' }, [`${k.kind}: ${k.masked}`]) })
    const map = sourceMapUrl(a.body, u, a.headers.get('sourcemap'))
    if (map && new URL(map, u).origin === c.origin && !r.findings.some((f) => f.kind === 'sourcemap')) {
      const m = await get(c, new URL(map, u).href)
      if (m?.status === 200 && /"sourcesContent"\s*:/.test(m.body)) r.findings.push({ id: fid('map', c.origin), kind: 'sourcemap', severity: 'low', title: 'The original source of the scripts can be read', url: cleanUrl(m.url), description: 'A source map puts back the names, comments and files that were removed for speed. It makes finding weak spots much easier.', fix: 'Do not publish .map files, or allow them only for your own addresses.', confidence: 'confirmed', proof: showing({ ...m, body: '' }, ['The file holds the original source files']) })
      if (m?.status === 200) for (const e of endpointsIn(m.body.slice(0, 1_400_000))) if (e.startsWith('/') && safeToAsk(c.origin + e, c.origin)) paths.add(c.origin + e)
    }
  }
  return { paths: [...paths], libs }
}

// ---------------------------------------------------------------- Closed pages under another spelling

/** Other ways to write the same address. A web server and the program behind it do not always agree on them. */
export function spellings(u: string): { url: string; headers?: Record<string, string>; what: string }[] {
  const x = new URL(u)
  const p = x.pathname.replace(/\/$/, '')
  const last = p.split('/').pop() ?? ''
  if (!last) return []
  const dir = p.slice(0, p.length - last.length)
  const raw = (path: string): string => `${x.origin}${path}${x.search}`
  return [
    { url: raw(`${p}/`), what: 'a slash at the end' },
    { url: raw(`${p}//`), what: 'two slashes at the end' },
    { url: raw(`/${p}`), what: 'two slashes in front' },
    { url: raw(`${dir}%${last.charCodeAt(0).toString(16)}${last.slice(1)}`), what: 'one letter written as a code' },
    { url: raw(`${dir}${last.toUpperCase()}`), what: 'capital letters' },
    { url: raw(`${p};x=1`), what: 'a semicolon after it' },
    { url: raw(`${p}%20`), what: 'a space at the end' },
    { url: raw(`${p}.json`), what: 'the ending .json' },
    { url: raw(p), headers: { 'X-Forwarded-For': '127.0.0.1', 'X-Real-IP': '127.0.0.1' }, what: 'a header that says the visitor is the server itself' },
    { url: `${x.origin}/`, headers: { 'X-Original-URL': p, 'X-Rewrite-URL': p }, what: 'the address in a header instead' }
  ]
}

async function closedDoors(w: WebOutcome, more: Map<string, Answer>, ctx: SmartContext, r: SmartResult): Promise<void> {
  const c = w.client
  const closed = [...new Map([...w.read.out, ...more].filter(([u, a]) => (a.status === 401 || a.status === 403 || (a.status >= 300 && a.status < 400 && /login|sign-?in|auth/i.test(a.headers.get('location') ?? ''))) && new URL(u).pathname.length > 1).map(([u, a]) => [shapeOf(u), { u, a }] as const)).values()].slice(0, 14)
  const home = w.read.out.get(`${c.origin}/`) ?? (await get(c, `${c.origin}/`))
  for (const { u, a } of closed) {
    if (ctx.cancelled()) return
    r.tried.closed++
    for (const s of spellings(u)) {
      const x = await get(c, s.url, 'out', s.headers)
      if (!x || x.status !== 200 || refused(x) || x.body.trim().length < 40) continue
      if (home && alike(home.body, x.body) > 0.8) continue
      // The control: the same trick on a name that does not exist. If that opens too, it says nothing.
      const made = new URL(u)
      made.pathname = made.pathname.replace(/[^/]+\/?$/, `lm${fid(u).slice(0, 6)}`)
      const twin = spellings(made.href)[spellings(u).findIndex((y) => y.what === s.what)]
      const control = await get(c, twin.url, 'out', twin.headers)
      if (control && control.status === 200 && alike(control.body, x.body) > 0.6) continue
      const again = await get(c, s.url, 'out', s.headers)
      const still = await get(c, u)
      if (!again || again.status !== 200 || refused(again) || !still || still.status === 200) continue
      r.findings.push({ id: fid('spell', shapeOf(u)), kind: 'access', severity: 'high', title: `A closed page opens under another spelling: ${pathOf(u)}`, url: cleanUrl(s.url), description: `${pathOf(u)} refuses a stranger (${a.status}). With ${s.what} it opens. The rule that closes the page looks at the address, and the program behind it reads that address differently.`, fix: '1. Check the sign-in inside the program, not only in the web server’s rules.\n2. Let the web server refuse addresses it would have to rewrite.\n3. Do not trust headers a visitor can send.', confidence: 'confirmed', proof: showing(again, [`The ordinary address: ${still.status}`, `With ${s.what}: 200, with its own content`, 'A made-up name with the same trick does not open', 'Asked twice with the same result'], 'out', s.headers) })
      ctx.line(`${pathOf(u)} opens with ${s.what}`)
      break
    }
  }
}

// ---------------------------------------------------------------- Counting through records

/** The address of the next record: the last number in it, one higher or lower. */
export function neighbour(u: string, by: number): string | null {
  const x = new URL(u)
  const q = [...x.searchParams].find(([k, v]) => /^\d{1,9}$/.test(v) && !/page|limit|per|size|year|month|day|offset|lang|sort/i.test(k))
  if (q) {
    const n = Number(q[1]) + by
    if (n < 1) return null
    x.searchParams.set(q[0], String(n))
    return x.href
  }
  const m = /^(.*\/)(\d{1,9})(\/[a-z-]*|\.json)?$/i.exec(x.pathname)
  if (!m || Number(m[2]) + by < 1) return null
  x.pathname = `${m[1]}${Number(m[2]) + by}${m[3] ?? ''}`
  return x.href
}

export const kindsOf = (b: string): string[] => [...new Set([...b.matchAll(PERSONAL)].map((m) => m[1].toLowerCase()))]
/** E-mail addresses, counted and never kept. The site's own ones do not count. */
export const people = (b: string, host: string): number => new Set((b.match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) ?? []).map((x) => x.toLowerCase()).filter((x) => !x.endsWith(host.split('.').slice(-2).join('.')) && !/example|noreply|sentry|\.(png|jpg|svg)$/.test(x))).size

async function countRecords(w: WebOutcome, more: Map<string, Answer>, ctx: SmartContext, r: SmartResult): Promise<void> {
  const c = w.client
  const host = new URL(c.origin).hostname
  const seen = new Set<string>()
  for (const [u, a] of [...w.read.out, ...more]) {
    if (ctx.cancelled() || seen.size >= 25) return
    if (a.status !== 200 || refused(a) || !neighbour(u, 1) || seen.has(shapeOf(u))) continue
    seen.add(shapeOf(u))
    r.tried.records++
    const got: Answer[] = [a]
    for (const by of [1, -1, 2]) {
      const n = neighbour(u, by)
      const x = n && safeToAsk(n, c.origin) ? await get(c, n) : null
      if (x && x.status === 200 && !refused(x) && alike(x.body, a.body) < 0.995) got.push(x)
    }
    if (got.length < 2) continue
    const fields = [...new Set(got.flatMap((x) => kindsOf(x.body)))]
    const withPeople = got.filter((x) => people(x.body, host) > 0 || kindsOf(x.body).length > 0).length
    if (withPeople < 2) continue
    const pdf = got.some((x) => /pdf/i.test(x.headers.get('content-type') ?? ''))
    r.findings.push({ id: fid('count', shapeOf(u)), kind: 'access', severity: 'high', title: `Personal records can be read one after another by counting: ${shapeOf(u).replace(/\?$/, '')}`, url: cleanUrl(u), description: `A stranger opened ${got.length} different records by changing the number in the address.${fields.length ? ` They hold these kinds of fields: ${fields.join(', ')}.` : ' They hold e-mail addresses of different people.'} We looked at the kinds and kept no values.${pdf ? ' Some are documents.' : ''} If this is meant to be public, such as a staff directory, accept it.`, fix: '1. Ask for a sign-in, and load the record through the person who signed in.\n2. Where a link must work without a sign-in, use a long random code instead of a number.', confidence: 'confirmed', proof: showing({ ...got[1], body: '' }, [`${got.length} neighbours answered 200 with different content`, fields.length ? `Fields: ${fields.join(', ')}` : 'Each holds other people’s e-mail addresses', 'No cookie was sent']) })
    ctx.line(`${shapeOf(u)}: records can be counted through`)
  }
}

// ---------------------------------------------------------------- Values a careless program reacts to

const FILEISH = /^(file|filename|path|page|template|tpl|view|include|inc|doc|document|folder|dir|lang|language|locale|theme|layout|module|load|read|src|img|image|download|content|report)$/i
const HOSTS = /127\.0\.0\.1\s+localhost|::1\s+localhost/
const WINI = /\[fonts\]|\[extensions\]|for 16-bit app support/i

/** Offers one place a few harmless values. Returns a finding when the program behind it gives itself away. */
export async function tryValue(c: WebClient, u: string, key: string, who: Who = 'out'): Promise<ReconFindingInfo | null> {
  const was = new URL(u).searchParams.get(key) ?? ''
  const ask = async (v: string): Promise<Answer | null> => {
    const x = new URL(u)
    x.searchParams.set(key, v)
    return get(c, x.href, who)
  }
  const made = (kind: string, severity: ReconSeverity, title: string, description: string, fix: string, r: Answer, shows: string[]): ReconFindingInfo => ({ id: fid(kind, shapeOf(u), key), kind, severity, title: `${title} in ${pathOf(u)} (${key})`, url: cleanUrl(u), description, fix, confidence: 'confirmed', proof: showing({ ...r, body: r.body.slice(0, 1500) }, shows, who) })

  // A template that calculates: 1337 comes back, and the sum itself does not.
  for (const [sum, name] of [['{{7*191}}', 'Twig, Jinja or Blade'], ['${7*191}', 'Freemarker, Thymeleaf or JSP'], ['<%= 7*191 %>', 'ERB or EJS'], ['#{7*191}', 'Ruby or Pug']] as const) {
    const a = await ask(`lm${sum}lm`)
    if (!a?.body.includes('lm1337lm')) continue
    const b = await ask(`lm${sum.replace('7*191', '7*193')}lm`)
    if (b?.body.includes('lm1351lm')) return made('template', 'critical', 'What stands in the address is run as a template', `“${key}” is put into a template and calculated on the server (${name}). Whoever can do that can usually run commands on the server. We only let it multiply two numbers.`, '1. Never build a template from what a visitor sends: pass the value to a fixed template.\n2. Treat the server as open until this is fixed: check its logs for this address.', b, ['We sent 7 times 193, and the page showed 1351', 'Two different sums gave two right answers'])
  }

  // A file reader that leaves its folder: the hosts file is on every computer and holds nothing secret.
  if (FILEISH.test(key)) {
    for (const [v, sign] of [['../../../../../../../../etc/hosts', HOSTS], ['....//....//....//....//....//....//etc/hosts', HOSTS], ['/etc/hosts', HOSTS], ['../../../../../../../../etc/hosts\0.png'.replace('\0', '%00'), HOSTS], ['..\\..\\..\\..\\..\\..\\windows\\win.ini', WINI]] as [string, RegExp][]) {
      const a = await ask(v)
      if (!a || !sign.test(a.body)) continue
      const b = await ask(v)
      const none = await ask(v.replace(/hosts|win\.ini/, 'laramac-none'))
      if (b && sign.test(b.body) && !(none && sign.test(none.body))) return made('traversal', 'critical', 'Any file on the server can be read', `“${key}” names a file, and the name may lead out of its folder. We asked for the hosts file, which holds nothing secret. Settings, keys and source code can be read the same way.`, '1. Choose from a fixed list of names instead of using the value as a path.\n2. Otherwise take only the last part of the name, and check that the result is still inside the folder.\n3. Change the passwords in the settings files: they could have been read.', { ...b, body: '' }, ['The server’s own hosts file came back', 'A file that does not exist does not', 'Asked twice with the same result'])
    }
  }

  // A database query that agrees with us: true gives the same page, false another one, both twice.
  const base = await ask(was)
  if (!base || base.status !== 200 || !/html|json|text/i.test(base.headers.get('content-type') ?? 'html')) return null
  const stable = await ask(was)
  if (!stable || alike(base.body, stable.body) < 0.97) return null
  const pairs: [string, string][] = /^\d+$/.test(was) ? [[`${was} AND 5193=5193`, `${was} AND 5193=5194`], [`${was}' AND '5193'='5193`, `${was}' AND '5193'='5194`]] : was ? [[`${was}' AND '5193'='5193`, `${was}' AND '5193'='5194`], [`${was}%' AND '5193' LIKE '5193`, `${was}%' AND '5193' LIKE '5194`]] : []
  // The value itself may be repeated on the page, and it differs between the two.
  const strip = (a: Answer, v: string): string => a.body.split(v).join(' ').split(v.replace(/'/g, '&#039;')).join(' ').split(v.replace(/'/g, '&#39;')).join(' ').split(encodeURIComponent(v)).join(' ')
  for (const [yes, no] of pairs) {
    const y = await ask(yes)
    if (!y || y.status !== 200 || alike(strip(y, yes), strip(base, was)) < 0.95) continue
    const n = await ask(no)
    if (!n || alike(strip(n, no), strip(base, was)) > 0.8) continue
    // A program that does not understand the value at all treats nonsense like "false". Then it proves nothing.
    const odd = await ask(yes.replace('5193=5193', '5193 zz 5193').replace(/'5193'(=| LIKE )'5193/, "'5193' zz '5193"))
    if (odd && alike(strip(odd, ''), strip(base, was)) > 0.95) continue
    const y2 = await ask(yes)
    const n2 = await ask(no)
    if (y2 && n2 && alike(strip(y2, yes), strip(base, was)) >= 0.95 && alike(strip(n2, no), strip(base, was)) <= 0.8) return made('sql', 'high', 'The address reaches the database unchecked', `The database answered a question we put into “${key}”: with something true the page stays the same, with something false its content disappears. Somebody could read the whole database that way, one question at a time. We asked only whether 5193 equals itself.`, '1. Use a prepared statement for this query.\n2. Search the project for other queries built by joining text.', y2, ['5193 = 5193: the ordinary page', '5193 = 5194: another page', 'Both repeated with the same result'])
  }
  return null
}

// ---------------------------------------------------------------- Folders that list files, and answers other sites may read

async function foldersAndSharing(w: WebOutcome, more: Map<string, Answer>, ctx: SmartContext, r: SmartResult): Promise<void> {
  const c = w.client
  const seen = new Set<string>()
  for (const a of [...w.read.out.values(), ...more.values()]) if (a.status < 400) for (const m of a.body.matchAll(/(?:src|href)=["']([^"'?#]+\/)[^"'/?#]+\.\w{2,5}["'?#]/gi)) {
    try {
      const u = new URL(m[1], a.url)
      if (u.origin === c.origin && u.pathname !== '/') seen.add(u.href)
    } catch {
      // Not an address.
    }
  }
  for (const u of ['/uploads/', '/backup/', '/files/', '/storage/', '/logs/']) seen.add(c.origin + u)
  for (const u of [...seen].slice(0, 16)) {
    if (ctx.cancelled()) return
    if (!safeToAsk(u, c.origin)) continue
    const a = await get(c, u)
    const list = a?.status === 200 ? dirListing(a.body) : null
    if (!a || !list) continue
    const risky = /backup|log|storage|tmp|old|dev|upload/i.test(new URL(u).pathname)
    r.findings.push({ id: fid('list', u), kind: 'listing', severity: risky ? 'high' : 'medium', title: `The folder ${new URL(u).pathname} lists its files`, url: cleanUrl(u), description: 'The web server shows every file in this folder to anyone who asks.', fix: 'Turn off directory listing (Nginx: autoindex off; Apache: Options -Indexes) and check what is in the folder.', confidence: 'confirmed', proof: showing({ ...a, body: '' }, list.shows) })
    ctx.line(`${new URL(u).pathname} lists its files`)
  }
  // Data addresses are where this matters most, and they often have their own rules.
  const data = [...w.read.a, ...w.read.out, ...more].filter(([, a]) => a.status === 200 && /json/i.test(a.headers.get('content-type') ?? ''))
  for (const [u] of [...new Map(data).entries()].slice(0, 6)) {
    if (ctx.cancelled()) return
    const who: Who = w.read.a.has(u) ? 'a' : 'out'
    const x = await get(c, u, who, { Origin: TEST_ORIGIN })
    const found = x?.status === 200 ? corsReflection(TEST_ORIGIN, x.headers) : null
    if (!x || !found || found.severity === 'low') continue
    r.findings.push({ id: fid('corsdata', shapeOf(u)), kind: 'cors', severity: found.severity, title: `Other websites may read ${pathOf(u)} as the visitor`, url: cleanUrl(u), description: 'This data address repeats whatever website asks and allows the visitor’s cookies, so a page somewhere else can read it for them.', fix: 'Allow only your own addresses, by name.', confidence: 'confirmed', proof: showing({ ...x, body: '' }, found.shows, who, { Origin: TEST_ORIGIN }) })
    break
  }
}

// ---------------------------------------------------------------- All of it

export async function smartTests(w: WebOutcome, ctx: SmartContext, look: (l: { name: string; version: string }[]) => Promise<{ name: string; version: string; ids: string[]; severity: ReconSeverity; fixedIn: string | null; summary: string }[]> = async () => []): Promise<SmartResult> {
  const r: SmartResult = { findings: [], opened: [], notes: [], tried: { scripts: 0, hidden: 0, closed: 0, records: 0, values: 0 } }
  const c = w.client
  const most = ctx.most ?? 60
  const { paths, libs } = await readScripts(w, ctx, r)

  // Addresses only the scripts know. A stranger asks for them.
  const none = await get(c, `${c.origin}/laramac-check-${fid(c.origin)}`)
  const home = w.read.out.get(`${c.origin}/`)
  const more = new Map<string, Answer>()
  for (const u of paths.filter((x) => !w.read.out.has(x)).slice(0, most)) {
    if (ctx.cancelled()) break
    const a = await get(c, u)
    if (!a) continue
    more.set(u, a)
    r.tried.hidden++
    if (a.status !== 200 || refused(a) || a.body.trim().length < 3 || (none?.status === 200 && alike(a.body, none.body) > 0.85) || (home && alike(a.body, home.body) > 0.9)) continue
    r.opened.push(u)
    const fields = kindsOf(a.body)
    ctx.line(`From the scripts: ${pathOf(u)} answers a stranger${fields.length ? ` with ${fields.join(', ')}` : ''}`)
    if (!fields.length || r.findings.some((f) => f.id === fid('jsapi', shapeOf(u)))) continue
    const again = await get(c, u)
    if (again?.status !== 200) continue
    r.findings.push({ id: fid('jsapi', shapeOf(u)), kind: 'access', severity: /password|national|ghana|passport|salary|account|iban|birth|dob/.test(fields.join()) || (a.body.match(PERSONAL) ?? []).length > 10 ? 'high' : 'medium', title: `${pathOf(u)} gives personal details to a stranger`, url: cleanUrl(u), description: `No page links to this address. The site’s own script names it, and it answers without a sign-in with these kinds of fields: ${fields.join(', ')}. We kept no values.`, fix: '1. Check the sign-in on the server for every data address, not only on the page that uses it.\n2. Send only the fields the page shows.', confidence: 'confirmed', proof: showing({ ...again, body: '' }, [`Fields: ${fields.join(', ')}`, 'No cookie was sent. Asked twice with the same result.']) })
  }

  // One GraphQL address with its whole map open.
  for (const p of ['/graphql', '/api/graphql', '/v1/graphql']) {
    const a = await get(c, `${c.origin}${p}?query=${encodeURIComponent('{__schema{queryType{name} types{name}}}')}`)
    if (a?.status !== 200 || !/"__schema"\s*:\s*\{/.test(a.body)) continue
    const n = (a.body.match(/"name"/g) ?? []).length
    r.findings.push({ id: fid('gql', c.origin), kind: 'found', severity: 'low', title: `The GraphQL API shows its whole map (${p})`, url: `${c.origin}${p}`, description: `It lists ${n} types to anybody who asks. That is handy while building, and a guide for strangers afterwards.`, fix: 'Turn introspection off in production, and check the rights in every resolver.', confidence: 'confirmed', proof: showing({ ...a, body: a.body.slice(0, 600) }, [`${n} types are listed`]) })
    break
  }

  await closedDoors(w, more, ctx, r)
  await countRecords(w, more, ctx, r)
  await foldersAndSharing(w, more, ctx, r)

  const places = new Map<string, { u: string; key: string; who: Who }>()
  for (const [who, list] of [['out', [...w.read.out, ...more]], ['a', [...w.read.a]]] as [Who, [string, Answer][]][])
    for (const [u, a] of list) if (a.status < 400) for (const k of new URL(u).searchParams.keys()) if (!/csrf|_token|utm_/i.test(k)) {
      const id = `${new URL(u).pathname.replace(/\d+/g, '#')}|${k}`
      if (!places.has(id)) places.set(id, { u, key: k, who })
    }
  for (const p of [...places.values()].slice(0, Math.round(most / 2))) {
    if (ctx.cancelled()) break
    r.tried.values++
    const f = await tryValue(c, p.u, p.key, p.who)
    if (f) {
      r.findings.push(f)
      ctx.line(f.title)
    }
  }

  if (libs.length)
    for (const l of await look(libs).catch(() => [])) {
      const at = libs.find((x) => x.name === l.name && x.version === l.version)
      r.findings.push({ id: fid('lib', c.origin, l.name), kind: 'known', severity: l.severity === 'critical' ? 'high' : l.severity, title: `${l.name} ${l.version} has ${l.ids.length} published ${l.ids.length === 1 ? 'problem' : 'problems'}`, url: at ? cleanUrl(at.url) : c.origin, description: `${l.summary} Whether this site uses the affected part was not checked.`, fix: l.fixedIn ? `Update ${l.name} to ${l.fixedIn} or newer.` : 'No fixed version is published. Look for a replacement.', confidence: 'possible' })
    }
  return r
}
