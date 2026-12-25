/**
 * Runs an Omega review: copies the project, holds Claude Code inside the sandbox while it tests the
 * copy, gives a second reviewer a fresh copy, then writes the report. The rules, the prompts and
 * the judging are in omegacore.ts; the report is in omegareport.ts.
 */
import { randomUUID } from 'crypto'
import { execFile, execFileSync, spawn, type ChildProcess } from 'child_process'
import { chmodSync, constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join, resolve, sep } from 'path'
import type { OmegaProgress, ReviewInfo, ReviewResult } from '../shared/types'
import { findCli } from './aitools'
import { dirs } from './paths'
import { countFindings, listSourceFiles, mySkillsDir, readReview, reviewsDir, scanSecrets, slugOf } from './review'
import { managedBinDirs, runtimeEnv, runtimesRoot } from './runtimes'
import { changedFiles, treeSignature } from './seckit/deepaudit'
import { modelArgs, type ModelChoice } from './seckit/modelplan'
import { explainFailure, localModelEnv, type LocalModel } from './seckit/reviewers'
import { detectStack } from './seckit/skillplan'
import { skillText } from './seckit/skills'
import { compareVersions } from './versions'
import { scanCode } from './scanners'
import { copyRule, huntPrompt, liveLine, maskable, maskText, mergeOmega, omegaArgs, omegaEnv, omegaSettings, provePrompt, readJson, recheckPrompt, type OmegaResult } from './omegacore'
import { omegaCounts, omegaFixGuideHtml, omegaMarkdown, omegaReportHtml, testPackReadme } from './omegareport'

/** The first Claude Code whose sandbox hides sign-in files from commands on its own. */
export const OMEGA_MIN_CLAUDE = '2.1.341'
const MINUTES = { hunt: 90, prove: 150, recheck: 120 } as const
export type OmegaPhase = 'copy' | 'hunt' | 'prove' | 'recheck' | 'report'

export interface OmegaRun {
  root: string
  name: string
  reviewer: 'claude' | 'claude-local'
  modelName: string
  models: ModelChoice
  local?: LocalModel
  remote?: boolean
  scanners?: boolean
  downloads?: boolean
  /** The id of an earlier Omega review of the same project. */
  retest?: string
}

let state: OmegaProgress | null = null
let child: ChildProcess | null = null
let cancelled = false
let tell: (p: OmegaProgress | null) => void = () => undefined
export const onOmega = (fn: (p: OmegaProgress | null) => void): void => void (tell = fn)
export const omegaState = (): OmegaProgress | null => state

const push = (patch: Partial<OmegaProgress>, line?: string): void => {
  if (!state) return
  state = { ...state, ...patch, lines: line ? [...state.lines.slice(-60), { at: Date.now(), text: line }] : state.lines }
  tell(state)
}

export function cancelOmega(): boolean {
  if (!state || state.status !== 'running') return false
  cancelled = true
  killTree(child)
  return true
}

function killTree(c: ChildProcess | null): void {
  if (!c?.pid) return
  try {
    process.kill(-c.pid, 'SIGTERM')
  } catch {
    c.kill('SIGTERM')
  }
}

export const omegaDir = (id: string): string => join(reviewsDir(), `${id}.omega`)

// ---------------------------------------------------------------- The copy

export interface CopyNotes {
  files: number
  swapped: number
  left: string[]
}

/** Copies a project without its secrets, real data, or anything that could change how the reviewer runs. */
export function copyForOmega(root: string, dest: string): CopyNotes {
  const notes: CopyNotes = { files: 0, swapped: 0, left: [] }
  const base = resolve(root)
  const walk = (dir: string, rel: string, depth: number): void => {
    if (depth > 40) return
    mkdirSync(join(dest, rel), { recursive: true })
    for (const name of readdirSync(dir)) {
      if (cancelled) throw new Error('Stopped.')
      const from = join(dir, name)
      const r = rel ? `${rel}/${name}` : name
      const st = lstatSync(from)
      if (st.isSymbolicLink()) {
        // Links inside the project stay; a link that leads out of it would show the reviewer other files.
        const target = resolve(dirname(from), readlinkSync(from))
        if (target.startsWith(base + sep) && !readlinkSync(from).startsWith('/')) symlinkSync(readlinkSync(from), join(dest, r))
        else notes.left.push(`${r} (a link to somewhere else)`)
        continue
      }
      const rule = copyRule(r, st.size, st.isDirectory())
      if (rule === 'skip') {
        if (!['.DS_Store', '.git'].includes(name)) notes.left.push(r)
        continue
      }
      if (st.isDirectory()) {
        walk(from, r, depth + 1)
        continue
      }
      if (!st.isFile()) continue
      // A project's own instructions for AI tools are kept to read, under a name no tool obeys.
      const to = join(dest, /^(CLAUDE|AGENTS|GEMINI)(\.local)?\.md$/i.test(name) ? `${r}.txt` : r)
      notes.files++
      if (rule === 'placeholder') {
        writeFileSync(to, 'omega-made-up\n')
        notes.swapped++
        continue
      }
      if (maskable(r, st.size)) {
        const text = readFileSync(from, 'utf8')
        if (!text.includes('\0')) {
          const m = maskText(r, text)
          if (m.swapped) {
            notes.swapped += m.swapped
            writeFileSync(to, m.text)
            chmodSync(to, st.mode | 0o600)
            continue
          }
        }
      }
      copyFileSync(from, to, constants.COPYFILE_FICLONE)
      chmodSync(to, st.mode | 0o600)
    }
  }
  walk(base, '', 0)
  return notes
}

// ---------------------------------------------------------------- One phase

const lsof = (args: string[]): Promise<string> => new Promise((r) => execFile('/usr/sbin/lsof', args, { timeout: 15_000 }, (_e, out) => r(String(out ?? ''))))

/** Stops servers a test left running, and only those: they must be in the test ports and started from the work folder. */
async function sweep(work: string): Promise<void> {
  const pids = (await lsof(['-nP', '-iTCP:41000-41999', '-sTCP:LISTEN', '-t'])).split('\n').filter((p) => /^\d+$/.test(p))
  for (const pid of new Set(pids)) {
    const cwd = /^n(.+)$/m.exec(await lsof(['-a', '-p', pid, '-d', 'cwd', '-Fn']))?.[1] ?? ''
    if (cwd === work || cwd.startsWith(work + sep)) {
      try {
        process.kill(Number(pid), 'SIGTERM')
      } catch {
        // Already gone.
      }
    }
  }
}

/** Runs Claude Code for one phase and follows what it does. */
export function runPhase(bin: string, args: string[], env: NodeJS.ProcessEnv, cwd: string, minutes: number, onLine: (l: string) => void, onModel: (m: string) => void): Promise<void> {
  return new Promise((done, fail) => {
    const c = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    child = c
    let buf = ''
    let err = ''
    let result: { error?: string } | null = null
    const timer = setTimeout(() => {
      err += '\nIt ran out of time.'
      killTree(c)
    }, minutes * 60_000)
    c.stdout.on('data', (d) => {
      buf += d.toString()
      const lines = buf.split('\n')
      buf = lines.pop() ?? ''
      for (const l of lines) {
        const e = liveLine(l)
        if (e?.model) onModel(e.model)
        if (e?.text) onLine(e.text)
        if (e?.done) result = { error: e.error }
      }
    })
    c.stderr.on('data', (d) => (err = (err + d.toString()).slice(-20_000)))
    c.on('error', (e) => {
      clearTimeout(timer)
      fail(e)
    })
    c.on('close', (code) => {
      clearTimeout(timer)
      child = null
      if (cancelled) fail(new Error('Stopped.'))
      else if (result && !result.error) done()
      else fail(new Error(result?.error || err.trim() || `It stopped with code ${code}.`))
    })
  })
}

// ---------------------------------------------------------------- The whole review

/** Program folders inside the home folder that tests may read (never their data). */
function programFolders(): string[] {
  const list = [dirs.php(), runtimesRoot(), dirs.mysql(), dirs.bin(), dirs.postgres(), join(dirs.root(), 'composer'), ...Object.values(managedBinDirs())]
  return [...new Set(list.filter((d): d is string => !!d && existsSync(d)))]
}

/** mysqld and friends from Laramac's own folders, so a test can start its own database. */
function databasePath(): string {
  const bins: string[] = []
  for (const base of [dirs.mysql(), dirs.postgres()]) {
    if (!existsSync(base)) continue
    for (const v of readdirSync(base)) for (const p of [join(base, v, 'bin'), join(base, v, 'pgsql', 'bin')]) if (existsSync(p)) bins.push(p)
  }
  return bins.join(':')
}

export function claudeVersion(bin: string): string | null {
  try {
    return /(\d+\.\d+\.\d+)/.exec(execFileSync(bin, ['--version'], { timeout: 20_000, env: { ...process.env, ...runtimeEnv() } }).toString())?.[1] ?? null
  } catch {
    return null
  }
}

/** Keeps text files of a test pack free of anything that looks like a real key. */
function cleanFolder(dir: string): void {
  if (!existsSync(dir)) return
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    const st = lstatSync(p)
    if (st.isSymbolicLink()) rmSync(p, { force: true })
    else if (st.isDirectory()) cleanFolder(p)
    else if (!st.isFile() || st.size > 5_000_000) rmSync(p, { force: true })
    else {
      const t = readFileSync(p, 'utf8')
      const m = t.includes('\0') ? null : maskText(n, t)
      if (m?.swapped) writeFileSync(p, m.text)
    }
  }
}

export async function runOmega(o: OmegaRun, update: (p: number | null, l?: string) => void): Promise<ReviewResult> {
  if (state?.status === 'running') throw new Error('An Omega review is already running. Wait for it, or stop it first.')
  const bin = findCli(['claude'])
  if (!bin) throw new Error('Omega runs on Claude Code. Install it on the AI tools page first.')
  const version = claudeVersion(bin)
  if (version && compareVersions(version, OMEGA_MIN_CLAUDE) < 0) throw new Error(`Omega needs Claude Code ${OMEGA_MIN_CLAUDE} or newer, for its sandbox. You have ${version}: update it on the Updates page.`)
  const started = Date.now()
  const when = new Date()
  const id = `${slugOf(o.name)}-${when.toISOString().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const out = omegaDir(id)
  const work = join(out, 'work')
  const fresh = join(out, 'fresh')
  cancelled = false
  const who = o.reviewer === 'claude' ? 'Claude' : (o.local?.model ?? o.modelName)
  state = { id, name: o.name, reviewer: who, status: 'running', phase: 'copy', startedAt: started, lines: [], retest: !!o.retest, models: {} }
  tell(state)
  const step = (phase: OmegaPhase, pct: number, label: string): void => {
    push({ phase }, label)
    update(pct, `Omega: ${label}`)
  }
  try {
    step('copy', 3, 'Making a private copy without your real passwords')
    mkdirSync(work, { recursive: true, mode: 0o700 })
    chmodSync(out, 0o700)
    const before = treeSignature(o.root)
    const files = listSourceFiles(o.root)
    const secrets = scanSecrets(o.root, files)
    const copy = copyForOmega(o.root, fresh)
    push({}, `${copy.files} files copied, ${copy.swapped} passwords and keys swapped for made-up ones`)
    const place = (): void => {
      rmSync(join(work, 'app'), { recursive: true, force: true })
      cpSync(fresh, join(work, 'app'), { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true })
    }
    place()
    for (const d of ['tests', 'evidence', 'evidence/recheck']) mkdirSync(join(work, d), { recursive: true })
    let retestOf: string | undefined
    if (o.retest) {
      const old = omegaDir(o.retest)
      const list = readJson(join(old, 'findings.json')) as OmegaResult | null
      if (!list?.findings) throw new Error('The earlier Omega review is not on this Mac any more, so there is nothing to compare with.')
      mkdirSync(join(work, 'previous'), { recursive: true })
      writeFileSync(join(work, 'previous', 'findings.json'), JSON.stringify(list.findings, null, 2))
      if (existsSync(join(old, 'tests'))) cpSync(join(old, 'tests'), join(work, 'previous', 'tests'), { recursive: true })
      retestOf = list.findings.length || list.fixed ? new Date(statSync(join(old, 'findings.json')).mtimeMs).toLocaleDateString('en-GB', { dateStyle: 'long' }) : undefined
    }
    const scan = o.scanners === false ? null : await scanCode(o.root, (l) => push({}, l))

    const rt = runtimeEnv()
    const extra = databasePath()
    const { env, secretVars } = omegaEnv(process.env, { ...rt, PATH: `${rt.PATH}${extra ? `:${extra}` : ''}` }, o.reviewer === 'claude-local' && o.local ? { ...localModelEnv(o.local), CLAUDE_CODE_MAX_OUTPUT_TOKENS: '32000' } : {})
    const settingsFile = join(out, 'claude-settings.json')
    writeFileSync(settingsFile, JSON.stringify(omegaSettings({ work, home: homedir(), programs: programFolders(), downloads: !!o.downloads, secretVars }), null, 2))
    const problems: string[] = []
    let last = ''
    const phase = async (p: 'hunt' | 'prove' | 'recheck', pct: number, label: string, prompt: string): Promise<boolean> => {
      if (cancelled) throw new Error('Stopped.')
      step(p, pct, label)
      last = randomUUID()
      const model = o.reviewer === 'claude-local' && o.local ? ['--model', o.local.model] : modelArgs('deep', o.models)
      try {
        await runPhase(bin, omegaArgs({ prompt, settingsFile, session: last, name: `Laramac Omega ${p}: ${o.name}`, model, effort: o.reviewer === 'claude' ? 'high' : undefined }), env, work, MINUTES[p], (l) => {
          push({}, l)
          update(null, `Omega: ${l.slice(0, 80)}`)
        }, (m) => push({ models: { ...(state?.models ?? {}), [p]: m } }))
        return true
      } catch (e) {
        if (cancelled) throw e
        const why = explainFailure(o.reviewer, (e as Error).message)
        if (p === 'hunt') throw new Error(why)
        problems.push(`The ${p === 'prove' ? 'testing' : 'second review'} step did not finish: ${why}`)
        push({}, why)
        return false
      } finally {
        await sweep(work)
      }
    }
    const names = { name: o.name, previous: !!o.retest }
    const method = `Method notes to follow:\n${skillText(['untrusted-content-guard', 'review-vectors', 'security-code-review', 'false-positive-check'], [join(mySkillsDir(), 'skills')])}`
    await phase('hunt', 12, 'Reading everything and listing what could be wrong', huntPrompt({ ...names, stack: detectStack(o.root), scanners: scan?.lines ?? [], skills: method }))
    if (!Array.isArray(readJson(join(work, 'candidates.json')))) throw new Error(`${who} read the project but left no list to test. Start it again; if it keeps happening, choose Claude as the reviewer.`)
    const proved = await phase('prove', 35, 'Running the copy and attacking it', provePrompt(names))
    if (!Array.isArray(readJson(join(work, 'findings.json')))) copyFileSync(join(work, 'candidates.json'), join(work, 'findings.json'))
    // A fresh, untouched copy, so nothing the first tester changed can fool the second.
    push({}, 'Putting a fresh copy in place for the second reviewer')
    place()
    rmSync(join(work, 'tests', 'db'), { recursive: true, force: true })
    if (proved || !cancelled) await phase('recheck', 70, 'A second reviewer repeats every test and tries to prove it wrong', recheckPrompt(names))

    step('report', 94, 'Checking the evidence and writing the report')
    const r = mergeOmega(work, o.root, !!o.retest, scan ?? undefined)
    r.problems.unshift(...problems)
    const changed = changedFiles(before, treeSignature(o.root))
    if (changed.length) r.problems.unshift(`These files in your project changed while the review ran: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ` and ${changed.length - 8} more` : ''}. Omega cannot write there, so this is usually you or another program at work; the review covers how they were at the start.`)
    if (copy.left.length) r.limits.push(`Left out of the test copy: ${copy.left.slice(0, 10).join(', ')}${copy.left.length > 10 ? ` and ${copy.left.length - 10} more` : ''}.`)
    const usedModels = [...new Set(Object.values(state?.models ?? {}))].filter(Boolean)
    const reviewer = o.reviewer === 'claude' ? `Claude Code${usedModels.length ? ` (${usedModels.join(', ')})` : ''}` : `Claude Code on ${o.local?.model ?? o.modelName}`
    const meta = { name: o.name, when, reviewer, files: files.length, retestOf, secrets, swapped: copy.swapped }
    const markdown = omegaMarkdown(r, meta)
    // What stays: the reports, the tests and their output. The copies of your code are deleted.
    for (const d of ['tests', 'evidence']) {
      rmSync(join(work, d, 'db'), { recursive: true, force: true })
      cleanFolder(join(work, d))
      renameSync(join(work, d), join(out, d))
    }
    writeFileSync(join(out, 'findings.json'), JSON.stringify(r, null, 2))
    writeFileSync(join(out, 'report.html'), omegaReportHtml(r, meta))
    writeFileSync(join(out, 'fix-guide.html'), omegaFixGuideHtml(r, meta))
    writeFileSync(join(out, 'READ-ME.txt'), testPackReadme(r, meta))
    const title = `${o.name}, Omega${o.retest ? ' retest' : ''}, ${when.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`
    const reportPath = join(reviewsDir(), `${id}.md`)
    writeFileSync(reportPath, markdown)
    const n = (s: string): number => r.findings.filter((f) => f.status === s).length
    const info: ReviewInfo = { id, title, folder: o.remote ? '' : o.root, reviewer: o.reviewer, focus: 'security', at: when.toISOString(), counts: omegaCounts(r.findings), secrets: secrets.length, remote: !!o.remote, omega: { proven: n('proven'), read: n('read'), possible: n('possible'), ruledOut: r.disproved.length, fixed: r.fixed.length, tests: r.tests.length, retestOf: o.retest } }
    writeFileSync(join(reviewsDir(), `${id}.json`), JSON.stringify(info))
    push({ status: 'done', phase: 'report' }, 'Done')
    return { ...info, markdown, secrets, files: files.length, ms: Date.now() - started, reportPath, counts: countFindings(markdown) }
  } catch (e) {
    push({ status: cancelled ? 'stopped' : 'failed', error: (e as Error).message }, (e as Error).message)
    throw e
  } finally {
    child = null
    await sweep(work).catch(() => undefined)
    for (const d of [work, fresh]) rmSync(d, { recursive: true, force: true })
    rmSync(join(out, 'claude-settings.json'), { force: true })
    if (state?.status !== 'done') rmSync(out, { recursive: true, force: true })
  }
}

/** Is there an Omega review with this id, with its files still here? */
export function omegaFile(id: string, what: 'report' | 'fix-guide'): string {
  readReview(id)
  const p = join(omegaDir(id), `${what}.html`)
  if (!existsSync(p)) throw new Error('That report is no longer on this Mac.')
  return p
}

/** The test pack as one zip: scripts, their output, and how to run them. */
export function omegaPack(id: string, dest: string): Promise<void> {
  readReview(id)
  const dir = omegaDir(id)
  if (!existsSync(join(dir, 'tests'))) throw new Error('That test pack is no longer on this Mac.')
  rmSync(dest, { force: true })
  return new Promise((ok, no) => execFile('/usr/bin/zip', ['-qr', dest, 'READ-ME.txt', 'tests', 'evidence'], { cwd: dir }, (e) => (e ? no(new Error('The test pack could not be saved there.')) : ok())))
}

/** Word file from a report page, with the converter that comes with macOS. */
export function htmlToDocx(html: string, dest: string): Promise<void> {
  return new Promise((ok, no) => execFile('/usr/bin/textutil', ['-convert', 'docx', '-output', dest, html], (e) => (e ? no(new Error('The Word file could not be made. Save it as PDF instead.')) : ok())))
}
