import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Gauge, OctagonAlert, ShieldCheck } from 'lucide-react'
import type { ApiChange, ApiRequest, ApiResponse, ApiSafetyItem, ApiSpeed } from '@shared/types'
import { useApp } from '../store'

const LEVEL = { bad: 'stop', care: 'care', good: 'good' } as const
const ICON = { bad: <OctagonAlert size={16} />, care: <AlertTriangle size={16} />, good: <Check size={16} /> }

/** Speed and safety for one request. */
export function LabPane({ req, envId, colId }: { req: ApiRequest; envId: string | null; colId: string | null }): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [speed, setSpeed] = useState<ApiSpeed | null>(null)
  const [safety, setSafety] = useState<ApiSafetyItem[] | null>(null)
  useEffect(() => {
    setSpeed(null)
    setSafety(null)
  }, [req.id])
  const reads = req.method === 'GET' || req.method === 'HEAD'
  const top = speed ? Math.max(...speed.times, 1) : 1
  return (
    <div className="lab">
      {!reads && <div className="hint">These send the request again, so they only work on GET requests. A {req.method} could change your data each time.</div>}
      <div className="lab-go">
        <button className="btn" disabled={!reads || busy.has('api-speed')} onClick={async () => setSpeed((await act('api-speed', () => api.invoke('api:speed', req, envId, colId, 30))) ?? null)}>
          <Gauge size={14} /> {busy.has('api-speed') ? 'Timing…' : 'How fast is it?'}
        </button>
        <button className="btn" disabled={!reads || busy.has('api-safety')} onClick={async () => setSafety((await act('api-safety', () => api.invoke('api:safety', req, envId, colId))) ?? null)}>
          <ShieldCheck size={14} /> {busy.has('api-safety') ? 'Looking…' : 'Is it safe?'}
        </button>
      </div>
      {speed && (
        <div className="lab-speed">
          <div className="lab-nums">
            <div><strong>{speed.typical} ms</strong><span>typical</span></div>
            <div><strong>{speed.slow} ms</strong><span>slowest 1 in 20</span></div>
            <div><strong>{speed.fastest} ms</strong><span>fastest</span></div>
            <div data-bad={speed.failed + speed.errors > 0}><strong>{speed.failed + speed.errors}</strong><span>failed of {speed.sent}</span></div>
          </div>
          <div className="lab-bars" role="img" aria-label={`${speed.sent} requests, from ${speed.fastest} to ${speed.slowest} milliseconds`}>
            {speed.times.map((t, i) => (
              <i key={i} title={`${t} ms`} style={{ height: `${Math.max(4, (t / top) * 100)}%` }} />
            ))}
          </div>
          {speed.stopped && <div className="hint">It stopped early because the server was struggling or asked for fewer requests.</div>}
        </div>
      )}
      {safety?.map((s) => (
        <div key={s.title} className="pd-note" data-level={LEVEL[s.level]}>
          {ICON[s.level]}
          <div>
            <strong>{s.title}</strong>
            <span>{s.text}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

const WORD = { added: 'New', removed: 'Gone', changed: 'Changed', type: 'Different kind' }

/** What is different from the last time this request was sent. */
export function ChangesPane({ before, after }: { before: ApiResponse | null; after: ApiResponse }): React.JSX.Element {
  const [list, setList] = useState<ApiChange[] | null>(null)
  useEffect(() => {
    if (!before) return setList(null)
    void window.laramac.invoke('api:changes', before.body, after.body).then(setList)
  }, [before, after])
  if (!before) return <div className="lab hint">Send this request again and the differences show here.</div>
  return (
    <div className="lab">
      <div className="hint">
        {before.status !== after.status ? `The status went from ${before.status} to ${after.status}. ` : ''}
        {list?.length ? `${list.length} ${list.length === 1 ? 'difference' : 'differences'} from the time before.` : list ? 'The answer is the same as the time before.' : ''}
      </div>
      {list?.map((c, i) => (
        <div key={i} className="lab-change" data-k={c.kind}>
          <b>{WORD[c.kind]}</b>
          <code>{c.path}</code>
          <span className="mono">{[c.before, c.after].filter(Boolean).join('  →  ')}</span>
        </div>
      ))}
    </div>
  )
}
