/**
 * Addresses from Burp Suite (saved items or a site map, as XML), a HAR file or a plain list, so the
 * web scan looks where you already went. Only plain page requests on the same site are ever opened.
 * From the others it learns the method, path and field names, to understand how the site works.
 * Values, cookies and headers are never taken.
 */
import { safeToAsk } from './webcheck'
import { addFlow, flowOf, type Flow } from './webflow'

const unxml = (s: string): string => s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

interface Req { url: string; method: string; body?: string; type?: string }
function requests(text: string): Req[] {
  const t = text.trim()
  if (t.startsWith('{')) {
    const har = JSON.parse(t) as { log?: { entries?: { request?: { url?: unknown; method?: unknown; postData?: { text?: unknown; mimeType?: unknown } } }[] } }
    return (har.log?.entries ?? []).map((e) => ({ url: String(e.request?.url ?? ''), method: String(e.request?.method ?? 'GET'), body: String(e.request?.postData?.text ?? ''), type: String(e.request?.postData?.mimeType ?? '') }))
  }
  if (/<items[\s>]/.test(t.slice(0, 5000))) {
    return [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      // Responses are never read. Of a request body only the field names are taken.
      const tag = (n: string): string => unxml(new RegExp(`<${n}[^>]*>(<!\\[CDATA\\[[\\s\\S]*?\\]\\]>|[^<]*)</${n}>`).exec(m[1])?.[1] ?? '')
      const raw = tag('request')
      const req = /<request[^>]*base64="true"/.test(m[1]) ? Buffer.from(raw.slice(0, 300_000), 'base64').toString('utf8') : raw
      const cut = req.indexOf('\r\n\r\n')
      return { url: tag('url'), method: tag('method') || 'GET', body: cut < 0 ? '' : req.slice(cut + 4), type: /^content-type:\s*([^\r\n]+)/im.exec(req.slice(0, cut))?.[1] ?? '' }
    })
  }
  return t.split(/\r?\n/).map((l) => ({ url: l.trim(), method: 'GET' }))
}

export function importedAddresses(text: string, origin: string, most = 400): { urls: string[]; total: number; flows: Flow[] } {
  let list: Req[]
  try {
    list = requests(text)
  } catch {
    throw new Error('That file could not be read. Use Burp’s “Save items”, a HAR file, or a list with one address per line.')
  }
  const urls = new Set<string>()
  const flows: Flow[] = []
  for (const r of list) {
    addFlow(flows, flowOf(r.method, r.url, origin, r.body, r.type))
    if (r.method.toUpperCase() !== 'GET') continue
    try {
      const u = new URL(r.url)
      u.hash = ''
      if (u.origin === origin && !u.username && safeToAsk(u.href, origin)) urls.add(u.href)
    } catch {
      /* not an address */
    }
  }
  return { urls: [...urls].slice(0, most), total: list.length, flows }
}
