import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { explainUpdateError, needsFreshVendor } from '../src/main/updatehelp'

// Composer output from a real failed run (the terminal wraps the path across lines).
const GIT = `  - Upgrading phpmailer/phpmailer (v6.12.0 => v7.5.0):
Update of phpmailer/phpmailer failed
In GitDownloader.php line 155:
The .git directory is missing from /Users/badpino/www/insulytics/vendor/php
mailer/phpmailer, see https://getcomposer.org/commit-deps for more informat
ion`

describe('Source installs without .git (1.5.1)', () => {
  it('recognises the error even when the line is wrapped', () => {
    expect(needsFreshVendor(GIT)).toBe(true)
    expect(needsFreshVendor('Your requirements could not be resolved')).toBe(false)
    expect(explainUpdateError(GIT).hint).toMatch(/vendor folder/)
  })
  it('the update rebuilds vendor once, only with a lock file, and prefers dist downloads', () => {
    const src = readFileSync('src/main/index.ts', 'utf8')
    expect(src).toContain('needsFreshVendor((e as Error).message)')
    expect(src).toContain("existsSync(join(site.path, 'composer.lock'))")
    expect(src).toContain("'--prefer-dist'")
    expect(src).toContain("rmSync(join(site.path, 'vendor')")
  })
})
