import { tmpdir } from 'os'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {} }))
import { mailFindings, missingHeaders, outsideReportHtml, pageFindings, plainHttpFindings, type Lookup } from '../src/main/outside'
import { pageInfo } from '../src/main/seckit/recon'
import type { ReconDetail } from '../src/shared/types'

const no = (code = 'ENODATA'): never => {
  throw Object.assign(new Error(code), { code })
}
const look = (mx: string[] | null, txt: Record<string, string>, code = 'ENODATA', caa: string[] = []): Lookup => ({
  mx: async () => (mx ? mx.map((exchange) => ({ exchange })) : no(code)),
  txt: async (h) => (txt[h] ? [[txt[h].slice(0, 5), txt[h].slice(5)]] : no(code)),
  caa: async (h) => (caa.includes(h) ? [{}] : no(code))
})
const titles = async (d: string, l: Lookup): Promise<string[]> => (await mailFindings(d, l)).findings.map((f) => `${f.severity}: ${f.title}`)

describe('e-mail in your name', () => {
  it('finds a domain anyone can forge', async () => {
    const t = await titles('shop.com.gh', look(['mx1'], {}))
    expect(t[0]).toBe('medium: Anyone can send e-mail that looks like it comes from shop.com.gh')
    expect(t.join()).toContain('does not say which servers')
    expect(t.join()).toContain('Any certificate company')
  })
  it('says nothing about a protected one', async () => {
    expect(await titles('a.com', look(['mx1'], { 'a.com': 'v=spf1 include:x -all', '_dmarc.a.com': 'v=DMARC1; p=reject', '_mta-sts.a.com': 'v=STSv1; id=1' }, 'ENODATA', ['a.com']))).toEqual([])
  })
  it('never turns a silent DNS server into a finding', async () => {
    const r = await mailFindings('a.com', look(null, {}, 'ETIMEOUT'))
    expect(r.findings).toEqual([])
    expect(r.note).toContain('nothing is claimed')
  })
  it('reads the policy, the subdomain policy and an open SPF', async () => {
    expect((await titles('a.com', look(['m'], { 'a.com': 'v=spf1 +all', '_dmarc.a.com': 'v=DMARC1; p=none' }, 'ENODATA', ['a.com']))).slice(0, 2)).toEqual(['medium: Forged e-mail from a.com is reported but still delivered', 'medium: The SPF record of a.com approves every server in the world'])
    expect(await titles('x.a.com', look([], { '_dmarc.a.com': 'v=DMARC1; p=reject; sp=none' }, 'ENODATA', ['a.com']))).toEqual(['low: Forged e-mail from x.a.com is reported but still delivered'])
    expect(await titles('x.a.com', look([], { '_dmarc.a.com': 'v=DMARC1; p=reject' }, 'ENODATA', ['a.com']))).toEqual([])
    expect((await titles('a.com', look(['m'], { 'a.com': 'v=spf1 include:x ~all', '_dmarc.a.com': 'v=DMARC1; p=reject' }, 'ENODATA', ['a.com']))).join()).not.toContain('approves every')
  })
})

const html = { 'content-type': 'text/html' }
const pg = (url: string, h: [string, string][], status = 200): ReturnType<typeof pageInfo> => pageInfo(url, status, new Headers([...Object.entries(html), ...h] as [string, string][]), '<title>x</title>', 5)

describe('how pages protect visitors', () => {
  it('counts framing as covered by frame-ancestors, and HSTS only on https', () => {
    expect(missingHeaders(pg('https://a.com/', [['content-security-policy', "frame-ancestors 'self'"]]))).toEqual(['strict-transport-security', 'x-content-type-options'])
    expect(missingHeaders(pg('http://a.test/', []))).not.toContain('strict-transport-security')
  })
  it('reports each host once, and leaves the form token alone', () => {
    const ck: [string, string][] = [['set-cookie', 'XSRF-TOKEN=abc; Secure'], ['set-cookie', 'laravel_session=topsecret; Path=/']]
    const f = pageFindings([pg('https://a.com/', ck), pg('https://a.com/b', ck), pg('https://a.com/404', ck, 404)])
    expect(f.map((x) => x.kind)).toEqual(['headers', 'cookies'])
    expect(f[1]).toMatchObject({ severity: 'medium' })
    expect(f[1].description).toContain('laravel_session without Secure and HttpOnly')
    expect(f[1].description).not.toContain('XSRF')
    expect(JSON.stringify(f)).not.toContain('topsecret')
  })
  it('checks that http moves on to https', async () => {
    const get = (async (u: string) => (u.includes('good') ? new Response(null, { status: 301, headers: { location: 'https://good.com/' } }) : new Response('hi'))) as unknown as typeof fetch
    const h = (host: string, s = 'https'): { host: string; live: { url: string; status: number } } => ({ host, live: { url: `${s}://${host}/`, status: 200 } })
    const f = await plainHttpFindings([h('good.com'), h('bad.com'), h('none.com', 'http')], get)
    expect(f.map((x) => [x.title, x.confidence])).toEqual([['bad.com still answers without encryption', 'confirmed'], ['none.com answered over http and not over https', 'possible']])
  })
})

describe('the report', () => {
  it('has every part, escapes what sites say, and claims nothing it did not do', async () => {
    const pages = [pg('https://a.com/', [])]
    const { findings } = await mailFindings('a.com', look(['m'], {}))
    const d = { id: 'x', domain: 'a.com', depth: 'standard', createdAt: '2026-12-25T10:00:00Z', status: 'done', steps: [{ id: 'crtsh', label: 'Certificates', status: 'failed', detail: 'busy' }], findings: [...findings, ...pageFindings(pages), { id: 'z', kind: 'endpoint', severity: 'info', title: '<script>x</script> \u2014 y' }], hosts: [{ host: 'a.com', ips: [], sources: [], live: { url: 'https://a.com/', status: 200, title: '<b>hi', tech: ['PHP'] } }], js: [], endpoints: [], params: [], urls: 0 } as unknown as ReconDetail
    const h = outsideReportHtml(d, pages)
    for (const w of ['Observation', 'Evidence captured', 'Attacker view', 'Risk', 'How to reproduce', 'Remediation', 'We did not exploit anything', 'Certificates: did not finish (busy)', 'dig +short TXT _dmarc.a.com']) expect(h).toContain(w)
    expect(h).not.toContain('<script>')
    expect(h).not.toMatch(/[\u2013\u2014]/)
    expect(h.indexOf('F1: Anyone can send')).toBeGreaterThan(0)
    expect(h).toContain('<ol><li>Publish a TXT record')
    const { writeFileSync } = await import('fs')
    writeFileSync(`${tmpdir()}/outside-sample.html`, h)
  })
})
