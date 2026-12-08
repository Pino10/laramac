import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { explainUpdateError, friendlyUpdateError } from '../src/main/updatehelp'

// Composer 2.9 output when every allowed version has a known security problem (shape from a real run).
const BLOCKED = `Composer could not detect the root package (insulytics/site) version, defaulting to '1.0.0'. See https://getcomposer.org/root-version
Loading composer repositories with package information
Updating dependencies
Your requirements could not be resolved to an installable set of packages.

  Problem 1
    - Root composer.json requires phpmailer/phpmailer ^6.9 -> satisfiable by phpmailer/phpmailer[v6.9.0, ..., v6.12.0] but these were not loaded, because they are affected by security advisories ("PKSA-b33s-bn63-h4tb"). Go to https://packagist.org/security-advisories/ to find advisory details.`

describe('Update errors in plain words (1.5.0)', () => {
  it('explains a Composer security block and names the package', () => {
    const e = explainUpdateError(BLOCKED)
    expect(e.hint).toMatch(/known security problem/)
    expect(e.packages).toEqual(['phpmailer/phpmailer'])
  })
  it('explains a missing extension and out of memory', () => {
    expect(explainUpdateError('phpmailer/phpmailer requires ext-ctype * -> it is missing from your system.').hint).toMatch(/ctype/)
    expect(explainUpdateError('Allowed memory size of 134217728 bytes exhausted').hint).toMatch(/memory/)
  })
  it('leaves unknown output alone and keeps the reason, not just the first 400 characters', () => {
    expect(explainUpdateError('boom').hint).toBeNull()
    const out = friendlyUpdateError(BLOCKED)
    expect(out.startsWith('Composer will not install phpmailer/phpmailer')).toBe(true)
    expect(out).toContain('PKSA-b33s-bn63-h4tb')
    expect(friendlyUpdateError('x'.repeat(5000)).length).toBeLessThan(1600)
  })
  it('the failed-update note is no longer cut at 400 characters', () => {
    expect(readFileSync('src/main/index.ts', 'utf8')).toContain('friendlyUpdateError((e as Error).message)')
  })
})

describe('Site notes, PHP update banner and Fix all (1.5.0)', () => {
  it('notes are validated in the main process and capped', () => {
    const src = readFileSync('src/main/index.ts', 'utf8')
    const i = src.indexOf("handle('site:set-notes'")
    const block = src.slice(i, i + 400)
    expect(block).toContain('siteByName(name)')
    expect(block).toContain("typeof text !== 'string'")
    expect(block).toContain('50_000')
  })
  it('the site page has a Notes tab and Overview has the PHP banner and Fix all', () => {
    expect(readFileSync('src/renderer/src/pages/SitePage.tsx', 'utf8')).toContain("tabs: ['overview', 'notes']")
    expect(readFileSync('src/renderer/src/pages/Dashboard.tsx', 'utf8')).toContain('<PhpUpdateBanner />')
    expect(readFileSync('src/renderer/src/components/Doctor.tsx', 'utf8')).toContain('Fix all')
  })
})
