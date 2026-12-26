/**
 * Runs and keeps server security scans: ~/.laramac/server-scans/<server>/<id>.json. The next scan of the
 * same server is a rescan: it says what is fixed, what is still there and what came back.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, dirname, join } from 'path'
import type { ServerFinding, ServerPackage, ServerScan, ServerScanInfo, SshServer } from '../shared/types'
import { dirs } from './paths'
import { SECURITY_COMMAND } from './remote/facts'
import { fromFacts } from './remote/factrules'
import { parseCheckup } from './remote/checkup'
import { DIAG_COMMAND } from './remote/claudehelp'
import { q } from './remote/ops'
import { applyDoubt, compareScans, countsOf, doubtPrompt, fromApps, fromCheckup, fromPackages, parseScan, plainSummary, portsIn, reach, scanPrompt, serverReportHtml, type AiPart } from './remote/serverscan'
import { lookUp, PACKAGES_COMMAND, parseInstalled } from './remote/vulns'
import { parseWindows } from './remote/windows'
import { scanPackages, type PackageProblem } from './scanners'
import { severityOfScore } from './remote/vulns'

const ID = /^[a-z0-9-]{4,80}$/i
const folder = (server: string): string => {
  if (!ID.test(server)) throw new Error('Unknown server.')
  return join(dirs.root(), 'server-scans', server)
}
const fileOf = (server: string, id: string): string => {
  if (!/^\d{10,16}$/.test(id)) throw new Error('That scan is gone.')
  return join(folder(server), `${id}.json`)
}
const running = new Set<string>()

const infoOf = (s: ServerScan): ServerScanInfo => ({ id: s.id, server: s.server, name: s.name, createdAt: s.createdAt, finishedAt: s.finishedAt, status: s.status, error: s.error, steps: s.steps, counts: s.counts, ai: s.ai, previous: s.previous, fixed: s.fixed })
export function getScan(server: string, id: string): ServerScan {
  const f = fileOf(server, id)
  if (!existsSync(f)) throw new Error('That scan is gone.')
  return JSON.parse(readFileSync(f, 'utf8')) as ServerScan
}
export function listScans(server: string): ServerScanInfo[] {
  if (!existsSync(folder(server))) return []
  return readdirSync(folder(server))
    .filter((n) => /^\d+\.json$/.test(n))
    .flatMap((n) => {
      try {
        const s = getScan(server, n.replace('.json', ''))
        if (s.status === 'running' && !running.has(server)) Object.assign(s, { status: 'failed', error: 'Laramac was closed before it finished.' })
        return [infoOf(s)]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.id.localeCompare(a.id))
}
export const deleteScan = (server: string, id: string): void => rmSync(fileOf(server, id), { force: true })
export const forgetServer = (server: string): void => rmSync(folder(server), { recursive: true, force: true })
export function scanReportFile(server: string, id: string): string {
  const s = getScan(server, id)
  if (s.status !== 'done') throw new Error('Wait until the scan has finished.')
  const out = join(folder(server), `${id}.html`)
  const prev = s.previous ? new Date(Number(s.previous)).toLocaleDateString('en-GB', { dateStyle: 'long' }) : undefined
  writeFileSync(out, serverReportHtml(s, prev), { mode: 0o600 })
  return out
}

export interface ScanDeps {
  /** Runs one of Laramac's fixed commands on the server. */
  run: (command: string, timeoutMs: number) => Promise<string>
  /** The AI, or null to go without one. */
  ask: ((prompt: string) => Promise<string>) | null
  aiName?: string
  emit: (i: ServerScanInfo) => void
  look?: typeof lookUp
  knock?: Parameters<typeof reach>[2]
  apps?: typeof scanPackages
}

/** `first` is what the server said to the check-up command, already read by the caller. */
export function startScan(server: SshServer, first: { out: string; windows: boolean }, d: ScanDeps): { info: ServerScanInfo; done: Promise<ServerScan> } {
  if (running.has(server.id)) throw new Error('This server is being scanned already.')
  const before = listScans(server.id).find((x) => x.status === 'done')
  const prev = before ? getScan(server.id, before.id) : null
  const at = new Date()
  const s: ServerScan = { id: String(at.getTime()), server: server.id, name: server.name, createdAt: at.toISOString(), status: 'running', steps: [], counts: countsOf([]), ai: d.ask ? d.aiName : undefined, previous: prev?.id, os: '', overall: '', findings: [], fixedNow: [], ruledOut: [], packages: [], waiting: 0, good: [], limits: [] }
  running.add(server.id)
  const save = (): void => {
    mkdirSync(folder(server.id), { recursive: true, mode: 0o700 })
    writeFileSync(fileOf(server.id, s.id), JSON.stringify(s), { mode: 0o600 })
    d.emit(infoOf(s))
  }
  const ran = new Set<ServerFinding['source']>()
  const step = async (id: string, label: string, fn: (say: (t: string) => void) => Promise<string>, marks?: ServerFinding['source']): Promise<void> => {
    const x = { id, label, status: 'running' as ServerScan['steps'][number]['status'], startedAt: new Date().toISOString(), detail: undefined as string | undefined, ms: 0 }
    s.steps.push(x)
    save()
    const t0 = Date.now()
    try {
      x.detail = await fn((t) => {
        x.detail = t
        save()
      })
      x.status = 'done'
      if (marks) ran.add(marks)
    } catch (e) {
      x.status = 'failed'
      x.detail = (e as Error).message.slice(0, 240)
      s.limits.push(`${label}: ${x.detail}`)
    }
    x.ms = Date.now() - t0
    save()
  }
  const work = async (): Promise<ServerScan> => {
    const found: ServerFinding[] = []
    let facts = ''
    let ai: AiPart | null = null
    try {
      await step('settings', 'Settings: sign-in, firewall, updates, certificates, disks', async () => {
        const c = first.windows ? parseWindows(first.out) : parseCheckup(first.out, server.port)
        s.os = c.os
        found.push(...fromCheckup(c.items))
        facts = `What the check-up says:\n${c.items.map((i) => `[${i.level}] ${i.title}. ${i.text}`).join('\n')}\n\n${first.out}`
        return `${c.items.filter((i) => i.level === 'good').length} fine, ${c.items.filter((i) => i.level === 'bad' || i.level === 'care').length} to look at`
      }, 'settings')
      if (s.steps[0].status === 'failed') throw new Error(s.steps[0].detail)

      await step('outside', 'Which ports answer from outside', async () => {
        const ports = portsIn(first.out)
        const r = await reach(server.host, ports, d.knock)
        found.push(...r.findings)
        facts += `\n\nPorts this Mac could reach from outside: ${r.open.join(', ') || 'none'}`
        return `${r.open.length} of ${ports.length} answer${r.open.length ? `: ${r.open.join(', ')}` : ''}`
      }, 'reached from outside')

      if (first.windows) s.limits.push('For Windows, waiting updates stand in for the list of published problems per program.')
      else {
        let inst: ReturnType<typeof parseInstalled> | null = null
        await step('packages', 'Every installed program against the published problems', async (say) => {
          inst = parseInstalled(await d.run(PACKAGES_COMMAND, 120_000))
          if (!inst.ecosystem) {
            s.limits.push(`There is no open list of published problems for ${inst.system || 'this system'}, so its programs were judged by waiting updates only.`)
            return `No open list for ${inst.system || 'this system'}`
          }
          const r = await (d.look ?? lookUp)(inst, say)
          s.packages.push(...r.packages)
          s.waiting = r.waiting
          if (r.skipped) s.limits.push(`${r.skipped} older published problems were counted but not read one by one. Updating cures those too.`)
          const cmd = /^(Ubuntu|Debian)/.test(inst.ecosystem) ? 'sudo apt update && sudo apt upgrade' : /^Alpine/.test(inst.ecosystem) ? 'sudo apk upgrade --available' : 'sudo dnf upgrade --security'
          found.push(...fromPackages(r.packages, cmd))
          facts += `\n\nPrograms with published problems that have a fix:\n${r.packages.slice(0, 60).map((p) => `${p.name} ${p.version}, fixed in ${p.fixedIn}, ${p.worst}${p.exploited ? ', used in attacks' : ''}`).join('\n')}`
          return `${inst.packages.length} programs, ${r.packages.length} with a problem that has a fix`
        }, 'system packages')

        const locks = (inst as ReturnType<typeof parseInstalled> | null)?.locks ?? []
        await step('apps', 'The packages of the sites and apps on it', async (say) => {
          if (!locks.length) return 'No app with a list of packages was found'
          const tmp = mkdtempSync(join(tmpdir(), 'laramac-locks-'))
          try {
            const from = new Map<string, string>()
            for (const [n, p] of locks.entries()) {
              say(`Reading ${n + 1} of ${locks.length} lists`)
              const b = await d.run(`base64 < ${q(p)} | tr -d '\\n'`, 60_000)
              const text = Buffer.from(b.split('\n')[0], 'base64')
              if (!text.length) continue
              mkdirSync(join(tmp, `app${n}`), { recursive: true })
              writeFileSync(join(tmp, `app${n}`, basename(p)), text)
              from.set(`app${n}`, dirname(p))
            }
            say('Comparing them with the published problems')
            const list = await (d.apps ?? scanPackages)(tmp, (_p, l) => l && say(l))
            if (!list) throw new Error('OSV-Scanner could not be used on this Mac.')
            const named = list.map((p: PackageProblem) => ({ ...p, app: from.get(p.file.split('/')[0]) ?? 'an app', file: p.file.split('/').slice(1).join('/') }))
            found.push(...fromApps(named))
            s.packages.push(...named.map((p): ServerPackage => ({ name: p.name, version: p.version, app: p.app, ids: p.ids, worst: severityOfScore(p.score), fixedIn: p.fixedIn, summary: p.summary })))
            facts += `\n\nApp packages with published problems:\n${named.slice(0, 40).map((p) => `${p.app}: ${p.name} ${p.version}`).join('\n')}`
            return `${from.size} apps, ${named.length} packages with a published problem`
          } finally {
            rmSync(tmp, { recursive: true, force: true })
          }
        }, 'app packages')

        await step('facts', 'More facts: accounts, keys, programs, jobs, logs', async () => {
          const more = await d.run(SECURITY_COMMAND, 120_000)
          const seenNow = fromFacts(more)
          found.push(...seenNow)
          facts += `\n\n${more}\n\n${await d.run(DIAG_COMMAND, 120_000)}`
          return `${seenNow.length} more to look at. Passwords and keys are taken out before any AI sees the rest`
        }, 'accounts and files')
      }

      if (d.ask) {
        const ask = d.ask
        await step('ai', `${d.aiName ?? 'The AI'} reads everything and looks for more`, async () => {
          ai = parseScan(await ask(scanPrompt(server, s.os, facts, found, (prev?.findings ?? []).filter((f) => f.source === 'AI'))), facts)
          return `${ai.findings.length} more to check`
        }, 'AI')
        const part = ai as AiPart | null
        if (part?.findings.length)
          await step('doubt', 'A second look tries to prove each of those wrong', async () => {
            const r = applyDoubt(await ask(doubtPrompt(s.os, facts, part.findings)), part.findings)
            part.findings = r.kept
            s.ruledOut = r.ruledOut
            return `${r.kept.length} stand, ${r.ruledOut.length} ruled out`
          })
        if (part) {
          found.push(...part.findings)
          Object.assign(s, { overall: part.overall, good: part.good })
          s.limits.push(...part.limits)
        }
      } else s.limits.push('No AI read the facts, so only what fixed rules can see is here.')

      const seen = new Set<string>()
      const c = compareScans(found.filter((f) => !seen.has(f.id) && !!seen.add(f.id)), prev, ran, (ai as AiPart | null)?.before)
      Object.assign(s, { findings: c.findings, fixedNow: c.fixed, fixed: prev ? c.fixed.length : undefined, counts: countsOf(c.findings), status: 'done' })
      if (!s.overall) s.overall = plainSummary(c.findings)
    } catch (e) {
      Object.assign(s, { status: 'failed', error: (e as Error).message })
    } finally {
      running.delete(server.id)
      s.finishedAt = new Date().toISOString()
      save()
    }
    return s
  }
  return { info: infoOf(s), done: work() }
}
