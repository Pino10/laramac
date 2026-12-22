import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, DatabaseBackup, HeartPulse, History, XCircle } from 'lucide-react'
import type { BoardRow, HealthBoard } from '@shared/types'
import { useApp, type Page } from '../store'
import { PageHead, Switch, formatBytes } from '../ui'
import { useAsk } from '../components/Ask'

const ICON = { ok: <CheckCircle2 size={17} />, warn: <AlertTriangle size={17} />, bad: <XCircle size={17} /> }

function when(at: number): string {
  const d = new Date(at)
  return `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
const hourLabel = (h: number): string => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'am' : 'pm'}`

/** One page that says whether everything is fine, with one button for what is not, plus backups and the MySQL move. */
export default function Health(): React.JSX.Element {
  const { act, busy, setPage, notify, services } = useApp()
  const [ask, askDialog] = useAsk()
  const api = window.laramac
  const [board, setBoard] = useState<HealthBoard | null>(null)
  const [consent, setConsent] = useState(false)
  const stamp = services.map((s) => s.status).join(',')

  useEffect(() => {
    void api.invoke('health:board').then(setBoard).catch(() => undefined)
  }, [api, stamp])

  const run = async (key: string, fn: () => Promise<HealthBoard>): Promise<void> => {
    const next = await act(key, fn)
    if (next) setBoard(next)
  }
  const press = (r: BoardRow): void => {
    if (!r.action) return
    if (r.action.kind === 'backup-now') void run('backup-now', () => api.invoke('backups:now'))
    else if (r.action.page) setPage(r.action.page as Page)
  }
  const restore = async (path: string, id: string, site: string): Promise<void> => {
    const yes = await ask({ title: `Go back to this backup of ${site}?`, label: 'Your site and its database are put back exactly as they were. A copy of how they are now is saved first, so you can undo this too.', yesNo: true, confirm: 'Go back' })
    if (!yes) return
    const r = await act('restore-backup', () => api.invoke('snapshots:restore', path, id))
    if (r) {
      notify({ kind: 'info', text: `${site} is back to ${when(board?.backups.find((b) => b.id === id)?.createdAt ?? Date.now())}.` })
      setBoard(await api.invoke('health:board'))
    }
  }

  const my = board?.mysql
  return (
    <>
      <PageHead title="Health" desc="One look at your whole setup: space, services, updates, problems and backups, with a button for anything that needs care." />
      {!board && <div className="panel pad hint">Looking over your Mac…</div>}
      {board && (
        <>
          <div className="update-hero glass" data-health={board.headline.status}>
            <span className="update-mark" data-new={board.headline.status !== 'ok'}>
              <HeartPulse size={22} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>{board.headline.text}</strong>
              <span>{board.lastBackupAt ? `Last backup ${when(board.lastBackupAt)}.` : 'No backup yet.'}</span>
            </div>
          </div>

          <div className="panel" style={{ marginTop: 12 }}>
            {board.rows.map((r) => (
              <div key={r.id} className="row health-row" data-level={r.status}>
                <span className="health-ico" data-level={r.status}>
                  {ICON[r.status]}
                </span>
                <div className="row-main">
                  <div className="row-title">
                    {r.area}: {r.title}
                  </div>
                  <div className="row-sub" style={{ whiteSpace: 'normal' }}>
                    {r.detail}
                  </div>
                </div>
                {r.action && (
                  <button className="btn" disabled={r.action.kind === 'backup-now' && busy.has('backup-now')} onClick={() => press(r)}>
                    {r.action.kind === 'backup-now' && busy.has('backup-now') ? 'Backing up…' : r.action.label}
                  </button>
                )}
              </div>
            ))}
          </div>

          <h2 className="section-title">
            <DatabaseBackup size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Nightly backups
          </h2>
          <div className="panel">
            <div className="row row-set">
              <div className="row-main">
                <div className="row-title">Back up every site each night</div>
                <div className="row-sub">Files and database are saved together, the same as Snapshots. If your Mac was asleep, it catches up when it wakes.</div>
              </div>
              <Switch on={board.schedule.on} label="Nightly backups" onChange={() => void run('schedule', () => api.invoke('backups:schedule', { ...board.schedule, on: !board.schedule.on }))} />
            </div>
            {board.schedule.on && (
              <div className="row row-set">
                <div className="row-main">
                  <div className="row-title">When, and how many to keep</div>
                  <div className="row-sub">Older nightly backups are removed. Backups you make yourself are never removed.</div>
                </div>
                <select className="input" style={{ width: 120 }} aria-label="Hour" value={board.schedule.hour} onChange={(e) => void run('schedule', () => api.invoke('backups:schedule', { ...board.schedule, hour: Number(e.target.value) }))}>
                  {Array.from({ length: 24 }, (_v, h) => (
                    <option key={h} value={h}>
                      {hourLabel(h)}
                    </option>
                  ))}
                </select>
                <select className="input" style={{ width: 120 }} aria-label="How many to keep" value={board.schedule.keep} onChange={(e) => void run('schedule', () => api.invoke('backups:schedule', { ...board.schedule, keep: Number(e.target.value) }))}>
                  {[3, 7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      Keep {n}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {board.backups.length > 0 && (
            <>
              <h2 className="section-title">
                <History size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                Go back to a backup
              </h2>
              <div className="panel">
                {board.backups.map((b) => (
                  <div key={`${b.site}-${b.id}`} className="row">
                    <div className="row-main">
                      <div className="row-title">
                        {b.site} <span className="hint">· {when(b.createdAt)}</span>
                      </div>
                      <div className="row-sub">
                        {b.note || 'Snapshot'} · {formatBytes(b.bytes)} · {b.database ? `with ${b.database.name}` : b.databaseSkipped ?? 'files only'}
                      </div>
                    </div>
                    <button className="btn" disabled={busy.has('restore-backup')} onClick={() => void restore(b.path, b.id, b.site)}>
                      Go back
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {my && (my.next || my.previous) && (
            <>
              <h2 className="section-title">MySQL</h2>
              <div className="panel pad">
                {my.next ? (
                  <>
                    <strong>MySQL {my.next} (the next long-term line) is out.</strong>
                    <p className="hint" style={{ margin: '6px 0 10px' }}>
                      You are on {my.current}. Laramac saves every database ({my.databases}) to a backup folder, installs the new line beside the old one, loads your databases into it, and switches. The old line and its data are never changed, and if anything fails it switches back by itself.
                    </p>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 10 }}>
                      <input type="checkbox" checked={consent} onChange={() => setConsent(!consent)} />
                      <span>I understand that MySQL restarts, and sites that use it pause for a minute.</span>
                    </label>
                    <button className="btn btn-primary" disabled={!consent || busy.has('mysql-move')} onClick={() => void run('mysql-move', () => api.invoke('mysql:move-line', true))}>
                      {busy.has('mysql-move') ? 'Moving…' : `Move to MySQL ${my.next}`}
                    </button>
                  </>
                ) : (
                  <>
                    <strong>You are on MySQL {my.current}.</strong>
                    <p className="hint" style={{ margin: '6px 0 10px' }}>The 8.4 data was never changed. Going back switches to it again. Anything you added since moving stays in the newer line.</p>
                    <button className="btn" disabled={busy.has('mysql-back')} onClick={() => void run('mysql-back', () => api.invoke('mysql:back-line'))}>
                      {busy.has('mysql-back') ? 'Switching…' : 'Go back to MySQL 8.4'}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
      {askDialog}
    </>
  )
}
