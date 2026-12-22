import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { composerRequireGroups, declaredPackages, mergePackages, parseComposerAudit, parseNpmAudit } from '../src/main/projectpackages'
import { parseComposerOutdated } from '../src/main/hub'

const dir = mkdtempSync(join(tmpdir(), 'pp-'))
const put = (f: string, v: unknown): void => writeFileSync(join(dir, f), JSON.stringify(v))
put('composer.json', { require: { php: '^8.2', 'ext-gd': '*', 'tecnickcom/tcpdf': '^6.11' }, 'require-dev': { 'phpunit/phpunit': '^11' } })
put('composer.lock', { packages: [{ name: 'tecnickcom/tcpdf', version: '6.11.2' }], 'packages-dev': [{ name: 'phpunit/phpunit', version: 'v11.0.0' }] })
put('package.json', { dependencies: { left: '^1', '../evil': '1' } })
mkdirSync(join(dir, 'node_modules', 'left'), { recursive: true })
put('node_modules/left/package.json', { version: '1.0.0' })

// Composer 2.10 reports, shortened.
const OUTDATED = JSON.stringify({ installed: [{ name: 'tecnickcom/tcpdf', version: '6.11.2', latest: '7.0.34', 'latest-status': 'update-possible' }] })
const AUDIT = JSON.stringify({ advisories: { 'tecnickcom/tcpdf': [{ advisoryId: 'PKSA-2q83-1815-s24b', title: 'SSRF through remote resources', link: 'https://github.com/advisories/GHSA-w76r-cf73-c2vx', severity: 'medium' }] }, abandoned: [] })

describe('project packages', () => {
  const declared = declaredPackages(dir)
  it('lists direct packages with installed versions, skipping php, extensions and odd names', () => {
    expect(declared.map((p) => [p.name, p.installed, p.dev])).toEqual([
      ['phpunit/phpunit', '11.0.0', true],
      ['tecnickcom/tcpdf', '6.11.2', false],
      ['left', '1.0.0', false]
    ])
  })
  it('adds the newer version and the warning', () => {
    const all = mergePackages(declared, { composer: parseComposerOutdated(OUTDATED), npm: null }, { composer: parseComposerAudit(AUDIT), npm: null })
    const tcpdf = all.find((p) => p.name === 'tecnickcom/tcpdf')!
    expect([tcpdf.status, tcpdf.latest, tcpdf.advisories[0].id]).toEqual(['major', '7.0.34', 'PKSA-2q83-1815-s24b'])
    expect(all.find((p) => p.name === 'phpunit/phpunit')!.status).toBe('current')
    // No report means we do not claim it is up to date.
    expect(all.find((p) => p.name === 'left')!.status).toBe('unknown')
  })
  it('reads empty and broken reports honestly', () => {
    expect(parseComposerAudit('{"advisories":[]}')!.size).toBe(0)
    expect(parseComposerAudit('curl error 6')).toBeNull()
    expect(parseNpmAudit('{"error":{"code":"ENOLOCK"}}')).toBeNull()
    expect(parseNpmAudit('{"vulnerabilities":{"left":{"severity":"moderate","via":[{"source":1,"title":"Bad","url":"javascript:x","severity":"moderate"}]}}}')!.get('left')![0]).toEqual({ id: '1', title: 'Bad', link: null, severity: 'medium' })
  })
  it('keeps a development package in require-dev', () => {
    expect(composerRequireGroups(dir, [{ name: 'tecnickcom/tcpdf', latest: '7.0.34' }, { name: 'phpunit/phpunit', latest: 'v12.1.0' }])).toEqual([
      { dev: false, specs: ['tecnickcom/tcpdf:^7.0.34'] },
      { dev: true, specs: ['phpunit/phpunit:^12.1.0'] }
    ])
  })
})
