/**
 * Try before you update: does the update on a copy of the site, checks the copy, and changes the
 * real site only when you say so. The copy uses the same database, so it is only asked for its
 * home page, the way a visitor would.
 */
import { spawn, type ChildProcess } from 'child_process'
import { constants, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, readdirSync } from 'fs'
import { createHash, randomBytes } from 'crypto'
import { createServer } from 'net'
import { basename, join } from 'path'
import type { TrialCheck, TrialResult } from '../shared/types'
import { dirs } from './paths'
import { classesIn, goneClasses, phpUses, topicOf } from './pkgrisk'

export const trialsDir = (): string => join(dirs.root(), 'trials')
const TID = /^[a-f0-9]{12}$/
const PARTS = ['composer.json', 'composer.lock', 'vendor', 'package.json', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'node_modules']
const RULES = ['composer.json', 'composer.lock', 'package.json', 'package-lock.json']

/** A fingerprint of the files that decide the packages, so a stale trial is never kept. */
export const rulesHash = (root: string): string => {
  const h = createHash('sha256')
  for (const f of RULES) h.update(f).update(existsSync(join(root, f)) ? readFileSync(join(root, f)) : 'none')
  return h.digest('hex')
}

interface Trial {
  id: string
  site: string
  sitePath: string
  copy: string
  hash: string
}
const open = new Map<string, Trial>()

const freePort = (): Promise<number> =>
  new Promise((ok, no) => {
    const s = createServer()
    s.once('error', no)
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port
      s.close(() => ok(p))
    })
  })

/** The folder a PHP site serves from. */
export const publicFolder = (root: string): string => ['public', 'web', 'public_html', 'htdocs', 'webroot'].map((d) => join(root, d)).find((d) => existsSync(join(d, 'index.php'))) ?? root

export interface PageLook {
  status: number | null
  error: string | null
}

/** Reads a page the way you would: did it answer, and does it show a PHP error? */
export function lookAt(status: number, body: string): PageLook {
  const m = /(?:<b>)?(Fatal error|Parse error|Uncaught (?:Error|Exception|TypeError)|Class (?:&quot;|["'])[^"'&]+(?:&quot;|["']) not found)(?:<\/b>)?:?\s*([^<\n]{0,200})/i.exec(body)
  return { status, error: m ? `${m[1]}${m[2] ? `: ${m[2].trim()}` : ''}`.replace(/&quot;/g, '"').slice(0, 220) : null }
}

/** Serves one copy with PHP's own small server for a moment and asks for its home page. */
export async function homePage(php: string, root: string, host: string): Promise<PageLook> {
  const port = await freePort()
  const pub = publicFolder(root)
  let c: ChildProcess | null = null
  try {
    c = spawn(php, ['-d', 'display_errors=1', '-S', `127.0.0.1:${port}`, '-t', pub], { cwd: root, stdio: 'ignore' })
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 150))
      try {
        const r = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', headers: { 'X-Forwarded-Host': host }, signal: AbortSignal.timeout(20_000) })
        return lookAt(r.status, (await r.text()).slice(0, 400_000))
      } catch (e) {
        if (c.exitCode !== null) break
        if ((e as Error).name === 'TimeoutError') return { status: null, error: 'The home page took more than 20 seconds.' }
      }
    }
    return { status: null, error: 'PHP could not serve this copy.' }
  } finally {
    c?.kill('SIGTERM')
  }
}

export interface TrialDeps {
  /** Updates the packages in this folder. */
  install: (path: string, line: (l: string) => void) => Promise<void>
  /** Runs the project's own build in this folder. Throws when it fails. */
  build: (path: string, line: (l: string) => void) => Promise<void>
  php: string | null
}

const copySite = (from: string, to: string): void => {
  mkdirSync(to, { recursive: true })
  for (const n of readdirSync(from)) if (n !== '.git') cpSync(join(from, n), join(to, n), { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true })
}

export async function startTrial(sitePath: string, names: string[], deps: TrialDeps, step: (l: string) => void): Promise<TrialResult> {
  clearTrials()
  const id = randomBytes(6).toString('hex')
  const site = basename(sitePath)
  const copy = join(trialsDir(), id, site)
  const checks: TrialCheck[] = []
  const add = (ok: boolean | null, title: string, text: string): void => void checks.push({ ok, title, text })
  try {
    step('Copying the site')
    const hash = rulesHash(sitePath)
    copySite(sitePath, copy)
    // What the packages offer now, to compare with what they offer afterwards.
    const php = names.filter((n) => n.includes('/') && !n.startsWith('@'))
    const before = new Map(php.map((n) => [n, classesIn(join(sitePath, 'vendor', n))]))
    step('Updating the copy')
    try {
      await deps.install(copy, step)
      add(true, 'The update installs', 'Every package went in without a conflict.')
    } catch (e) {
      add(false, 'The update does not install', (e as Error).message.slice(0, 600))
      rmSync(join(trialsDir(), id), { recursive: true, force: true })
      return { id: null, site, names, ok: false, checks }
    }
    if (php.length) {
      step('Looking for code the new versions no longer support')
      const gone = php.flatMap((n) => {
        const now = classesIn(join(copy, 'vendor', n))
        // An empty answer means the package moved or was replaced: that is not proof that classes are gone.
        return now.size && before.get(n)?.size ? goneClasses(copy, before.get(n)!, now).map((u) => ({ ...u, name: n })) : []
      })
      // Code that asks class_exists() first is ready for both versions: worth a look, not a failure.
      const guarded = (files: string[]): boolean => files.every((f) => /\bclass_exists\s*\(/.test(readFileSync(join(copy, f), 'utf8')))
      if (gone.length) for (const g of gone.slice(0, 8)) add(guarded(g.files) ? null : false, `${g.symbol.split('\\').pop()} is gone from ${g.name}`, `${guarded(g.files) ? 'Your code checks for it first, so it is probably ready, in' : 'Your code still uses it in'} ${g.files.slice(0, 4).join(', ')}${g.files.length > 4 ? ` and ${g.files.length - 4} more` : ''}.${!guarded(g.files) && (topicOf(g.symbol) ?? topicOf(g.name)) ? ` That would break ${topicOf(g.symbol) ?? topicOf(g.name)}.` : ''}`)
      else {
        const used = php.reduce((n, p) => n + phpUses(copy, before.get(p) ?? new Set()).length, 0)
        add(true, 'Nothing your code uses has gone', used ? `${used} ${used === 1 ? 'class' : 'classes'} from these packages ${used === 1 ? 'is' : 'are'} used in your files, and all still exist.` : 'Your own files do not use these packages directly.')
      }
    }
    if (deps.php && existsSync(join(publicFolder(copy), 'index.php'))) {
      step('Opening the home page of both copies')
      const was = await homePage(deps.php, sitePath, site)
      const is = await homePage(deps.php, copy, site)
      const bad = (p: PageLook): boolean => p.status === null || p.status >= 500 || !!p.error
      if (bad(is) && !bad(was)) add(false, 'The home page breaks', is.error ?? `It answers ${is.status}. Before the update it answered ${was.status}.`)
      else if (bad(is)) add(null, 'The home page could not be compared', `It already has a problem before the update: ${was.error ?? `it answers ${was.status}`}.`)
      else add(true, 'The home page still opens', `It answers ${is.status}, the same kind of answer as before. Other pages were not opened.`)
    }
    const scripts = existsSync(join(copy, 'package.json')) ? ((JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }).scripts ?? {}) : {}
    if (scripts.build && existsSync(join(copy, 'node_modules'))) {
      step('Building the copy')
      try {
        await deps.build(copy, step)
        add(true, 'The site still builds', 'npm run build finished without errors.')
      } catch (e) {
        add(false, 'The site no longer builds', (e as Error).message.trim().split('\n').slice(-6).join('\n').slice(0, 600))
      }
    }
    open.set(id, { id, site, sitePath, copy, hash })
    return { id, site, names, ok: checks.every((c) => c.ok !== false), checks }
  } catch (e) {
    rmSync(join(trialsDir(), id), { recursive: true, force: true })
    throw e
  }
}

export function trialFor(id: string): { site: string; sitePath: string } {
  const t = TID.test(id) ? open.get(id) : undefined
  if (!t || !existsSync(t.copy)) throw new Error('That trial is no longer open. Try the update again.')
  return { site: t.site, sitePath: t.sitePath }
}

/** Moves the tested packages into the real site. The caller saves a snapshot first. */
export function keepTrial(id: string): void {
  trialFor(id)
  const t = open.get(id)!
  if (rulesHash(t.sitePath) !== t.hash) throw new Error('The project’s packages changed since this trial, so it no longer fits. Try the update again.')
  const old = join(trialsDir(), id, 'old')
  mkdirSync(old, { recursive: true })
  const moved: string[] = []
  try {
    for (const p of PARTS) {
      if (!existsSync(join(t.copy, p))) continue
      if (existsSync(join(t.sitePath, p))) renameSync(join(t.sitePath, p), join(old, p))
      moved.push(p)
      renameSync(join(t.copy, p), join(t.sitePath, p))
    }
  } catch (e) {
    // Put everything back the way it was.
    for (const p of moved.reverse()) {
      rmSync(join(t.sitePath, p), { recursive: true, force: true })
      if (existsSync(join(old, p))) renameSync(join(old, p), join(t.sitePath, p))
    }
    throw e
  }
  dropTrial(id)
}

export function dropTrial(id: string): void {
  if (!TID.test(id)) return
  open.delete(id)
  rmSync(join(trialsDir(), id), { recursive: true, force: true })
}

/** Copies left from a trial nobody finished. */
export function clearTrials(): void {
  if (!existsSync(trialsDir())) return
  for (const n of readdirSync(trialsDir())) if (TID.test(n) && (!open.has(n) || Date.now() - statSync(join(trialsDir(), n)).mtimeMs > 86_400_000)) dropTrial(n)
}
