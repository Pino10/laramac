/**
 * An update restarts Laramac in the middle of a review. The update leaves a short note of which review
 * was running, and the new Laramac carries it on. Only an update does this: quitting by hand leaves the
 * review paused, so nothing uses your Claude limit without you.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { dirs } from './paths'

const note = (): string => join(dirs.root(), 'resume-omega.json')
const FRESH = 60 * 60_000

export function noteForRestart(id: string, at = Date.now()): void {
  writeFileSync(note(), JSON.stringify({ id, at }), { mode: 0o600 })
}
export const dropNote = (): void => rmSync(note(), { force: true })
/** Reads the note once. It is removed first, so a review can never start over and over. */
export function takeNote(now = Date.now()): string | null {
  if (!existsSync(note())) return null
  try {
    const n = JSON.parse(readFileSync(note(), 'utf8')) as { id?: unknown; at?: unknown }
    dropNote()
    return typeof n.id === 'string' && typeof n.at === 'number' && now - n.at < FRESH ? n.id : null
  } catch {
    dropNote()
    return null
  }
}
