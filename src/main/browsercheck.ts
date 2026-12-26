/**
 * The web scan in a real browser. A request shows what a server sends; only a browser shows what the
 * page's own scripts then do with it. Laramac opens pages in a hidden window of its own, follows the
 * links that scripts draw, and puts a harmless marker in the address. If the marker runs, that is proof:
 * all it does is set one variable in that window.
 *
 * The window can only read: every request that is not a GET is stopped, so is anything whose name says
 * it changes something, and nothing but scripts, styles, fonts and pictures is fetched from elsewhere.
 */
import { createHash } from 'crypto'
import type { ReconFindingInfo } from '../shared/types'
import { cleanUrl, pathOf, safeToAsk, type WebOutcome, type Who } from './webcheck'

export interface Seen {
  /** The marker ran. */
  ran: boolean
  /** Links on the page after its scripts had finished. */
  links: string[]
  /** Addresses on this site that the page asked for by itself. */
  asked: string[]
  /** How many characters of text the page showed once its scripts had finished. */
  text: number
}
/** Opens one address and says what happened. `mark` is the variable to look for. */
export type Visit = (url: string, who: Who, mark: string) => Promise<Seen | null>

const ASSET = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|map|woff2?|ttf|eot|mp[34]|webm)$/i
const FROM_ELSEWHERE = new Set(['script', 'stylesheet', 'font', 'image'])

/** What the hidden window may fetch. */
export function mayLoad(d: { url: string; method: string; resourceType: string }, origin: string): boolean {
  if (/^(data|blob|about):/i.test(d.url)) return true
  if (d.method !== 'GET' && d.method !== 'HEAD') return false
  let u: URL
  try {
    u = new URL(d.url)
  } catch {
    return false
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
  if (u.origin !== origin) return FROM_ELSEWHERE.has(d.resourceType) && !/__lm/.test(d.url)
  return ASSET.test(u.pathname) || safeToAsk(u.href, origin)
}

const GOES_TO = /^(next|url|to|goto|redirect(_?(to|url|uri))?|return(_?(to|url|uri))?|continue|dest(ination)?|back|callback|r|u)$/i
const fid = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)

export interface Payload {
  url: string
  /** Where the marker went, in words. */
  where: string
  key: string
}
/** The addresses to try for one page. The marker only ever sets one variable. */
export function payloads(page: string, mark: string): Payload[] {
  const tag = `"'><img src=x onerror="window.${mark}=1">`
  const out: Payload[] = []
  for (const key of [...new Set(new URL(page).searchParams.keys())].slice(0, 4)) {
    if (/csrf|_token/i.test(key)) continue
    const x = new URL(page)
    x.searchParams.set(key, tag)
    out.push({ url: x.href, where: `the “${key}” value in the address`, key })
    if (GOES_TO.test(key)) {
      const y = new URL(page)
      y.searchParams.set(key, `javascript:window.${mark}=1`)
      out.push({ url: y.href, where: `the “${key}” value, as a script address`, key })
    }
  }
  const h = new URL(page)
  h.hash = tag
  out.push({ url: h.href, where: 'the part of the address after #', key: '#' })
  return out
}

export interface BrowserOutcome {
  findings: ReconFindingInfo[]
  /** New addresses on this site that only a browser could find. */
  opened: string[]
  pages: number
  tried: number
}

export async function browserTests(w: WebOutcome, visit: Visit, o: { most?: number; line?: (t: string) => void; cancelled?: () => boolean; known?: ReconFindingInfo[] } = {}): Promise<BrowserOutcome> {
  const origin = w.client.origin
  const findings: ReconFindingInfo[] = []
  const found = new Set<string>()
  const queue: { url: string; who: Who }[] = []
  const shapes = new Set<string>()
  const shape = (u: string): string => {
    const x = new URL(u)
    return `${x.pathname.replace(/\d+/g, '#')}?${[...x.searchParams.keys()].sort().join('&')}`
  }
  const add = (url: string, who: Who): void => {
    if (!safeToAsk(url, origin) || ASSET.test(new URL(url).pathname) || shapes.has(shape(url))) return
    shapes.add(shape(url))
    queue.push({ url, who })
  }
  for (const who of ['out', 'a'] as const)
    for (const [u, r] of w.read[who]) if (r.status === 200 && /html/i.test(r.headers.get('content-type') ?? '')) add(u, who)
  // Pages with something in the address come first: they are the ones a link can attack.
  queue.sort((a, b) => Number(!!new URL(b.url).search) - Number(!!new URL(a.url).search))
  const most = o.most ?? 40
  let pages = 0
  let tried = 0
  for (let i = 0; i < queue.length && pages < most && !o.cancelled?.(); i++) {
    const { url, who } = queue[i]
    const plain = await visit(url, who, '__lmnone')
    if (!plain) continue
    pages++
    o.line?.(`in the browser: ${pathOf(url)}`)
    for (const link of [...plain.links, ...plain.asked]) {
      let x: URL
      try {
        x = new URL(link, url)
      } catch {
        continue
      }
      x.hash = ''
      if (!safeToAsk(x.href, origin)) continue
      if (!w.read.out.has(x.href) && !w.read.a.has(x.href)) found.add(x.href)
      add(x.href, who)
    }
    const mark = `__lm${createHash('sha1').update(url).digest('hex').slice(0, 8)}`
    for (const p of payloads(url, mark)) {
      if (o.cancelled?.()) break
      tried++
      if (!(await visit(p.url, who, mark))?.ran) continue
      // Once more, from nothing, before it is called proven.
      if (!(await visit(p.url, who, mark))?.ran) continue
      const same = [...(o.known ?? []), ...findings].find((f) => f.kind === 'xss' && f.url && pathOf(f.url) === pathOf(url) && f.title.includes(`(${p.key})`))
      if (same) {
        if (same.proof && !same.proof.shows.some((s) => /real browser/.test(s))) same.proof.shows.push('It also ran in a real browser')
        continue
      }
      findings.push({
        id: fid('domxss', shape(url), p.key),
        kind: 'xss',
        severity: 'high',
        title: `A link can run script in ${pathOf(url)} (${p.key})`,
        url: cleanUrl(p.url),
        description: `A marker put in ${p.where} ran as script in a real browser. Anybody who sends such a link can act as the person who opens it. The marker only set one variable.`,
        fix: '1. Never put a value from the address into innerHTML, document.write or location without checking it.\n2. Use textContent, or your framework’s ordinary escaping.\n3. Allow only your own paths where a value says where to go next.\n4. Add a Content-Security-Policy without unsafe-inline.',
        confidence: 'confirmed',
        proof: { request: `GET ${cleanUrl(p.url)}${who === 'out' ? '' : ' (as person A)'}`, reproduce: p.url, browser: true, status: 200, bytes: 0, sha256: createHash('sha256').update(p.url).digest('hex'), at: new Date().toISOString(), shows: [`The marker in ${p.where} ran as script`, 'It ran twice, in a fresh window each time'] }
      })
      break
    }
  }
  return { findings, opened: [...found].slice(0, 150), pages, tried }
}
