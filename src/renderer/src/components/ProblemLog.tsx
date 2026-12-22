import { useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronRight, Copy, RotateCw, Trash2 } from 'lucide-react'
import type { ErrorEntry } from '@shared/types'

function when(at: number): string {
  const d = new Date(at)
  const today = new Date()
  const same = d.toDateString() === today.toDateString()
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return same ? `Today ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`
}

/** Everything that failed, kept so a missed error is still here. Retry runs the same update again. */
export default function ProblemLog({
  entries,
  retryable,
  busy,
  onRetry,
  onShow,
  onClear,
  onCopy
}: {
  entries: ErrorEntry[]
  /** Update ids that are still on offer, so Retry only shows where it can work. */
  retryable: Set<string>
  busy: boolean
  onRetry: (ids: string[]) => void
  onShow: (site: string) => void
  onClear: () => void
  onCopy: () => void
}): React.JSX.Element | null {
  const [open, setOpen] = useState<string | null>(null)
  if (!entries.length) return null
  const again = [...new Set(entries.filter((e) => e.updateId && retryable.has(e.updateId)).map((e) => e.updateId!))]
  return (
    <div className="panel problem-log">
      <div className="upd-head" style={{ padding: '12px 14px 4px' }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          <AlertTriangle size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Problems
        </h2>
        <span className="hint">Kept on this Mac, with passwords and tokens blanked.</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          {again.length > 0 && (
            <button className="btn btn-primary" disabled={busy} onClick={() => onRetry(again)}>
              <RotateCw size={14} /> {busy ? 'Trying…' : again.length === 1 ? 'Retry it' : `Retry all ${again.length}`}
            </button>
          )}
          <button className="btn" onClick={onCopy}>
            <Copy size={14} /> Copy
          </button>
          <button className="btn" onClick={onClear}>
            <Trash2 size={14} /> Clear
          </button>
        </span>
      </div>
      {entries.slice(0, 12).map((e) => (
        <div key={e.id} className="row problem-row">
          <div className="row-main">
            <div className="row-title">
              {e.what}
              <span className="hint" style={{ marginLeft: 8, fontWeight: 400 }}>
                {when(e.at)}
              </span>
            </div>
            <div className="row-sub" style={{ whiteSpace: 'normal' }}>
              {e.plain}
            </div>
            {open === e.id && <pre className="problem-raw mono">{e.message}</pre>}
          </div>
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {e.updateId?.startsWith('site:') && (
              <button className="btn" onClick={() => onShow(e.updateId!.slice(5))}>
                See packages
              </button>
            )}
            {e.updateId && retryable.has(e.updateId) && (
              <button className="btn" disabled={busy} onClick={() => onRetry([e.updateId!])}>
                <RotateCw size={13} /> Retry
              </button>
            )}
            <button className="icon-btn" aria-label={open === e.id ? 'Hide the details' : 'Show the details'} data-tip="Details" onClick={() => setOpen(open === e.id ? null : e.id)}>
              {open === e.id ? <ChevronDown /> : <ChevronRight />}
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}
