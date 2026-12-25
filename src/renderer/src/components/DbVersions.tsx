import { useCallback, useEffect, useState } from 'react'
import { ArrowUpCircle, Check, RefreshCw } from 'lucide-react'
import type { MysqlLineInfo, UpdateItem } from '@shared/types'
import { useApp } from '../store'
import { useAsk } from './Ask'
import { offerSwaps } from './swap'

/** Moving MySQL to the next long-term line, and back. Used on Databases and Health. */
export function MysqlMove({ my, onDone }: { my: MysqlLineInfo; onDone: () => void }): React.JSX.Element | null {
  const { act, busy, services } = useApp()
  const api = window.laramac
  const [consent, setConsent] = useState(false)
  const on = services.find((s) => s.id === 'mysql')?.status === 'running'
  const run = async (key: string, fn: () => Promise<unknown>): Promise<void> => {
    if ((await act(key, fn)) !== undefined) {
      setConsent(false)
      onDone()
    }
  }
  if (my.next)
    return (
      <div className="dbv-move">
        <strong>
          MySQL {my.next} is out: the next long-term line
        </strong>
        <p className="hint">
          You are on {my.current}. Laramac saves {my.databases === 1 ? 'your database' : `every database${my.databases ? ` (${my.databases})` : ''}`} to a backup folder, installs the new line beside the old one, loads everything into it, and switches. The old line and its data are never changed, and if anything fails it switches back by itself.
        </p>
        <label className="check-row">
          <input type="checkbox" checked={consent} onChange={() => setConsent(!consent)} /> I understand that MySQL restarts, and sites that use it pause for a minute.
        </label>
        <div className="dbv-go">
          <button className="btn btn-primary" disabled={!consent || !on || busy.has('mysql-move')} onClick={() => void run('mysql-move', () => api.invoke('mysql:move-line', true))}>
            <ArrowUpCircle size={14} /> {busy.has('mysql-move') ? 'Moving…' : `Move to MySQL ${my.next}`}
          </button>
          {!on && <span className="hint">Start MySQL first, so its databases can be saved.</span>}
        </div>
      </div>
    )
  if (!my.previous) return null
  return (
    <div className="dbv-move">
      <strong>You moved to MySQL {my.current}</strong>
      <p className="hint">The 8.4 data was never changed. Going back switches to it again. Anything you added since moving stays in the newer line.</p>
      <div className="dbv-go">
        <button className="btn" disabled={busy.has('mysql-back')} onClick={() => void run('mysql-back', () => api.invoke('mysql:back-line'))}>
          {busy.has('mysql-back') ? 'Switching…' : 'Go back to MySQL 8.4'}
        </button>
      </div>
    </div>
  )
}

/** Which database versions you have, what is newer, and the buttons to get it. */
export default function DbVersions(): React.JSX.Element {
  const { act, busy, services, notify } = useApp()
  const api = window.laramac
  const [ask, askDialog] = useAsk()
  const [v, setV] = useState<{ mysql: MysqlLineInfo | null; items: UpdateItem[]; notes: string[] } | null>(null)
  const load = useCallback((fresh: boolean) => api.invoke('db:versions', fresh).then(setV).catch(() => undefined), [api])
  const stamp = services.filter((s) => s.group === 'database').map((s) => `${s.version}${s.status === 'running'}`).join()
  useEffect(() => void load(false), [load, stamp])
  const update = async (i: UpdateItem): Promise<void> => {
    const r = await act(`up-${i.id}`, () => api.invoke('updates:apply', [i.id], false))
    if (!r) return
    if (r.failed.length) notify({ kind: 'error', text: r.failed.map((f) => f.error).join(' ') })
    await offerSwaps(r.swaps, ask, (id) => api.invoke('packages:use', id))
    void load(false)
  }
  const quiet = v && !v.items.length && !v.mysql?.next
  return (
    <section>
      <div className="section-head">
        <h2 className="section-title">Versions</h2>
        <button className="btn btn-tonal btn-sm" disabled={busy.has('db-versions')} onClick={() => void act('db-versions', () => load(true))}>
          <RefreshCw size={13} /> {busy.has('db-versions') ? 'Looking…' : 'Look for newer'}
        </button>
      </div>
      <div className="group dbv">
        {!v && <div className="db-row dim">Looking for newer versions…</div>}
        {v?.mysql && <MysqlMove my={v.mysql} onDone={() => void load(false)} />}
        {v?.items.map((i) => (
          <div key={i.id} className="row row-set">
            <div className="row-main">
              <div className="row-title">
                {i.name} {i.latest} <span className="tag">you have {i.current}</span>
              </div>
              <div className="row-sub" style={{ whiteSpace: 'normal' }}>
                {i.detail}
              </div>
            </div>
            <button className="btn btn-primary btn-sm" disabled={busy.has(`up-${i.id}`)} onClick={() => void update(i)}>
              {busy.has(`up-${i.id}`) ? 'Updating…' : 'Update'}
            </button>
          </div>
        ))}
        {quiet && (
          <div className="db-row dim">
            <span>
              <Check size={13} /> Everything is on the newest version of its line.
            </span>
          </div>
        )}
        {v?.notes.filter((n) => !(v.mysql?.next && n.includes('next long-term line'))).map((n) => (
          <div key={n} className="db-row dim">
            {n}
          </div>
        ))}
      </div>
      {askDialog}
    </section>
  )
}
