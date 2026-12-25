import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {} }))
import { huntPrompt, mergeOmega } from '../src/main/omegacore'
import { omegaMarkdown, omegaReportHtml } from '../src/main/omegareport'
import { setRoot } from '../src/main/paths'
import { chooseAsset, ensureScanners, packageLine, parseBetterleaks, parseOpengrep, parseOsv, scanCode, SCANNERS, scannerPath } from '../src/main/scanners'

const tmp = (): string => mkdtempSync(join(tmpdir(), 'v243-'))
const fx = (n: string): string => readFileSync(join(__dirname, 'fixtures', n), 'utf8')
const def = (id: string): (typeof SCANNERS)[number] => SCANNERS.find((s) => s.id === id)!
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))

describe('Laramac’s own scanners', () => {
  it('never look in MacSec’s folder', () => {
    for (const f of walk('src/main').filter((x) => /\.(ts|cjs)$/.test(x))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/'MacSec', 'tools'|MacSec\/tools/)
  })
  it('pick the file for this Mac, and refuse one without a fingerprint', () => {
    const d = `sha256:${'a'.repeat(64)}`
    const a = (...n: string[]): { name: string; browser_download_url: string; digest: string }[] => n.map((name) => ({ name, browser_download_url: `u/${name}`, digest: d }))
    expect(chooseAsset(def('opengrep'), a('opengrep_osx_arm64.sig', 'opengrep_linux_x86', 'opengrep_osx_x86', 'opengrep_osx_arm64'), 'arm64')).toEqual({ url: 'u/opengrep_osx_arm64', name: 'opengrep_osx_arm64', sha: 'a'.repeat(64) })
    expect(chooseAsset(def('opengrep'), a('opengrep_osx_x86', 'opengrep_osx_arm64'), 'x64').name).toBe('opengrep_osx_x86')
    expect(chooseAsset(def('betterleaks'), a('checksums.txt', 'betterleaks_2.0.3_linux_arm64.tar.gz', 'betterleaks_2.0.3_darwin_arm64.tar.gz'), 'arm64').name).toBe('betterleaks_2.0.3_darwin_arm64.tar.gz')
    expect(chooseAsset(def('osv-scanner'), a('osv-scanner_darwin_amd64', 'osv-scanner_darwin_arm64'), 'arm64').name).toBe('osv-scanner_darwin_arm64')
    expect(() => chooseAsset(def('opengrep'), [{ name: 'opengrep_osx_arm64', browser_download_url: 'u' }], 'arm64')).toThrow(/no fingerprint/)
    expect(() => chooseAsset(def('opengrep'), a('opengrep_linux_x86'), 'arm64')).toThrow(/no download for this Mac/)
  })
  it('read real reports, without a value ever coming through', () => {
    const b = parseBetterleaks(fx('v243/betterleaks.json'), '/proj')!
    expect(b).toHaveLength(2)
    expect(b[0]).toMatch(/^\[Betterleaks\] a\.php:6 aws-access-token: /)
    expect(b.join()).not.toMatch(/AKIA|ghp_/)
    const p = parseOsv(fx('v243/osv.json'), '/proj')!
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ name: 'tecnickcom/tcpdf', version: '6.2.0', file: 'composer.lock', score: 9.8, fixedIn: '6.8.0' })
    expect(packageLine(p[0])).toMatch(/3 published problems .*worst score 9\.8, fixed in 6\.8\.0/)
    const o = parseOpengrep(fx('v26/semgrep.json'), '/tmp/pst')!
    expect(o.length).toBeGreaterThan(0)
    expect(o[0]).toMatch(/^\[Opengrep \w+\] [^/].*:\d+ /)
  })
  it('tell a broken report from an empty one', () => {
    expect(parseOpengrep('', '/p')).toBeNull()
    expect(parseOpengrep('{"results":[]}', '/p')).toEqual([])
    expect(parseBetterleaks('{}', '/p')).toBeNull()
    expect(parseOsv('oops', '/p')).toBeNull()
  })
  it('never ask a provider whether a key works', () => {
    const src = readFileSync('src/main/scanners.ts', 'utf8')
    expect(src).toContain("'--redact'")
    expect(src).not.toMatch(/'--validate'|'--analyze'|'-v'|'-a'/)
  })
  it('say what could not run and carry on', async () => {
    setRoot(tmp())
    const problems = await ensureScanners(() => undefined, async () => {
      throw new Error('no internet')
    })
    expect(problems).toHaveLength(3)
    const r = await scanCode(tmp(), () => undefined, { ensure: async () => problems })
    expect(r).toMatchObject({ lines: [], packages: [], ran: [] })
    expect(r.problems[0]).toBe('Opengrep did not run: no internet')
  })
  // The real tools, when this machine has them.
  it.runIf(existsSync('/tmp/sc/bin/osv-scanner') && existsSync('/tmp/sc/bin/betterleaks'))('run for real on a small project', async () => {
    setRoot(tmp())
    const { copyFileSync } = await import('fs')
    mkdirSync(join(scannerPath('opengrep'), '..'), { recursive: true })
    for (const b of ['betterleaks', 'osv-scanner'] as const) copyFileSync(`/tmp/sc/bin/${b}`, scannerPath(b))
    const root = tmp()
    writeFileSync(join(root, 'composer.lock'), JSON.stringify({ packages: [{ name: 'tecnickcom/tcpdf', version: '6.2.0' }], 'packages-dev': [] }))
    writeFileSync(join(root, 'a.php'), `<?php $k = "${'ghp_'}1234567890abcdefghijklmnopqrstuvwx12";`)
    const r = await scanCode(root, () => undefined, { ensure: async () => [] })
    expect(r.packages.map((p) => p.name)).toEqual(['tecnickcom/tcpdf'])
    expect(r.lines.some((l) => l.startsWith('[Betterleaks] a.php:1'))).toBe(true)
    expect(r.lines.join()).not.toContain('ghp_1234')
    expect(readdirSync(root).sort()).toEqual(['a.php', 'composer.lock'])
    const none = await scanCode(tmp(), () => undefined, { ensure: async () => [] })
    expect(none.problems).toEqual([])
    expect(none.ran.find((x) => x.name === 'OSV-Scanner')?.result).toMatch(/No lock files/)
  }, 120_000)
})

describe('Omega and the scanners', () => {
  const pkg = parseOsv(fx('v243/osv.json'), '/proj')!
  it('are told that hints are only hints', () => {
    const p = huntPrompt({ name: 'x', stack: ['PHP'], scanners: ['[Opengrep ERROR] a.php:1 x: y'], previous: false, skills: '' })
    expect(p).toContain('only hints')
    expect(p).toContain('"lead"')
    expect(huntPrompt({ name: 'x', stack: [], scanners: [], previous: false, skills: '' })).not.toContain('These scanners already ran')
  })
  it('says how each problem was found, and credits only a scanner that ran', () => {
    const work = tmp()
    const project = tmp()
    writeFileSync(join(project, 'a.php'), 'one\ntwo\n')
    const f = (id: string, lead: unknown): object => ({ id, title: `T${id}`, severity: 'high', file: 'a.php', line: 1, description: 'd', impact: 'i', recommendation: ['r'], result: 'read-only', lead })
    writeFileSync(join(work, 'findings.json'), JSON.stringify([f('F1', 'opengrep hint'), f('F2', null), f('F3', 'Betterleaks')]))
    writeFileSync(join(work, 'recheck.json'), JSON.stringify({ summary: 's', results: ['F1', 'F2', 'F3'].map((id) => ({ id, verdict: 'confirmed' })) }))
    const r = mergeOmega(work, project, false, { ran: [{ name: 'Opengrep', what: 'w', result: '1 hint' }], packages: pkg, problems: ['Betterleaks did not finish'] })
    expect(r.findings.map((x) => [x.id, x.lead])).toEqual([['F1', 'Opengrep'], ['F2', undefined], ['F3', undefined]])
    expect(r.tests[0].name).toBe('Opengrep')
    expect(r.problems).toContain('Betterleaks did not finish')
    const meta = { name: 'x', when: new Date(), reviewer: 'Claude', files: 1, secrets: [], swapped: 0 }
    const md = omegaMarkdown(r, meta)
    expect(md).toContain('Opengrep pointed at it, and the reviewers checked it')
    expect(md).toContain('By the reviewers themselves, not by a scanner')
    expect(md).toMatch(/Packages with published problems\n- tecnickcom\/tcpdf 6\.2\.0 .*Update to 6\.8\.0 or newer/)
    expect(md).toContain('1 package has published problems')
    expect(omegaReportHtml(r, meta)).toContain('Update to 6.8.0 or newer')
    expect(omegaMarkdown(mergeOmega(work, project, false), meta)).not.toContain('Packages with published')
  })
})

describe('nothing is lost again', () => {
  it('the domain check can be opened, and pages start at their top', () => {
    expect(readFileSync('src/renderer/src/pages/Security.tsx', 'utf8')).toContain('<Recon embedded />')
    expect(readFileSync('src/renderer/src/App.tsx', 'utf8')).toContain('className="scroll" key={page}')
  })
})
