import CareNav from '../components/CareNav'
import AuditCheck from '../components/AuditCheck'
import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react'
import type { ProjectPackage, ProjectPackages, TrialResult } from '@shared/types'
import { useApp } from '../store'
import { PageHead } from '../ui'
import { useAsk } from '../components/Ask'
import PatchDrop from '../components/PatchDrop'
import TryUpdate from '../components/TryUpdate'

/** The project another page asked to see, opened when this page appears. */
let focus: string | null = null
export function showProject(site: string): void {
  focus = site
}

const risky = (p: ProjectPackages): number => p.packages.filter((x) => x.advisories.length).length
const newer = (p: ProjectPackages): number => p.packages.filter((x) => x.status === 'update' || x.status === 'major').length

export default function Projects(): React.JSX.Element {
  const { act, busy, notify } = useApp()
  const [ask, askDialog] = useAsk()
  const api = window.laramac
  const [list, setList] = useState<ProjectPackages[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [trial, setTrial] = useState<TrialResult | null>(null)
  const [progress, setProgress] = useState<string | null>(null)

  const put = (p: ProjectPackages): void => setList((l) => (l ?? []).map((x) => (x.site === p.site ? p : x)))
  const check = async (site: string): Promise<void> => {
    const r = await act(`check-${site}`, () => api.invoke('projects:check', site))
    if (r) put(r)
  }
  const checkAll = async (): Promise<void> => {
    // One at a time, so a slow project does not hold up the rest and your Mac stays quick.
    for (const [i, p] of (list ?? []).entries()) {
      setProgress(`Checking ${i + 1} of ${list!.length}: ${p.site}`)
      await check(p.site)
    }
    setProgress(null)
  }

  useEffect(() => {
    void api.invoke('projects:packages').then((r) => {
      setList(r)
      const wanted = focus
      focus = null
      if (wanted && r.some((p) => p.site === wanted)) {
        setOpen(wanted)
        void check(wanted)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])

  const update = async (site: string, p: ProjectPackage): Promise<void> => {
    const major = p.status === 'major'
    if (major) {
      const yes = await ask({
        yesNo: true,
        title: `Move ${p.name} to ${p.latest}?`,
        label: `${p.risk ? `${p.risk.title}. ${p.risk.text} ` : 'This is a new major version, so some of your code may need changes. '}Laramac saves a snapshot first. Try your project afterwards, and go back under Snapshots if something broke.`,
        confirm: `Move to ${p.latest}`
      })
      if (yes === null) return
    }
    const done = await act(`up-${site}-${p.name}`, () => api.invoke('site:update-packages', site, { names: [p.name], latest: major || !p.safe }))
    if (done) notify({ kind: 'info', text: `${p.name} updated in ${site}. Try your project before you carry on.` })
    await check(site)
  }

  const updateSafe = async (site: string): Promise<void> => {
    const done = await act(`up-safe-${site}`, () => api.invoke('site:update-packages', site, {}))
    if (done) notify({ kind: 'info', text: `Safe updates done in ${site}. Try your project before you carry on.` })
    await check(site)
  }

  const tryIt = async (site: string, p: ProjectPackage): Promise<void> => {
    if (trial?.id) void api.invoke('projects:try-drop', trial.id)
    setTrial(null)
    const r = await act(`up-try-${site}-${p.name}`, () => api.invoke('projects:try', site, [p.name]))
    if (r) setTrial(r)
  }
  const keepIt = async (): Promise<void> => {
    if (!trial?.id) return
    const r = await act('up-keep', () => api.invoke('projects:try-keep', trial.id!))
    if (r) {
      put(r)
      setTrial(null)
      notify({ kind: 'info', text: `${r.site} is updated with the packages you tried.` })
    }
  }

  const working = [...busy].some((b) => b.startsWith('up-'))
  const sorted = [...(list ?? [])].sort((a, b) => risky(b) - risky(a) || newer(b) - newer(a) || a.site.localeCompare(b.site))

  return (
    <>
      <CareNav />
      <PageHead title="Project packages" desc="The PHP and JavaScript packages each project uses, what is newer, and which have a security warning. Checking runs nothing in your projects.">
        <button className="btn btn-primary" disabled={!list?.length || !!progress} onClick={checkAll}>
          <RefreshCw size={14} /> {progress ? 'Checking…' : 'Check all'}
        </button>
      </PageHead>
      {!!list && <PatchDrop />}
      {progress && <div className="hint">{progress}</div>}
      {list === null && <div className="panel pad hint">Looking through your projects…</div>}
      {list?.length === 0 && <div className="panel empty-state">None of your projects has a composer.json or package.json yet.</div>}
      {!!list?.length && (
        <label className="panel pad upd-consent" style={{ marginBottom: 12 }}>
          <input type="checkbox" checked={consent} onChange={() => setConsent(!consent)} />
          <span>Let Laramac update packages. Updating runs a project’s own install scripts (npm and Composer do this). A snapshot is saved first.</span>
        </label>
      )}
      {sorted.map((p) => {
        const shown = open === p.site
        const checking = busy.has(`check-${p.site}`)
        return (
          <div key={p.site} className="panel upd-group" style={{ marginBottom: 10 }}>
            <div className="rt-row">
              <button className="icon-btn" aria-label={shown ? `Hide ${p.site}` : `Show ${p.site}`} aria-expanded={shown} onClick={() => setOpen(shown ? null : p.site)}>
                {shown ? <ChevronDown /> : <ChevronRight />}
              </button>
              <div className="row-main" style={{ cursor: 'pointer' }} onClick={() => setOpen(shown ? null : p.site)}>
                <div className="row-title">
                  {p.site}
                  {risky(p) > 0 && <span className="tag tag-warn">{risky(p)} security {risky(p) === 1 ? 'warning' : 'warnings'}</span>}
                  {newer(p) > 0 && <span className="tag tag-warn">{newer(p)} newer</span>}
                  {p.checkedAt !== null && !newer(p) && !risky(p) && !p.notes.length && <span className="tag tag-ok">Up to date</span>}
                </div>
                <div className="row-sub">
                  {p.packages.length} {p.packages.length === 1 ? 'package' : 'packages'}
                  {p.checkedAt === null ? ' · not checked yet' : ''}
                </div>
              </div>
              <button className="btn btn-sm" disabled={checking || !!progress || working} onClick={() => { setOpen(p.site); void check(p.site) }}>
                {checking ? 'Checking…' : 'Check'}
              </button>
            </div>
            {shown && trial?.site === p.site && <TryUpdate trial={trial} busy={busy.has('up-keep')} onKeep={keepIt} onDrop={() => { if (trial.id) void api.invoke('projects:try-drop', trial.id); setTrial(null) }} />}
            {shown && <AuditCheck site={p.site} />}
            {shown && p.packages.some((x) => x.safe && x.status === 'update') && (
              <div className="rt-row">
                <div className="row-main hint">Safe updates stay within the version your project asks for.</div>
                <button className="btn btn-sm" data-tip={consent ? undefined : 'Tick the box above first'} disabled={!consent || working || checking} onClick={() => updateSafe(p.site)}>
                  {busy.has(`up-safe-${p.site}`) ? 'Updating…' : 'Update all the safe ones'}
                </button>
              </div>
            )}
            {shown && p.notes.map((n) => <div key={n} className="rt-row hint">{n}</div>)}
            {shown &&
              p.packages.map((x) => (
                <div key={`${x.manager}-${x.name}`} className="rt-row">
                  <span className="tag">{x.manager}</span>
                  <div className="row-main">
                    <div className="row-title mono">
                      {x.name}
                      {x.dev && <span className="tag">dev</span>}
                      {x.abandoned && <span className="tag tag-warn">no longer maintained</span>}
                    </div>
                    <div className="row-sub" style={{ whiteSpace: 'normal' }}>
                      {x.installed ?? 'not installed'}
                      {x.status === 'current' && ' · newest'}
                      {(x.status === 'update' || x.status === 'major') && ` → ${x.latest}`}
                      {x.status === 'major' && ' · new major version'}
                    </div>
                    {x.risk && (
                      <div className="risk" data-level={x.risk.level}>
                        <b>{x.risk.title}</b> <span>{x.risk.text}</span>
                      </div>
                    )}
                    {x.advisories.map((a) => (
                      <div key={a.id + a.title} className="row-sub" style={{ whiteSpace: 'normal', color: 'var(--warn)' }}>
                        <ShieldAlert size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                        {a.title}
                        {a.link && (
                          <button className="icon-btn" aria-label="Read about this warning" data-tip="Read about it" onClick={() => api.invoke('tools:open-external', a.link!)}>
                            <ExternalLink />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {(x.status === 'update' || x.status === 'major') && (
                    <button className={`btn btn-sm ${x.risk?.level === 'risk' && consent ? 'btn-primary' : ''}`} data-tip={consent ? 'Does it on a private copy' : 'Tick the box above first'} disabled={!consent || working || checking} onClick={() => tryIt(p.site, x)}>
                      {busy.has(`up-try-${p.site}-${x.name}`) ? 'Trying…' : 'Try it first'}
                    </button>
                  )}
                  {(x.status === 'update' || x.status === 'major') && (
                    <button className="btn btn-sm" data-tip={consent ? undefined : 'Tick the box above first'} disabled={!consent || working || checking || (x.status === 'update' && !x.safe && x.latest === null)} onClick={() => update(p.site, x)}>
                      {busy.has(`up-${p.site}-${x.name}`) ? 'Updating…' : x.status === 'major' ? `Move to ${x.latest}` : 'Update'}
                    </button>
                  )}
                </div>
              ))}
          </div>
        )
      })}
      {askDialog}
    </>
  )
}
