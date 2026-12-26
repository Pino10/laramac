import { describe, expect, it } from 'vitest'
import { createServer } from 'http'
import { createServer as tlsServer } from 'tls'
import { execFileSync } from 'child_process'
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { oldTls } from '../src/main/deepsites'
import { importedAddresses } from '../src/main/webimport'
import { WebClient } from '../src/main/webcheck'

const origin = 'https://shop.example'
const b64 = Buffer.from('GET / HTTP/1.1\r\nCookie: secret=1\r\n').toString('base64')
const item = (url: string, method = 'GET'): string => `<item><url><![CDATA[${url}]]></url><method><![CDATA[${method}]]></method><request base64="true"><![CDATA[${b64}]]></request></item>`

describe('addresses from Burp Suite', () => {
  it('takes only safe page requests on the same site', () => {
    const xml = `<?xml version="1.0"?><items burpVersion="2026.1">${[item(`${origin}/orders?id=7`), item(`${origin}/pay`, 'POST'), item(`${origin}/logout`), item('https://other.example/x'), item(`${origin}/orders?id=7#top`)].join('')}</items>`
    const r = importedAddresses(xml, origin)
    expect(r).toMatchObject({ urls: [`${origin}/orders?id=7`], total: 5 })
    // Calls are learned by name. The cookie in the saved request is never taken.
    expect(JSON.stringify(r.flows)).not.toContain('secret')
  })
  it('reads a HAR file and a plain list', () => {
    const har = JSON.stringify({ log: { entries: [{ request: { url: `${origin}/a`, method: 'GET' } }, { request: { url: `${origin}/b`, method: 'DELETE' } }] } })
    expect(importedAddresses(har, origin).urls).toEqual([`${origin}/a`])
    expect(importedAddresses(`${origin}/a\nnot an address\n${origin}/b\n`, origin).urls).toEqual([`${origin}/a`, `${origin}/b`])
    expect(() => importedAddresses('{broken', origin)).toThrow(/could not be read/)
  })
})

describe('pause', () => {
  it('asks nothing until continued', async () => {
    let asked = 0
    const server = createServer((_q, res) => void (asked++, res.end('ok')))
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const port = (server.address() as { port: number }).port
    let paused = true
    const client = new WebClient({ url: `http://127.0.0.1:${port}/`, local: { port } }, {}, { cap: 5, pause: 0, cancelled: () => false, paused: () => paused })
    const waiting = client.get(`http://127.0.0.1:${port}/`)
    await new Promise((r) => setTimeout(r, 500))
    expect(asked).toBe(0)
    paused = false
    expect((await waiting).body).toBe('ok')
    server.close()
  })
})

describe('old encryption', () => {
  it('is reported only when the server still agrees to it', async () => {
    const d = mkdtempSync(join(tmpdir(), 'tls-'))
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(d, 'k.pem'), '-out', join(d, 'c.pem'), '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' })
    const cred = { key: readFileSync(join(d, 'k.pem')), cert: readFileSync(join(d, 'c.pem')) }
    const listen = async (o: object): Promise<[number, () => void]> => {
      const s = tlsServer({ ...cred, ...o }, (c) => c.end())
      await new Promise<void>((r) => s.listen(0, '127.0.0.1', r))
      return [(s.address() as { port: number }).port, () => s.close()]
    }
    const [old, a] = await listen({ minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' })
    const [now, b] = await listen({ minVersion: 'TLSv1.2' })
    expect(await oldTls('127.0.0.1', old)).toBe(true)
    expect(await oldTls('127.0.0.1', now)).toBe(false)
    a()
    b()
    rmSync(d, { recursive: true, force: true })
  })
})
