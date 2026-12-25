import { execFile } from 'child_process'
import { dirname } from 'path'
import type { ServiceDetail } from '../shared/types'
import { runningProcesses, tailFile } from './process'

/** "501  1.2  20480" lines of ps, added up for a program and everything it started. */
export function addUp(ps: string, root: number): { cpu: number; memory: number } {
  const rows = ps.split('\n').map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length === 4 && r.every((n) => Number.isFinite(n)))
  const mine = new Set([root])
  for (let grew = true; grew; ) {
    grew = false
    for (const [pid, parent] of rows) if (mine.has(parent) && !mine.has(pid)) grew = !!mine.add(pid)
  }
  const l = rows.filter(([pid]) => mine.has(pid))
  return { cpu: Math.round(l.reduce((n, r) => n + r[2], 0) * 10) / 10, memory: l.reduce((n, r) => n + r[3], 0) * 1024 }
}

export async function serviceDetail(name: string, logFile: string): Promise<ServiceDetail> {
  // PHP runs one pool per version, named after it.
  const p = runningProcesses().find((x) => x.name === name || (name.startsWith('PHP') && /^PHP \d/.test(x.name)))
  const ps = p ? await new Promise<string>((ok) => execFile('ps', ['-axo', 'pid=,ppid=,pcpu=,rss='], { timeout: 5000, maxBuffer: 4e6 }, (e, out) => ok(e ? '' : String(out)))) : ''
  const use = p && ps ? addUp(ps, p.pid) : null
  let log = ''
  try {
    log = tailFile(logFile, 60)
  } catch {
    /* nothing written yet */
  }
  return { pid: p?.pid ?? null, since: p?.since ?? null, cpu: use?.cpu ?? null, memory: use?.memory ?? null, log, folder: dirname(logFile) }
}
