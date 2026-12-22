/**
 * A plain error log: every failed update or install is kept here, in your Laramac folder, so a
 * failure you missed is still there later. Passwords and tokens are blanked before anything is
 * written, the file keeps only the newest entries, and nothing leaves this Mac.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { dirs } from './paths'
import { redact } from './sitedoctor'
import { explainUpdateError } from './updatehelp'
import type { ErrorEntry } from '../shared/types'

const MAX_ENTRIES = 300
const MAX_TEXT = 6000

export const errorLogPath = (): string => join(dirs.logs(), 'laramac-errors.log')

/** Strips terminal colour codes and secrets, and caps the length. */
export function cleanError(raw: string): string {
  return redact(String(raw ?? '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')).trim().slice(0, MAX_TEXT)
}

export function makeEntry(input: { source: ErrorEntry['source']; what: string; message: string; updateId?: string; at?: number }): ErrorEntry {
  const message = cleanError(input.message)
  const hint = explainUpdateError(message).hint
  return {
    id: `e${(input.at ?? Date.now()).toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: input.at ?? Date.now(),
    source: input.source,
    what: input.what.slice(0, 160),
    plain: hint ?? firstLine(message),
    message,
    updateId: input.updateId
  }
}

function firstLine(text: string): string {
  const line = text.split('\n').find((l) => l.trim()) ?? 'Something went wrong.'
  return line.length > 220 ? `${line.slice(0, 217)}…` : line
}

export function logError(input: { source: ErrorEntry['source']; what: string; message: string; updateId?: string }): ErrorEntry | null {
  try {
    const entry = makeEntry(input)
    const file = errorLogPath()
    mkdirSync(dirname(file), { recursive: true })
    appendFileSync(file, `${JSON.stringify(entry)}\n`, { mode: 0o600 })
    trim(file)
    return entry
  } catch {
    // A log that cannot be written must never break the thing that failed.
    return null
  }
}

function trim(file: string): void {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean)
  if (lines.length > MAX_ENTRIES + 50) writeFileSync(file, `${lines.slice(-MAX_ENTRIES).join('\n')}\n`, { mode: 0o600 })
}

/** Newest first. Lines that are not ours are skipped. */
export function readErrors(limit = 100): ErrorEntry[] {
  const file = errorLogPath()
  if (!existsSync(file)) return []
  const out: ErrorEntry[] = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line) as ErrorEntry
      if (e && typeof e.at === 'number' && typeof e.message === 'string') out.push(e)
    } catch {
      /* skip */
    }
  }
  return out.reverse().slice(0, limit)
}

export function clearErrors(): void {
  try {
    writeFileSync(errorLogPath(), '', { mode: 0o600 })
  } catch {
    /* nothing to clear */
  }
}

/** The log as text, for "Copy" and for sending to someone who can help. */
export function errorsAsText(entries: ErrorEntry[]): string {
  return entries.map((e) => `[${new Date(e.at).toISOString()}] ${e.what}\n${e.message}`).join('\n\n')
}
