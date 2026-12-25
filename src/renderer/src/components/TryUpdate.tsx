import { Check, HelpCircle, X } from 'lucide-react'
import type { TrialResult } from '@shared/types'

/** What happened when an update was tried on a copy, and the choice to keep it. */
export default function TryUpdate({ trial, busy, onKeep, onDrop }: { trial: TrialResult; busy: boolean; onKeep: () => void; onDrop: () => void }): React.JSX.Element {
  return (
    <div className="ty" data-ok={trial.ok}>
      <strong>{trial.ok ? 'It works on a copy' : 'It would break something'}</strong>
      <span className="hint">{trial.names.join(', ')} was updated on a private copy. {trial.site} itself has not changed.</span>
      {trial.checks.map((c, i) => (
        <div key={i} className="ty-check" data-ok={String(c.ok)}>
          <span className="ty-ic">{c.ok ? <Check size={13} /> : c.ok === null ? <HelpCircle size={13} /> : <X size={13} />}</span>
          <div>
            <b>{c.title}</b>
            <span>{c.text}</span>
          </div>
        </div>
      ))}
      <div className="step-go">
        <span className="hint">{trial.id ? 'Keeping it saves a snapshot first, then uses these exact packages.' : 'Nothing was kept.'}</span>
        <button className="btn btn-sm" disabled={busy} onClick={onDrop}>
          {trial.id ? 'Throw the copy away' : 'Close'}
        </button>
        {trial.id && (
          <button className={`btn btn-sm ${trial.ok ? 'btn-primary' : 'btn-danger'}`} disabled={busy} onClick={onKeep}>
            {busy ? 'Keeping…' : trial.ok ? 'Keep the update' : 'Keep it anyway'}
          </button>
        )}
      </div>
    </div>
  )
}
