/**
 * Runs an Omega review: copies the project, holds Claude Code inside the sandbox while it tests the
 * copy, gives a second reviewer a fresh copy, then writes the report. The rules, the prompts and
 * the judging are in omegacore.ts; the report is in omegareport.ts.
 */
import { randomUUID } from 'crypto'
import { execFile, execFileSync, spawn, type ChildProcess } from 'child_process'
import { chmodSync, constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join, resolve, sep } from 'path'
import type { OmegaPaused, OmegaProgress, ReviewInfo, SecretHit, ReviewResult } from '../shared/types'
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
import { scanCode, type ScanOutcome } from './scanners'
import { deeperPrompt, fixPrompt, prepareFixes, readFixes, readMatrix } from './omegafix'
import { guideFor, HUNT_PASSES, joinPasses, repairPrompt } from './omegaguide'
import { carryForward, changesLine, copyMissing, fingerprint, placeMemory, readMemory, type Decision, type Memory } from './omegamemory'
import { copyRule, huntPrompt, liveLine, maskable, maskText, mergeOmega, CARRY_ON, limitEnds, omegaArgs, omegaEnv, omegaSettings, provePrompt, readJson, recheckPrompt } from './omegacore'
import { omegaCounts, omegaFixGuideHtml, omegaMarkdown, omegaReportHtml, testPackReadme } from './omegareport'

/** The first Claude Code whose sandbox hides sign-in files from commands on its own. */
export const OMEGA_MIN_CLAUDE = '2.1.341'
const MINUTES = { hunt: 90, prove: 150, recheck: 150, fix: 150 } as const
const STEP_WORDS = { hunt: 'reading', prove: 'testing', recheck: 'second review', fix: 'fixing' } as const
export type OmegaPhase = 'copy' | 'hunt' | 'prove' | 'recheck' | 'fix' | 'report'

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
  /** What the owner decided about the earlier review's findings, by their place in its report. */
  decided?: Record<number, Decision>
  /** Another model tests, and Claude is the second reviewer. */
  claudeRechecks?: boolean
  /** A second round of attacks after the first. On unless false. */
  deeper?: boolean
  /** Write fixes and try them on the copy. On unless false. */
  fixes?: boolean
}

/**
 * Everything a review needs to go on later: after a usage limit, a closed app, an update or a crash.
 * It sits next to the private copy, which stays until the review is finished or thrown away.
 */
interface Saved {
  run: Omit<OmegaRun, 'local'> & { local?: { baseUrl: string; model: string } }
  id: string
  when: string
  spent: number
  before: [string, string][]
  files: number
  files0: Record<string, string>
  secrets: SecretHit[]
  copy: CopyNotes
  scan: ScanOutcome | null
  /** Steps that are finished, and the one that was going on with its conversation. */
  done: string[]
  now: { key: string; phase: 'hunt' | 'prove' | 'recheck' | 'fix'; session: string } | null
  /** The attack scripts as they were before the fixes: a changed one proves nothing. */
  scripts?: Record<string, string>
  problems: string[]
  models: OmegaProgress['models']
  lines: OmegaProgress['lines']
  why?: string
  pausedAt?: number
}
/** The review stopped, but nothing is lost. */
export class OmegaPause extends Error {}
const KEEP_DAYS = 14
const savedFile = (id: string): string => join(omegaDir(id), 'carry-on.json')
const readSaved = (id: string): Saved | null => {
  if (!/^[a-z0-9-]{8,140}$/.test(id) || !existsSync(savedFile(id)) || !existsSync(join(omegaDir(id), 'work'))) return null
  const s = readJson(savedFile(id)) as Saved | null
  return s && s.id === id && Array.isArray(s.done) ? s : null
}
const wipe = (id: string): void => rmSync(omegaDir(id), { recursive: true, force: true })

/** Reviews waiting to go on, newest first. Ones nobody came back to are deleted after two weeks. */
export function pausedOmegas(): OmegaPaused[] {
  if (!existsSync(reviewsDir())) return []
  return readdirSync(reviewsDir())
    .filter((n) => n.endsWith('.omega') && existsSync(join(reviewsDir(), n, 'carry-on.json')))
    .flatMap((n) => {
      const id = n.replace(/\.omega$/, '')
      if (state?.status === 'running' && state.id === id) return []
      const s = readSaved(id)
      const at = s ? (s.pausedAt ?? lstatSync(savedFile(id)).mtimeMs) : 0
      if (!s || Date.now() - at > KEEP_DAYS * 86_400_000) {
        wipe(id)
        return []
      }
      return [{ id, name: s.run.name, phase: s.now?.phase ?? 'hunt', at, why: s.why ?? 'Laramac was closed while it worked.', ai: s.run.local?.model, canReport: existsSync(join(omegaDir(id), 'work', 'findings.json')) }]
    })
    .sort((a, b) => b.at - a.at)
}
export function dropOmega(id: string): void {
  if (readSaved(id)) wipe(id)
}
/** The model of a paused review, so its key can be looked up again: keys are never saved with it. */
export const pausedModel = (id: string): { baseUrl: string; model: string } | undefined => readSaved(id)?.run.local

let state: OmegaProgress | null = null
let leaving = false
/** Laramac is closing: stop the work in a way that can go on later. */
export async function leaveOmega(): Promise<void> {
  if (state?.status !== 'running') return
  leaving = true
  killTree(child)
  for (let i = 0; i < 60 && state?.status === 'running'; i++) await new Promise((r) => setTimeout(r, 100))
}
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

const limitWord = /\b(hit|reached)\b.{0,40}\blimit\b/i
/** Runs Claude Code for one phase and follows what it does. */
export function runPhase(bin: string, args: string[], env: NodeJS.ProcessEnv, cwd: string, minutes: number, onLine: (l: string) => void, onModel: (m: string) => void): Promise<void> {
  return new Promise((done, fail) => {
    const c = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    child = c
    let buf = ''
    let err = ''
    let result: { error?: string } | null = null
    let lastText = ''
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
        if (e?.text) onLine((lastText = e.text))
        if (e?.done) {
          result = { error: e.error }
          // It has answered. A server it left running would hold the line open for hours.
          setTimeout(() => killTree(c), 15_000).unref()
        }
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
      else fail(new Error((limitWord.test(lastText) && lastText) || result?.error || err.trim() || `It stopped with code ${code}.`))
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

/** Goes on with a paused review, or (`report`) writes up what there is without doing more. */
export function continueOmega(id: string, how: 'go' | 'report', local: LocalModel | undefined, update: (p: number | null, l?: string) => void): Promise<ReviewResult> {
  const s = readSaved(id)
  if (!s) return Promise.reject(new Error('That review can no longer go on. Start a new one.'))
  return runOmega({ ...s.run, local }, update, s, how === 'report')
}

export async function runOmega(o: OmegaRun, update: (p: number | null, l?: string) => void, again?: Saved, reportOnly = false): Promise<ReviewResult> {
  if (state?.status === 'running') throw new Error('An Omega review is already running. Wait for it, or stop it first.')
  const bin = findCli(['claude'])
  if (!bin) throw new Error('Omega runs on Claude Code. Install it on the AI tools page first.')
  const version = claudeVersion(bin)
  if (version && compareVersions(version, OMEGA_MIN_CLAUDE) < 0) throw new Error(`Omega needs Claude Code ${OMEGA_MIN_CLAUDE} or newer, for its sandbox. You have ${version}: update it on the Updates page.`)
  const started = Date.now() - (again?.spent ?? 0)
  const when = again ? new Date(again.when) : new Date()
  const id = again?.id ?? `${slugOf(o.name)}-${when.toISOString().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const out = omegaDir(id)
  const work = join(out, 'work')
  const fresh = join(out, 'fresh')
  cancelled = false
  leaving = false
  let saved: Saved | null = again ?? null
  const who = o.reviewer === 'claude' ? 'Claude' : (o.local?.model ?? o.modelName)
  state = { id, name: o.name, reviewer: who, status: 'running', phase: 'copy', startedAt: started, lines: again?.lines ?? [], retest: !!o.retest, models: again?.models ?? {} }
  tell(state)
  const step = (phase: OmegaPhase, pct: number, label: string): void => {
    push({ phase }, label)
    update(pct, `Omega: ${label}`)
  }
  const save = (): void => {
    if (!saved) return
    Object.assign(saved, { lines: state?.lines ?? [], models: state?.models ?? {}, spent: Date.now() - started })
    writeFileSync(savedFile(id), JSON.stringify(saved), { mode: 0o600 })
  }
  try {
    if (again) push({}, reportOnly ? 'Writing up what there is' : 'Carrying on where it stopped')
    else step('copy', 3, 'Making a private copy without your real passwords')
    mkdirSync(work, { recursive: true, mode: 0o700 })
    chmodSync(out, 0o700)
    const place = (): void => {
      rmSync(join(work, 'app'), { recursive: true, force: true })
      cpSync(fresh, join(work, 'app'), { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true })
    }
    let memory: Memory | undefined
    if (!saved) {
      const before = treeSignature(o.root)
      const list = listSourceFiles(o.root)
      const secrets = scanSecrets(o.root, list)
      const copy = copyForOmega(o.root, fresh)
      push({}, `${copy.files} files copied, ${copy.swapped} passwords and keys swapped for made-up ones`)
      place()
      for (const d of ['tests', 'evidence', 'evidence/recheck']) mkdirSync(join(work, d), { recursive: true })
      const files0 = fingerprint(o.root, list)
      if (o.retest) {
        const old = omegaDir(o.retest)
        memory = readMemory(old, files0, o.decided)
        placeMemory(memory, old, work)
        push({}, `Remembering last time: ${memory.findings.length} findings and their tests. ${changesLine(memory.changes)}`)
      }
      const scan = o.scanners === false ? null : await scanCode(o.root, (l) => push({}, l))
      saved = { run: { ...o, local: o.local && { baseUrl: o.local.baseUrl, model: o.local.model } }, id, when: when.toISOString(), spent: 0, before: [...before], files: list.length, files0, secrets, copy, scan, done: [], now: null, problems: [], models: {}, lines: [] }
      save()
    } else if (o.retest) memory = readMemory(omegaDir(o.retest), saved.files0, o.decided)
    const keep = saved
    const { files0, secrets, copy, scan } = keep
    const retestOf = memory?.when.toLocaleDateString('en-GB', { dateStyle: 'long' })
    // Code from a zip or the internet is gone after a pause. The untouched copy stands in for it.
    const project = existsSync(o.root) ? o.root : fresh

    const rt = runtimeEnv()
    const extra = databasePath()
    const other = o.reviewer === 'claude-local' && !!o.local
    const base = { ...rt, PATH: `${rt.PATH}${extra ? `:${extra}` : ''}` }
    const { env, secretVars } = omegaEnv(process.env, base, other ? { ...localModelEnv(o.local!), CLAUDE_CODE_MAX_OUTPUT_TOKENS: '32000' } : {})
    // Claude as the second reviewer of another model's work uses your own Claude sign-in, never that model's key.
    const claudeEnv = other && o.claudeRechecks ? omegaEnv(process.env, base, {}).env : env
    const settingsFile = join(out, 'claude-settings.json')
    writeFileSync(settingsFile, JSON.stringify(omegaSettings({ work, home: homedir(), programs: programFolders(), downloads: !!o.downloads, secretVars }), null, 2))
    const problems = keep.problems
    let last = ''
    const phase = async (p: 'hunt' | 'prove' | 'recheck' | 'fix', pct: number, label: string, prompt: string, minutes: number = MINUTES[p]): Promise<boolean> => {
      if (cancelled) throw new Error('Stopped.')
      const key = `${p}: ${label}`
      if (keep.done.includes(key)) return true
      if (reportOnly) return false
      step(p, pct, label)
      // The step that was cut off goes on in its own conversation. Any other starts a new one.
      let resume = keep.now?.key === key
      last = resume ? keep.now!.session : randomUUID()
      keep.now = { key, phase: p, session: last }
      save()
      const local = other && !(p === 'recheck' && o.claudeRechecks)
      const model = local ? ['--model', o.local!.model] : modelArgs('deep', o.models)
      try {
        for (let waits = 0; ; waits++) {
          try {
            await runPhase(bin, omegaArgs({ prompt: resume ? CARRY_ON : prompt, resume, settingsFile, session: last, name: `Laramac Omega ${p}: ${o.name}`, model, effort: local ? undefined : 'high' }), local ? env : claudeEnv, work, minutes, (l) => {
              push({}, l)
              update(null, `Omega: ${l.slice(0, 80)}`)
            }, (m) => push({ models: { ...(state?.models ?? {}), [p]: m } }))
            keep.done.push(key)
            keep.now = null
            save()
            return true
          } catch (e) {
            if (resume && /no conversation found|session.{0,60}(not found|does not exist)/i.test((e as Error).message)) {
              resume = false
              last = randomUUID()
              keep.now = { key, phase: p, session: last }
              save()
              continue
            }
            // A usage limit is a pause, not the end: wait for it, then go on in the same conversation.
            const until = local || cancelled || leaving || waits > 2 ? null : limitEnds((e as Error).message)
            if (!until) throw e
            await sweep(work)
            const say = `Your Claude limit is used up. Omega carries on by itself at ${until.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Leave Laramac open.`
            push({}, say)
            update(null, say)
            save()
            while (!cancelled && !leaving && Date.now() < until.getTime() + 90_000) await new Promise((r) => setTimeout(r, 3000))
            if (cancelled || leaving) throw new Error('Stopped.')
            resume = true
            push({}, 'Carrying on')
          }
        }
      } catch (e) {
        if (cancelled) throw e
        if (leaving) throw new OmegaPause('Laramac was closed while it worked.')
        const why = explainFailure(local ? 'claude-local' : 'claude', (e as Error).message)
        // Out of time means it had its turn. Anything else (a limit, no internet, signed out) can pass.
        if (!/ran out of time/i.test((e as Error).message) && !(p === 'hunt' && other)) throw new OmegaPause(why)
        if (p === 'hunt') throw new Error(why)
        problems.push(`The ${STEP_WORDS[p]} step did not finish: ${why}`)
        push({}, why)
        return false
      } finally {
        await sweep(work)
      }
    }
    const names = { name: o.name, previous: !!o.retest }
    const repair = async (file: string): Promise<void> => {
      if (!existsSync(join(work, file)) || readJson(join(work, file)) !== null) return
      push({}, `Repairing the form of ${file}`)
      const p = file.startsWith('candidates') ? 'hunt' : file.startsWith('findings') || file.startsWith('matrix') ? 'prove' : file.startsWith('fixes') ? 'fix' : 'recheck'
      await phase(p, p === 'hunt' ? 28 : p === 'prove' ? 62 : p === 'recheck' ? 78 : 92, `Tidying up ${file}`, repairPrompt(file), 10).catch((e) => {
        if (cancelled || e instanceof OmegaPause) throw e
      })
    }
    const method = `Method notes to follow:\n${skillText(['untrusted-content-guard', 'review-vectors', 'security-code-review', 'false-positive-check'], [join(mySkillsDir(), 'skills')])}`
    const asked = huntPrompt({ ...names, stack: detectStack(o.root), scanners: scan?.lines ?? [], skills: method })
    if (other) {
      for (const [i, pass] of HUNT_PASSES.entries())
        await phase('hunt', 12 + i * 7, pass.label, asked + guideFor('hunt', pass), 45).catch((e) => {
          // One pass that fails costs its part, not the whole review.
          if (cancelled || e instanceof OmegaPause) throw e
          problems.push(`One reading pass (${pass.label.toLowerCase()}) did not finish: ${(e as Error).message}`)
        })
      for (const pass of HUNT_PASSES) await repair(`candidates-${pass.id}.json`)
      joinPasses(work, memory?.findings.map((f) => f.id))
    } else await phase('hunt', 12, 'Reading everything and listing what could be wrong', asked)
    await repair('candidates.json')
    if (!Array.isArray(readJson(join(work, 'candidates.json')))) throw new Error(`${who} read the project but left no list to test. Start it again; if it keeps happening, choose Claude as the reviewer.`)
    const proved = await phase('prove', 30, 'Running the copy and attacking it', provePrompt(names) + (other ? guideFor('prove') : ''))
    await repair('findings.json')
    if (!Array.isArray(readJson(join(work, 'findings.json')))) copyFileSync(join(work, 'candidates.json'), join(work, 'findings.json'))
    if (o.deeper !== false) {
      // The first round's list is kept aside: a second round that breaks it must not cost what was found.
      const first = join(work, 'evidence', 'round-one.json')
      if (!existsSync(first)) copyFileSync(join(work, 'findings.json'), first)
      await phase('prove', 48, 'A second round of attacks: every role, odd values, two at once, and chains', deeperPrompt(names) + (other ? guideFor('prove') : ''))
      await repair('findings.json')
      await repair('matrix.json')
      const n = (f: string): number => ((readJson(f) as unknown[] | null) ?? []).length
      if (n(join(work, 'findings.json')) < n(first)) {
        copyFileSync(first, join(work, 'findings.json'))
        problems.push('The second round of attacks lost part of the first list, so only the first round counts.')
      }
    }
    // A fresh, untouched copy, so nothing the first tester changed can fool the second.
    if (!keep.done.includes('fresh copy') && !reportOnly) {
      push({}, 'Putting a fresh copy in place for the second reviewer')
      place()
      rmSync(join(work, 'tests', 'db'), { recursive: true, force: true })
      keep.done.push('fresh copy')
    }
    if (reportOnly && keep.now) problems.push(`The ${STEP_WORDS[keep.now.phase]} step was cut off, and you asked for the report without the rest. ${keep.why ?? ''}`.trim())
    if (proved || !cancelled) await phase('recheck', 66, 'A second reviewer repeats every test and tries to prove it wrong', recheckPrompt(names) + (other && !o.claudeRechecks ? guideFor('recheck') : ''))
    await repair('recheck.json')

    // Fixes are for what both reviewers stand behind. They are tried on the copy, and nowhere else.
    const sure = o.fixes === false ? [] : mergeOmega(work, project, !!o.retest, scan ?? undefined).findings.filter((f) => (f.status === 'proven' || f.status === 'read') && f.file)
    if (sure.length && !reportOnly) {
      if (!keep.done.includes('copy for fixes')) {
        push({}, 'Putting a fresh copy in place for the fixes')
        place()
        rmSync(join(work, 'tests', 'db'), { recursive: true, force: true })
        keep.scripts = prepareFixes(work)
        keep.done.push('copy for fixes')
      }
      await phase('fix', 80, 'Writing fixes on the copy, and attacking them again', fixPrompt({ name: o.name, ids: sure.map((f) => f.id) }) + (other ? guideFor('prove').split('\n\nWork through')[0] : ''))
      await repair('fixes.json')
    }

    step('report', 94, 'Checking the evidence and writing the report')
    const r = mergeOmega(work, project, !!o.retest, scan ?? undefined)
    r.matrix = readMatrix(work)
    if (keep.scripts) {
      const fixes = await readFixes(work, fresh, project, r.findings, keep.scripts)
      for (const f of r.findings) f.fix = fixes[f.id]
      const good = r.findings.filter((f) => f.fix?.patch)
      rmSync(join(out, 'fixes'), { recursive: true, force: true })
      if (good.length) {
        mkdirSync(join(out, 'fixes'), { recursive: true })
        for (const f of good) writeFileSync(join(out, 'fixes', `${f.id}.patch`), f.fix!.patch)
        // In one file, in the order they were made, so it goes in with one command.
        const order = (readJson(join(work, 'fixes.json')) as { id?: string }[] | null)?.map((x) => String(x?.id ?? '').toUpperCase()) ?? []
        writeFileSync(join(out, 'fixes', 'all-fixes.patch'), good.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map((f) => f.fix!.patch.trimEnd()).join('\n') + '\n')
      }
    }
    if (memory) {
      carryForward(r, memory)
      // The tests travel on, so the next retest can run them all again.
      copyMissing(join(work, 'previous', 'tests'), join(work, 'tests'))
    }
    r.problems.unshift(...problems)
    const changed = project === o.root ? changedFiles(new Map(keep.before), treeSignature(o.root)) : []
    if (changed.length) r.problems.unshift(`These files in your project changed while the review ran: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ` and ${changed.length - 8} more` : ''}. Omega cannot write there, so this is usually you or another program at work; the review covers how they were at the start.`)
    if (copy.left.length) r.limits.push(`Left out of the test copy: ${copy.left.slice(0, 10).join(', ')}${copy.left.length > 10 ? ` and ${copy.left.length - 10} more` : ''}.`)
    const usedModels = [...new Set(Object.values(state?.models ?? {}))].filter(Boolean)
    const reviewer = o.reviewer === 'claude' ? `Claude Code${usedModels.length ? ` (${usedModels.join(', ')})` : ''}` : `Claude Code on ${o.local?.model ?? o.modelName}${o.claudeRechecks ? ', checked by Claude' : ''}`
    const meta = { name: o.name, when, reviewer, files: keep.files, retestOf, changes: memory ? changesLine(memory.changes) : undefined, secrets, swapped: copy.swapped }
    const markdown = omegaMarkdown(r, meta)
    // What stays: the reports, the tests and their output. The copies of your code are deleted.
    for (const d of ['tests', 'evidence']) {
      rmSync(join(work, d, 'db'), { recursive: true, force: true })
      cleanFolder(join(work, d))
      renameSync(join(work, d), join(out, d))
    }
    writeFileSync(join(out, 'findings.json'), JSON.stringify(r, null, 2))
    writeFileSync(join(out, 'files.json'), JSON.stringify(files0))
    writeFileSync(join(out, 'report.html'), omegaReportHtml(r, meta))
    writeFileSync(join(out, 'fix-guide.html'), omegaFixGuideHtml(r, meta))
    writeFileSync(join(out, 'READ-ME.txt'), testPackReadme(r, meta))
    const title = `${o.name}, Omega${o.retest ? ' retest' : ''}, ${when.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`
    const reportPath = join(reviewsDir(), `${id}.md`)
    writeFileSync(reportPath, markdown)
    const n = (s: string): number => r.findings.filter((f) => f.status === s).length
    const info: ReviewInfo = { id, title, folder: o.remote ? '' : o.root, reviewer: o.reviewer, focus: 'security', at: when.toISOString(), counts: omegaCounts(r.findings), secrets: secrets.length, remote: !!o.remote, omega: { proven: n('proven'), read: n('read'), possible: n('possible'), ruledOut: r.disproved.length, fixed: r.fixed.length, tests: r.tests.length, solved: r.findings.filter((f) => f.fix?.tested).length, retestOf: o.retest } }
    writeFileSync(join(reviewsDir(), `${id}.json`), JSON.stringify(info))
    push({ status: 'done', phase: 'report' }, 'Done')
    return { ...info, markdown, secrets, files: keep.files, ms: Date.now() - started, reportPath, counts: countFindings(markdown) }
  } catch (e) {
    if (e instanceof OmegaPause && saved && !cancelled) {
      Object.assign(saved, { why: e.message, pausedAt: Date.now() })
      save()
      push({ status: 'paused', error: e.message }, `Paused: ${e.message}`)
      throw new OmegaPause(`Omega is paused, and nothing is lost. ${e.message} Press Carry on when it can go on.`)
    }
    push({ status: cancelled ? 'stopped' : 'failed', error: (e as Error).message }, (e as Error).message)
    throw e
  } finally {
    child = null
    await sweep(work).catch(() => undefined)
    rmSync(join(out, 'claude-settings.json'), { force: true })
    if (state?.status !== 'paused') {
      for (const d of [work, fresh]) rmSync(d, { recursive: true, force: true })
      rmSync(savedFile(id), { force: true })
    }
    if (state?.status !== 'done' && state?.status !== 'paused') rmSync(out, { recursive: true, force: true })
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
  return new Promise((ok, no) => execFile('/usr/bin/zip', ['-qr', dest, 'READ-ME.txt', 'tests', 'evidence', ...(existsSync(join(dir, 'fixes')) ? ['fixes'] : [])], { cwd: dir }, (e) => (e ? no(new Error('The test pack could not be saved there.')) : ok())))
}

/** Every fix in one patch file, for the developers. */
export function omegaPatch(id: string, dest: string): void {
  readReview(id)
  const f = join(omegaDir(id), 'fixes', 'all-fixes.patch')
  if (!existsSync(f)) throw new Error('This review made no fixes.')
  copyFileSync(f, dest)
}

/** Word file from a report page, with the converter that comes with macOS. */
export function htmlToDocx(html: string, dest: string): Promise<void> {
  return new Promise((ok, no) => execFile('/usr/bin/textutil', ['-convert', 'docx', '-output', dest, html], (e) => (e ? no(new Error('The Word file could not be made. Save it as PDF instead.')) : ok())))
}
