/**
 * Laramac's own code scanners. They live in Laramac's folder, are downloaded the first time a review
 * needs them, and never come from another app:
 *
 *   Opengrep      risky code patterns, following data from one file to another (open source)
 *   Betterleaks   passwords and keys left in files (from the author of Gitleaks)
 *   OSV-Scanner   packages with published security problems (Google's open database)
 *
 * They only read. Betterleaks never tries a key it found (its --validate option is never used), and
 * every value is hidden before it is written anywhere. OSV-Scanner sends package names and versions
 * to osv.dev, and Opengrep downloads its rules: the code itself stays on this Mac.
 * What they say is a list of hints for the reviewer. A scanner that is missing or fails is said so,
 * and never stops a review.
 */
import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { basename, isAbsolute, join, relative } from 'path'
import { downloadFile, extract, removeQuarantine, sha256File, USER_AGENT } from './download'
import { dirs } from './paths'
import { githubApi } from './seckit/ghapi'

export type ScannerId = 'opengrep' | 'betterleaks' | 'osv-scanner'
type Update = (p: number | null, l?: string) => void

interface Def {
  id: ScannerId
  name: string
  repo: string
  does: string
  asset: (arch: string) => RegExp
}
export const SCANNERS: Def[] = [
  { id: 'opengrep', name: 'Opengrep', repo: 'opengrep/opengrep', does: 'Risky code patterns', asset: (a) => new RegExp(`^opengrep_osx_${a === 'arm64' ? 'arm64' : 'x86'}$`) },
  { id: 'betterleaks', name: 'Betterleaks', repo: 'betterleaks/betterleaks', does: 'Passwords and keys in files', asset: (a) => new RegExp(`^betterleaks_[\\d.]+_(darwin|macos)_${a === 'arm64' ? '(arm64|aarch64)' : '(x64|amd64|x86_64)'}\\.(tar\\.gz|tgz|zip)$`, 'i') },
  { id: 'osv-scanner', name: 'OSV-Scanner', repo: 'google/osv-scanner', does: 'Packages with known problems', asset: (a) => new RegExp(`^osv-scanner_darwin_${a === 'arm64' ? 'arm64' : 'amd64'}$`) }
]

const home = (): string => join(dirs.root(), 'runtimes', 'security')
export const scannerPath = (id: ScannerId): string => join(home(), id)
const stateFile = (): string => join(home(), 'scanners.json')
type State = Partial<Record<ScannerId, { tag: string; checked: number }>>
const readState = (): State => {
  try {
    return JSON.parse(readFileSync(stateFile(), 'utf8')) as State
  } catch {
    return {}
  }
}
export const scannerStatus = (): { id: ScannerId; name: string; does: string; installed: boolean; version: string | null }[] =>
  SCANNERS.map((s) => ({ id: s.id, name: s.name, does: s.does, installed: existsSync(scannerPath(s.id)), version: existsSync(scannerPath(s.id)) ? (readState()[s.id]?.tag.replace(/^v/, '') ?? null) : null }))

export interface ReleaseAsset {
  name: string
  browser_download_url: string
  /** GitHub's own fingerprint of the file: "sha256:…". */
  digest?: string | null
}
/** The file for this Mac and the fingerprint it must have. Without a fingerprint nothing is installed. */
export function chooseAsset(s: Def, assets: ReleaseAsset[], arch: string = process.arch): { url: string; name: string; sha: string } {
  const a = assets.find((x) => s.asset(arch).test(x.name))
  if (!a) throw new Error(`${s.name} has no download for this Mac in its newest release.`)
  const sha = /^sha256:([a-f0-9]{64})$/i.exec(a.digest ?? '')?.[1].toLowerCase()
  if (!sha) throw new Error(`GitHub lists no fingerprint for ${s.name}, so it was not installed.`)
  return { url: a.browser_download_url, name: a.name, sha }
}

function findFile(dir: string, name: string, depth = 0): string | null {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isFile() && e.name === name) return p
    if (e.isDirectory() && depth < 3) {
      const hit = findFile(p, name, depth + 1)
      if (hit) return hit
    }
  }
  return null
}

async function install(s: Def, rel: { tag_name: string; assets: ReleaseAsset[] }, update: Update): Promise<void> {
  const a = chooseAsset(s, rel.assets)
  mkdirSync(home(), { recursive: true })
  const file = join(dirs.downloads(), a.name)
  const staging = `${file}-staging`
  try {
    await downloadFile(a.url, file, (p) => update(p, `Downloading ${s.name}`))
    if ((await sha256File(file)) !== a.sha) throw new Error(`The ${s.name} download did not match its fingerprint and was deleted.`)
    let bin = file
    if (/\.(tar\.gz|tgz|zip)$/i.test(a.name)) {
      rmSync(staging, { recursive: true, force: true })
      await extract(file, staging)
      bin = findFile(staging, s.id) ?? ''
      if (!bin) throw new Error(`${s.name} was not in its download.`)
    }
    const next = `${scannerPath(s.id)}.new`
    copyFileSync(bin, next)
    chmodSync(next, 0o755)
    await removeQuarantine(next)
    renameSync(next, scannerPath(s.id))
    writeFileSync(stateFile(), JSON.stringify({ ...readState(), [s.id]: { tag: rel.tag_name, checked: Date.now() } }, null, 2))
  } finally {
    rmSync(file, { force: true })
    rmSync(staging, { recursive: true, force: true })
  }
}

const WEEK = 7 * 24 * 3600_000
/** Installs what is missing and, once a week, what is newer. Returns why any could not be had. */
export async function ensureScanners(update: Update, get: (repo: string) => Promise<{ tag_name: string; assets: ReleaseAsset[] }> = (r) => githubApi(`/repos/${r}/releases/latest`)): Promise<string[]> {
  const problems: string[] = []
  for (const s of SCANNERS) {
    const st = readState()[s.id]
    const have = existsSync(scannerPath(s.id))
    if (have && st && Date.now() - st.checked < WEEK) continue
    try {
      const rel = await get(s.repo)
      if (have && st?.tag === rel.tag_name) writeFileSync(stateFile(), JSON.stringify({ ...readState(), [s.id]: { ...st, checked: Date.now() } }, null, 2))
      else await install(s, rel, update)
    } catch (e) {
      // An older copy still works. Only a missing one is worth telling.
      if (!have) problems.push(`${s.name} did not run: ${(e as Error).message}`)
    }
  }
  return problems
}

// ---------------------------------------------------------------- Running them

const SKIP = ['node_modules', 'vendor', '.git', '.next', '.nuxt', 'dist', 'build', 'coverage', '.venv', 'venv', '__pycache__']
const skipped = (p: string): boolean => p.split('/').some((x) => SKIP.includes(x))
const one = (s: unknown, n = 200): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** A path as the project knows it. */
const rel = (root: string, p: string): string => (isAbsolute(p) ? relative(root, p) : p.replace(/^\.\//, ''))

/** Opengrep writes the same report as Semgrep. Null when it is not a report. */
export function parseOpengrep(json: string, root: string): string[] | null {
  try {
    const j = JSON.parse(json) as { results?: { path: string; start: { line: number }; check_id: string; extra: { severity: string; message: string } }[] }
    if (!Array.isArray(j.results)) return null
    const rank = (s: string): number => ['CRITICAL', 'ERROR', 'HIGH', 'WARNING', 'MEDIUM', 'LOW', 'INFO'].indexOf(String(s).toUpperCase())
    const seen = new Set<string>()
    return j.results
      .filter((r) => !skipped(rel(root, r.path)))
      .sort((a, b) => rank(a.extra?.severity) - rank(b.extra?.severity))
      .map((r) => `[Opengrep ${one(r.extra?.severity, 12)}] ${rel(root, r.path)}:${r.start?.line} ${String(r.check_id).split('.').pop()}: ${one(r.extra?.message, 160)}`)
      .filter((l) => !seen.has(l) && !!seen.add(l))
  } catch {
    return null
  }
}

/** Only the kind and the place. Values are already hidden by --redact, and are never read here. */
export function parseBetterleaks(json: string, root: string): string[] | null {
  try {
    const j = JSON.parse(json) as { findings?: { rule_id: string; description?: string; confidence?: string; location?: { path?: string; start_line?: number } }[] | null; scan?: unknown }
    if (!j.scan) return null
    return (j.findings ?? [])
      .filter((f) => f.confidence !== 'low' && f.location?.path && !skipped(rel(root, f.location.path)))
      .map((f) => `[Betterleaks] ${rel(root, f.location!.path!)}:${f.location!.start_line ?? 1} ${one(f.rule_id, 60)}: ${one(f.description, 120)}`)
  } catch {
    return null
  }
}

export interface PackageProblem {
  name: string
  version: string
  /** The lock file it comes from. */
  file: string
  ids: string[]
  summary: string
  /** The highest CVSS score of its problems, when one is published. */
  score: number | null
  fixedIn: string | null
}
const verParts = (v: string): number[] => v.split(/[^\d]+/).map((x) => parseInt(x, 10) || 0)
const verCmp = (a: string, b: string): number => {
  const [x, y] = [verParts(a), verParts(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}
type Osv = { results?: { source?: { path?: string }; packages?: { package: { name: string; version: string }; groups?: { ids?: string[]; max_severity?: string }[]; vulnerabilities?: { id: string; summary?: string; affected?: { package?: { name?: string }; ranges?: { events?: { fixed?: string }[] }[] }[] }[] }[] }[] }
export function parseOsv(json: string, root: string): PackageProblem[] | null {
  let j: Osv
  try {
    j = JSON.parse(json) as Osv
  } catch {
    return null
  }
  const out: PackageProblem[] = []
  for (const r of j.results ?? []) {
    const file = rel(root, r.source?.path ?? '')
    if (skipped(file)) continue
    for (const p of r.packages ?? []) {
      const v = p.vulnerabilities ?? []
      if (!v.length) continue
      // For each problem, the first version after this one that fixes it. Then the newest of those: it fixes them all.
      const fixes = v.map((x) => (x.affected ?? []).filter((a) => !a.package?.name || a.package.name === p.package.name).flatMap((a) => a.ranges ?? []).flatMap((g) => g.events ?? []).flatMap((e) => (e.fixed ? [e.fixed] : [])).filter((f) => /^v?\d/.test(f) && verCmp(f, p.package.version) > 0).sort(verCmp)[0] ?? null)
      const scores = (p.groups ?? []).map((g) => parseFloat(g.max_severity ?? '')).filter((n) => n > 0)
      out.push({
        name: p.package.name,
        version: p.package.version,
        file,
        ids: v.map((x) => x.id).slice(0, 20),
        summary: one(v.find((x) => x.summary)?.summary, 160),
        score: scores.length ? Math.max(...scores) : null,
        fixedIn: fixes.every(Boolean) ? (fixes as string[]).sort(verCmp).pop() ?? null : null
      })
    }
  }
  const seen = new Set<string>()
  return out.filter((p) => !seen.has(`${p.file}|${p.name}|${p.version}`) && !!seen.add(`${p.file}|${p.name}|${p.version}`)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}

function run(id: ScannerId, args: string[], cwd: string, minutes: number): Promise<{ out: string; err: string; code: number }> {
  const h = join(home(), 'home')
  mkdirSync(join(h, 'tmp'), { recursive: true })
  // A small, fixed environment: none of your own variables, and nothing written outside Laramac's folder.
  const pass = Object.fromEntries(['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'SSL_CERT_FILE', 'LANG'].filter((k) => process.env[k]).map((k) => [k, process.env[k] as string]))
  const env = { ...pass, PATH: '/usr/bin:/bin', HOME: h, XDG_CACHE_HOME: join(h, '.cache'), TMPDIR: join(h, 'tmp'), NO_COLOR: '1', SEMGREP_SEND_METRICS: 'off' }
  return new Promise((ok) => execFile(scannerPath(id), args, { cwd, timeout: minutes * 60_000, maxBuffer: 200 * 1024 * 1024, env }, (e, out, err) => ok({ out: String(out), err: String(err), code: e ? (typeof e.code === 'number' ? e.code : -1) : 0 })))
}

export interface ScanOutcome {
  /** Hints for the reviewer. */
  lines: string[]
  packages: PackageProblem[]
  /** What each scanner did, for the report. */
  ran: { name: string; what: string; result: string }[]
  /** Scanners that could not run, and why. */
  problems: string[]
}
export const packageLine = (p: PackageProblem): string => `[OSV-Scanner] ${p.file}: ${p.name} ${p.version} has ${p.ids.length} published ${p.ids.length === 1 ? 'problem' : 'problems'} (${p.ids.slice(0, 4).join(', ')}${p.ids.length > 4 ? ' and more' : ''})${p.score ? `, worst score ${p.score}` : ''}${p.fixedIn ? `, fixed in ${p.fixedIn}` : ''}. ${p.summary}`.trim()

/** Only the package check, for lock files that came from somewhere else. Null when it could not run. */
export async function scanPackages(root: string, update: Update, ensure: typeof ensureScanners = ensureScanners): Promise<PackageProblem[] | null> {
  await ensure(update).catch(() => [])
  if (!existsSync(scannerPath('osv-scanner'))) return null
  const o = await run('osv-scanner', ['scan', 'source', '-r', '--format', 'json', '.'], root, 10)
  return o.code === 128 || /No package sources found/i.test(o.err) ? [] : parseOsv(o.out, root)
}

/** Runs all three on a project, one after the other. Never throws. */
export async function scanCode(root: string, onLine: (l: string) => void, deps: { ensure?: typeof ensureScanners } = {}): Promise<ScanOutcome> {
  const r: ScanOutcome = { lines: [], packages: [], ran: [], problems: [] }
  r.problems.push(...(await (deps.ensure ?? ensureScanners)((p, l) => l && onLine(p === null ? l : `${l}, ${p}%`)).catch((e) => [`The scanners could not be prepared: ${(e as Error).message}`])))
  const report = (ext: string): string => join(home(), 'home', 'tmp', `${randomBytes(5).toString('hex')}.${ext}`)
  const count = (n: number, w: string): string => (n ? `${n} ${w}${n === 1 ? '' : 's'}` : `no ${w}s`)
  const failed = (name: string, why: string): void => void r.problems.push(`${name} did not finish${why ? `: ${one(why.trim().split('\n').pop(), 160)}` : ''}`)

  if (existsSync(scannerPath('opengrep'))) {
    onLine('Opengrep is reading the code')
    const args = (deep: boolean): string[] => ['scan', '--config', 'p/default', '--config', 'p/secrets', '--json', '--quiet', '--timeout', '20', ...(deep ? ['--enable-interfile', '--interfile-timeout', '120'] : []), ...SKIP.flatMap((s) => ['--exclude', s]), '.']
    let o = await run('opengrep', args(true), root, 25)
    let list = parseOpengrep(o.out, root)
    let deep = true
    if (!list) {
      onLine('Opengrep is trying again, one file at a time')
      deep = false
      o = await run('opengrep', args(false), root, 20)
      list = parseOpengrep(o.out, root)
    }
    if (list) {
      r.lines.push(...list.slice(0, 80))
      r.ran.push({ name: 'Opengrep', what: `Risky code patterns${deep ? ', following data between files' : ''}.`, result: `${count(list.length, 'hint')} for the reviewer to check.` })
    } else failed('Opengrep', o.err)
  }
  if (existsSync(scannerPath('betterleaks'))) {
    onLine('Betterleaks is looking for passwords and keys')
    const file = report('json')
    const o = await run('betterleaks', ['.', '--redact', '--no-banner', '--no-color', '--silent', '--exit-code', '0', '--max-target-megabytes', '10', '-o', file], root, 10)
    const list = existsSync(file) ? parseBetterleaks(readFileSync(file, 'utf8'), root) : null
    rmSync(file, { force: true })
    if (list) {
      r.lines.push(...list.slice(0, 40))
      r.ran.push({ name: 'Betterleaks', what: 'Passwords and keys left in files. It never tries them.', result: `${count(list.length, 'hint')} for the reviewer to check.` })
    } else failed('Betterleaks', o.err)
    if (existsSync(join(root, '.git'))) {
      onLine('Betterleaks is looking through old commits')
      const old = report('json')
      const g = await run('betterleaks', ['git', '.', '--redact', '--no-banner', '--no-color', '--silent', '--exit-code', '0', '-o', old], root, 10)
      const past = existsSync(old) ? parseBetterleaks(readFileSync(old, 'utf8'), root) : null
      rmSync(old, { force: true })
      if (past) {
        // Only what is no longer in the files today: the rest was said above.
        const today = new Set((list ?? []).map((l) => l.replace(/:\d+ /, ' ')))
        const gone = [...new Set(past.filter((l) => !today.has(l.replace(/:\d+ /, ' '))))]
        r.lines.push(...gone.slice(0, 20).map((l) => `${l} (in the Git history)`))
        r.ran.push({ name: 'Git history', what: 'Passwords and keys that were committed and later removed. They still work until you change them.', result: `${count(gone.length, 'hint')} for the reviewer to check.` })
      } else failed('Git history', g.err)
    }
  }
  if (existsSync(scannerPath('osv-scanner'))) {
    onLine('OSV-Scanner is checking the packages')
    const o = await run('osv-scanner', ['scan', 'source', '-r', '--format', 'json', '.'], root, 10)
    // 128 is its own way to say that the project has no lock files.
    const list = o.code === 128 || /No package sources found/i.test(o.err) ? [] : parseOsv(o.out, root)
    if (list) {
      r.packages = list
      r.lines.push(...list.slice(0, 40).map(packageLine))
      r.ran.push({ name: 'OSV-Scanner', what: 'Every package against Google’s open list of published problems.', result: o.code === 128 ? 'No lock files, so there were no packages to check.' : list.length ? `${count(list.length, 'package')} with published problems.` : 'No package has a published problem.' })
    } else failed('OSV-Scanner', o.err)
  }
  return r
}

/** Removes one, from the Packages page. */
export const scannerName = (path: string): string | null => SCANNERS.find((s) => s.id === basename(path))?.name ?? null
