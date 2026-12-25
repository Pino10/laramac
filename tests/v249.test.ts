import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {}, session: {} }))
import { dedupe, docPaths, isMiss, lookDeep, pickHosts } from '../src/main/deepsites'
import { LEFTOVERS, NAMES, PAGES, PARAMS, wordsFor } from '../src/main/fuzzwords'
import { setModelCrypto } from '../src/main/models'
import { outsideReportHtml } from '../src/main/outside'
import { setRoot } from '../src/main/paths'
import { deepHosts, siteBrief } from '../src/main/recon'
import { addDeepSeek, checkChoice } from '../src/main/think'
import type { ReconDetail, SiteDetail } from '../src/shared/types'

let s: Server
let port = 0
let rate = false
const asked: string[] = []
const page = (b: string): string => `<!doctype html><html><head><title>Shop</title></head><body>${b}</body></html>`
beforeAll(async () => {
  setRoot(mkdtempSync(join(tmpdir(), 'v249-')))
  s = createServer((q, r) => {
    const u = new URL(q.url!, 'http://x')
    asked.push(`${q.method} ${q.url} ${q.headers.cookie ?? ''}`)
    const send = (c: number, b: string, h: Record<string, string> = {}): void => void (r.writeHead(c, { 'content-type': 'text/html', ...h }), r.end(b))
    const p = u.pathname
    if (rate) return send(429, 'slow')
    if (p === '/') return send(200, page('Welcome to our small shop with many nice things'))
    if (p === '/admin') return send(302, '', { location: '/login' })
    if (p === '/login') return send(200, page('<form method="post"><input type="password" name="p"></form>'))
    if (p === '/backup.zip') return send(200, 'PK\x03\x04' + 'x'.repeat(500), { 'content-type': 'application/zip' })
    if (p === '/old') return send(200, page('The previous version of the shop lived here with other words entirely'))
    if (p === '/old/error_log') return send(200, '[2026-12-01 10:00:00] PHP Warning: error in /var/www/x.php', { 'content-type': 'text/plain' })
    if (p === '/install.php') return send(200, page('Install step 1: database host <form><input name="h"></form>'))
    if (p === '/private') return send(403, 'no')
    if (p === '/swagger/v1/swagger.json') return send(200, JSON.stringify({ paths: { '/api/customers': { get: {} }, '/api/customers/{id}': { get: {}, delete: {} }, '/api/orders/delete': { get: {} }, '/api/closed': { get: {} }, '/api/new': { post: {} } } }), { 'content-type': 'application/json' })
    if (/^\/api\/customers/.test(p)) return send(200, JSON.stringify([{ id: 1, email: 'ama.mensah@shop.example', phone: '0244000111' }]), { 'content-type': 'application/json' })
    if (p === '/api/closed') return send(401, '{"error":"unauthorized"}', { 'content-type': 'application/json' })
    if (p === '/search') return send(200, page(`Results for ${u.searchParams.get('keyword') ?? 'everything'} in this lovely catalogue of ours`))
    // A soft "not found": it answers 200, and prints the address.
    send(200, page(`Sorry, we could not find ${p.replace(/[<>]/g, '')} on this site`))
  })
  port = await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)))
})
afterAll(() => s.close())
const host = (): Parameters<typeof lookDeep>[0][number] => ({ host: '127.0.0.1', ips: ['127.0.0.1'], url: `http://127.0.0.1:${port}/`, status: 200, title: 'Shop', tech: ['PHP'], known: [] })

describe('trying names', () => {
  it('has a list worth having, without a name that does something', () => {
    const w = wordsFor('shop.example.com', ['PHP 8'], true)
    expect(w.length).toBeGreaterThan(850)
    expect(w).toEqual(expect.arrayContaining(['shop.zip', 'info.php', '.env', 'swagger/v1/swagger.json']))
    expect(wordsFor('x.com', ['ASP.NET'], true)).toContain('test.aspx')
    expect(new Set(PARAMS).size).toBe(PARAMS.length)
    expect([...NAMES, ...PAGES, ...LEFTOVERS].join(' ')).not.toMatch(/logout|delete|truncate|\.\.|\s\//)
  })
  it('knows a page that says “not found” with a 200', () => {
    const a = (status: number, body: string, location = ''): Parameters<typeof isMiss>[1] => ({ url: '', status, body, headers: new Headers(location ? { location } : {}), ms: 1 })
    expect(isMiss('x', a(200, 'nothing called x here today'), { status: 200, body: 'nothing called here today', location: '' })).toBe(true)
    expect(isMiss('x', a(302, '', '/login?from=x'), { status: 302, body: '', location: '/login?from=*' })).toBe(true)
    expect(isMiss('admin', a(302, '', '/login'), { status: 404, body: '', location: '' })).toBe(false)
  })
  it('finds what was left behind, asks the API, and only reads', async () => {
    const r = await lookDeep([host()], 'standard', { cancelled: () => false, line: () => undefined, progress: () => undefined, pause: 0 })
    const site = r.sites[0]
    const kinds = Object.fromEntries(site.paths.map((p) => [p.path, p.kind]))
    expect(kinds).toMatchObject({ '/admin': 'sign-in', '/backup.zip': 'opens', '/old': 'opens', '/old/error_log': 'opens', '/private': 'refused', '/install.php': 'opens' })
    expect(site.paths.length).toBeLessThan(14)
    expect(kinds['/phpinfo.php']).toBeUndefined()
    const t = r.findings.map((f) => `${f.severity} ${f.title}`).join('\n')
    expect(t).toMatch(/high An archive can be downloaded: backup\.zip/)
    expect(t).toMatch(/high A set-up page is still open: install\.php/)
    expect(t).toMatch(/medium A log can be read by anyone: old\/error_log/)
    expect(t).toMatch(/\/api\/customers gives personal details to a stranger/)
    expect(t).toMatch(/API’s documentation is public/)
    expect(site.params).toContain('keyword')
    expect(t).toMatch(/high Text from the address is put into \/search/)
    expect(site.api!.open).toBe(2)
    expect(JSON.stringify(r)).not.toMatch(/ama\.mensah|0244000111/)
    expect(asked.every((a) => a.startsWith('GET '))).toBe(true)
    expect(asked.join('\n')).not.toMatch(/orders\/delete/)
    const html = outsideReportHtml({ domain: 'shop.example', depth: 'standard', createdAt: '2026-12-25T10:00:00Z', steps: [], hosts: [], findings: r.findings, sites: r.sites, js: [], endpoints: [], params: [], urls: 0 } as unknown as ReconDetail, [])
    expect(html).toContain('Site by site')
    expect(html).toContain('/old/error_log')
    expect(siteBrief(r.sites)).toContain('/admin 302 sign-in')
  }, 60_000)
  it('leaves a site alone that asks to slow down', async () => {
    rate = true
    const before = asked.length
    const r = await lookDeep([host()], 'deep', { cancelled: () => false, line: () => undefined, progress: () => undefined, pause: 0 })
    rate = false
    expect(asked.length - before).toBeLessThan(12)
    expect(r.sites[0].notes.join()).toContain('slow down')
  })
  it('reads only what an API document says is for reading', () => {
    expect(docPaths(JSON.stringify({ basePath: '/v2', paths: { '/a/{id}': { get: {} }, '/b': { post: {} }, '/c d': { get: {} } } }))).toEqual(['/v2/a/1'])
    expect(docPaths('<html>')).toEqual([])
  })
})

describe('which sites, and one of each finding', () => {
  it('looks at test and admin sites first, and at twins once', () => {
    const h = (n: string, ip: string, title: string): Parameters<typeof pickHosts>[0][number] => ({ ...host(), host: n, ips: [ip], title })
    expect(pickHosts([h('www.a.com', '1', 'A'), h('a.com', '1', 'A'), h('staging.a.com', '2', 'S')], 5).map((x) => x.host)).toEqual(['staging.a.com', 'www.a.com'])
  })
  it('keeps the finding that has proof', () => {
    const f = (kind: string, url: string, proof?: object): never => ({ id: url + kind + !!proof, kind, url, severity: 'low', title: 't', proof }) as never
    expect(dedupe([f('exposure', 'https://a.com/.env'), f('found', 'https://a.com/.env', {}), f('headers', 'https://a.com/x'), f('headers', 'https://a.com/y')])).toHaveLength(2)
  })
  it('gives each site the addresses that belong to it', () => {
    const r = deepHosts({ domain: 'a.com', hosts: [{ host: 'a.com', ips: [], sources: [], live: { url: 'https://a.com/', status: 301, tech: [], redirect: 'https://www.a.com/' } }, { host: 'www.a.com', ips: [], sources: [], live: { url: 'https://www.a.com/', status: 200, tech: [] } }], urls: ['https://www.a.com/x?id=1'], pages: [], js: [{ url: 'https://www.a.com/app.js', bytes: 1, endpoints: ['/api/users', 'https://evil.com/api'], secrets: [] }], params: [], endpoints: [], findings: [] } as never)
    expect(r).toHaveLength(1)
    expect(r[0].known).toEqual(['https://www.a.com/x?id=1', '/api/users'])
  })
})

describe('any AI', () => {
  it('takes one DeepSeek key for both of its addresses, and keeps it out of the file', () => {
    setModelCrypto({ available: () => true, encrypt: (x) => Buffer.from(x).toString('base64'), decrypt: (x) => Buffer.from(x, 'base64').toString() })
    expect(() => addDeepSeek('hello')).toThrow(/starts with sk-/)
    addDeepSeek('sk-abcdefabcdefabcdef1234')
    addDeepSeek('sk-abcdefabcdefabcdef9999')
    expect(checkChoice({ kind: 'model', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-v4-pro' })).toMatchObject({ kind: 'model' })
    expect(checkChoice({ kind: 'model', baseUrl: 'http://127.0.0.1:1234/v1', model: 'x' })).toMatchObject({ kind: 'model' })
    expect(() => checkChoice({ kind: 'model', baseUrl: 'https://evil.example/v1', model: 'x' })).toThrow(/not one you added/)
  })
  it('never lets a site page into the brief', () => {
    expect(siteBrief([] as SiteDetail[])).toBe('')
    expect(readFileSync('src/main/think.ts', 'utf8')).toContain('no tools')
  })
})
