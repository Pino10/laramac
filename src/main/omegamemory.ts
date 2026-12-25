/**
 * What Omega remembers about a project from one review to the next, so each run starts where the last
 * one stopped: every old test is run again (also for problems that were fixed, in case they come back),
 * the parts that could not be tested go first, and the reviewers know which files changed.
 * It is read from the files the earlier review left on this Mac. Nothing leaves it except to the AI
 * that does the new review.
 */
import { createHash } from 'crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { readJson, type OmegaFinding, type OmegaResult } from './omegacore'

export type FileList = Record<string, string>
export type Decision = 'fixed' | 'accepted' | 'not-a-problem'

export interface Changes {
  /** False when the earlier review was made before Laramac kept a file list. */
  known: boolean
  changed: string[]
  added: string[]
  removed: string[]
}

export interface Memory {
  when: Date
  /** Open and fixed findings from last time. */
  findings: OmegaFinding[]
  fixedBefore: string[]
  untested: string[]
  ruledOut: { title: string; file?: string; reason?: string }[]
  decisions: Record<string, Decision>
  changes: Changes
}

/** A fingerprint per source file, to see later what the developers changed. */
export function fingerprint(root: string, files: string[]): FileList {
  const out: FileList = {}
  for (const f of files) {
    try {
      out[f] = createHash('sha1').update(readFileSync(join(root, f))).digest('hex').slice(0, 16)
    } catch {
      // Gone while we looked.
    }
  }
  return out
}

export function compareFiles(before: FileList | null, now: FileList): Changes {
  if (!before) return { known: false, changed: [], added: [], removed: [] }
  const n = Object.keys(now)
  return { known: true, changed: n.filter((f) => before[f] && before[f] !== now[f]).sort(), added: n.filter((f) => !before[f]).sort(), removed: Object.keys(before).filter((f) => !now[f]).sort() }
}

export const sameCode = (c: Changes): boolean => c.known && !c.changed.length && !c.added.length && !c.removed.length

/** Reads an earlier review. `decided` is what the owner chose for each finding, by its place in the report. */
export function readMemory(dir: string, now: FileList, decided: Record<number, Decision> = {}): Memory {
  const r = readJson(join(dir, 'findings.json')) as OmegaResult | null
  if (!r?.findings) throw new Error('The earlier Omega review is not on this Mac any more, so there is nothing to compare with.')
  const list = readJson(join(dir, 'files.json')) as FileList | null
  const fixed = r.fixed ?? []
  const decisions: Record<string, Decision> = {}
  r.findings.forEach((f, i) => {
    if (decided[i]) decisions[f.id] = decided[i]
  })
  for (const f of r.findings) if (f.decision && !decisions[f.id]) decisions[f.id] = f.decision
  return {
    when: new Date(lstatSync(join(dir, 'findings.json')).mtimeMs),
    findings: [...r.findings, ...fixed],
    fixedBefore: fixed.map((f) => f.id),
    untested: (r.limits ?? []).filter((l) => !/^Left out of the test copy/.test(l)).slice(0, 30),
    ruledOut: (r.disproved ?? []).slice(0, 60).map((f) => ({ title: f.title, file: f.file, reason: f.reason })),
    decisions,
    changes: compareFiles(list, now)
  }
}

/** Puts the memory where the reviewers can read it: inside their own work folder. */
export function placeMemory(m: Memory, oldDir: string, work: string): void {
  const to = join(work, 'previous')
  mkdirSync(to, { recursive: true })
  const lean = m.findings.map(({ code: _c, output: _o, recheckOutput: _r, ...f }) => ({ ...f, ...(m.fixedBefore.includes(f.id) ? { fixedBefore: true } : {}), ...(m.decisions[f.id] ? { ownerSays: m.decisions[f.id] } : {}) }))
  writeFileSync(join(to, 'findings.json'), JSON.stringify(lean, null, 2))
  writeFileSync(join(to, 'memory.json'), JSON.stringify({ notTestedLastTime: m.untested, ruledOutLastTime: m.ruledOut, changedFiles: m.changes.known ? { changed: m.changes.changed.slice(0, 600), added: m.changes.added.slice(0, 600), removed: m.changes.removed.slice(0, 600) } : 'not known' }, null, 2))
  copyMissing(join(oldDir, 'tests'), join(to, 'tests'))
}

/** Copies plain files that are not there yet. Never follows a link. */
export function copyMissing(from: string, to: string): void {
  if (!existsSync(from)) return
  for (const n of readdirSync(from)) {
    const st = lstatSync(join(from, n))
    if (st.isDirectory()) copyMissing(join(from, n), join(to, n))
    else if (st.isFile() && !existsSync(join(to, n))) {
      mkdirSync(dirname(join(to, n)), { recursive: true })
      copyFileSync(join(from, n), join(to, n))
    }
  }
}

/** One line for the live view and the report. */
export function changesLine(c: Changes): string {
  if (!c.known) return 'The earlier review kept no list of files, so what changed since then is not known.'
  if (sameCode(c)) return 'The code is exactly the same as last time: nothing was changed.'
  return `Since last time ${c.changed.length} ${c.changed.length === 1 ? 'file' : 'files'} changed, ${c.added.length} new and ${c.removed.length} removed.`
}

/**
 * After a retest: no earlier finding may vanish without an answer. One the reviewers did not mention
 * stays open with its old explanation, and says that it was not run again.
 */
export function carryForward(r: OmegaResult, m: Memory): OmegaResult {
  const seen = new Set([...r.findings, ...r.disproved, ...r.fixed].map((f) => f.id))
  const mark = (f: OmegaFinding): OmegaFinding => (m.decisions[f.id] && m.decisions[f.id] !== 'fixed' ? { ...f, decision: m.decisions[f.id] } : f)
  const lost = m.findings.filter((f) => !seen.has(f.id))
  for (const f of lost) {
    const day = m.when.toLocaleDateString('en-GB', { dateStyle: 'long' })
    const was = m.fixedBefore.includes(f.id)
    const kept: OmegaFinding = { ...f, note: `carried over from ${day}. It was not run again this time`, ...(was ? {} : { status: f.status === 'proven' ? 'read' : f.status, fixState: undefined }) }
    ;(was ? r.fixed : r.findings).push(kept)
    r.problems.push(`${f.id}: the reviewers gave no answer about this earlier finding, so it is carried over from ${day}.`)
  }
  const back = r.findings.filter((f) => m.fixedBefore.includes(f.id))
  for (const f of back) if (!f.note?.includes('came back')) f.note = [f.note, 'this was fixed before and came back'].filter(Boolean).join('; ')
  const rank = ['critical', 'high', 'medium', 'low', 'info']
  r.findings = r.findings.map(mark).sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity))
  return r
}
