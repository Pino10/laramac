/**
 * Safe patch drop: looks inside a patch zip before it touches a project. It says what would be
 * replaced, warns when the patch would undo something (older packages, your newer files, your
 * settings), and only then copies the files in, after a snapshot. Nothing in the patch is run.
 */
import { createHash, randomBytes } from 'crypto'
import { execFile } from 'child_process'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, dirname, join, sep } from 'path'
import type { PatchFile, PatchPlan, PatchWarning } from '../shared/types'
import { extractZip } from './importer'
import { dirs } from './paths'
import { compareVersions } from './versions'

export const patchesDir = (): string => join(dirs.root(), 'patches')
const PID = /^[a-f0-9]{12}$/
const stageOf = (id: string): string => {
  if (!PID.test(id)) throw new Error('Unknown patch.')
  return join(patchesDir(), id)
}
const shaOf = (p: string): string => createHash('sha256').update(readFileSync(p)).digest('hex')

/** Files that hold a project's own settings, keys or uploads. A patch has no business replacing them. */
export const isProtected = (rel: string): boolean =>
  /(^|\/)(\.env(\.(?!example|sample|dist)[\w.-]+)?|config(\.local|\.prod(uction)?)?\.php|wp-config\.php|local\.settings\.json|auth\.json|\.htpasswd|id_(rsa|ed25519|ecdsa))$/i.test(rel) && !/(^|\/)(vendor|node_modules)\//.test(rel)
    ? !/(^|\/)config\/config\.php$/i.test(rel)
    : /\.(pem|key|p12|pfx|keystore|jks)$/i.test(rel) || /^(certs|secrets|uploads|storage\/app)\//i.test(rel)

function listFiles(root: string): string[] {
  const out: string[] = []
  const walk = (d: string, rel: string): void => {
    for (const n of readdirSync(d)) {
      if (n === '.DS_Store' || n === '__MACOSX' || n === '.git') continue
      const st = lstatSync(join(d, n))
      const r = rel ? `${rel}/${n}` : n
      if (st.isDirectory()) walk(join(d, n), r)
      else if (st.isFile()) out.push(r)
    }
  }
  walk(root, '')
  return out.sort()
}

/** Patches often wrap everything in a folder, sometimes with a read-me next to it. Finds the folder that is the project. */
export function patchBase(files: string[], site: string, topLevel: (name: string) => boolean): { prefix: string; notes: string[] } {
  const tops = [...new Set(files.map((f) => f.split('/')[0]))]
  const folders = tops.filter((t) => files.some((f) => f.startsWith(`${t}/`)))
  const loose = tops.filter((t) => !folders.includes(t))
  const named = folders.find((f) => f.toLowerCase() === site.toLowerCase())
  const only = folders.length === 1 && !topLevel(folders[0]) ? folders[0] : undefined
  const pick = named && !topLevel(named) ? named : only
  if (pick && loose.every((l) => /\.(txt|md|pdf|sha256)$/i.test(l) || /^(read.?me|changelog|license)/i.test(l))) return { prefix: `${pick}/`, notes: loose }
  return { prefix: '', notes: [] }
}

const json = (p: string): Record<string, unknown> | null => {
  try {
    const j = JSON.parse(readFileSync(p, 'utf8')) as unknown
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : null
  } catch {
    return null
  }
}
const clean = (v: unknown): string => String(v ?? '').replace(/^v/, '')

/** Package versions a folder says it has: from its lock files, or for npm from package-lock.json. */
export function lockedVersions(root: string): Map<string, string> {
  const out = new Map<string, string>()
  const lock = json(join(root, 'composer.lock')) as { packages?: { name: string; version: string }[]; 'packages-dev'?: { name: string; version: string }[] } | null
  for (const p of [...(lock?.packages ?? []), ...(lock?.['packages-dev'] ?? [])]) if (p?.name) out.set(p.name, clean(p.version))
  const npm = json(join(root, 'package-lock.json')) as { packages?: Record<string, { version?: string }> } | null
  for (const [k, v] of Object.entries(npm?.packages ?? {})) {
    const m = /^node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(k)
    if (m && v.version) out.set(m[1], clean(v.version))
  }
  return out
}

/** What really sits in vendor/, whatever the lock says. */
export function installedVersions(root: string): Map<string, string> {
  const j = json(join(root, 'vendor', 'composer', 'installed.json')) as { packages?: { name: string; version: string }[] } | null
  return new Map((j?.packages ?? []).map((p) => [p.name, clean(p.version)]))
}

export interface VersionChange {
  name: string
  from: string
  to: string
}

export function olderPackages(now: Map<string, string>, then: Map<string, string>): VersionChange[] {
  const out: VersionChange[] = []
  for (const [name, to] of then) {
    const from = now.get(name)
    if (from && /^\d/.test(from) && /^\d/.test(to) && compareVersions(to, from) < 0) out.push({ name, from, to })
  }
  return out
}

/** "^6.11" in the patch while 7.1.1 is installed: the next install would go backwards. */
export function olderRules(root: string, stage: string, now: Map<string, string>): VersionChange[] {
  const out: VersionChange[] = []
  for (const [file, fields] of [['composer.json', ['require', 'require-dev']], ['package.json', ['dependencies', 'devDependencies']]] as const) {
    const mine = json(join(root, file))
    const theirs = json(join(stage, file))
    if (!mine || !theirs) continue
    for (const f of fields)
      for (const [name, rule] of Object.entries((theirs[f] as Record<string, string>) ?? {})) {
        const have = now.get(name) ?? /\d+(\.\d+)*/.exec(String((mine[f] as Record<string, string>)?.[name] ?? ''))?.[0]
        const want = /\d+(\.\d+)*/.exec(String(rule))?.[0]
        if (have && want && !/\|\||\*|>=|>/.test(String(rule)) && Number(want.split('.')[0]) < Number(have.split('.')[0])) out.push({ name, from: have, to: String(rule) })
      }
  }
  return out
}

const PACKAGE_FILE = /^(composer\.(json|lock)|package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|vendor\/|node_modules\/)/
export const isPackageFile = (rel: string): boolean => PACKAGE_FILE.test(rel)

interface Baseline {
  /** What the last patch left behind, by file: anything different now was changed by you or another tool. */
  files: Record<string, string>
  patches: { name: string; at: number; files: number }[]
}
const baselineFile = (site: string): string => join(patchesDir(), 'history', `${site.replace(/[^\w.-]/g, '_')}.json`)
export function readBaseline(site: string): Baseline {
  const j = json(baselineFile(site)) as Baseline | null
  return { files: j?.files ?? {}, patches: Array.isArray(j?.patches) ? j.patches : [] }
}

const run = (cmd: string, args: string[], cwd: string): Promise<{ code: number; out: string }> =>
  new Promise((r) => execFile(cmd, args, { cwd, timeout: 60_000, maxBuffer: 8 * 1024 * 1024 }, (e, out, err) => r({ code: e ? Number((e as { code?: unknown }).code ?? 1) || 1 : 0, out: `${out}${err}` })))

/** Files whose PHP does not even parse, checked with your PHP. `php -l` reads a file, it never runs it. */
async function brokenPhp(php: string, stage: string, files: string[]): Promise<{ file: string; why: string }[]> {
  const bad: { file: string; why: string }[] = []
  const queue = [...files]
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const r = await run(php, ['-n', '-l', join(stage, f)], stage)
        if (r.code !== 0) bad.push({ file: f, why: (/(?:Parse|Fatal) error:\s*(.+?) in /.exec(r.out)?.[1] ?? 'it does not parse').slice(0, 160) })
      }
    })
  )
  return bad
}

const some = (l: string[], n = 6): string => `${l.slice(0, n).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`

/** The whole look: unpacks the zip into Laramac's own folder and compares it with the project. */
export async function inspectPatch(zip: string, sitePath: string, php: string | null): Promise<PatchPlan> {
  if (!/\.zip$/i.test(zip) || !existsSync(zip) || !statSync(zip).isFile()) throw new Error('Drop a .zip file.')
  prunePatches()
  const id = randomBytes(6).toString('hex')
  const top = stageOf(id)
  const raw = join(top, 'raw')
  mkdirSync(raw, { recursive: true, mode: 0o700 })
  try {
    const stats = await extractZip(zip, raw)
    const site = basename(sitePath)
    const all = listFiles(raw)
    if (!all.length) throw new Error('That zip is empty.')
    const { prefix, notes } = patchBase(all, site, (n) => existsSync(join(sitePath, n)))
    const stage = prefix ? join(raw, prefix.slice(0, -1)) : raw
    const files: PatchFile[] = []
    const base = readBaseline(site)
    const newer: string[] = []
    const mine: string[] = []
    const zipTime = statSync(zip).mtimeMs
    for (const rel of prefix ? listFiles(stage) : all) {
      const to = join(sitePath, rel)
      const size = statSync(join(stage, rel)).size
      if (!existsSync(to)) {
        files.push({ path: rel, state: 'new', size, protected: isProtected(rel) })
        continue
      }
      const st = lstatSync(to)
      if (!st.isFile()) {
        files.push({ path: rel, state: 'blocked', size, protected: true })
        continue
      }
      const now = st.size === size ? shaOf(to) : null
      if (now && now === shaOf(join(stage, rel))) {
        files.push({ path: rel, state: 'same', size, protected: false })
        continue
      }
      files.push({ path: rel, state: 'changed', size, protected: isProtected(rel) })
      if (isPackageFile(rel) || isProtected(rel)) continue
      const was = base.files[rel]
      if (was) {
        if (was !== (now ?? shaOf(to))) mine.push(rel)
      } else if (st.mtimeMs > zipTime + 60_000) newer.push(rel)
    }
    const warnings: PatchWarning[] = []
    const now = new Map([...lockedVersions(sitePath), ...installedVersions(sitePath)])
    const older = new Map<string, VersionChange>()
    for (const c of [...olderRules(sitePath, stage, now), ...olderPackages(now, lockedVersions(stage)), ...olderPackages(now, installedVersions(stage))]) if (!older.has(c.name)) older.set(c.name, c)
    if (older.size)
      warnings.push({ level: 'stop', kind: 'packages', title: `This puts ${older.size === 1 ? 'a package' : `${older.size} packages`} back to an older version`, text: `${[...older.values()].slice(0, 5).map((c) => `${c.name} goes from ${c.from} back to ${c.to}`).join('; ')}. Laramac can leave your packages as they are and apply the rest.`, files: files.filter((f) => isPackageFile(f.path) && f.state !== 'same').map((f) => f.path).slice(0, 200) })
    // Composer's list of packages without the packages themselves: a half update, which breaks pages.
    const listed = installedVersions(stage)
    const half = [...listed].filter(([n, v]) => !existsSync(join(stage, 'vendor', n)) && installedVersions(sitePath).get(n) !== v).map(([n]) => n)
    if (listed.size && half.length) warnings.push({ level: 'stop', kind: 'packages', title: 'Its packages are only half there', text: `The patch replaces Composer’s list but does not bring ${some(half, 4)}. Applying it would leave vendor half updated and pages could fail.`, files: [] })
    const guarded = files.filter((f) => f.protected && f.state !== 'same').map((f) => f.path)
    if (guarded.length) warnings.push({ level: 'care', kind: 'settings', title: 'It contains your settings, keys or uploads', text: `${some(guarded)}. These are left alone unless you say otherwise, so your passwords and keys stay as they are.`, files: guarded })
    if (mine.length) warnings.push({ level: 'care', kind: 'yours', title: `${mine.length} ${mine.length === 1 ? 'file was' : 'files were'} changed here since the last patch`, text: `This patch would undo those changes: ${some(mine)}. Look at the differences before you replace them.`, files: mine })
    if (newer.length) warnings.push({ level: 'care', kind: 'yours', title: `${newer.length} of your files ${newer.length === 1 ? 'is' : 'are'} newer than this patch`, text: `They were changed after the zip was made: ${some(newer)}.`, files: newer })
    const code = files.filter((f) => f.path.endsWith('.php') && f.state !== 'same' && f.state !== 'blocked' && !/^(vendor|node_modules)\//.test(f.path)).map((f) => f.path)
    if (php && code.length) {
      const bad = await brokenPhp(php, stage, code.slice(0, 1500))
      if (bad.length) warnings.push({ level: 'stop', kind: 'broken', title: `${bad.length} PHP ${bad.length === 1 ? 'file does' : 'files do'} not parse`, text: `${bad.slice(0, 3).map((b) => `${b.file}: ${b.why}`).join('; ')}. The page that uses ${bad.length === 1 ? 'it' : 'them'} would show an error.`, files: bad.map((b) => b.file) })
    }
    const odd = code.filter((f) => /\b(?:eval|assert|system|passthru|shell_exec)\s*\(\s*(?:base64_decode|gzinflate|str_rot13|\$_(?:GET|POST|REQUEST|COOKIE))/i.test(readFileSync(join(stage, f), 'utf8')))
    if (odd.length) warnings.push({ level: 'stop', kind: 'odd', title: 'Some code looks like a back door', text: `${some(odd)} runs hidden or visitor-supplied code. Do not apply this unless you know exactly why it is there.`, files: odd })
    const sql = files.filter((f) => /\.sql$/i.test(f.path) && f.state !== 'same').map((f) => f.path)
    if (sql.length) warnings.push({ level: 'info', kind: 'database', title: 'It brings database updates', text: `${some(sql, 4)}. Laramac copies ${sql.length === 1 ? 'the file' : 'the files'} but does not run ${sql.length === 1 ? 'it' : 'them'}: follow the patch’s own instructions for that step.`, files: sql })
    if (stats.skippedLinks) warnings.push({ level: 'info', kind: 'odd', title: `${stats.skippedLinks} ${stats.skippedLinks === 1 ? 'link was' : 'links were'} left out`, text: 'Links in a zip can point outside the project, so Laramac never copies them.', files: [] })
    const count = (s: PatchFile['state']): number => files.filter((f) => f.state === s).length
    const plan: PatchPlan = { id, site, name: basename(zip), notes, files: files.filter((f) => f.state !== 'same').slice(0, 5000), counts: { new: count('new'), changed: count('changed'), same: count('same') }, warnings, keepPackages: older.size > 0 || half.length > 0 }
    writeFileSync(join(top, 'plan.json'), JSON.stringify({ plan, stage, sitePath }))
    return plan
  } catch (e) {
    rmSync(top, { recursive: true, force: true })
    throw e
  }
}

function load(id: string): { plan: PatchPlan; stage: string; sitePath: string } {
  const j = json(join(stageOf(id), 'plan.json')) as unknown as { plan: PatchPlan; stage: string; sitePath: string } | null
  if (!j) throw new Error('That patch is no longer open. Drop the zip again.')
  return j
}

export const planOf = (id: string): PatchPlan => load(id).plan

/** What changes in one text file, as a short diff. */
export async function patchDiff(id: string, file: string): Promise<string> {
  const { plan, stage, sitePath } = load(id)
  const f = plan.files.find((x) => x.path === file)
  if (!f) throw new Error('That file is not in the patch.')
  if (f.protected) return 'This file holds settings or keys, so its contents are not shown.'
  if (f.size > 1_500_000) return 'This file is too big to compare here.'
  const now = join(sitePath, file)
  const r = await run('/usr/bin/diff', ['-u', '-L', 'yours now', '-L', 'in the patch', f.state === 'new' ? '/dev/null' : now, join(stage, file)], stage)
  return /^Binary files/m.test(r.out) ? 'Not a text file.' : r.out.slice(0, 60_000) || 'Only the end of the file differs.'
}

export interface ApplyChoice {
  keepPackages: boolean
  replaceSettings: boolean
  skip: string[]
}

/** The files a set of choices would really write. */
export function chosenFiles(plan: PatchPlan, c: ApplyChoice): string[] {
  const skip = new Set(c.skip)
  return plan.files.filter((f) => (f.state === 'new' || f.state === 'changed') && !skip.has(f.path) && !(c.keepPackages && isPackageFile(f.path)) && !(f.protected && !c.replaceSettings)).map((f) => f.path)
}

/** Copies the chosen files in. The caller saves a snapshot first. */
export function applyPatch(id: string, sitePath: string, c: ApplyChoice): { written: number; left: number } {
  const { plan, stage, sitePath: forSite } = load(id)
  if (forSite !== sitePath) throw new Error('That patch was checked for another project.')
  const list = chosenFiles(plan, c)
  if (!list.length) throw new Error('Nothing is left to apply with these choices.')
  const root = realpathSync(sitePath)
  // Look at every place first, so a problem is found before anything is written.
  for (const rel of list) {
    let dir = dirname(join(sitePath, rel))
    while (!existsSync(dir)) dir = dirname(dir)
    const real = realpathSync(dir)
    if (real !== root && !real.startsWith(root + sep)) throw new Error(`${rel} would be written outside the project, so nothing was applied.`)
  }
  const base = readBaseline(plan.site)
  for (const rel of list) {
    const to = join(sitePath, rel)
    const mode = existsSync(to) ? statSync(to).mode : 0o644
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(join(stage, rel), to)
    chmodSync(to, mode)
    if (!isPackageFile(rel) && !isProtected(rel)) base.files[rel] = shaOf(to)
  }
  base.patches = [{ name: plan.name, at: Date.now(), files: list.length }, ...base.patches].slice(0, 50)
  mkdirSync(join(patchesDir(), 'history'), { recursive: true })
  writeFileSync(baselineFile(plan.site), JSON.stringify(base))
  discardPatch(id)
  return { written: list.length, left: plan.files.length - list.length }
}

export function discardPatch(id: string): void {
  rmSync(stageOf(id), { recursive: true, force: true })
}

/** Unpacked patches nobody finished with, older than a day. */
function prunePatches(): void {
  if (!existsSync(patchesDir())) return
  for (const n of readdirSync(patchesDir())) if (PID.test(n) && Date.now() - statSync(join(patchesDir(), n)).mtimeMs > 86_400_000) rmSync(join(patchesDir(), n), { recursive: true, force: true })
}
