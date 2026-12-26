import { createServer, type Server } from 'http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { apiRoutes, readApi } from '../src/main/apiread'
import { newKnown } from '../src/main/webruns'
import { runWebCheck } from '../src/main/webcheck'

const spec = JSON.stringify({
  openapi: '3.0.0',
  paths: {
    '/balance/{account}': { get: { parameters: [{ name: 'account', in: 'path', example: 1001 }] } },
    '/api/payments': { get: { security: [{ key: [] }] } },
    '/api/closed': { get: { security: [{ key: [] }] } },
    '/api/logout': { get: {} },
    '/api/pay': { post: {} }
  }
})

describe('1.20.1 the API description', () => {
  let server: Server
  let url = ''
  beforeAll(async () => {
    server = createServer((q, r) => {
      const json = (s: string, c = 200): void => void r.writeHead(c, { 'Content-Type': 'application/json' }).end(s)
      if (q.url === '/') return void r.writeHead(200, { 'Content-Type': 'text/html' }).end('<h1>Bank</h1>')
      if (q.url === '/static/openapi.json') return json(spec)
      if (q.url === '/balance/1001') return json('{"account_number":"1001","balance":50}')
      if (q.url === '/api/payments') return json('{"payments":[{"id":1,"amount":20}]}')
      if (q.url === '/api/closed') return json('{"error":"Token is missing"}')
      json('{}', 404)
    })
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
  })
  afterAll(() => void server.close())

  it('keeps only addresses that read, on this site', () => {
    expect(apiRoutes(spec, 'http://x.test').map((r) => [r.url.replace('http://x.test', ''), r.locked])).toEqual([['/balance/1001', false], ['/api/payments', true], ['/api/closed', true]])
    expect(apiRoutes('{"openapi":"3","servers":[{"url":"https://other.example/v1"}],"paths":{"/a":{"get":{}}}}', 'http://x.test')[0].url).toBe('http://x.test/v1/a')
    expect(apiRoutes('not json', 'http://x.test')).toEqual([])
  })

  it('asks them and reports what a stranger gets', async () => {
    const w = await runWebCheck({ url, local: { port: Number(new URL(url).port) } }, { people: {}, depth: 'quick' }, { step: () => undefined, line: () => undefined, cancelled: () => false, pause: 0 })
    const a = await readApi(w)
    const titles = a.findings.map((f) => f.title)
    expect(titles.some((t) => t.startsWith('/balance/1001 gives'))).toBe(true)
    expect(titles.some((t) => t.startsWith('/api/payments answers a stranger'))).toBe(true)
    expect(titles.join()).not.toContain('closed')
    expect(JSON.stringify(a.findings)).not.toContain('"balance":50')
  }, 30_000)

  it('does not count a file Laramac already proved a second time', () => {
    const f = (title: string, url: string, kind: string) => ({ id: title, title, url, kind, severity: 'high' as const, confidence: 'confirmed' as const })
    const have = [f('env is public', 'https://x.test/.env', 'exposure')]
    const known = [f('Generic Env File Disclosure', 'https://x.test//.env', 'known'), f('Env backup disclosure', 'https://x.test//.env.old', 'known'), f('Laravel disclosure', 'https://x.test/.env.old', 'known'), f('Weak Cipher Suites', 'x.test:443', 'known')]
    expect(newKnown(known, have).map((k) => k.title)).toEqual(['Env backup disclosure', 'Weak Cipher Suites'])
  })
})
