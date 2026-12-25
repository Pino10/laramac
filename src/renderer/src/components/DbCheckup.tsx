import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Info, OctagonAlert, Stethoscope } from 'lucide-react'
import type { DbAdvice } from '@shared/types'
import { useApp } from '../store'

const ICON = { bad: <OctagonAlert size={16} />, care: <AlertTriangle size={16} />, info: <Info size={16} /> }

/** Looks one database over. The SQL to fix things is shown, and yours to run. */
export default function DbCheckup({ engine, name }: { engine: 'mysql' | 'mariadb' | 'postgres' | 'mongodb'; name: string }): React.JSX.Element {
  const { act, busy, notify } = useApp()
  const api = window.laramac
  const [res, setRes] = useState<DbAdvice[] | null>(null)
  useEffect(() => setRes(null), [engine, name])
  const key = `dbc-${name}`
  return (
    <div className="db-extras">
      <div className="row row-set">
        <div className="row-main">
          <div className="row-title">
            <Stethoscope size={13} /> Check-up
          </div>
          <div className="row-sub" style={{ whiteSpace: 'normal' }}>
            Missing keys and indexes, old table formats, numbers about to run out, and space to win back. It reads the structure, never your rows.
          </div>
        </div>
        <button className="btn btn-sm" disabled={busy.has(key)} onClick={async () => setRes((await act(key, () => api.invoke('db:check-up', engine, name))) ?? null)}>
          {busy.has(key) ? 'Checking…' : res ? 'Check again' : 'Check it'}
        </button>
      </div>
      {res && res.length === 0 && (
        <div className="pd-note" data-level="good">
          <Check size={16} />
          <div>
            <strong>Nothing to improve</strong>
            <span>Its keys, indexes and formats are in order.</span>
          </div>
        </div>
      )}
      {res?.map((a) => (
        <div key={a.title} className="pd-note" data-level={a.level === 'bad' ? 'stop' : a.level}>
          {ICON[a.level]}
          <div>
            <strong>{a.title}</strong>
            <span>{a.text}</span>
            {a.careful && (
              <span>
                <b>Careful:</b> {a.careful}
              </span>
            )}
            {a.sql && (
              <span className="ck-fix">
                <code style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflow: 'auto' }}>{a.sql}</code>
                <button className="icon-btn" aria-label="Copy the SQL" onClick={() => void navigator.clipboard.writeText(a.sql!).then(() => notify({ kind: 'info', text: 'Copied. Back the database up, then run it in your database tool, or put it in a migration.' }))}>
                  <Copy />
                </button>
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
