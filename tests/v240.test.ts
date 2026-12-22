import { describe, expect, it } from 'vitest'
import { explainUpdateError } from '../src/main/updatehelp'

// Composer 2.10 output for soam (the real message, shortened).
const TCPDF = `Your requirements could not be resolved to an installable set of packages.
Problem 1
- Root composer.json requires tecnickcom/tcpdf ^6.11, found tecnickcom/tcpdf[6.11.0, ..., 6.11.4] but these were not loaded, because they are affected by security advisories ("PKSA-2q83-1815-s24b"). Go to https://packagist.org/security-advisories/ to find advisory details. To ignore the advisories, add their IDs to the "policy.advisories.ignore-id" config.`

describe('security advisory hint', () => {
  const e = explainUpdateError(TCPDF)
  it('names the real package, the range it asked for and the advisory', () => {
    expect(e.packages).toEqual(['tecnickcom/tcpdf'])
    expect(e.hint).toContain('tecnickcom/tcpdf ^6.11')
    expect(e.hint).toContain('PKSA-2q83-1815-s24b')
  })
  it('offers both ways forward and never says to turn blocking off', () => {
    expect(e.hint).toMatch(/newer major version of tecnickcom\/tcpdf/)
    expect(e.hint).toMatch(/config\.policy\.advisories\.ignore-id/)
    expect(e.hint).toMatch(/Do not turn security blocking off/)
    expect(e.hint).not.toMatch(/\^6\.9/)
  })
})
