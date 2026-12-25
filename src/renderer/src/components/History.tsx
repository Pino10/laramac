import { useState } from 'react'

/** One past run: a review, a check or a scan. */
export interface HistoryRun {
  id: string
  /** What it looked at. Runs on the same thing share a card. */
  group: string
  at: string
  note: string
  /** Missing while it runs, or when it did not finish. */
  counts?: Partial<Record<'critical' | 'high' | 'medium' | 'low', number>>
  running?: boolean
  onOpen?: () => void
  actions?: React.ReactNode
}

const LEVELS = ['critical', 'high', 'medium', 'low'] as const
const SHOWN = 2

const when = (iso: string): string => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function groupRuns(runs: HistoryRun[]): [string, HistoryRun[]][] {
  const groups = new Map<string, HistoryRun[]>()
  for (const r of [...runs].sort((a, b) => b.at.localeCompare(a.at))) groups.set(r.group, [...(groups.get(r.group) ?? []), r])
  return [...groups]
}

/** `acts` is the room the row's buttons need, so the numbers line up in one column. */
export default function History({ title, runs, acts = 0 }: { title: string; runs: HistoryRun[]; acts?: number }): React.JSX.Element | null {
  const [all, setAll] = useState<string[]>([])
  if (!runs.length) return null
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <div className="hist">
        {groupRuns(runs).map(([name, list]) => (
          <div key={name} className="hist-group">
            <div className="hist-head">
              <span className="hist-mark" aria-hidden>
                {name.slice(0, 1)}
              </span>
              <div className="hist-name">
                <strong>{name}</strong>
                <span className="hint">{list.length === 1 ? '1 run' : `${list.length} runs`}</span>
              </div>
              <div className="hist-key" aria-hidden>
                {['Crit', 'High', 'Med', 'Low'].map((k) => (
                  <span key={k}>{k}</span>
                ))}
              </div>
              {acts > 0 && <span style={{ width: acts, flexShrink: 0 }} aria-hidden />}
            </div>
            {(all.includes(name) ? list : list.slice(0, SHOWN)).map((r) => (
              <div key={r.id} className="hist-row">
                <button className="hist-open" onClick={r.onOpen} disabled={!r.onOpen}>
                  <span className="hist-when">{when(r.at)}</span>
                  <span className="hist-note">{r.running ? 'Running now' : r.note}</span>
                </button>
                <span className="hist-counts">
                  {LEVELS.map((l) => (
                    <span key={l} data-sev={l} data-n={!!r.counts?.[l]} title={r.counts ? `${r.counts[l] ?? 0} ${l}` : undefined}>
                      {r.counts ? (r.counts[l] ?? 0) : '·'}
                    </span>
                  ))}
                </span>
                {acts > 0 && (
                  <span className="hist-acts" style={{ width: acts }}>
                    {r.actions}
                  </span>
                )}
              </div>
            ))}
            {list.length > SHOWN && (
              <button className="hist-more" onClick={() => setAll((a) => (a.includes(name) ? a.filter((x) => x !== name) : [...a, name]))}>
                {all.includes(name) ? 'Show fewer' : `Show ${list.length - SHOWN} earlier`}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
