/**
 * What was learned from real use of a site: which addresses were asked, how, in what order and with which
 * field names. Never a value: not of a field, a parameter, a header or a cookie. The order and the names
 * are what let a tester understand a workflow ("basket, then delivery, then pay").
 */
export interface Flow {
  method: string
  /** Path with numbers and long ids replaced by #. */
  path: string
  query: string[]
  body: string[]
}

export const shapePath = (p: string): string => p.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '#').replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, '/#').replace(/\d+/g, '#').slice(0, 120)

const NAME = /^[A-Za-z_][\w.\-[\]]{0,39}$/
const names = (list: string[]): string[] => [...new Set(list.filter((n) => NAME.test(n)))].slice(0, 30)

/** The names in a request body (JSON or an ordinary form). The values are dropped here and go nowhere. */
export function fieldNames(body: string, type = ''): string[] {
  const t = body.slice(0, 200_000).trim()
  if (!t) return []
  if (/^[[{]/.test(t)) {
    try {
      const out: string[] = []
      const walk = (v: unknown, pre: string, depth: number): void => {
        if (depth > 3 || out.length > 60 || !v || typeof v !== 'object') return
        if (Array.isArray(v)) return walk(v[0], pre, depth + 1)
        for (const [k, x] of Object.entries(v)) {
          out.push(pre + k)
          walk(x, `${pre}${k}.`, depth + 1)
        }
      }
      walk(JSON.parse(t), '', 0)
      return names(out)
    } catch {
      return []
    }
  }
  if (/multipart/i.test(type) || /^--/.test(t)) return names([...t.matchAll(/\bname="([^"]{1,60})"/g)].map((m) => m[1]))
  // A form is name=value pairs. Anything else (plain text, a token) has no names to take.
  if (!/^[^=&\s]{1,60}=/.test(t)) return []
  return names([...new URLSearchParams(t).keys()])
}

export function flowOf(method: string, url: string, origin: string, body = '', type = ''): Flow | null {
  try {
    const u = new URL(url)
    if (u.origin !== origin || /\.(png|jpe?g|gif|svg|webp|ico|css|js|mjs|map|woff2?|ttf)$/i.test(u.pathname)) return null
    const m = method.toUpperCase()
    if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(m)) return null
    return { method: m, path: shapePath(u.pathname), query: names([...u.searchParams.keys()]), body: m === 'GET' ? [] : fieldNames(body, type) }
  } catch {
    return null
  }
}

const same = (a: Flow, b: Flow): boolean => a.method === b.method && a.path === b.path && a.query.join() === b.query.join() && a.body.join() === b.body.join()

/** Keeps the order things first happened in. */
export function addFlow(list: Flow[], f: Flow | null, most = 200): void {
  if (f && list.length < most && !list.some((x) => same(x, f))) list.push(f)
}

export const flowLine = (f: Flow): string => `${f.method} ${f.path}${f.query.length ? `?${f.query.join('&')}` : ''}${f.body.length ? ` sends: ${f.body.join(', ')}` : ''}`
