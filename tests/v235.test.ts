import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

describe('Sites: Terminal in the site folder (1.4.3)', () => {
  const main = readFileSync('src/main/index.ts', 'utf8')
  const term = readFileSync('src/main/integrations.ts', 'utf8')
  it('the channel validates the folder and uses the site’s own PHP and Composer', () => {
    const i = main.indexOf("handle('sites:open-terminal'")
    const block = main.slice(i, i + 900)
    expect(block).toContain('sitePath(path)')
    expect(block).toContain('siteCmdEnv(site).PATH')
    expect(block).toContain('composerPhar()')
  })
  it('Terminal gets a composer that runs on the site’s PHP, with quoted paths and no user text', () => {
    expect(term).toContain('composer() {')
    expect(term).toContain('shellQuote(join(site.phpDir')
  })
  it('the list, gallery and menu all offer it', () => {
    expect(readFileSync('src/renderer/src/pages/Sites.tsx', 'utf8').match(/sites:open-terminal/g)?.length).toBeGreaterThanOrEqual(2)
    expect(readFileSync('src/renderer/src/components/SiteExtras.tsx', 'utf8')).toContain('sites:open-terminal')
    expect(readFileSync('src/renderer/src/pages/SitePage.tsx', 'utf8')).toContain('sites:open-terminal')
  })
  it('a gallery card opens the site page, not the live site', () => {
    expect(readFileSync('src/renderer/src/components/SiteExtras.tsx', 'utf8')).toContain('onClick={() => onOpenSite(s.name)}')
  })
})

describe('Sites: the ... menu is never clipped (1.4.4)', () => {
  const css = readFileSync('src/renderer/src/theme.css', 'utf8')
  it('no content-visibility on cards and rows, which clips a menu that hangs below them', () => {
    expect(css).not.toMatch(/\.(gal-card|site-row)[^{]*\{[^}]*content-visibility/)
  })
  it('a card with an open menu sits above the next ones, and menus are solid', () => {
    expect(css).toContain('.gal-card:has(.menu)')
    expect(css).toMatch(/\.menu\.glass[^{]*\{[^}]*background: #16161a !important/)
  })
})
