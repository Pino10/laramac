import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { setRoot } from '../src/main/paths'
import { dropNote, noteForRestart, takeNote } from '../src/main/omegaresume'

describe('a review that was running during an update', () => {
  it('is carried on once, and only soon after', () => {
    const d = mkdtempSync(join(tmpdir(), 'resume-'))
    setRoot(d)
    noteForRestart('shop-2026')
    expect(takeNote()).toBe('shop-2026')
    expect(takeNote()).toBeNull()
    noteForRestart('shop-2026', Date.now() - 2 * 60 * 60_000)
    expect(takeNote()).toBeNull()
    noteForRestart('shop-2026')
    dropNote()
    expect(takeNote()).toBeNull()
    rmSync(d, { recursive: true, force: true })
  })
})
