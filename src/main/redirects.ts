/** Follows where an address sends a visitor, one hop at a time, and says what is unsafe along the way. */
import { createHash } from 'crypto'
import type { ReconSeverity } from '../shared/types'

export interface Chain {
  hops: string[]
  loop: boolean
  tooLong: boolean
}
const MOST = 8
const id = (...p: string[]): string => createHash('sha1').update(p.join('|')).digest('hex').slice(0, 12)

export async function followChain(start: string, fetcher: typeof fetch = fetch, stop: () => boolean = () => false): Promise<Chain> {
  const hops = [start]
  let url = start
  while (hops.length <= MOST && !stop()) {
    let next: string | null = null
    try {
      const r = await fetcher(url, { redirect: 'manual', headers: { 'User-Agent': 'Laramac recon (read-only)' }, signal: AbortSignal.timeout(10_000) })
      void r.body?.cancel().catch(() => undefined)
      const to = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
      if (to) next = new URL(to, url).href
    } catch {
      break
    }
    if (!next || !/^https?:/.test(next)) break
    const loop = hops.includes(next)
    hops.push(next)
    if (loop) return { hops, loop: true, tooLong: false }
    url = next
  }
  return { hops, loop: false, tooLong: hops.length > MOST }
}

/** Addresses without their query: a value there can be a token. */
const shown = (u: string): string => u.split(/[?#]/)[0]
/** example.co.uk and www.example.co.uk belong together; a sign-in service elsewhere does not. */
const family = (h: string): string => {
  const p = h.split('.')
  return p.slice(p.length > 2 && p[p.length - 2].length <= 3 ? -3 : -2).join('.')
}

export function chainFindings(c: Chain): { id: string; kind: string; severity: ReconSeverity; title: string; url: string; description: string; fix: string; confidence: 'confirmed' }[] {
  const from = new URL(c.hops[0])
  const path = c.hops.map(shown).join('\n→ ')
  const make = (kind: string, severity: ReconSeverity, title: string, what: string, fix: string) => ({ id: id(kind, from.host), kind, severity, title, url: shown(c.hops[0]), description: `${what}\n\n${path}`, fix, confidence: 'confirmed' as const })
  const out: ReturnType<typeof chainFindings> = []
  if (c.loop) out.push(make('transport', 'low', `${from.host} sends visitors round in a circle`, 'The redirects come back to where they started, so no page ever opens.', 'Make one of the redirects end at a real page.'))
  else if (c.tooLong) out.push(make('transport', 'low', `${from.host} redirects too many times`, 'Browsers give up after many hops.', 'Send visitors to the final address in one step.'))
  const down = c.hops.findIndex((u, i) => i > 0 && c.hops[i - 1].startsWith('https:') && u.startsWith('http:'))
  if (down > 0) out.push(make('transport', 'medium', `${from.host} drops from https to http on the way`, 'One hop goes without encryption. Anyone on the same network can read it or send the visitor somewhere else.', 'Make every redirect point to an https address.'))
  const away = c.hops.find((u) => family(new URL(u).hostname) !== family(from.hostname))
  if (away) out.push(make('transport', 'info', `${from.host} sends visitors to ${new URL(away).hostname}`, 'That is normal for a sign-in or a hosted service. If you do not know this address, find out why it is there.', 'Check that the address is yours or a service you use.'))
  return out
}
