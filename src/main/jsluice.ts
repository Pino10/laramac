/**
 * jsluice (Bishop Fox, MIT) reads JavaScript the way a browser parses it, so it finds addresses and keys
 * that pattern matching misses. It ships inside Laramac, built from one fixed version of its source, and
 * only ever reads files Laramac saved itself: it is never given an address to fetch.
 */
import { execFile } from 'child_process'
import { createHash } from 'crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

export interface Sluiced {
  /** Addresses a script reads. */
  reads: string[]
  /** Calls that change something, as "METHOD /path". Named for you, never sent. */
  writes: string[]
  /** Kind and a masked value. */
  secrets: { kind: string; masked: string }[]
}

export function jsluicePath(): string | null {
  const own = process.env.LARAMAC_JSLUICE || (process.resourcesPath ? join(process.resourcesPath, 'jsluice') : '')
  return own && existsSync(own) ? own : null
}

const rows = (out: string): Record<string, unknown>[] =>
  out.split('\n').flatMap((l) => {
    try {
      const v = JSON.parse(l) as unknown
      return v && typeof v === 'object' ? [v as Record<string, unknown>] : []
    } catch {
      return []
    }
  })
const mask = (s: string): string => `${s.slice(0, 4)}… (${s.length} characters)`

export function parseSluice(urls: string, secrets: string): Sluiced {
  const reads = new Set<string>()
  const writes = new Set<string>()
  for (const r of rows(urls)) {
    const u = String(r.url ?? '')
    // Only addresses on this site: a path, not another host and not a lone "?x=1".
    if (!/^\/[^/\s]/.test(u) || u.length > 300 || /[\s<>"'`\\]/.test(u)) continue
    const at = u.replace(/EXPR/g, '1')
    const m = String(r.method ?? '').toUpperCase()
    if (/^(POST|PUT|PATCH|DELETE)$/.test(m)) writes.add(`${m} ${at.split('?')[0]}`)
    else reads.add(at)
  }
  const found = rows(secrets).flatMap((r) => {
    const data = (r.data ?? {}) as Record<string, unknown>
    const value = String(data.key ?? data.secret ?? Object.values(data)[0] ?? '')
    return value.length >= 8 ? [{ kind: String(r.kind ?? 'key').slice(0, 40), masked: mask(value) }] : []
  })
  // An address also seen as a write is not opened on the strength of a bare mention of it.
  for (const w of writes) reads.delete(w.split(' ')[1])
  return { reads: [...reads].slice(0, 300), writes: [...writes].slice(0, 60), secrets: found.slice(0, 10) }
}

const run = (bin: string, args: string[], cwd: string): Promise<string> => new Promise((ok) => execFile(bin, args, { cwd, timeout: 30_000, maxBuffer: 8 * 1024 * 1024, env: { HOME: cwd } }, (_e, out) => ok(String(out ?? ''))))

export async function sluice(script: string, bin = jsluicePath()): Promise<Sluiced | null> {
  if (!bin || script.length > 4_000_000) return null
  const dir = mkdtempSync(join(tmpdir(), 'laramac-js-'))
  const file = `${createHash('sha1').update(script).digest('hex').slice(0, 12)}.js`
  try {
    writeFileSync(join(dir, file), script, { mode: 0o600 })
    return parseSluice(await run(bin, ['urls', file], dir), await run(bin, ['secrets', file], dir))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
