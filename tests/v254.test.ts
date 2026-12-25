import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { librariesIn, neighbour, smartTests, spellings, tryValue } from '../src/main/smarttests'
import { compareTwins, findTwins, likelyNames, mentioned, openStores, storesIn, whichExist } from '../src/main/twins'
import { runWebCheck } from '../src/main/webcheck'

/** A small site with real mistakes, and next to each one the same thing done right. */
let srv: Server
let base = ''
const page = (t: string, b: string): string => `<!doctype html><html><head><title>${t}</title><script src="/js/app.js"></script></head><body><h1>${t}</h1>${b}</body></html>`
const items = Array.from({ length: 12 }, (_, i) => `<li>Item number ${i} with some words about garden chairs, lamps and wooden tables</li>`).join('')
beforeAll(async () => {
  srv = createServer((q, r) => {
    const u = new URL(q.url!, 'http://x')
    const raw = q.url!.split('?')[0]
    const send = (b: string, s = 200, t = 'text/html'): void => void r.writeHead(s, { 'Content-Type': t }).end(b)
    const p = (k: string): string => u.searchParams.get(k) ?? ''
    if (raw === '/') return send(page('Home', '<a href="/list?cat=3">List</a> <a href="/safe?cat=3">Safe</a> <a href="/admin">Admin</a> <a href="/locked">Locked</a> <a href="/hello?name=you">Hello</a> <a href="/show?file=a.txt">Show</a> <a href="/show2?file=a.txt">Show2</a> <a href="/news/4">News</a>'))
    if (raw === '/js/app.js') return send('/*! jQuery v3.4.1 */ fetch("/api/people/7"); fetch(`/api/people/${id}`); const x="/hidden/report.php?month=2"', 200, 'application/javascript')
    // The query is glued together: true and false change the page.
    if (raw === '/list') {
      const m = /^(\d+)(?: AND (\d+)=(\d+))?$/.exec(p('cat'))
      return send(page('List', m && (!m[2] || m[2] === m[3]) ? `<ul>${items}</ul>` : '<p>Nothing here</p>'))
    }
    if (raw === '/safe') return send(page('Safe', /^\d+/.test(p('cat')) ? `<ul>${items}</ul>` : '<p>Nothing here</p>'))
    if (raw === '/admin') return send(page('No', 'You may not see this'), 403)
    if (raw === '/admin/' || raw === '/ADMIN') return send(page('Control room', 'Users, settings and exports of the whole shop, for managers only'))
    if (raw.startsWith('/locked')) return send(page('No', 'You may not see this'), 403)
    if (raw === '/hello') return send(page('Hello', `Hello ${p('name').replace(/\{\{(\d+)\*(\d+)\}\}/, (_m, a, b) => String(a * b)).replace(/</g, '&lt;')}`))
    if (raw === '/show') return send(p('file').includes('etc/hosts') ? '127.0.0.1 localhost\n' : 'not there', 200, 'text/plain')
    if (raw === '/show2') return send('not there', 200, 'text/plain')
    const n = /^\/api\/people\/(\d+)$/.exec(raw)
    if (n && Number(n[1]) < 20) return send(JSON.stringify({ id: n[1], full_name: `Person ${n[1]}`, email: `p${n[1]}@mail.test`, phone: `02${n[1]}` }), 200, 'application/json')
    const w = /^\/news\/(\d+)$/.exec(raw)
    if (w) return send(page(`News ${w[1]}`, `Story ${w[1]} about the town, number ${Number(w[1]) * 7}`))
    send(page('Not found', 'Nothing here by that name'), 404)
  })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  base = `http://shop.test:${(srv.address() as AddressInfo).port}`
})
afterAll(() => srv.close())
const ctx = { line: () => undefined, cancelled: () => false }

describe('the smarter half of the web scan', () => {
  it('finds each mistake, and not the same thing done right', async () => {
    const port = (srv.address() as AddressInfo).port
    const w = await runWebCheck({ url: `${base}/`, local: { port } }, { people: {}, depth: 'quick' }, { step: () => undefined, ...ctx, pause: 0 })
    const r = await smartTests(w, ctx, async (l) => l.filter((x) => x.name === 'jquery').map((x) => ({ ...x, ids: ['CVE-2020-11022'], severity: 'medium' as const, fixedIn: '3.5.0', summary: 'XSS.' })))
    const t = r.findings.map((f) => f.title)
    expect(t).toContain('/api/people/1 gives personal details to a stranger')
    expect(t.some((x) => x.startsWith('A closed page opens under another spelling: /admin'))).toBe(true)
    expect(t.some((x) => /by counting: \/api\/people\/#/.test(x))).toBe(true)
    expect(t).toContain('The address reaches the database unchecked in /list (cat)')
    expect(t).toContain('What stands in the address is run as a template in /hello (name)')
    expect(t).toContain('Any file on the server can be read in /show (file)')
    expect(t).toContain('jquery 3.4.1 has 1 published problem')
    for (const no of ['/safe', '/locked', '/show2', '/news']) expect(t.filter((x) => x.includes(no))).toEqual([])
    expect(r.findings).toHaveLength(7)
    // The people in the answers appear nowhere in what is kept.
    expect(JSON.stringify(r.findings)).not.toMatch(/mail\.test|Person 7/)
  }, 30_000)
  it('knows spellings, neighbours and libraries', async () => {
    expect(spellings('http://x.test/a/admin').map((s) => s.url)).toContain('http://x.test/a/%61dmin')
    expect(spellings('http://x.test/')).toEqual([])
    expect(neighbour('http://x/invoice/12.json', 1)).toBe('http://x/invoice/13.json')
    expect(neighbour('http://x/list?page=2', 1)).toBeNull()
    expect(neighbour('http://x/v?id=1', -1)).toBeNull()
    expect(librariesIn('/js/bootstrap-4.3.1.min.js', '')).toEqual([{ name: 'bootstrap', version: '4.3.1' }])
  })
})

describe('forgotten copies of a site', () => {
  it('makes names from the names a domain uses', () => {
    const l = likelyNames(['shop.x.com', 'claims-uat.x.com', 'api1.x.com', 'x.com'], 'x.com')
    expect(l).toEqual(expect.arrayContaining(['shop-uat.x.com', 'uat.shop.x.com', 'staging-shop.x.com', 'api2.x.com']))
    expect(l).not.toContain('shop.x.com')
    expect(l.indexOf('shop-uat.x.com')).toBeLessThan(l.indexOf('shop-dev.x.com'))
  })
  it('is not fooled by a domain that says yes to every name', async () => {
    const all = { resolve4: async (h: string) => (h === 'dev.x.com' ? ['9.9.9.9'] : ['1.1.1.1']) }
    expect(await whichExist(['dev.x.com', 'qa.x.com'], 'x.com', all)).toEqual([{ host: 'dev.x.com', ips: ['9.9.9.9'] }])
  })
  it('recognises a copy and its original', () => {
    const b = page('Omni shop', `<div class="hero promo grid" id="top">Welcome to our shop</div>${items}`)
    const p = [{ host: 'shop.x.com', body: b }, { host: 'shop-staging.x.com', body: b.replace('Welcome', 'Test welcome') }, { host: 'mail.x.com', body: page('Webmail', '<div class="login box">Your mailbox, please type your name and the word that belongs to it. '.repeat(4)) }]
    expect(findTwins(p, 'x.com')).toMatchObject([{ copy: 'shop-staging.x.com', of: 'shop.x.com', stage: 'staging' }])
  })
  it('says which closed addresses are open on the copy', async () => {
    const mk = (open: boolean): Promise<Server> => new Promise((ok) => {
      const s = createServer((q, r) => (q.url === '/' ? r.end(page('Shop', items)) : q.url === '/users' && open ? r.end(page('Users', 'A list of all people with their rights and the day they joined')) : r.writeHead(q.url === '/users' ? 403 : 404).end('no')))
      s.listen(0, '127.0.0.1', () => ok(s))
    })
    const [real, copy] = [await mk(false), await mk(true)]
    const at = (s: Server): string => `http://localhost:${(s.address() as AddressInfo).port}/`
    const hosts = [{ host: 'a', ips: [], url: at(real), status: 200, tech: [], known: [`${at(real)}users`] }, { host: 'a-dev', ips: [], url: at(copy), status: 200, tech: [], known: [] as string[] }]
    const f = await compareTwins([{ copy: 'a-dev', of: 'a', stage: 'dev', same: 0.9 }], hosts, { ...ctx, pause: 0 })
    expect(f[0]).toMatchObject({ severity: 'high', title: 'a-dev is an open test copy of a' })
    expect(f[0].description).toContain('/users')
    expect(hosts[1].known).toContain(`${at(copy)}users`)
    real.close()
    copy.close()
  })
  it('finds names and storage a page mentions, and reports only an open list', async () => {
    expect(mentioned('connect-src https://api.x.com wss://live.x.com https://evilx.com', 'x.com')).toEqual(['api.x.com', 'live.x.com'])
    const s = storesIn('<img src="https://acme-files.s3.eu-west-1.amazonaws.com/a.png"> https://acme.blob.core.windows.net/docs/a.pdf')
    expect(s.map((x) => x.name)).toEqual(['Amazon S3', 'Azure Storage'])
    const f = await openStores(s, (async (u: string) => (String(u).includes('s3') ? new Response('<ListBucketResult><Key>a</Key></ListBucketResult>') : new Response('no', { status: 403 }))) as never)
    expect(f).toHaveLength(1)
  })
})
it('a value that is only repeated is no finding', async () => {
  const c = (await runWebCheck({ url: `${base}/`, local: { port: (srv.address() as AddressInfo).port } }, { people: {}, depth: 'quick' }, { step: () => undefined, ...ctx, pause: 0 })).client
  expect(await tryValue(c, `${base}/safe?cat=3`, 'cat')).toBeNull()
})
