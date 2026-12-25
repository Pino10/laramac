import { mkdtempSync, rmSync } from 'fs'
import { createServer as http } from 'http'
import { createServer, type AddressInfo, type Server } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'lm-v255-'))
vi.mock('../src/main/paths', () => ({ dirs: { root: () => root } }))
import { getNetScan, guess, identify, listNetScans, mongoAsk, myNetworks, netReportHtml, readAdvice, sshPackage, startNetScan, targetsOf } from '../src/main/netscan'
import { lookUpProduct } from '../src/main/remote/vulns'
import type { NetFinding, NetScan } from '../src/shared/types'

const open: Server[] = []
afterAll(() => {
  open.forEach((s) => s.close())
  rmSync(root, { recursive: true, force: true })
})
const serve = (hello: string | null, answer?: (d: string) => string | null): Promise<number> =>
  new Promise((ok) => {
    const s = createServer((c) => {
      c.on('error', () => undefined)
      if (hello) c.write(Buffer.from(hello, 'latin1'))
      c.on('data', (d) => {
        const a = answer?.(d.toString('latin1'))
        if (a) c.write(Buffer.from(a, 'latin1'))
      })
    })
    open.push(s)
    s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port))
  })
const see = async (port: number): Promise<{ p: Awaited<ReturnType<typeof identify>>; f: Omit<NetFinding, 'id' | 'host'>[] }> => {
  const f: Omit<NetFinding, 'id' | 'host'>[] = []
  return { p: await identify('127.0.0.1', port, (x) => f.push(x)), f }
}

describe('which addresses may be scanned', () => {
  it('takes a range at home, one machine elsewhere, and never the cloud’s own addresses', async () => {
    expect(await targetsOf('192.168.1.0/30', false)).toEqual(['192.168.1.1', '192.168.1.2'])
    expect(await targetsOf('10.0.0.5-7', false)).toHaveLength(3)
    await expect(targetsOf('8.8.8.0/24', true)).rejects.toThrow(/one machine at a time/)
    await expect(targetsOf('8.8.8.8', false)).rejects.toThrow(/Confirm/)
    expect(await targetsOf('https://vps.example.com/', true, async () => ['8.8.8.8', '8.8.4.4'])).toEqual(['8.8.8.8'])
    for (const bad of ['169.254.169.254', '127.0.0.1', '100.100.100.200', '10.0.0.0/8', '; rm -rf /', '1.2.3.4 5']) await expect(targetsOf(bad, true, async () => [])).rejects.toThrow()
  })
  it('finds the networks this Mac is on', () => {
    expect(myNetworks({ en0: [{ family: 'IPv4', internal: false, address: '192.168.4.23', cidr: '192.168.4.23/24' }], utun: [{ family: 'IPv4', internal: false, address: '10.9.1.77', cidr: '10.9.1.77/16' }], lo0: [{ family: 'IPv4', internal: true, address: '127.0.0.1', cidr: '127.0.0.1/8' }], ppp: [{ family: 'IPv4', internal: false, address: '41.1.1.1', cidr: '41.1.1.1/24' }] } as never)).toEqual([{ range: '192.168.4.0/24', name: 'en0', me: '192.168.4.23' }, { range: '10.9.0.0/22', name: 'utun', me: '10.9.1.77' }])
  })
})

describe('what answers on a port', () => {
  it('reads greetings', async () => {
    const ssh = await see(await serve('SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n'))
    expect(ssh.p).toMatchObject({ service: 'SSH', product: 'OpenSSH', version: '8.9p1' })
    expect(sshPackage(ssh.p)).toEqual({ ecosystem: 'Ubuntu:22.04:LTS', version: '1:8.9p1-3ubuntu0.6' })
    expect(sshPackage({ port: 22, service: 'SSH', product: 'OpenSSH', version: '9.2p1', note: 'Debian-2+deb12u3' })).toEqual({ ecosystem: 'Debian:12', version: '1:9.2p1-2+deb12u3' })
    const my = await see(await serve('\x4a\x00\x00\x00\x0a8.0.36\x00\x08\x00\x00\x00abcdefgh\x00caching_sha2_password\x00'))
    expect(my.p).toMatchObject({ service: 'MySQL', version: '8.0.36' })
    expect(my.f[0].severity).toBe('medium')
  })
  it('tells a screen without a password from one with', async () => {
    const vnc = (kinds: string): Promise<number> => serve('RFB 003.008\n', (d) => (d.startsWith('RFB') ? kinds : null))
    expect((await see(await vnc('\x01\x01'))).f[0]).toMatchObject({ severity: 'critical' })
    expect((await see(await vnc('\x01\x02'))).f).toEqual([])
  })
  it('knows an FTP that lets everybody in', async () => {
    const ftp = (last: string): Promise<number> => serve('220 (vsFTPd 3.0.3)\r\n', (d) => (d.startsWith('USER') ? '331 ok\r\n' : d.startsWith('PASS') ? last : '221 bye\r\n'))
    expect((await see(await ftp('230 in\r\n'))).f.map((x) => x.severity)).toEqual(['medium', 'low'])
    expect((await see(await ftp('530 no\r\n'))).f.map((x) => x.severity)).toEqual(['low'])
  }, 15_000)
  it('reads a web page and what is open on it', async () => {
    const s = http((q, r) => r.setHeader('Server', 'nginx/1.18.0 (Ubuntu)').end(q.url === '/' ? '<title>Dashboard [Jenkins]</title> hello' : 'x'))
    open.push(s)
    const port = await new Promise<number>((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)))
    const w = await see(port)
    expect(w.p).toMatchObject({ product: 'nginx', version: '1.18.0', app: 'Jenkins', title: 'Dashboard [Jenkins]' })
    expect(w.f[0].title).toContain('Jenkins opens without a sign-in')
  }, 15_000)
  it('asks MongoDB a well-formed question', () => {
    const m = mongoAsk()
    expect(m.readInt32LE(0)).toBe(m.length)
    expect(m.readInt32LE(12)).toBe(2013)
    expect(m.readInt32LE(21)).toBe(m.length - 21)
  })
  it('guesses what a machine is', () => {
    const h = (...p: number[]): { ip: string; ports: { port: number; service: string }[] } => ({ ip: '192.168.1.5', ports: p.map((port) => ({ port, service: '' })) })
    expect([guess(h(9100, 80)), guess(h(8006, 22)), guess(h(135, 445, 88)), guess(h(62078)), guess(h())]).toEqual(['Printer', 'Virtual machine host', 'Windows domain controller', 'iPhone or iPad', 'Answers, with nothing open'])
  })
})

describe('a whole network scan', () => {
  it('finds, names, compares with last time and reports', async () => {
    const ssh = await serve('SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n')
    const vnc = await serve('RFB 003.008\n', (d) => (d.startsWith('RFB') ? '\x01\x01' : null))
    const problems = { ssh: async () => ({ packages: [{ name: 'openssh', version: '1', ids: ['CVE-2024-6387'], worst: 'high' as const, fixedIn: '1:8.9p1-3ubuntu0.10', summary: 'regreSSHion' }], waiting: 0, skipped: 0 }), product: async () => null }
    const go = (ports: number[]): Promise<NetScan> => startNetScan({ input: 'home', ips: ['127.0.0.1'], every: false }, { ask: async () => '{"overall":"One machine \u2014 fix the screen.","machines":{"127.0.0.1":"Probably a Linux server","6.6.6.6":"x"},"next":["Set a password"]}', aiName: 'Claude', emit: () => undefined, problems, ports, first: ports }).done
    const one = await go([ssh, vnc])
    expect(one.error).toBeUndefined()
    expect(one.hosts[0]).toMatchObject({ guess: 'Linux server', ai: 'Probably a Linux server' })
    expect(one.findings.map((f) => f.severity)).toEqual(['critical', 'high'])
    expect(one.overall).toBe('One machine: fix the screen.')
    const two = await go([ssh])
    expect(two.previous).toBe(one.id)
    expect(two.gone[0]).toContain('without a password')
    expect(two.findings[0].fresh).toBe(false)
    expect(listNetScans()).toHaveLength(2)
    expect(netReportHtml(getNetScan(one.id))).not.toMatch(/[\u2013\u2014]/)
    expect(() => getNetScan('../x')).toThrow()
    expect(() => readAdvice('no', one)).toThrow()
  }, 30_000)
  it('looks a version up in the public list', async () => {
    const r = await lookUpProduct('nginx', '1.18.0', async (u) => {
      expect(decodeURIComponent(u)).toContain('cpe:2.3:a:f5:nginx:1.18.0:*')
      return { totalResults: 2, vulnerabilities: [{ cve: { id: 'CVE-1', metrics: { cvssMetricV31: [{ cvssData: { baseScore: 7.7 } }] } } }, { cve: { id: 'CVE-2', cisaExploitAdd: '2023', metrics: {} } }] }
    }, 0)
    expect(r).toEqual({ ids: ['CVE-2', 'CVE-1'], total: 2, worst: 'high', exploited: true })
    expect(await lookUpProduct('Something', '1.0')).toBeNull()
  })
})
