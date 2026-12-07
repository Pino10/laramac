import { describe, expect, it } from 'vitest'
import { newestOffered } from '../src/main/versions'

describe('which PHP line is offered', () => {
  const build = (v: string) => ({ version: v })
  it('skips a brand new line that has no build yet', () => {
    expect(newestOffered({ '8.5': build('8.5.13'), '8.4': build('8.4.28') }, { '8.6': '8.6.0', '8.5': '8.5.13' })).toBe('8.5')
  })
  it('offers the new line as soon as it has a build', () => {
    expect(newestOffered({ '8.6': build('8.6.0'), '8.5': build('8.5.13') }, { '8.6': '8.6.0' })).toBe('8.6')
  })
  it('falls back to what php.net lists when no build exists at all', () => {
    expect(newestOffered({}, { '8.5': '8.5.13', '8.4': '8.4.28' })).toBe('8.5')
    expect(newestOffered({}, {})).toBeUndefined()
  })
})
