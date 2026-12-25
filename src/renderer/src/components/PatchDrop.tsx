import { useState } from 'react'
import { AlertTriangle, Database, FileDiff, Info, OctagonAlert, PackageOpen, Undo2, X } from 'lucide-react'
import type { PatchApplied, PatchPlan } from '@shared/types'
import { useApp } from '../store'

const ICON = { stop: <OctagonAlert size={16} />, care: <AlertTriangle size={16} />, info: <Info size={16} /> }
const PACKAGE = /^(composer\.(json|lock)|package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|vendor\/|node_modules\/)/

/** Drop a patch zip: see what it would undo before anything is written. */
export default function PatchDrop({ site: fixed }: { site?: string }): React.JSX.Element {
  const { sites, act, busy, notify } = useApp()
  const api = window.laramac
  const [site, setSite] = useState(fixed ?? sites[0]?.name ?? '')
  const [over, setOver] = useState(false)
  const [plan, setPlan] = useState<PatchPlan | null>(null)
  const [keep, setKeep] = useState(true)
  const [replace, setReplace] = useState(false)
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [diff, setDiff] = useState<{ file: string; text: string } | null>(null)
  const [done, setDone] = useState<PatchApplied | null>(null)

  const look = async (file: string | null): Promise<void> => {
    if (plan) void api.invoke('patch:discard', plan.id)
    setDone(null)
    setDiff(null)
    const r = await act('patch-look', () => api.invoke('patch:look', site, file))
    if (!r) return
    setPlan(r)
    setKeep(r.keepPackages)
    setReplace(false)
    setSkip(new Set())
  }
  const willWrite = plan ? plan.files.filter((f) => (f.state === 'new' || f.state === 'changed') && !skip.has(f.path) && !(keep && PACKAGE.test(f.path)) && !(f.protected && !replace)) : []
  const left = plan?.warnings.filter((w) => w.level === 'stop' && !(w.kind === 'packages' && keep) && !(w.files.length > 0 && w.files.every((f) => skip.has(f)))) ?? []
  const apply = async (): Promise<void> => {
    if (!plan) return
    const r = await act('patch-apply', () => api.invoke('patch:apply', plan.id, { keepPackages: keep, replaceSettings: replace, skip: [...skip] }))
    if (r) {
      setDone(r)
      setPlan(null)
    }
  }
  const back = async (): Promise<void> => {
    if (!done) return
    const path = sites.find((s) => s.name === site)?.path
    if (path && (await act('patch-undo', () => api.invoke('snapshots:restore', path, done.snapshot)))) {
      setDone(null)
      notify({ kind: 'info', text: `${site} is back as it was before the patch.` })
    }
  }

  return (
    <section className="pd glass" aria-label="Apply a patch safely">
      <div className="pd-head">
        <PackageOpen size={18} />
        <div>
          <strong>Apply a patch safely</strong>
          <span>Drop a patch zip. Laramac shows what it would replace or undo before it changes anything.</span>
        </div>
        {!fixed && (
          <select className="input" value={site} aria-label="Project" onChange={(e) => { setSite(e.target.value); setPlan(null); setDone(null) }}>
            {sites.map((s) => (
              <option key={s.name}>{s.name}</option>
            ))}
          </select>
        )}
      </div>
      {!plan && (
        <button
          className="pd-zone"
          data-over={over}
          disabled={!site || busy.has('patch-look')}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            const p = api.pathsOf([...e.dataTransfer.files])[0]
            if (p) void look(p)
          }}
          onClick={() => void look(null)}
        >
          {busy.has('patch-look') ? 'Looking inside…' : over ? 'Let go to look inside' : 'Drop the zip here, or click to choose it'}
        </button>
      )}
      {done && (
        <div className="pd-note" data-level={done.broke ? 'stop' : 'good'}>
          <div>
            <strong>{done.broke ? `${site} stopped answering after the patch` : 'The patch is in'}</strong>
            <span>
              {done.written} {done.written === 1 ? 'file' : 'files'} written{done.left ? `, ${done.left} left alone` : ''}.{' '}
              {done.after === null ? 'Your web server is off, so open the site yourself to check it.' : done.broke ? `It answers ${done.after} now.` : `The site still answers (${done.after}).`}
            </span>
          </div>
          <button className={`btn btn-sm ${done.broke ? 'btn-primary' : ''}`} disabled={busy.has('patch-undo')} onClick={back}>
            <Undo2 size={13} /> Put it back
          </button>
        </div>
      )}
      {plan && (
        <>
          <div className="pd-sum">
            <strong>{plan.name}</strong>
            <span>{plan.counts.changed} to replace, {plan.counts.new} new, {plan.counts.same} already the same</span>
            <button className="icon-btn" aria-label="Close this patch" onClick={() => { void api.invoke('patch:discard', plan.id); setPlan(null) }}>
              <X />
            </button>
          </div>
          {plan.warnings.length === 0 && (
            <div className="pd-note" data-level="good">
              <div>
                <strong>Nothing stood out</strong>
                <span>It does not undo newer packages, touch your settings or replace files you changed since the last patch.</span>
              </div>
            </div>
          )}
          {plan.warnings.map((w) => (
            <div key={w.title} className="pd-note" data-level={w.level}>
              {w.kind === 'database' ? <Database size={16} /> : ICON[w.level]}
              <div>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
                {w.kind === 'settings' && (
                  <label className="check-row">
                    <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace them anyway
                  </label>
                )}
                {(w.kind === 'yours' || w.kind === 'broken' || w.kind === 'odd') && w.files.length > 0 && (
                  <button className="btn btn-sm" onClick={() => setSkip((s) => { const n = new Set(s); const all = w.files.every((f) => n.has(f)); for (const f of w.files) all ? n.delete(f) : n.add(f); return n })}>
                    {w.files.every((f) => skip.has(f)) ? 'Include them again' : w.kind === 'yours' ? 'Keep mine' : 'Leave them out'}
                  </button>
                )}
              </div>
            </div>
          ))}
          {plan.files.some((f) => PACKAGE.test(f.path)) && (
            <label className="check-row">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Leave my packages as they are (composer.json, package.json, vendor and the lock files)
            </label>
          )}
          <details className="pd-files">
            <summary>
              <FileDiff size={13} /> See the {willWrite.length} {willWrite.length === 1 ? 'file' : 'files'} it will write
            </summary>
            <div className="pd-list">
              {plan.files.filter((f) => !PACKAGE.test(f.path) || !keep).slice(0, 400).map((f) => (
                <div key={f.path}>
                  <input type="checkbox" aria-label={`Include ${f.path}`} disabled={f.state === 'blocked' || (f.protected && !replace)} checked={willWrite.includes(f)} onChange={() => setSkip((s) => { const n = new Set(s); n.has(f.path) ? n.delete(f.path) : n.add(f.path); return n })} />
                  <span className="mono">{f.path}</span>
                  <span className="tag">{f.state === 'blocked' ? 'cannot be written' : f.protected ? 'settings' : f.state === 'new' ? 'new' : 'replaces yours'}</span>
                  {f.state !== 'blocked' && (
                    <button className="link" onClick={async () => setDiff({ file: f.path, text: (await act('patch-diff', () => api.invoke('patch:diff', plan.id, f.path))) ?? '' })}>
                      What changes
                    </button>
                  )}
                </div>
              ))}
            </div>
          </details>
          {diff && (
            <div className="pd-diff">
              <strong className="mono">{diff.file}</strong>
              <pre>
                {diff.text.split('\n').map((l, i) => (
                  <span key={i} data-k={/^(---|\+\+\+)/.test(l) ? '' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : l.startsWith('@@') ? 'at' : ''}>
                    {l}
                    {'\n'}
                  </span>
                ))}
              </pre>
            </div>
          )}
          <div className="step-go">
            <span className="hint">{left.length ? `Still to decide: ${left.map((w) => w.title.toLowerCase()).join('; ')}.` : 'A snapshot is saved first, so you can put everything back.'}</span>
            <button className={`btn ${left.length ? 'btn-danger' : 'btn-primary'}`} disabled={!willWrite.length || busy.has('patch-apply')} onClick={apply}>
              {busy.has('patch-apply') ? 'Applying…' : left.length ? 'Apply anyway' : `Apply ${willWrite.length} ${willWrite.length === 1 ? 'file' : 'files'}`}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
