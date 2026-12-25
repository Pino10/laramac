import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {}, session: {} }))
import { setRoot } from '../src/main/paths'
import { cleanTries, cleanUrl, linksIn, readingForms, runWebCheck, safeToAsk, shapeOf, type SignIn, type WebContext } from '../src/main/webcheck'
import { startWebCheck, webCheck, webReportHtml } from '../src/main/webruns'

let bad: Server
let good: Server
const asked: string[] = []
const page = (b: string, who = ''): string => `<html><head><title>Shop</title></head><body><header>${who}</header>${b}</body></html>`
const mails: Record<string, string> = { A: 'anna@shop.example', B: 'ben@shop.example' }
/** The same small shop twice: once with every mistake, once done right. */
const shop = (safe: boolean): Server =>
  createServer((q, r) => {
    const u = new URL(q.url!, 'http://x')
    const me = /sid=([AB])/.exec(q.headers.cookie ?? '')?.[1] ?? ''
    if (!safe) asked.push(`${q.method} ${q.headers.host} ${q.url}`)
    const send = (s: number, b: string, h: Record<string, string> = {}): void => {
      r.writeHead(s, { 'content-type': 'text/html', ...(safe ? { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } : {}), ...h })
      r.end(b)
    }
    const esc = (s: string): string => (safe ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;') : s)
    const p = u.pathname
    const who = me ? mails[me] : ''
    if (p === '/') return send(200, page(`Welcome to the little shop <a href="/login">Sign in</a> <a href="/item?id=5">Item</a> <a href="/go?next=/">Go</a><form action="/search"><input name="q"></form>${me ? `<a href="/invoice/${me === 'A' ? 1 : 2}">My invoice</a> <a href="/logout">Out</a> <a href="/invoice/1/delete">x</a>${me === 'A' ? '<a href="/reports">All reports</a>' : ''}` : ''}`, who))
    if (p === '/login') return send(200, page(`<form method="post" action="/login"><input name="e"><input type="password" name="p"></form><a href="http://${safe ? 'shop' : (q.headers['x-forwarded-host'] ?? 'shop')}/help">Help</a>`))
    if (p === '/search') return send(200, page(`Results for ${esc(u.searchParams.get('q') ?? '')}`, who))
    if (p === '/item') {
      const v = u.searchParams.get('id') ?? ''
      const odd = (v.match(/'/g) ?? []).length % 2 === 1
      return !safe && odd ? send(500, 'SQLSTATE[42000]: You have an error in your SQL syntax') : send(200, page('An item', who))
    }
    if (p === '/go') return send(302, '', { location: safe ? '/' : (u.searchParams.get('next') ?? '/') })
    if (p === '/.env' && !safe) return send(200, 'APP_KEY=base64:x\nDB_PASSWORD=verysecretvalue\n')
    if (!me) return send(302, '', { location: '/login' })
    const inv = /^\/(invoice|api\/invoice)\/(\d+)$/.exec(p)
    if (inv) {
      const owner = inv[2] === '1' ? 'A' : inv[2] === '2' ? 'B' : ''
      if (!owner || (safe && owner !== me)) return send(404, page('Not found'))
      return send(200, page(`Invoice ${inv[2]} for ${mails[owner]}, total 120 cedis`, who))
    }
    if (p === '/reports') return safe && me !== 'A' ? send(403, page('No')) : send(200, page('Yearly report turnover profit payroll suppliers margin overview', safe ? who : ''))
    send(404, page('Not found'))
  })
const start = (s: Server): Promise<number> => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)))
let bp = 0
let gp = 0
beforeAll(async () => {
  setRoot(mkdtempSync(join(tmpdir(), 'v246-')))
  bp = await start((bad = shop(false)))
  gp = await start((good = shop(true)))
})
afterAll(() => {
  bad.close()
  good.close()
})
const person = (c: string, httpOnly = true): SignIn => ({ cookie: `sid=${c}`, seen: [], cookies: [{ name: 'sid', secure: false, httpOnly, sameSite: 'lax' }] })
const quiet: WebContext = { step: () => undefined, line: () => undefined, cancelled: () => false, pause: 0 }
const at = (port: number): { url: string; local: { port: number } } => ({ url: `http://shop.test:${port}/`, local: { port } })

describe('what may be asked for', () => {
  it('leaves alone everything that could change or end something', () => {
    const o = 'http://a.test'
    for (const p of ['/logout', '/order/5/delete', '/admin?action=remove', '/pay/now', '/password/reset/x', '/a.pdf', '/user/3/impersonate', '/newsletter/unsubscribe']) expect(safeToAsk(o + p, o), p).toBe(false)
    for (const p of ['/', '/market', '/orders/5', '/runner', '/sender-list', '/bookmarks']) expect(safeToAsk(o + p, o), p).toBe(true)
    expect(safeToAsk('http://b.test/', o)).toBe(false)
    expect(safeToAsk('http://u:p@a.test/', o)).toBe(false)
  })
  it('reads links and search forms, never a form that sends', () => {
    expect(linksIn('<a href="/x#y">1</a><a class=q href=/z>2</a><a href="javascript:1">3</a><a href="https://else.test/">4</a>', 'http://a.test/', 'http://a.test')).toEqual(['http://a.test/x', 'http://a.test/z'])
    expect(readingForms('<form action="/s"><input name="q"><input type=password name=p></form><form method="POST" action="/w"><input name="z"></form>', 'http://a.test/', 'http://a.test')).toEqual(['http://a.test/s?q=test'])
    expect(shapeOf('http://a.test/o/12?b=1&a=2')).toBe(shapeOf('http://a.test/o/99?a=5&b=7'))
    expect(cleanUrl('http://a.test/x?token=abcdef&page=2')).toBe('http://a.test/x?token=hidden&page=2')
  })
})

describe('a whole check with two people', () => {
  it('proves each mistake, and only asks politely', async () => {
    const w = await runWebCheck(at(bp), { people: { a: person('A', false), b: person('B') }, depth: 'full' }, quiet)
    const by = (k: string): string[] => w.findings.filter((f) => f.kind === k).map((f) => `${f.severity} ${f.confidence} ${f.title}`)
    expect(w.marks).toEqual([mails.A])
    expect(by('access')).toEqual(expect.arrayContaining(['high confirmed Person B can open person A’s page /invoice/1', 'medium possible Person B can open /reports, which nothing on their own pages leads to']))
    expect(by('access')).toHaveLength(2)
    expect(by('xss')[0]).toMatch(/^high confirmed .*\(q\)/)
    expect(by('sql')[0]).toMatch(/^high confirmed .*\(id\)/)
    expect(by('redirect')[0]).toMatch(/^medium confirmed .*\(next\)/)
    expect(by('exposure')).toEqual(['critical confirmed The settings file .env is public'])
    expect(by('hosthdr')).toHaveLength(1)
    expect(by('cookies')[0]).toContain('sign-in cookie')
    expect(by('privacy')[0]).toContain('may stay in the browser')
    expect(w.pages.find((p) => p.url.endsWith('/invoice/1'))).toMatchObject({ out: '302', a: '200', b: '200' })
    // Reads only, on this site only, and nothing that signs out or deletes.
    expect(asked.every((a) => a.startsWith(`GET shop.test:${bp} `))).toBe(true)
    expect(asked.join('\n')).not.toMatch(/logout|delete/)
    // No sign-in and no secret in anything that is kept.
    expect(JSON.stringify([w.findings, w.pages, w.notes])).not.toMatch(/sid=|verysecretvalue/)
  })
  it('finds nothing serious on the same shop done right', async () => {
    const w = await runWebCheck(at(gp), { people: { a: person('A'), b: person('B') }, depth: 'full' }, quiet)
    expect(w.findings.filter((f) => f.severity !== 'info' && f.kind !== 'csrf').map((f) => f.title)).toEqual([])
  })
  it('stops at its limit and when it is told to', async () => {
    let n = 0
    const steps: string[] = []
    await runWebCheck(at(gp), { people: {}, depth: 'quick' }, { ...quiet, cancelled: () => ++n > 3, step: (id, _l, s) => steps.push(`${id} ${s}`) })
    expect(steps).toContain('stranger failed')
    expect(steps).toContain('server skipped')
  })
})

describe('Claude suggests, Laramac decides', () => {
  it('opens only plain addresses and proves what they show', async () => {
    let seen = ''
    const { done } = startWebCheck({ name: 'shop', target: at(bp), depth: 'quick', people: { a: person('A'), b: person('B') }, models: 'auto', ai: true, pause: 0, known: async () => [{ template: 't', name: 'Old jQuery', severity: 'medium', matched: 'x' }] }, () => undefined, () => undefined, async (p) => {
      seen = p
      return `{"tries":[{"path":"/api/invoice/1","as":"b","why":"JSON version"},{"path":"/logout","as":"b"},{"path":"/x?q=<script>","as":"out"},{"path":"//evil.test/","as":"out"},{"path":"/../etc","as":"out"},{"path":"/admin","as":"out","why":"guess"}]}`
    })
    const d = await done
    expect(d.error).toBeUndefined()
    expect(d.tries).toHaveLength(2)
    expect(d.findings.find((f) => f.title.includes('/api/invoice/1'))).toMatchObject({ severity: 'high', confidence: 'confirmed' })
    expect(d.findings.find((f) => f.title === 'Old jQuery')).toMatchObject({ confidence: 'possible' })
    expect(seen).not.toMatch(/sid=|anna@|cedis/)
    expect(webCheck(d.id).status).toBe('done')
    const html = webReportHtml(d)
    for (const x of ['Who could open what', 'Person B can open person A', 'Attacker view', 'Remediation', 'did not submit a form']) expect(html).toContain(x)
    expect(html).not.toMatch(/<script>|[\u2013\u2014]|sid=/)
  })
  it('drops nonsense', async () => {
    const w = await runWebCheck(at(gp), { people: {}, depth: 'quick' }, quiet)
    expect(cleanTries('hello', w)).toEqual([])
    expect(cleanTries('{"tries":[{"path":"/a","as":"b"},{"path":"http://x/"},{"path":"/b%27"},{"path":"/ok"}]}', w).map((t) => t.url)).toEqual([`http://shop.test:${gp}/ok`])
  })
})
