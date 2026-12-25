/**
 * Finds the copies of a site that its owner forgot: staging, test and old versions, and the storage behind
 * it. Names are made from the names this domain already uses, not only from a fixed list. A copy is
 * recognised by what it shows, and then the two are compared: what is closed on the real site and open on
 * its copy, and which addresses of one also exist on the other.
 */
import { createHash } from 'crypto'
import { promises as dns } from 'dns'
import type { ReconFindingInfo } from '../shared/types'
import type { DeepHost } from './deepsites'
import { inScope, techOf, titleOf } from './seckit/recon'
import { alike, refused, showing, WebClient, type Answer } from './webcheck'

const fid = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)
export const STAGES = ['dev', 'development', 'stage', 'staging', 'stg', 'test', 'testing', 'tst', 'qa', 'uat', 'sit', 'demo', 'beta', 'alpha', 'preview', 'preprod', 'pre', 'sandbox', 'old', 'new', 'legacy', 'backup', 'v1', 'v2', 'next', 'int', 'local', 'temp']
const COMMON = ['www', 'api', 'app', 'apps', 'admin', 'portal', 'mail', 'webmail', 'vpn', 'remote', 'intranet', 'extranet', 'crm', 'erp', 'hr', 'helpdesk', 'support', 'docs', 'files', 'cdn', 'static', 'assets', 'img', 'media', 'shop', 'store', 'pay', 'payments', 'billing', 'account', 'accounts', 'auth', 'sso', 'login', 'id', 'dashboard', 'panel', 'cms', 'blog', 'news', 'm', 'mobile', 'ws', 'gateway', 'gw', 'git', 'gitlab', 'jenkins', 'ci', 'jira', 'confluence', 'wiki', 'grafana', 'kibana', 'monitor', 'status', 'db', 'phpmyadmin', 'backend', 'internal', 'partner', 'partners', 'customer', 'client', 'reports', 'data', 'analytics', 'search', 'upload', 'uploads', 'video', 'stream', 'live', 'chat', 'learn', 'training', 'careers', 'events', 'booking', 'forms', 'survey', 'ftp', 'sftp', 'owa', 'autodiscover', 'exchange', 'ns1', 'ns2', 'smtp']
const isStage = (host: string, domain: string): string | undefined => host.slice(0, -domain.length - 1).split(/[.-]/).find((p) => STAGES.includes(p.replace(/\d+$/, '')))

/** Names worth asking DNS for, made from the ones that exist: api leads to api-dev, dev.api, staging-api, api2. */
export function likelyNames(known: string[], domain: string, most = 900): string[] {
  const have = new Set(known)
  const subs = [...new Set(known.filter((h) => h !== domain).map((h) => h.slice(0, -domain.length - 1)))].slice(0, 40)
  const out = new Set<string>()
  const add = (s: string): void => {
    const h = `${s}.${domain}`
    if (/^[a-z0-9]([a-z0-9.-]{0,100}[a-z0-9])?$/.test(s) && !have.has(h)) out.add(h)
  }
  // The words this domain itself uses come first: they are the best guess there is.
  const words = [...new Set(subs.flatMap((s) => s.split(/[.-]/)).filter((w) => w.length > 1 && !/^\d+$/.test(w)))]
  const own = STAGES.filter((s) => words.includes(s))
  const plain = subs.filter((s) => !isStage(`${s}.${domain}`, domain) && !s.startsWith('*'))
  for (const s of plain) for (const e of [...own, ...STAGES.slice(0, 14)]) for (const n of [`${s}-${e}`, `${e}-${s}`, `${s}.${e}`, `${e}.${s}`, `${s}${e}`]) add(n)
  for (const s of subs) {
    const m = /^(.*?)(\d{1,2})$/.exec(s)
    if (m) for (const d of [-1, 1, 2]) Number(m[2]) + d > 0 && add(`${m[1]}${String(Number(m[2]) + d).padStart(m[2].length, '0')}`)
    else add(`${s}2`)
  }
  for (const e of STAGES) add(e)
  for (const c of COMMON) add(c)
  for (const c of COMMON.slice(0, 14)) for (const e of own.length ? own : STAGES.slice(0, 6)) add(`${c}-${e}`), add(`${e}-${c}`)
  return [...out].slice(0, most)
}

export interface Resolver {
  resolve4: (h: string) => Promise<string[]>
}
/** Asks DNS for many names. A domain that says yes to every name is recognised, and its yes does not count. */
export async function whichExist(names: string[], domain: string, d: Resolver = dns, cancelled: () => boolean = () => false): Promise<{ host: string; ips: string[] }[]> {
  const any = new Set<string>()
  for (let i = 0; i < 2; i++) (await d.resolve4(`lm${Math.random().toString(36).slice(2, 10)}.${domain}`).catch(() => [])).forEach((ip) => any.add(ip))
  const out: { host: string; ips: string[] }[] = []
  const queue = [...names]
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      for (let h = queue.shift(); h && !cancelled(); h = queue.shift()) {
        const ips = await d.resolve4(h).catch(() => [])
        if (ips.length && !ips.every((ip) => any.has(ip))) out.push({ host: h, ips })
      }
    })
  )
  return out
}

/** Other names of this domain that a page, its rules or its scripts mention. */
export function mentioned(text: string, domain: string): string[] {
  const re = new RegExp(`\\b((?:[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?\\.)+${domain.replace(/\./g, '\\.')})\\b`, 'gi')
  return [...new Set([...text.matchAll(re)].map((m) => m[1].toLowerCase()))].filter((h) => inScope(h, domain)).slice(0, 60)
}

const STORE = [
  { re: /\bhttps?:\/\/([a-z0-9][a-z0-9.-]{2,62})\.s3[.-](?:[a-z0-9-]+\.)?amazonaws\.com/gi, url: (m: string[]) => new URL(m[0]).origin + '/?list-type=2&max-keys=5', name: 'Amazon S3' },
  { re: /\bhttps?:\/\/s3[.-](?:[a-z0-9-]+\.)?amazonaws\.com\/([a-z0-9][a-z0-9.-]{2,62})/gi, url: (m: string[]) => `${new URL(m[0]).origin}/${m[1]}?list-type=2&max-keys=5`, name: 'Amazon S3' },
  { re: /\bhttps?:\/\/([a-z0-9]{3,24})\.blob\.core\.windows\.net\/([a-z0-9$][a-z0-9-]{1,62})/gi, url: (m: string[]) => `https://${m[1]}.blob.core.windows.net/${m[2]}?restype=container&comp=list&maxresults=5`, name: 'Azure Storage' },
  { re: /\bhttps?:\/\/storage\.googleapis\.com\/([a-z0-9][a-z0-9._-]{2,62})/gi, url: (m: string[]) => `https://storage.googleapis.com/${m[1]}?max-keys=5`, name: 'Google Cloud Storage' },
  { re: /\bhttps?:\/\/([a-z0-9][a-z0-9-]{2,62})\.(?:[a-z0-9]+\.)?digitaloceanspaces\.com/gi, url: (m: string[]) => new URL(m[0]).origin + '/?max-keys=5', name: 'DigitalOcean Spaces' },
  { re: /\bhttps?:\/\/([a-z0-9-]{4,60})(?:-default-rtdb)?\.(?:firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)/gi, url: (m: string[]) => `${new URL(m[0]).origin}/.json?shallow=true`, name: 'Firebase database' }
]
/** Storage the site itself uses. Only what its own pages and scripts name: no guessing at other people's. */
export function storesIn(text: string): { url: string; name: string; label: string }[] {
  const out = new Map<string, { url: string; name: string; label: string }>()
  for (const s of STORE) for (const m of text.matchAll(s.re)) {
    try {
      const url = s.url(m as unknown as string[])
      out.set(url, { url, name: s.name, label: m[1] })
    } catch {
      // Not an address after all.
    }
  }
  return [...out.values()].slice(0, 20)
}

/** Asks each store for its list once. An open list is the finding; no file in it is opened. */
export async function openStores(stores: ReturnType<typeof storesIn>, get: typeof fetch = fetch): Promise<ReconFindingInfo[]> {
  const out: ReconFindingInfo[] = []
  for (const s of stores) {
    const r = await get(s.url, { redirect: 'manual', signal: AbortSignal.timeout(12_000) }).catch(() => null)
    if (!r || r.status !== 200) continue
    const body = (await r.text().catch(() => '')).slice(0, 60_000)
    const list = /<ListBucketResult|<EnumerationResults/.test(body)
    const data = s.name.startsWith('Firebase') && /^\s*\{"/.test(body)
    if (!list && !data) continue
    const n = (body.match(/<Key>|<Blob>|":\s*true/g) ?? []).length
    out.push({ id: fid('store', s.url), kind: 'cloud', severity: data ? 'critical' : 'high', title: data ? `The ${s.name} ${s.label} can be read by anyone` : `The ${s.name} ${s.label} shows its list of files to anyone`, url: s.url, description: data ? 'The site’s database answered without a sign-in. We asked only for the names of its first level.' : `The site uses this storage, and it lists what is in it. ${n ? 'It is not empty. ' : ''}We read the start of the list and opened no file.`, fix: data ? 'Set rules that ask for a sign-in, and treat what is in it as seen.' : '1. Turn off public listing.\n2. Check which files may be public at all, and move the others to a private place.', confidence: 'confirmed' })
  }
  return out
}

export interface Twin {
  copy: string
  of: string
  stage?: string
  /** 0 to 1 */
  same: number
}

const shell = (b: string): string => b.replace(/https?:\/\/[^\s"'<>]+/g, ' ').replace(/[0-9a-f]{8,}/gi, ' ')
/** Which sites are copies of each other, by what their first page shows and how it is built. */
export function findTwins(pages: { host: string; body: string; title?: string }[], domain: string): Twin[] {
  const out: Twin[] = []
  const live = pages.filter((p) => p.body.length > 200)
  const names = (b: string): Set<string> => new Set([...b.matchAll(/(?:class|id|name)\s*=\s*["']([^"']+)["']/gi)].flatMap((m) => m[1].split(/\s+/)).slice(0, 400))
  for (const c of live) {
    const stage = isStage(c.host, domain)
    if (!stage) continue
    // The likeliest original: the same name without the stage word, else the one that looks most alike.
    const bare = c.host.split('.').map((l) => l.split('-').filter((p) => !STAGES.includes(p.replace(/\d+$/, ''))).join('-')).filter(Boolean).join('.')
    let best: Twin | null = null
    for (const o of live) {
      if (o.host === c.host || isStage(o.host, domain)) continue
      const words = alike(shell(c.body), shell(o.body))
      const a = names(c.body)
      const b = names(o.body)
      const both = [...a].filter((x) => b.has(x)).length
      const built = a.size + b.size ? both / (a.size + b.size - both || 1) : 0
      const same = Math.max(words, built) * 0.8 + (o.host === bare || o.host === `www.${bare}` ? 0.2 : 0)
      if (same > 0.45 && (!best || same > best.same)) best = { copy: c.host, of: o.host, stage, same: Math.round(same * 100) / 100 }
    }
    if (best) out.push(best)
  }
  return out
}

/** Looks at each name once: does a site answer, and what is it? */
export async function meet(list: { host: string; ips: string[] }[], ctx: { cancelled: () => boolean; pause?: number }): Promise<{ hosts: DeepHost[]; pages: { host: string; body: string; title?: string; rules: string }[] }> {
  const hosts: DeepHost[] = []
  const pages: { host: string; body: string; title?: string; rules: string }[] = []
  const queue = [...list]
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let h = queue.shift(); h && !ctx.cancelled(); h = queue.shift())
        for (const scheme of ['https', 'http']) {
          let a: Answer
          try {
            const c = new WebClient({ url: `${scheme}://${h.host}/` }, {}, { cap: 4, pause: ctx.pause ?? 100, cancelled: ctx.cancelled })
            a = await c.get(`${scheme}://${h.host}/`)
            const to = a.headers.get('location')
            if (a.status >= 300 && a.status < 400 && to && new URL(to, a.url).origin === c.origin) a = await c.get(new URL(to, a.url).href)
          } catch {
            continue
          }
          hosts.push({ host: h.host, ips: h.ips, url: `${scheme}://${h.host}/`, status: a.status, title: titleOf(a.body), tech: techOf(a.headers, a.body), known: [] })
          pages.push({ host: h.host, body: a.body, title: titleOf(a.body), rules: ['content-security-policy', 'access-control-allow-origin', 'link', 'location', 'content-security-policy-report-only'].map((k) => a.headers.get(k) ?? '').join(' ') })
          break
        }
    })
  )
  return { hosts, pages }
}

/** Compares a copy with the real site, address by address, and gives each the other's addresses to test. */
export async function compareTwins(twins: Twin[], hosts: DeepHost[], ctx: { cancelled: () => boolean; line: (t: string) => void; pause?: number }): Promise<ReconFindingInfo[]> {
  const out: ReconFindingInfo[] = []
  for (const t of twins) {
    if (ctx.cancelled()) break
    const copy = hosts.find((h) => h.host === t.copy)
    const real = hosts.find((h) => h.host === t.of)
    if (!copy || !real) continue
    const pathsOf = (h: DeepHost): string[] => h.known.flatMap((k) => {
      try {
        const u = new URL(k, h.url)
        return [u.pathname + u.search]
      } catch {
        return []
      }
    })
    const [a, b] = [pathsOf(copy), pathsOf(real)]
    copy.known = [...new Set([...copy.known, ...b.map((p) => new URL(p, copy.url).href)])].slice(0, 400)
    real.known = [...new Set([...real.known, ...a.map((p) => new URL(p, real.url).href)])].slice(0, 400)
    const c = new WebClient({ url: copy.url }, {}, { cap: 120, pause: ctx.pause ?? 200, cancelled: ctx.cancelled })
    const r = new WebClient({ url: real.url }, {}, { cap: 120, pause: ctx.pause ?? 200, cancelled: ctx.cancelled })
    const open: string[] = []
    let proof: ReconFindingInfo['proof']
    try {
      const first = await c.get(copy.url)
      if (refused(first)) {
        ctx.line(`${t.copy} is a copy of ${t.of}, and asks for a sign-in`)
        continue
      }
      proof = showing({ ...first, body: first.body.slice(0, 1200) }, [`${Math.round(t.same * 100)}% like ${t.of}`, 'It opened without a sign-in'])
      const none = await c.get(new URL(`/lm${fid(t.copy)}`, copy.url).href)
      for (const p of [...new Set([...b, ...a])].filter((x) => x.length > 1 && !/\.(png|jpe?g|gif|svg|css|js|ico|woff2?)(\?|$)/i.test(x)).slice(0, 45)) {
        const x = await r.get(new URL(p, real.url).href).catch(() => null)
        if (!x || !refused(x)) continue
        const y = await c.get(new URL(p, copy.url).href).catch(() => null)
        if (y && !refused(y) && y.status === 200 && alike(y.body, none.body) < 0.85 && alike(y.body, first.body) < 0.9) open.push(p.split('?')[0])
      }
    } catch {
      // What was seen so far still counts.
    }
    const tell = new Set(open)
    out.push({ id: fid('twin', t.copy), kind: 'staging', severity: tell.size ? 'high' : 'medium', title: `${t.copy} is an open ${t.stage === 'old' || t.stage === 'legacy' || t.stage === 'backup' ? 'old copy' : 'test copy'} of ${t.of}`, url: copy.url, description: `It shows the same site to anybody.${tell.size ? ` ${tell.size} ${tell.size === 1 ? 'address that is' : 'addresses that are'} closed on ${t.of} open here: ${[...tell].slice(0, 6).join(', ')}.` : ''} Copies like this are often behind with updates, show errors in full, and hold real customer data.`, fix: '1. Put it behind a VPN or a password in the web server.\n2. If nobody uses it any more, take it down and remove its DNS name.\n3. Never fill a test copy with real people’s data.', confidence: 'confirmed', proof })
    ctx.line(`${t.copy} is an open copy of ${t.of}`)
  }
  return out
}
