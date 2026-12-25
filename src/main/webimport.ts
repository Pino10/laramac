/**
 * Addresses from Burp Suite (saved items or a site map, as XML), a HAR file or a plain list, so the
 * web scan looks where you already went. Only the addresses of plain page requests on the same site
 * are taken: never a form, a cookie, a header or a body from the file.
 */
import { safeToAsk } from './webcheck'

const unxml = (s: string): string => s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

function requests(text: string): { url: string; method: string }[] {
  const t = text.trim()
  if (t.startsWith('{')) {
    const har = JSON.parse(t) as { log?: { entries?: { request?: { url?: unknown; method?: unknown } }[] } }
    return (har.log?.entries ?? []).map((e) => ({ url: String(e.request?.url ?? ''), method: String(e.request?.method ?? 'GET') }))
  }
  if (/<items[\s>]/.test(t.slice(0, 5000))) {
    return [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      // Request and response bodies are never read.
      const tag = (n: string): string => unxml(new RegExp(`<${n}[^>]*>(<!\\[CDATA\\[[\\s\\S]*?\\]\\]>|[^<]*)</${n}>`).exec(m[1])?.[1] ?? '')
      return { url: tag('url'), method: tag('method') || 'GET' }
    })
  }
  return t.split(/\r?\n/).map((l) => ({ url: l.trim(), method: 'GET' }))
}

export function importedAddresses(text: string, origin: string, most = 400): { urls: string[]; total: number } {
  let list: { url: string; method: string }[]
  try {
    list = requests(text)
  } catch {
    throw new Error('That file could not be read. Use Burp’s “Save items”, a HAR file, or a list with one address per line.')
  }
  const urls = new Set<string>()
  for (const r of list) {
    if (r.method.toUpperCase() !== 'GET') continue
    try {
      const u = new URL(r.url)
      u.hash = ''
      if (u.origin === origin && !u.username && safeToAsk(u.href, origin)) urls.add(u.href)
    } catch {
      /* not an address */
    }
  }
  return { urls: [...urls].slice(0, most), total: list.length }
}
