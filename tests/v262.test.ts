import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp/laramac-v262', getVersion: () => '1.17.0', isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false }, shell: {}, dialog: {}, net: {}, BrowserWindow: class {} }))

import { apiReportHtml, masked, outsideHosts, runApiScan } from '../src/main/apiscan'
import { emptyRequest } from '../src/main/apiclient'
import { plainSummary } from '../src/main/remote/serverscan'
import type { ApiCollection, ApiRequest, ApiResponse } from '../src/shared/types'

const vars = [{ key: 'base', value: 'http://127.0.0.1:9', enabled: true }]
const req = (id: string, path: string, over: Partial<ApiRequest> = {}): ApiRequest => ({ ...emptyRequest(id), id, url: `{{base}}${path}`, ...over })
const col: ApiCollection = {
  id: 'c',
  name: 'Demo',
  requests: [
    req('me', '/me', { auth: { type: 'bearer', token: 'real-token', user: '', pass: '' } }),
    req('admin', '/admin?key=sekret'),
    req('delete', '/users/1', { method: 'DELETE', auth: { type: 'bearer', token: 'real-token', user: '', pass: '' } })
  ]
}

const sent: ApiRequest[] = []
const send = async (r: ApiRequest): Promise<ApiResponse> => {
  sent.push(r)
  const url = r.url.replace('{{base}}', 'http://127.0.0.1:9')
  const path = new URL(url).pathname
  const signed = r.auth.type !== 'none'
  const lies = r.headers.some((h) => h.key === 'X-Forwarded-For')
  const status = path === '/me' ? (signed ? 200 : 401) : path === '/admin' ? (lies ? 200 : 403) : 404
  return { status, statusText: '', headers: [['content-type', 'application/json']], contentType: 'application/json', body: status === 200 ? '{"ok":true}' : '{}', url, timeMs: 1, size: 2, tests: [] } as unknown as ApiResponse
}

describe('API security test', () => {
  it('never sends a request that could change data, and keeps no values from addresses', async () => {
    sent.length = 0
    const s = await runApiScan({ collection: col, vars, from: 'outside', send, pause: 0 })
    expect(sent.every((r) => ['GET', 'HEAD', 'OPTIONS'].includes(r.method))).toBe(true)
    expect(s.rows.find((r) => r.method === 'DELETE')?.note).toMatch(/Not sent/)
    expect(JSON.stringify(s)).not.toMatch(/sekret|real-token/)
    expect(apiReportHtml(s)).not.toMatch(/sekret|real-token|—/)
  })

  it('does not open a GET whose address says it deletes', async () => {
    sent.length = 0
    const s = await runApiScan({ collection: { id: 'c', name: 'D', requests: [req('d', '/users/1/delete')] }, vars, from: 'outside', send, pause: 0 })
    expect(s.rows[0].note).toMatch(/Not sent/)
    expect(sent.some((r) => r.method === 'GET' && r.url.includes('delete'))).toBe(false)
  })

  it('finds a made-up sign-in being accepted and a header that fools the address list', async () => {
    const s = await runApiScan({ collection: col, vars, from: 'inside', send, pause: 0 })
    const titles = s.findings.map((f) => f.title)
    expect(titles).toContain('It accepts a made-up sign-in')
    expect(titles).toContain('The address list can be fooled with a header')
    expect(s.findings[0].severity).toBe('critical')
  })

  it('asks for permission only for hosts that are not yours', () => {
    expect(outsideHosts(col, vars)).toEqual([])
    expect(outsideHosts(col, [{ key: 'base', value: 'https://api.example.com', enabled: true }])).toEqual(['api.example.com'])
    expect(masked('https://x.test/a?token=abc&n=1')).toBe('https://x.test/a?token&n')
  })
})

describe('server scan without AI', () => {
  it('says what to do first and what belongs together', () => {
    const s = plainSummary([
      { severity: 'medium', title: 'No fail2ban to stop guessing' },
      { severity: 'high', title: 'Signing in with a password is allowed' }
    ])
    expect(s).toMatch(/1 of 2 findings is serious/)
    expect(s).toMatch(/Start with: Signing in with a password/)
    expect(s).toMatch(/belong together/)
    expect(plainSummary([])).toMatch(/Nothing/)
  })
})
