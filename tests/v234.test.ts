import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { isCodeLook } from '../src/main/idelooks'

describe('Laramac Code looks in 1.4.1', () => {
  it('only Hound, Spectrum and Ion remain', () => {
    for (const id of ['hound', 'spectrum', 'ion']) expect(isCodeLook(id)).toBe(true)
    expect(isCodeLook('aurora')).toBe(false)
  })
  it('the old looks move to the new ones when settings load', () => {
    const src = readFileSync('src/main/settings.ts', 'utf8')
    expect(src).toContain("was === 'orbit' ? 'spectrum' : was === 'aurora' ? 'ion' : 'hound'")
  })
  it('Spectrum and Ion are dark only', () => {
    const src = readFileSync('src/main/ide.ts', 'utf8')
    expect(src).toContain("st.codeLook === 'spectrum' || st.codeLook === 'ion'")
  })
  it('Outfit ships with the app, not only for development', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> }
    expect(pkg.dependencies['@fontsource-variable/outfit']).toBeTruthy()
  })
})
