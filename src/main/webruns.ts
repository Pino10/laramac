/**
 * Web scans: runs webcheck.ts, adds Nuclei's known problems and Claude's suggestions when asked for,
 * keeps the result in ~/.laramac/webscans, and writes the report. No page text and no sign-in is kept.
 */
import { smartTests, tryValue } from './smarttests'
import { runHunt } from './webhunt'
import type { Flow } from './webflow'
import { spawn, type ChildProcess } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { ReconFindingInfo, ReconSeverity, ReconStep, ScanFinding, WebCheckDetail, WebCheckInfo } from '../shared/types'
import { findCli } from './aitools'
import { esc, page } from './omegareport'
import { findingSections, reportFindings, resultsTable } from './outside'
import type { BrowserOutcome } from './browsercheck'
import { readApi } from './apiread'
import { dirs } from './paths'
import { runtimeEnv } from './runtimes'
import { modelArgs, type ModelChoice } from './seckit/modelplan'
import { cleanTries, cleanUrl, mapForAi, runTries, runWebCheck, triesPrompt, WHO_WORDS, type SignIn, type WebOutcome, type WebTarget } from './webcheck'

const dir = (): string => join(dirs.root(), 'webscans')
const ID = /^[a-z0-9-]{8,80}$/
const fileOf = (id: string): string => {
  if (!ID.test(id)) throw new Error('Unknown web scan.')
  return join(dir(), `${id}.json`)
}
const running = new Map<string, { cancelled: boolean; paused: boolean; info?: () => void; child: ChildProcess | null }>()
const none = (): Record<ReconSeverity, number> => ({ critical: 0, high: 0, medium: 0, low: 0, info: 0 })

const infoOf = ({ findings: _f, pages: _p, notes: _n, tries: _t, owasp: _o, ...i }: WebCheckDetail): WebCheckInfo => i
const load = (id: string): WebCheckDetail => {
  const f = fileOf(id)
  if (!existsSync(f)) throw new Error('That web scan is gone.')
  return JSON.parse(readFileSync(f, 'utf8')) as WebCheckDetail
}
const save = (d: WebCheckDetail): void => {
  mkdirSync(dir(), { recursive: true, mode: 0o700 })
  writeFileSync(fileOf(d.id), JSON.stringify(d), { mode: 0o600 })
}

export function listWebChecks(): WebCheckInfo[] {
  if (!existsSync(dir())) return []
  return readdirSync(dir())
    .filter((n) => n.endsWith('.json'))
    .flatMap((n) => {
      try {
        const d = JSON.parse(readFileSync(join(dir(), n), 'utf8')) as WebCheckDetail
        // Laramac was closed in the middle of it.
        if (d.status === 'running' && !running.has(d.id)) d.status = 'cancelled'
        return [infoOf(d)]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
export const webCheck = (id: string): WebCheckDetail => load(id)
export function cancelWebCheck(id: string): void {
  const r = running.get(id)
  if (!r) return
  r.cancelled = true
  r.child?.kill('SIGTERM')
}
/** Holds a running scan where it is, or lets it go on. Laramac has to stay open meanwhile. */
export function pauseWebCheck(id: string, paused: boolean): void {
  const r = running.get(id)
  if (!r) return
  r.paused = paused
  r.info?.()
}
export function deleteWebCheck(id: string): void {
  cancelWebCheck(id)
  rmSync(fileOf(id), { force: true })
}

/** One question to Claude Code with no tools at all, from an empty folder. */
export function askClaude(prompt: string, models: ModelChoice, onChild: (c: ChildProcess) => void = () => undefined, minutes = 6): Promise<string> {
  const bin = findCli(['claude'])
  if (!bin) return Promise.reject(new Error('Claude Code is not installed. Add it on the AI tools page.'))
  const cwd = mkdtempSync(join(tmpdir(), 'laramac-ask-'))
  return new Promise<string>((ok, no) => {
    const c = spawn(bin, ['-p', prompt, '--output-format', 'text', '--tools', '', '--permission-mode', 'plan', '--strict-mcp-config', '--no-session-persistence', ...modelArgs('deep', models)], { cwd, env: { ...process.env, ...runtimeEnv() }, stdio: ['ignore', 'pipe', 'pipe'] })
    onChild(c)
    let out = ''
    let err = ''
    c.stdout.on('data', (d) => (out += d))
    c.stderr.on('data', (d) => (err = (err + d).slice(-4000)))
    const t = setTimeout(() => c.kill('SIGTERM'), minutes * 60_000)
    c.on('error', no)
    c.on('close', (code) => {
      clearTimeout(t)
      if (code === 0 && out.trim()) ok(out.trim())
      else no(new Error(/log ?in|auth|credential|api key/i.test(err + out) ? 'Claude Code is not signed in. Open it once in Terminal and sign in.' : `Claude gave no answer. ${err.trim().split('\n').pop() ?? ''}`.trim()))
    })
  }).finally(() => rmSync(cwd, { recursive: true, force: true }))
}

/** The published list often reports what Laramac already proved, and once per template. One is enough. */
export function newKnown(known: ReconFindingInfo[], have: ReconFindingInfo[]): ReconFindingInfo[] {
  const at = (u?: string): string => {
    try {
      const x = new URL(u ?? '')
      return `${x.host}${x.pathname.replace(/\/{2,}/g, '/')}`
    } catch {
      return u ?? ''
    }
  }
  const taken = new Set(have.filter((f) => f.confidence === 'confirmed' && (f.kind === 'exposure' || f.kind === 'found')).map((f) => at(f.url)))
  return known.filter((f) => {
    const key = at(f.url)
    if (f.severity === 'info' || !/env|git|config|backup|sql|disclosure|exposure|discovery/i.test(f.title)) return true
    if (taken.has(key)) return false
    taken.add(key)
    return true
  })
}

const fromNuclei = (f: ScanFinding, i: number): ReconFindingInfo => ({
  id: `nuclei-${i}-${f.template}`.slice(0, 80),
  kind: 'known',
  severity: f.severity === 'unknown' ? 'info' : f.severity,
  title: f.name,
  url: f.matched,
  description: `${f.description ?? 'A published check for a known problem matched this site.'} (Check: ${f.template})`,
  fix: f.remediation,
  // The check matched its own signs. A person should still look before acting on it.
  confidence: 'possible'
})

export type Ask = (prompt: string, models: ModelChoice, onChild?: (c: ChildProcess) => void) => Promise<string>
export interface WebRun {
  name: string
  target: WebTarget
  depth: 'quick' | 'full' | 'omega'
  /** How the site was used, from the windows and imported files. */
  flows?: Flow[]
  people: Partial<Record<'a' | 'b', SignIn>>
  marker?: string
  models: ModelChoice
  ai: boolean
  /** The AI that suggests pages. Claude when left out. */
  ask?: Ask
  /** Addresses brought in from Burp Suite or a list. */
  seeds?: string[]
  /** Runs Nuclei, when asked for. */
  known?: (line: (t: string) => void) => Promise<ScanFinding[]>
  pause?: number
  /** Opens pages in a real browser. */
  browser?: (w: WebOutcome, o: { line: (t: string) => void; cancelled: () => boolean }) => Promise<BrowserOutcome>
  /** Looks up published problems of JavaScript libraries. */
  look?: Parameters<typeof smartTests>[2]
}

export function startWebCheck(o: WebRun, emit: (i: WebCheckInfo) => void, line: (id: string, t: string) => void, ask: Ask = o.ask ?? askClaude): { info: WebCheckInfo; done: Promise<WebCheckDetail> } {
  if ([...running.values()].length) throw new Error('A web scan is already running. Wait for it, or stop it first.')
  const at = new Date()
  const id = `${o.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'site'}-${at.getTime().toString(36)}`
  const d: WebCheckDetail = { id, target: o.target.url, depth: o.depth, createdAt: at.toISOString(), status: 'running', steps: [], people: (['a', 'b'] as const).filter((w) => o.people[w]), counts: none(), findings: [], pages: [], notes: [] }
  const r = { cancelled: false, paused: false, info: undefined as (() => void) | undefined, child: null as ChildProcess | null }
  running.set(id, r)
  const push = (): void => {
    d.paused = r.paused && d.status === 'running' ? true : undefined
    save(d)
    emit(infoOf(d))
  }
  r.info = push
  const step = (sid: string, label: string, status: ReconStep['status'], detail?: string): void => {
    let s = d.steps.find((x) => x.id === sid)
    if (!s) d.steps.push((s = { id: sid, label, status }))
    if (status === 'running') s.startedAt = new Date().toISOString()
    else if (s.startedAt) s.ms = Date.now() - Date.parse(s.startedAt)
    Object.assign(s, { status, detail })
    push()
  }
  push()
  const work = async (): Promise<WebCheckDetail> => {
    try {
      const w = await runWebCheck(o.target, { people: o.people, marker: o.marker, depth: o.depth === 'quick' ? 'quick' : 'full', seeds: o.seeds }, { step, line: (t) => line(id, t), cancelled: () => r.cancelled, paused: () => r.paused, pause: o.pause })
      Object.assign(d, { findings: w.findings, pages: w.pages, notes: w.notes, requests: w.requests })
      if (d.steps[0]?.status === 'failed') throw new Error(d.steps[0].detail)
      let writes: string[] = []
      if (o.depth !== 'quick' && !r.cancelled) {
        const label = 'Read the site’s own API description, and ask its reading addresses'
        step('api', label, 'running')
        try {
          const a = await readApi(w, { line: (x) => line(id, x), cancelled: () => r.cancelled })
          d.findings.push(...a.findings.filter((f) => !d.findings.some((x) => x.id === f.id || (x.kind === f.kind && x.url === f.url))))
          w.findings = d.findings
          for (const { url, answer } of a.opened) {
            w.read.out.set(url, answer)
            if (!d.pages.some((p) => p.url === cleanUrl(url))) d.pages.push({ url: cleanUrl(url), out: '200', title: 'From the API description' })
          }
          w.pages = d.pages
          d.requests = w.client.sent
          step('api', label, 'done', a.described ? `${a.tried} of ${a.described} reading addresses asked, ${a.opened.length} answered. ${a.findings.length} found` : 'No API description found')
        } catch (e) {
          step('api', label, r.cancelled ? 'skipped' : 'failed', (e as Error).message.slice(0, 200))
        }
      }
      if (o.browser && o.depth !== 'quick' && !r.cancelled) {
        const label = 'Open the pages in a real browser, and put a harmless marker in their addresses'
        step('browser', label, 'running')
        try {
          const b = await o.browser(w, { line: (x) => line(id, x), cancelled: () => r.cancelled })
          d.findings.push(...b.findings.filter((f) => !d.findings.some((x) => x.id === f.id)))
          w.findings = d.findings
          // What only the browser found is read the ordinary way, so the later tests cover it.
          let more = 0
          for (const u of b.opened.slice(0, 40)) {
            if (r.cancelled) break
            const a = await w.client.get(u, 'out').catch(() => null)
            if (!a || a.status !== 200) continue
            more++
            w.read.out.set(u, a)
            if (!d.pages.some((p) => p.url === cleanUrl(u))) d.pages.push({ url: cleanUrl(u), out: '200', title: 'Found in the browser' })
          }
          w.pages = d.pages
          d.requests = w.client.sent
          step('browser', label, 'done', `${b.pages} pages opened, ${b.tried} markers tried, ${more} addresses only the browser could find. ${b.findings.length} found`)
        } catch (e) {
          step('browser', label, r.cancelled ? 'skipped' : 'failed', (e as Error).message.slice(0, 200))
        }
      }
      if (!r.cancelled) {
        const label = 'Smarter tests: the site’s own scripts, closed pages under other spellings, records, values'
        step('smart', label, 'running')
        try {
          const t = await smartTests(w, { line: (x) => line(id, x), cancelled: () => r.cancelled, most: o.depth === 'quick' ? 40 : 120 }, o.look)
          writes = t.writes ?? []
          d.findings.push(...t.findings.filter((f) => !d.findings.some((x) => x.id === f.id)))
          // Later steps, the AI too, see what the scripts led to.
          w.findings = d.findings
          d.pages.push(...t.opened.filter((u) => !d.pages.some((p) => p.url === cleanUrl(u))).slice(0, 100).map((u) => ({ url: cleanUrl(u), out: '200', title: 'Named in a script' })))
          w.pages = d.pages
          d.requests = w.client.sent
          step('smart', label, 'done', `${t.tried.scripts} scripts read, ${t.tried.hidden} hidden addresses, ${t.tried.closed} closed pages, ${t.tried.records} kinds of records and ${t.tried.values} values tried. ${t.findings.length} found`)
        } catch (e) {
          step('smart', label, r.cancelled ? 'skipped' : 'failed', (e as Error).message.slice(0, 200))
        }
      }
      if (o.ai && o.depth === 'omega' && !r.cancelled) {
        const label = 'Omega: plan scenarios, test each one, take a second look and join what was found'
        step('claude', label, 'running')
        try {
          w.findings = d.findings
          const h = await runHunt(w, { name: o.name, flows: o.flows ?? [], writes, ask: (p) => ask(p, o.models, (c) => (r.child = c)), line: (x) => line(id, x), step: (x) => step('claude', label, 'running', x), cancelled: () => r.cancelled })
          d.findings.push(...h.findings.filter((f) => !d.findings.some((x) => x.id === f.id)))
          d.hunt = h.hunt
          d.requests = w.client.sent
          step('claude', label, 'done', `${h.hunt.scenarios.length} scenarios tested, ${h.findings.length} found, ${h.hunt.chains.length} possible paths, ${h.hunt.byHand.length} ideas left for you to try on a copy`)
        } catch (e) {
          step('claude', label, r.cancelled ? 'skipped' : 'failed', (e as Error).message.slice(0, 200))
        }
      }
      if (o.ai && o.depth !== 'omega' && !r.cancelled) {
        const label = 'The AI thinks along: it suggests pages, sees what they answer, and goes on from there'
        step('claude', label, 'running')
        const rows: string[] = []
        let hits = 0
        try {
          for (let round = 1; round <= (o.depth === 'full' ? 3 : 2) && !r.cancelled; round++) {
            const tries = cleanTries(await ask(triesPrompt(mapForAi(w, o.name) + (rows.length ? `\nEarlier rounds, and what came back:\n${rows.map((x) => `- ${x}`).join('\n')}` : '')), o.models, (c) => (r.child = c)), w)
            if (!tries.length) break
            step('claude', label, 'running', `Round ${round}: opening ${tries.length} addresses`)
            const t = await runTries(tries, w)
            rows.push(...t.rows)
            for (const x of tries) for (const k of x.as === 'b' ? [] : new URL(x.url).searchParams.keys()) {
              const f = await tryValue(w.client, x.url, k, x.as)
              if (f) t.findings.push(f)
            }
            const fresh = t.findings.filter((f) => !d.findings.some((x) => x.id === f.id))
            hits += fresh.length
            d.findings.push(...fresh)
          }
          d.tries = rows
          d.requests = w.client.sent
          step('claude', label, 'done', `${rows.length} opened, ${hits} worth a look`)
        } catch (e) {
          d.tries = rows
          step('claude', label, r.cancelled ? 'skipped' : 'failed', (e as Error).message.slice(0, 200))
        }
      }
      if (o.known && !r.cancelled) {
        const label = 'Compare with published known problems (Nuclei)'
        step('known', label, 'running')
        try {
          const list = await o.known((t) => line(id, t))
          d.findings.push(...newKnown(list.map(fromNuclei), d.findings))
          step('known', label, 'done', `${list.length} matched`)
        } catch (e) {
          step('known', label, 'failed', (e as Error).message.slice(0, 200))
        }
      }
      d.status = r.cancelled ? 'cancelled' : 'done'
    } catch (e) {
      d.status = r.cancelled ? 'cancelled' : 'failed'
      d.error = (e as Error).message
    } finally {
      running.delete(id)
      d.finishedAt = new Date().toISOString()
      for (const s of d.steps) if (s.status === 'running') s.status = 'skipped'
      d.counts = none()
      for (const f of d.findings) d.counts[f.severity]++
      push()
    }
    return d
  }
  return { info: infoOf(d), done: work() }
}

// ---------------------------------------------------------------- The report

export function webReportHtml(d: WebCheckDetail): string {
  const { main, notes } = reportFindings(d)
  const who = ['a stranger', ...d.people.map((p) => WHO_WORDS[p])]
  const n = (s: ReconSeverity): number => main.filter((f) => f.severity === s).length
  const proven = main.filter((f) => f.confidence === 'confirmed').length
  const col = d.people
  const left = d.steps.filter((s) => s.status === 'failed' || s.status === 'skipped')
  return page(
    `Web security check: ${new URL(d.target).host}`,
    `<h1>Web security check: ${esc(new URL(d.target).host)}</h1><p class="meta">${new Date(d.createdAt).toLocaleDateString('en-GB', { dateStyle: 'long' })}. ${esc(d.target)}. Seen as ${esc(who.join(', ').replace(/, ([^,]*)$/, ' and $1'))}. Prepared with Laramac.</p>` +
      `<h2>Executive summary</h2><p>${main.length ? `${main.length} ${main.length === 1 ? 'finding needs' : 'findings need'} attention, ${proven} of them confirmed.` : 'Nothing that needs attention was seen.'} ${d.pages.length} addresses were read with ${d.requests ?? 0} ordinary requests.</p>` +
      (main.length ? `<p>Start with: ${esc(main.slice(0, 3).map((f) => f.title).join('. '))}.</p>` : '') +
      `<p>We did not submit a form, change any data, guess a password or read more than was needed to see each problem.</p>` +
      `<table><tr><th>Critical</th><th>High</th><th>Medium</th><th>Low</th></tr><tr><td>${n('critical')}</td><td>${n('high')}</td><td>${n('medium')}</td><td>${n('low')}</td></tr></table>` +
      resultsTable(main) +
      (main.length ? `<h2>Findings</h2>${findingSections(main, d.target)}` : '') +
      (notes.length ? `<h2>For your information</h2><table><tr><th>What was seen</th><th>Where</th></tr>${notes.slice(0, 60).map((f) => `<tr><td>${esc(f.title)}</td><td>${esc(f.url ?? '')}</td></tr>`).join('')}</table>` : '') +
      (d.pages.length ? `<h2>Who could open what</h2><p>The number is the site’s answer: 200 is a page, 302 sends the visitor elsewhere, 401 and 403 are refusals. An empty box means nothing led that visitor there.</p><table><tr><th>Address</th><th>Stranger</th>${col.map((c) => `<th>Person ${c.toUpperCase()}</th>`).join('')}</tr>${d.pages.slice(0, 120).map((p) => `<tr><td>${esc(p.url.replace(new URL(d.target).origin, '') || '/')}</td><td>${esc(p.out ?? '')}</td>${col.map((c) => `<td>${esc(p[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table>` : '') +
      (d.hunt
        ? (d.hunt.chains.length ? `<h2>Possible attack paths</h2><p>Each step was found on its own. The path as a whole was not walked.</p>${d.hunt.chains.map((c) => `<h3>${esc(c.title)}</h3><ol>${c.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p>${esc(c.how)}</p><p><strong>Break it here:</strong> ${esc(c.fix)}</p>`).join('')}` : '') +
          `<h2>Scenarios tested</h2><table><tr><th>Scenario</th><th>Result</th></tr>${d.hunt.scenarios.map((x) => `<tr><td>${esc(x.title)}</td><td>${x.found ? `${x.found} found` : `Nothing proven in ${x.tries.length} tries`}</td></tr>`).join('')}</table>` +
          (d.hunt.byHand.length ? `<h2>To try by hand on a copy (not tested)</h2><ul>${d.hunt.byHand.map((x) => `<li><strong>${esc(x.title)}.</strong> ${esc(x.why)} ${esc(x.request)}</li>`).join('')}</ul>` : '')
        : '') +
      (d.tries?.length ? `<h2>Addresses tried on a hunch</h2><ul>${d.tries.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '') +
      `<h2>What was checked</h2><table><tr><th>Step</th><th>Result</th></tr>${d.steps.filter((s) => s.status === 'done').map((s) => `<tr><td>${esc(s.label)}</td><td>${esc(s.detail ?? 'Done')}</td></tr>`).join('')}</table>` +
      `<h2>Scope and limits</h2><p>Only pages that can be read were opened. Everything behind a button that saves, sends, pays or deletes was left alone, so it still needs a test on a copy or by hand.${d.people.length === 0 ? ' Nobody signed in, so nothing behind the sign-in was seen.' : d.people.length === 1 ? ' One person signed in, so whether one customer can open another customer’s records was not tested.' : ''}</p>` +
      (left.length || d.notes.length ? `<ul>${[...left.map((s) => `${s.label}: ${s.status === 'failed' ? `did not finish${s.detail ? ` (${s.detail})` : ''}` : 'skipped'}`), ...d.notes].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '')
  )
}

export function webReportFile(id: string): string {
  const d = load(id)
  if (running.has(id)) throw new Error('Wait until the scan has finished.')
  const out = join(dir(), `${id}.html`)
  writeFileSync(out, webReportHtml(d), { mode: 0o600 })
  return out
}
