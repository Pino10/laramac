import { describe, expect, it } from 'vitest'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import { existsSync } from 'fs'
import { jsluicePath, parseSluice, sluice } from '../src/main/jsluice'
import { fieldNames, flowOf } from '../src/main/webflow'
import { importedAddresses } from '../src/main/webimport'
import { runWebCheck, type SignIn } from '../src/main/webcheck'
import { applyReview, cleanPlan, runHunt } from '../src/main/webhunt'
import { webEstimate, webMinutes } from '../src/shared/webestimate'
import type { ReconFindingInfo } from '../src/shared/types'

describe('what is learned from real use', () => {
  it('keeps names and never values', () => {
    expect(fieldNames('{"price":99,"card":{"number":"4111111111111111"}}')).toEqual(['price', 'card', 'card.number'])
    expect(fieldNames('user=ama&password=hunter2')).toEqual(['user', 'password'])
    expect(fieldNames('eyJhbGciOiJIUzI1NiJ9.secret.value')).toEqual([])
    const f = flowOf('post', 'https://a.example/order/12/pay?token=abc', 'https://a.example', 'amount=5')
    expect(f).toEqual({ method: 'POST', path: '/order/#/pay', query: ['token'], body: ['amount'] })
    expect(JSON.stringify(f)).not.toMatch(/abc|=5/)
    expect(flowOf('GET', 'https://other.example/x', 'https://a.example')).toBeNull()
  })
  it('learns calls from a HAR file without opening the ones that change things', () => {
    const har = JSON.stringify({ log: { entries: [{ request: { method: 'GET', url: 'https://a.example/orders' } }, { request: { method: 'POST', url: 'https://a.example/orders', postData: { text: '{"total":1200}', mimeType: 'application/json' } } }] } })
    const r = importedAddresses(har, 'https://a.example')
    expect(r.urls).toEqual(['https://a.example/orders'])
    expect(r.flows[1]).toEqual({ method: 'POST', path: '/orders', query: [], body: ['total'] })
    expect(JSON.stringify(r.flows)).not.toContain('1200')
  })
})

describe('jsluice', () => {
  it('separates what reads from what changes, and masks keys', () => {
    const urls = ['{"url":"/api/orders/EXPR","method":""}', '{"url":"/api/pay","method":"POST"}', '{"url":"/api/pay","method":""}', '{"url":"https://elsewhere.example/x"}', '{"url":"?a=1"}'].join('\n')
    const r = parseSluice(urls, '{"kind":"gcpKey","data":{"key":"AIzaSyD-abcdefghijklmnop"}}')
    expect(r.reads).toEqual(['/api/orders/1'])
    expect(r.writes).toEqual(['POST /api/pay'])
    expect(r.secrets[0].masked).not.toContain('abcdefgh')
  })
  it.skipIf(!jsluicePath() || !existsSync(jsluicePath()!))('reads a real script', async () => {
    const r = await sluice('fetch("/api/users/" + id, {method: "DELETE"}); var u = "/api/reports"')
    expect(r?.writes).toContain('DELETE /api/users/1')
    expect(r?.reads).toContain('/api/reports')
  })
})

/** A small shop with the mistakes on purpose: anybody signed in reads any order, and ?role=admin is believed. */
const shop = () =>
  createServer((q, res) => {
    const u = new URL(q.url!, 'http://x')
    const who = /sid=a/.test(q.headers.cookie ?? '') ? 'a' : /sid=b/.test(q.headers.cookie ?? '') ? 'b' : null
    const send = (code: number, body: string): void => void res.writeHead(code, { 'content-type': 'text/html' }).end(body)
    if (u.pathname === '/') return send(200, `<title>Shop</title><a href="/products">Products</a>${who ? `<a href="/order/${who === 'a' ? 1 : 2}">My order</a><a href="/team">Team</a>` : ''}`)
    if (u.pathname === '/products') return send(200, '<title>Products</title>Kettle, lamp and chair for sale in our shop today')
    if (!who) return send(401, 'sign in first')
    const order = /^\/order\/(\d)$/.exec(u.pathname)?.[1]
    if (order === '1') return send(200, '<title>Order</title>Order one for ama.mensah@mail.test, deliver to her house, one kettle')
    if (order === '2') return send(200, '<title>Order</title>Order two for kofi.boateng@mail.test, deliver to his flat, two lamps')
    if (u.pathname === '/team') return u.searchParams.get('role') === 'admin' ? send(200, 'Team list: esi@staff.test, yaw@staff.test, akua@staff.test with everything about them') : send(200, 'Team page. You may only see your own profile here.')
    send(404, 'not here')
  })

const signed = (who: 'a' | 'b'): SignIn => ({ cookie: `sid=${who}`, seen: [], cookies: [] })

describe('the Omega web scan', () => {
  it('only opens what is safe, and drops the rest of a plan', () => {
    const plan = cleanPlan(JSON.stringify({ scenarios: [{ title: 'x', why: 'y', tries: [{ path: '/logout', as: 'a' }, { path: '/order/2/delete' }, { path: '//evil.example/x' }, { path: '/order/2', as: 'b' }, { path: '/a?q=%27', as: 'out' }] }], byHand: [{ title: 'Price', why: 'w', request: 'POST /pay' }] }), 'http://shop.test', ['out', 'b'], new Set())
    expect(plan.scenarios[0].tries).toEqual([{ url: 'http://shop.test/order/2', as: 'b' }])
    expect(plan.byHand).toHaveLength(1)
  })
  it('a second look can only lower, and a path needs real findings', () => {
    const f = (id: string): ReconFindingInfo => ({ id, kind: 'access', severity: 'high', title: `t-${id}`, description: '', confidence: 'confirmed' })
    const list = [f('1'), f('2')]
    const chains = applyReview('{"doubts":[{"id":"2","why":"public"}],"chains":[{"title":"c","findings":["1","2"],"how":"h","fix":"f"},{"title":"made up","findings":["1","9"]}]}', list, list)
    expect(list[1].confidence).toBe('possible')
    expect(chains.map((c) => c.title)).toEqual(['c'])
  })
  it('proves both mistakes on a weak shop, and nothing is sent but GET', async () => {
    const methods = new Set<string>()
    const server = shop()
    server.on('request', (q) => methods.add(q.method!))
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
    const port = (server.address() as AddressInfo).port
    try {
      const w = await runWebCheck({ url: `http://shop.test:${port}/`, local: { port } }, { people: { a: signed('a'), b: signed('b') }, depth: 'quick', marker: 'ama.mensah@mail.test' }, { step: () => {}, line: () => {}, cancelled: () => false, pause: 0 })
      const prompts: string[] = []
      const h = await runHunt(w, {
        name: 'shop', flows: [], writes: [], line: () => {}, step: () => {}, cancelled: () => false, rounds: 2,
        ask: async (p) => {
          prompts.push(p)
          if (/sceptic/.test(p)) return '{"doubts":[],"chains":[]}'
          return JSON.stringify({ scenarios: [{ title: 'Another customer reads an order', why: 'numbers count up', tries: [{ path: '/order/1', as: 'out' }, { path: '/order/2', as: 'a' }] }, { title: 'The role is believed', why: 'a value', tries: [{ path: '/team?role=admin', as: 'b' }] }], byHand: [] })
        }
      })
      const titles = [...w.findings, ...h.findings].map((f) => `${f.confidence} ${f.title}`).join('\n')
      expect(titles).toMatch(/confirmed Person B can open person A/i)
      expect(titles).toMatch(/A value in the address makes \/team show more/)
      expect(titles).toMatch(/Person A can open person B/)
      expect([...methods]).toEqual(['GET'])
      // The AI is told about the site, never what the pages say or who signed in.
      expect(prompts.join()).not.toMatch(/kofi|esi@|sid=/)
    } finally {
      server.close()
    }
  }, 30_000)
})

describe('time estimate', () => {
  it('grows with the level and uses the last real run', () => {
    const o = { ai: true, known: false, local: true, people: 2 }
    expect(webMinutes('omega', o)[1]).toBeGreaterThan(webMinutes('full', o)[1])
    expect(webEstimate('full', o, 540_000)).toBe('Last time on this site: 9 min')
  })
})

describe('the saved Azure DevOps token', () => {
  it('goes only to a repository of the connected organization', async () => {
    const { isOwnRepo } = await import('../src/main/azure')
    expect(isOwnRepo('https://dev.azure.com/Acme/shop/_git/api', 'acme')).toBe(true)
    expect(isOwnRepo('https://dev.azure.com/other/shop/_git/api', 'acme')).toBe(false)
    expect(isOwnRepo('https://dev.azure.com.evil.test/acme/shop/_git/api', 'acme')).toBe(false)
    expect(isOwnRepo('https://evil.test/acme/shop/_git/api', 'acme')).toBe(false)
  })
})
