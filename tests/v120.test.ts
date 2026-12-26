import { createServer, type Server } from 'http'
import { mkdtempSync, existsSync, readFileSync, writeFileSync, chmodSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { browserTests, mayLoad, payloads, type Visit } from '../src/main/browsercheck'
import { allToolsOff, askOpenCode, readEvents } from '../src/main/opencode'
import { shippedSkill, writeShippedSkills } from '../src/main/myreviewskills'
import { fieldNames, runWebCheck, showing } from '../src/main/webcheck'
import { explain } from '../src/shared/findingdetail'
import { findingSections } from '../src/main/outside'
import { SKILL_PACKS } from '../src/main/seckit/skillpacks'
import { SKILLS } from '../src/main/seckit/skills'

describe('1.20.0 findings say more', () => {
  const answer = { url: 'http://x.test/debug/users', status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: '{"users":[{"username":"ann","password":"hunter2"}]}', ms: 1 }
  const f = { id: '1', kind: 'access', severity: 'high' as const, title: 'T', url: answer.url, confidence: 'confirmed' as const, proof: showing(answer, ['Passwords are in the answer']) }

  it('keeps field names and never values', () => {
    expect(f.proof.fields).toEqual(['users', 'username', 'password'])
    expect(fieldNames('APP_KEY=base64:abc\nDB_PASSWORD=secret')).toEqual(['APP_KEY', 'DB_PASSWORD'])
    expect(fieldNames('<html><a data-x="secret">')).toEqual([])
    expect(JSON.stringify(f)).not.toContain('hunter2')
  })

  it('gives steps, impact and a recheck, on screen and in the report', () => {
    const x = explain(f)
    expect(x.steps[0]).toContain('do not sign in')
    expect(x.risk).toBeTruthy()
    expect(x.recheck).toContain('refused')
    const html = findingSections([f], 'http://x.test')
    for (const h of ['Steps to repeat', 'How to check it is fixed', 'Names in the answer']) expect(html).toContain(h)
    expect(html).not.toContain('hunter2')
  })
})

describe('1.20.0 the browser only reads', () => {
  const origin = 'http://x.test'
  const req = (url: string, method = 'GET', resourceType = 'xhr') => mayLoad({ url, method, resourceType }, origin)

  it('stops writes, sign-outs and data to elsewhere', () => {
    expect(req(`${origin}/api/list`)).toBe(true)
    expect(req(`${origin}/api/list`, 'POST')).toBe(false)
    expect(req(`${origin}/logout`, 'GET', 'mainFrame')).toBe(false)
    expect(req('https://cdn.example.com/react.js', 'GET', 'script')).toBe(true)
    expect(req('https://evil.example.com/collect', 'GET', 'xhr')).toBe(false)
    expect(req('wss://x.test/live', 'GET', 'webSocket')).toBe(false)
  })

  it('reports a marker only when it ran twice', async () => {
    let n = 0
    const visit: Visit = async (url, _who, mark) => ({ ran: mark !== '__lmnone' && url.includes('/dom') && url.includes('q=') && ++n > 0, links: url.endsWith('/') ? ['/dom?q=1', '/logout'] : [], asked: [], text: 10 })
    const w = { client: { origin }, read: { out: new Map([[`${origin}/`, { status: 200, headers: new Headers({ 'content-type': 'text/html' }) }]]), a: new Map(), b: new Map() } }
    const r = await browserTests(w as never, visit)
    expect(r.findings.map((f) => f.title)).toEqual(['A link can run script in /dom (q)'])
    expect(r.opened).toEqual([`${origin}/dom?q=1`])
    expect(payloads(`${origin}/a?next=/`, '__lm1').map((p) => p.url).join(' ')).toContain('javascript%3Awindow.__lm1%3D1')
  })
})

describe('1.20.0 encoded markers and names', () => {
  let server: Server
  let url = ''
  beforeAll(async () => {
    server = createServer((q, r) => {
      const u = new URL(q.url!, 'http://h')
      const html = (s: string): void => void r.writeHead(200, { 'Content-Type': 'text/html' }).end(s)
      // Escapes the plain marker, but decodes a second time afterwards.
      if (u.pathname === '/search') return html(`<p>${decodeURIComponent((u.searchParams.get('q') ?? '').replace(/</g, '&lt;').replace(/"/g, '&quot;'))}</p>`)
      if (u.pathname === '/') return html('<a href="/search?q=shoes">Search</a>')
      if (u.pathname === '/admin') return html('<h1>Administration</h1><p>orders staff settings</p>')
      if (u.pathname === '/backup.sql') return void r.writeHead(200, { 'Content-Type': 'application/sql' }).end('CREATE TABLE t (id int);')
      r.writeHead(404).end('no')
    })
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
  })
  afterAll(() => void server.close())

  it('finds what a second decoding lets through, and pages nothing links to', async () => {
    const r = await runWebCheck({ url, local: { port: Number(new URL(url).port) } }, { people: {}, depth: 'full' }, { step: () => undefined, line: () => undefined, cancelled: () => false, pause: 0 })
    const titles = r.findings.map((f) => f.title)
    expect(titles).toContain('Text written as codes gets past the escaping in /search (q)')
    expect(titles).toContain('/admin opens for a stranger')
    expect(titles.some((t) => /backup\.sql/.test(t))).toBe(true)
  }, 60_000)
})

describe('1.20.0 OpenCode answers without tools', () => {
  it('trusts it only when every tool is off', () => {
    expect(allToolsOff('{"tools":{"bash":false,"read":false}}')).toBe(true)
    expect(allToolsOff('{"tools":{"bash":true,"read":false}}')).toBe(false)
    expect(allToolsOff('{"tools":{}}')).toBe(false)
    expect(allToolsOff('broken')).toBe(false)
    expect(readEvents('{"type":"step_start"}\n{"type":"text","part":{"type":"text","text":"Hello"}}')).toBe('Hello')
    expect(() => readEvents('{"type":"tool_use","part":{"type":"tool"}}')).toThrow(/tool/)
  })

  it('sends nothing when a tool is on', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oc-'))
    const bin = join(dir, 'opencode')
    writeFileSync(bin, `#!/bin/sh\nif [ "$1" = debug ]; then echo '{"tools":{"bash":true}}'; else touch ${dir}/asked; fi\n`)
    chmodSync(bin, 0o755)
    await expect(askOpenCode('hi', '', undefined, 1, bin)).rejects.toThrow(/nothing was sent/)
    expect(existsSync(join(dir, 'asked'))).toBe(false)
  })
})

describe('1.20.0 skills', () => {
  it('ships both review methods beside the existing ones, and lists the web pack', () => {
    const root = mkdtempSync(join(tmpdir(), 'skills-'))
    writeShippedSkills(root)
    for (const n of ['full-code-review', 'full-code-retest']) {
      expect(SKILLS[n]).toBeUndefined()
      expect(readFileSync(join(root, 'skills', n, 'SKILL.md'), 'utf8')).toContain(`name: "${n}"`)
    }
    expect(shippedSkill('---\nname: a\n---\nBody')).toContain('you only read')
    expect(SKILL_PACKS.find((p) => p.id === 'mayan')?.pick).toEqual(['web-security'])
  })
})
