/**
 * A site that publishes a description of its API (OpenAPI or Swagger) is saying which addresses exist.
 * Laramac reads it, asks each address that only reads, as a stranger, and keeps what the answer shows.
 */
import { createHash } from 'crypto'
import type { ReconFindingInfo } from '../shared/types'
import { describesApi, judge } from './webhunt'
import { cleanUrl, pathOf, safeToAsk, showing, type Answer, type WebOutcome } from './webcheck'

const WHERE = ['/openapi.json', '/swagger.json', '/static/openapi.json', '/api/openapi.json', '/static/swagger.json', '/v3/api-docs', '/v2/api-docs', '/api-docs/swagger.json']

export interface ApiRoute {
  url: string
  path: string
  /** The description says a sign-in is needed. */
  locked: boolean
}

type Param = { name?: string; in?: string; required?: boolean; example?: unknown; default?: unknown; schema?: { example?: unknown; default?: unknown; enum?: unknown[] } }
type Operation = { security?: unknown[]; parameters?: Param[] }

/** The addresses in a description that only read, with harmless values filled in. Same site only. */
export function apiRoutes(body: string, origin: string): ApiRoute[] {
  let d: { paths?: Record<string, { get?: Operation; parameters?: Param[] }>; security?: unknown[]; basePath?: string; servers?: { url?: string }[] }
  try {
    d = JSON.parse(body)
  } catch {
    return []
  }
  let base = typeof d.basePath === 'string' ? d.basePath : ''
  try {
    const server = d.servers?.[0]?.url
    if (server) base = new URL(server, origin).pathname
  } catch {
    // A server address that cannot be read is left out.
  }
  const out: ApiRoute[] = []
  for (const [path, item] of Object.entries(d.paths ?? {}).slice(0, 300)) {
    const get = item?.get
    if (!get || !path.startsWith('/')) continue
    const params = [...(Array.isArray(item.parameters) ? item.parameters : []), ...(Array.isArray(get.parameters) ? get.parameters : [])]
    const value = (name: string): string => {
      const p = params.find((x) => x.name === name)
      const v = p?.example ?? p?.schema?.example ?? p?.default ?? p?.schema?.default ?? p?.schema?.enum?.[0]
      return (typeof v === 'string' || typeof v === 'number') && /^[\w.@-]{1,60}$/.test(String(v)) ? String(v) : '1'
    }
    const filled = path.replace(/\{([^}]+)\}/g, (_m, n: string) => encodeURIComponent(value(n)))
    let url: URL
    try {
      url = new URL(`${base.replace(/\/$/, '')}${filled}`, origin)
    } catch {
      continue
    }
    for (const p of params) if (p.in === 'query' && p.required && p.name) url.searchParams.set(p.name, value(p.name))
    const security = get.security ?? d.security
    if (safeToAsk(url.href, origin)) out.push({ url: url.href, path, locked: Array.isArray(security) && security.length > 0 && !security.some((s) => Object.keys(s as object).length === 0) })
  }
  return out
}

const SAYS_NO = /"success"\s*:\s*false|"(error|message|detail|msg)"\s*:\s*"[^"]{0,120}(auth|token|log ?in|sign ?in|denied|forbidden|permission|not found|invalid|missing|required)/i

export async function readApi(w: WebOutcome, o: { line?: (t: string) => void; cancelled?: () => boolean } = {}): Promise<{ findings: ReconFindingInfo[]; described: number; tried: number; opened: { url: string; answer: Answer }[] }> {
  const c = w.client
  const origin = c.origin
  const docs = new Set<string>([...w.read.out].filter(([, r]) => r.status === 200 && describesApi(r.body)).map(([u]) => u))
  const findings: ReconFindingInfo[] = []
  const opened: { url: string; answer: Answer }[] = []
  let routes: ApiRoute[] = []
  for (const at of [...docs, ...WHERE.map((p) => `${origin}${p}`)]) {
    if (o.cancelled?.()) break
    const have = w.read.out.get(at)
    // A large description is read whole, or it cannot be read at all.
    const r = await c.get(at, 'out', {}, 2_000_000).catch(() => have ?? null)
    if (!r || r.status !== 200 || !describesApi(r.body)) continue
    routes = apiRoutes(r.body, origin)
    if (routes.length) break
  }
  const nf = await c.get(`${origin}/laramac-check-${Date.now().toString(36)}y`, 'out')
  let tried = 0
  for (const route of routes.slice(0, 80)) {
    if (o.cancelled?.()) break
    tried++
    o.line?.(`from the API description: ${route.path}`)
    const r = await c.get(route.url, 'out').catch(() => null)
    if (!r || r.status !== 200 || !r.body.trim()) continue
    opened.push({ url: route.url, answer: r })
    const verdict = await judge(w, route.url, 'out', { a: [], b: [] }, nf, 'From the site’s own API description')
    if (verdict.finding) {
      findings.push(verdict.finding)
      continue
    }
    if (!route.locked || !/^\s*[[{]/.test(r.body) || r.body.trim().length < 20 || SAYS_NO.test(r.body)) continue
    const again = await c.get(route.url, 'out')
    if (again.status !== 200 || SAYS_NO.test(again.body)) continue
    findings.push({
      id: createHash('sha1').update(`api|${route.path}`).digest('hex').slice(0, 12),
      kind: 'access',
      severity: 'high',
      title: `${pathOf(route.url)} answers a stranger, though the site’s own description says to sign in`,
      url: cleanUrl(route.url),
      description: 'The API description marks this address as needing a sign-in. Asked without one, it answered with data.',
      fix: 'Check the sign-in and the role on the server for this address, before anything is read.',
      confidence: 'possible',
      proof: showing(again, [`Answer 200 with ${again.body.length} characters, without signing in`, 'Asked twice with the same result'])
    })
  }
  return { findings, described: routes.length, tried, opened }
}
