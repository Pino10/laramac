import { useState } from 'react'
import { Package } from 'lucide-react'
import type { AuditResult } from '@shared/types'
import { useApp } from '../store'

/** Every package a project uses, the ones your packages bring with them too, against the public lists of known flaws. */
export default function AuditCheck({ site }: { site: string }): React.JSX.Element {
  const { act, busy } = useApp()
  const [res, setRes] = useState<AuditResult | null>(null)
  const key = `audit-${site}`
  return (
    <>
      <div className="rt-row">
        <div className="row-main">
          <div className="row-sub" style={{ whiteSpace: 'normal' }}>
            Also check the packages your packages bring with them, from composer.lock and package-lock.json. Nothing is installed or changed.
          </div>
        </div>
        <button
          className="btn btn-sm"
          disabled={busy.has(key)}
          onClick={async () => {
            const r = await act(key, () => window.laramac.invoke('audit:run', site))
            if (r) setRes(r)
          }}
        >
          <Package size={14} /> {busy.has(key) ? 'Checking…' : 'Check everything'}
        </button>
      </div>
      {res && (
        <div className="rt-row">
          <strong>
            {res.checked.length === 0
              ? 'No lock file found. Run composer install or npm install first.'
              : res.findings.length === 0
                ? `No known problems in ${res.checked.join(' and ')}.`
                : `${res.findings.length} ${res.findings.length === 1 ? 'problem' : 'problems'} in ${res.checked.join(' and ')}`}
          </strong>
        </div>
      )}
      {res?.problems.map((p) => (
        <div key={p} className="rt-row hint" style={{ color: 'var(--warn)' }}>
          {p}
        </div>
      ))}
      {!!res?.findings.length && (
        <div className="scan-list">
          {res.findings.map((f, i) => (
            <div key={i} className="scan-item">
              <span className="sev" data-sev={f.severity === 'unknown' ? 'low' : f.severity}>
                {f.severity}
              </span>
              <div className="grow">
                <strong>
                  {f.package} <span className="hint">({f.tool})</span>
                </strong>
                <p>
                  {f.title}
                  {f.id ? ` (${f.id})` : ''}
                </p>
                {f.affected && <span className="mono hint">Affected: {f.affected}</span>}
                {f.fix && <p className="hint">Fix: {f.fix}</p>}
                {f.link && (
                  <button className="link" onClick={() => window.laramac.invoke('tools:open-external', f.link!)}>
                    Details
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
