import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Copy, Eye, FlaskConical, Lock, RotateCcw, ScrollText, Sparkles, Square, Swords } from 'lucide-react'
import type { OmegaProgress, ReviewInfo, ReviewResult, ReviewerOption } from '@shared/types'
import { useApp } from '../store'

type Phase = OmegaProgress['phase']
const STEPS: { id: Phase; title: string; text: string; icon: React.ReactNode }[] = [
  { id: 'copy', title: 'Copy', text: 'A private copy, with your real passwords swapped for made-up ones', icon: <Copy size={15} /> },
  { id: 'hunt', title: 'Read', text: 'Reads everything and lists what could be wrong', icon: <Eye size={15} /> },
  { id: 'prove', title: 'Attack', text: 'Runs the copy with made-up data and tries each attack', icon: <Swords size={15} /> },
  { id: 'recheck', title: 'Recheck', text: 'A second reviewer repeats every test and tries to prove it wrong', icon: <RotateCcw size={15} /> },
  { id: 'report', title: 'Report', text: 'Laramac checks the evidence and writes it up', icon: <ScrollText size={15} /> }
]
const MODEL_WORD = (m?: string): string => (m ? m.replace(/^claude-/, '').replace(/-(\d+)-(\d+).*$/, ' $1.$2').replace(/^\w/, (c) => c.toUpperCase()) : '')

const elapsed = (ms: number): string => {
  const m = Math.floor(ms / 60000)
  return m < 1 ? 'just started' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

/** The five steps, with what is happening right now. */
function Live({ run, onStop }: { run: OmegaProgress; onStop: () => void }): React.JSX.Element {
  const [, tick] = useState(0)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 20_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [run.lines.length])
  const at = STEPS.findIndex((s) => s.id === run.phase)
  return (
    <div className="om-live" aria-live="polite">
      <Steps at={run.status === 'done' ? STEPS.length : at} models={run.models} working={run.status === 'running'} />
      <div className="om-now">
        <strong>{run.status === 'running' ? (run.lines.at(-1)?.text ?? 'Starting') : run.status === 'stopped' ? 'Stopped' : run.status === 'failed' ? 'It did not finish' : 'Done'}</strong>
        <span className="hint">
          {run.name} · {elapsed(Date.now() - run.startedAt)}
        </span>
        {run.status === 'running' && (
          <button className="btn btn-sm" onClick={onStop}>
            <Square size={12} /> Stop
          </button>
        )}
      </div>
      {run.error && run.status !== 'running' && <div className="errbox">{run.error}</div>}
      <details className="om-log">
        <summary>Everything it did</summary>
        <div ref={log} className="om-lines">
          {run.lines.map((l, i) => (
            <div key={i}>
              <span>{new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              {l.text}
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}

function Steps({ at, models = {}, working }: { at: number; models?: OmegaProgress['models']; working?: boolean }): React.JSX.Element {
  return (
    <ol className="om-steps">
      {STEPS.map((s, i) => (
        <li key={s.id} data-state={i < at ? 'done' : i === at ? (working ? 'now' : 'next') : 'next'}>
          <span className="om-dot">{i < at ? <Check size={15} /> : s.icon}</span>
          <strong>{s.title}</strong>
          <span>{s.text}</span>
          {models[s.id as 'hunt'] && <small>{MODEL_WORD(models[s.id as 'hunt'])}</small>}
        </li>
      ))}
    </ol>
  )
}

const nameOf = (h: ReviewInfo): string => h.title.split(', Omega')[0]
/** "shop v2.1 final" and "Shop-1.0" are the same project; "shop" and "shop-admin" are not. */
export const sameProject = (a: string, b: string): boolean => {
  const k = (s: string): string => s.toLowerCase().replace(/\.zip$/, '').split(/[^a-z0-9]+/).filter((w) => w && !/^(v?\d+[a-z]?|main|master|final|new|latest|copy|source|src|code|release|update|updated|fixed|fixes|retest)$/.test(w)).join(' ')
  return !!k(a) && k(a) === k(b)
}

/**
 * Omega review: tests a private copy of the project the way a careful tester would, twice, and only
 * reports what the evidence supports.
 */
export default function Omega({ source, canRun, name, history, onResult }: { source: unknown; canRun: boolean; name: string; history: ReviewInfo[]; onResult: (r: ReviewResult) => void }): React.JSX.Element {
  const { act, busy, settings, updateSettings } = useApp()
  const api = window.laramac
  const [who, setWho] = useState<'claude' | 'deepseek' | 'own'>('claude')
  const [claudeRechecks, setClaudeRechecks] = useState(true)
  const [options, setOptions] = useState<ReviewerOption[]>([])
  const [ready, setReady] = useState<{ ok: boolean; note: string }>({ ok: true, note: '' })
  const [run, setRun] = useState<OmegaProgress | null>(null)
  const [consent, setConsent] = useState(false)
  const [downloads, setDownloads] = useState(false)
  const [retest, setRetest] = useState('')
  useEffect(() => {
    void api.invoke('review:reviewers').then(setOptions)
    void api.invoke('omega:ready').then(setReady)
    void api.invoke('omega:state').then(setRun)
    return api.on('omega:changed', setRun)
  }, [api])
  const deepseek = options.find((o) => o.id === 'claude-local' && o.llm)
  const own = options.find((o) => o.id === 'claude-local' && !o.llm)
  const other = who !== 'claude'
  const past = history.filter((h) => h.omega)
  const like = past.find((h) => sameProject(nameOf(h), name))
  // Known project: carry on from last time unless you say otherwise.
  useEffect(() => setRetest(like?.id ?? ''), [like?.id, name])
  const running = run?.status === 'running'

  const start = async (): Promise<void> => {
    if (who === 'deepseek' && deepseek?.llm) await updateSettings({ llm: deepseek.llm })
    const r = await act('review', () =>
      api.invoke('review:run', { source, reviewer: who === 'claude' ? 'claude' : 'claude-local', focus: 'security', scanners: true, omega: { consent, downloads, ...(retest ? { retest } : {}), ...(other ? { claudeRechecks } : {}) } } as never)
    )
    if (r) onResult(r)
  }
  const why = !canRun ? 'Choose what to review in step 1.' : !ready.ok ? ready.note : !consent ? 'Tick the box to agree first.' : null

  return (
    <section className="om glass" id="omega">
      <header className="om-head">
        <span className="om-mark" aria-hidden>
          Ω
        </span>
        <div>
          <h2>Omega review</h2>
          <p>Reads your project, runs a private copy, attacks it, then has a second reviewer repeat everything. You get findings with proof, not guesses.</p>
        </div>
      </header>

      {run && (running || run.status === 'failed') ? <Live run={run} onStop={() => void api.invoke('omega:cancel')} /> : <Steps at={-1} />}

      {!running && (
        <>
          <div className="om-row">
            <div className="field">
              <label>Reviewed by</label>
              <div className="reviewer-grid" role="radiogroup" aria-label="Reviewed by">
                <button className="reviewer-card" role="radio" aria-checked={who === 'claude'} onClick={() => setWho('claude')}>
                  <span className="reviewer-ic">
                    <Sparkles size={16} />
                  </span>
                  <span className="reviewer-text">
                    <strong>Claude</strong>
                    <small>Recommended. Your Claude account, on the strongest model it has.</small>
                  </span>
                </button>
                <button className="reviewer-card" role="radio" aria-checked={who === 'deepseek'} disabled={!deepseek?.installed} onClick={() => setWho('deepseek')}>
                  <span className="reviewer-ic">
                    <FlaskConical size={16} />
                  </span>
                  <span className="reviewer-text">
                    <strong>DeepSeek</strong>
                    <small>{deepseek?.installed ? 'Your DeepSeek key. The code it reads is sent to DeepSeek.' : 'Add your DeepSeek key under AI tools to use it.'}</small>
                  </span>
                </button>
                {own && (
                  <button className="reviewer-card" role="radio" aria-checked={who === 'own'} disabled={!own.installed} onClick={() => setWho('own')}>
                    <span className="reviewer-ic">
                      <FlaskConical size={16} />
                    </span>
                    <span className="reviewer-text">
                      <strong>{own.name.replace('Claude Code on ', '')}</strong>
                      <small>{own.installed ? 'The model chosen under AI tools. A small one will miss a lot: use a large one with a long context.' : 'Choose a model under AI tools to use it.'}</small>
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
          {other && (
            <label className="check-row">
              <input type="checkbox" checked={claudeRechecks} onChange={(e) => setClaudeRechecks(e.target.checked)} /> Let Claude be the second reviewer. Recommended: other models miss more and raise more false alarms, and this uses far less of your Claude limit than a full review.
            </label>
          )}
          {past.length > 0 && (
            <div className="field">
              <label htmlFor="om-retest">Has Omega reviewed this before?</label>
              <select id="om-retest" className="input" value={retest} onChange={(e) => setRetest(e.target.value)}>
                <option value="">No, start fresh without the earlier results</option>
                {past.map((h) => (
                  <option key={h.id} value={h.id}>
                    Yes: {nameOf(h)}, {new Date(h.at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                  </option>
                ))}
              </select>
              {retest && <div className="hint">This is the newer version. Omega runs every old test again, reads what changed first, tries what it could not test last time, and says what is fixed, what is not, and what came back.</div>}
            </div>
          )}
          <div className="om-promise">
            <Lock size={15} />
            <span>
              Tests run in macOS’s sandbox. They can write only in the private copy, cannot read the rest of your home folder, and cannot reach the internet{downloads ? ' except to download packages' : ''}. They can reach programs on this Mac’s own address, and are told to leave yours alone. The copy is
              deleted at the end. The code Claude reads is sent to {who === 'claude' ? 'Anthropic' : `${who === 'deepseek' ? 'DeepSeek' : 'the model you chose'}${claudeRechecks ? ' and Anthropic' : ''}`}.
            </span>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Run a copy of this project’s own code on this Mac. I own it, or I am allowed to test it.
          </label>
          <label className="check-row">
            <input type="checkbox" checked={downloads} onChange={(e) => setDownloads(e.target.checked)} /> Allow package downloads (npm, Packagist, PyPI, GitHub), if the project’s packages are not installed yet
          </label>
          <div className="step-go">
            <span className="hint">{why ?? 'This can take a few hours (six at the very most) and uses a good part of your AI limit. You can keep working.'}</span>
            <button className="btn btn-primary" disabled={!!why || busy.has('review')} onClick={start}>
              {why && !ready.ok ? <AlertTriangle size={14} /> : <Swords size={14} />} {retest ? 'Start the retest' : 'Start Omega'}
            </button>
          </div>
          {settings?.claudeModels && settings.claudeModels !== 'auto' && who === 'claude' && <div className="hint">You chose {settings.claudeModels === 'default' ? 'Claude Code’s own default model' : `Claude ${settings.claudeModels}`} for reviews, so Omega uses it too.</div>}
        </>
      )}
    </section>
  )
}

/** The files an Omega review leaves: for a manager, for a developer, and for running the tests again. */
export function OmegaFiles({ id }: { id: string }): React.JSX.Element {
  const { act, busy } = useApp()
  const save = (what: 'pdf' | 'docx' | 'fix-pdf' | 'fix-docx' | 'pack'): void => void act('omega-export', () => window.laramac.invoke('omega:export', id, what))
  const b = busy.has('omega-export')
  return (
    <div className="om-files">
      <div>
        <strong>Report</strong>
        <span>
          <button className="btn btn-sm" disabled={b} onClick={() => save('pdf')}>PDF</button>
          <button className="btn btn-sm" disabled={b} onClick={() => save('docx')}>Word</button>
        </span>
      </div>
      <div>
        <strong>Fix guide</strong>
        <span>
          <button className="btn btn-sm" disabled={b} onClick={() => save('fix-pdf')}>PDF</button>
          <button className="btn btn-sm" disabled={b} onClick={() => save('fix-docx')}>Word</button>
        </span>
      </div>
      <div>
        <strong>Test pack</strong>
        <span>
          <button className="btn btn-sm" disabled={b} onClick={() => save('pack')}>Zip</button>
        </span>
      </div>
    </div>
  )
}
