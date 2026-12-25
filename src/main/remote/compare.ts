import { createHash } from 'crypto'
import { lstatSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import type { CompareResult } from '../../shared/types'
import { cleanPath, q } from './ops'

/**
 * Compares a project on this Mac with its folder on a server, file by file, by fingerprint. Only
 * fingerprints travel: no file is copied and nothing is changed on either side.
 */
const SKIP = ['.git', 'node_modules', 'vendor', '.next', '.nuxt', 'cache', 'sessions', 'logs', 'uploads', '.idea', '.vscode']
const MAX = 5 * 1024 * 1024

export function compareCommand(folder: string): string {
  const p = cleanPath(folder)
  // Only what Linux, BusyBox and BSD servers all have. A missing folder or tool is said, never read as "no files".
  return [
    `cd ${q(p)} 2>/dev/null || { echo '#nofolder'; exit 0; }`,
    `if command -v sha256sum >/dev/null 2>&1; then h() { xargs -0 sha256sum; }; elif command -v shasum >/dev/null 2>&1; then h() { xargs -0 shasum -a 256; }; else echo '#notool'; exit 0; fi`,
    `find . -type d \\( ${SKIP.map((s) => `-name ${q(s)}`).join(' -o ')} \\) -prune -o -type f -size -${MAX}c -print0 2>/dev/null | h 2>/dev/null | head -n 20000`,
    `echo '#done'`
  ].join('; ')
}

export function parseSums(out: string): Map<string, string> {
  if (/^#nofolder$/m.test(out)) throw new Error('That folder is not on the server, or this account may not open it.')
  if (/^#notool$/m.test(out)) throw new Error('This server has no tool to fingerprint files (sha256sum or shasum), so it cannot be compared.')
  if (!out.includes('#done')) throw new Error('The server did not finish reading that folder. Check the folder, or choose a smaller one.')
  const m = new Map<string, string>()
  for (const l of out.split('\n')) {
    const x = /^([a-f0-9]{64}) [ *]\.\/(.+)$/.exec(l)
    if (x) m.set(x[2], x[1])
  }
  return m
}

export function localSums(root: string): Map<string, string> {
  const m = new Map<string, string>()
  const walk = (d: string, rel: string): void => {
    for (const n of readdirSync(d)) {
      if (n === '.DS_Store') continue
      const st = lstatSync(join(d, n))
      const r = rel ? `${rel}/${n}` : n
      if (st.isDirectory()) {
        if (!SKIP.includes(n)) walk(join(d, n), r)
      } else if (st.isFile() && st.size < MAX) m.set(r, createHash('sha256').update(readFileSync(join(d, n))).digest('hex'))
    }
  }
  walk(root, '')
  return m
}

/** Settings and keys are expected to differ, so they are listed apart. */
const SETTINGS = /(^|\/)(\.env(\..+)?|config(\.local)?\.php|wp-config\.php)$|\.(pem|key)$|^(certs|storage)\//

export function compareSums(here: Map<string, string>, there: Map<string, string>): CompareResult {
  const r: CompareResult = { same: 0, different: [], onlyHere: [], onlyThere: [], settings: [] }
  for (const [f, h] of here) {
    const t = there.get(f)
    if (t === h) r.same++
    else if (SETTINGS.test(f)) r.settings.push(f)
    else if (t) r.different.push(f)
    else r.onlyHere.push(f)
  }
  for (const f of there.keys()) if (!here.has(f)) (SETTINGS.test(f) ? r.settings : r.onlyThere).push(f)
  for (const k of ['different', 'onlyHere', 'onlyThere', 'settings'] as const) r[k] = r[k].sort().slice(0, 2000)
  return r
}
