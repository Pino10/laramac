import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, ExternalLink, FileText, Loader2, Network, Plus, Radar, ShieldCheck, Square, Trash2 } from 'lucide-react'
import type { AiChoice, NetFinding, NetHost, NetScan, NetScanInfo, SshServerInput } from '@shared/types'
import { useApp } from '../../store'
import AiPicker from '../AiPicker'
import { useAsk } from '../Ask'

const api = (): Window['laramac'] => window.laramac
const SEV = ['critical', 'high', 'medium', 'low'] as const
const when = (iso: string): string => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

/** Everything on your network: what it is, what it runs, what is wrong with it. Then sign in where you can. */
export default function NetworkScan({ onAdd }: { onAdd: (s: SshServerInput) => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const [ask, dialog] = useAsk()
  const [mine, setMine] = useState<{ range: string; name: string; me: string }[]>([])
  const [target, setTarget] = useState('')
  const [owned, setOwned] = useState(false)
  const [every, setEvery] = useState(false)
  const [ai, setAi] = useState<AiChoice | null>(null)
  const [list, setList] = useState<NetScanInfo[]>([])
  const [open, setOpen] = useState<NetScan | null>(null)
  const show = useCallback((id: string) => void api().invoke('net:get', id).then(setOpen).catch(() => setOpen(null)), [])
  useEffect(() => {
    void api().invoke('net:mine').then((m) => {
      setMine(m)
      setTarget((t) => t || (m[0]?.range ?? ''))
    })
    void api().invoke('net:list').then((l) => {
      setList(l)
      if (l[0] && l[0].status !== 'running') show(l[0].id)
    })
    return api().on('net:changed', (i) => {
      setList((l) => [i, ...l.filter((x) => x.id !== i.id)].sort((a, b) => b.id.localeCompare(a.id)))
      if (i.status !== 'running') show(i.id)
    })
  }, [show])
  const now = list.find((x) => x.status === 'running')
  const start = async (): Promise<void> => {
    if (await act('net', () => api().invoke('net:start', { target, owned, every, ai }))) setOpen(null)
  }
  const why = !target.trim() ? 'Choose what to scan.' : !owned ? 'Tick the box to agree first.' : null
  return (
    <div className="ck">
      <div className="glass ss-start">
        <div className="ck-top" style={{ padding: 0 }}>
          <Network size={18} />
          <div>
            <strong>Scan your network</strong>
            <span className="hint">Finds every machine, what each one runs, and what it lets a stranger do: databases and screens without a password, old encryption, programs with known problems. It guesses no passwords and changes nothing.</span>
          </div>
          {now ? (
            <button className="btn" onClick={() => void api().invoke('net:cancel')}>
              <Square size={13} /> Stop
            </button>
          ) : (
            <button className="btn btn-primary" title={why ?? undefined} disabled={!!why || busy.has('net')} onClick={() => void start()}>
              <Radar size={14} /> Start the scan
            </button>
          )}
        </div>
        {!now && (
          <>
            <div className="field">
              <label htmlFor="net-target">What to scan</label>
              <input id="net-target" className="input mono" style={{ maxWidth: 420 }} placeholder="192.168.1.0/24, 192.168.1.10-40, or one address" value={target} onChange={(e) => setTarget(e.target.value)} />
              <span className="net-mine">
                {mine.map((m) => (
                  <button key={m.range} className="chip" aria-pressed={target === m.range} onClick={() => setTarget(m.range)}>
                    {m.range} <small>{m.name}</small>
                  </button>
                ))}
                {!mine.length && <span className="hint">This Mac is not on a network right now.</span>}
              </span>
              <span className="hint">A virtual server on the internet works too: give its address or name. Ranges are for your own network only.</span>
            </div>
            <AiPicker prefer value={ai} onChange={setAi} label="Who explains the result" off="Only the fixed checks, no AI" note="The AI gets the list of machines and what they answered. It never connects to them." />
            <label className="check-row">
              <input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} /> Every port (65,535) instead of the usual ones. For at most 32 machines, and much slower.
            </label>
            <label className="check-row">
              <input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} /> This network or machine is mine, or I have permission to test it.
            </label>
          </>
        )}
        {now && (
          <ol className="ss-steps">
            {now.steps.map((x) => (
              <li key={x.id} data-state={x.status}>
                {x.status === 'running' ? <Loader2 size={14} className="spin" /> : x.status === 'done' ? <Check size={14} /> : <AlertTriangle size={14} />}
                <span>
                  {x.label}
                  {x.detail && <small>{x.detail}</small>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {open && !now && <Result s={open} onAdd={onAdd} />}
      {list.some((x) => x.status !== 'running') && (
        <section className="ss-past">
          <h3>Scans</h3>
          {list
            .filter((x) => x.status !== 'running')
            .map((x) => (
              <div key={x.id} className="ss-row" data-on={open?.id === x.id}>
                <button className="ss-open" onClick={() => show(x.id)}>
                  <strong>{x.target}</strong>
                  <span className="hint">
                    {when(x.createdAt)}. {x.status === 'failed' ? `Did not finish. ${x.error ?? ''}` : `${x.machines} ${x.machines === 1 ? 'machine' : 'machines'}${x.status === 'cancelled' ? ', stopped early' : ''}`}
                  </span>
                </button>
                <Sevs c={x.counts} />
                <button
                  className="icon-btn"
                  aria-label={`Delete the scan of ${when(x.createdAt)}`}
                  onClick={async () => {
                    if (!(await ask({ title: 'Delete this scan?', yesNo: true, confirm: 'Delete', danger: true }))) return
                    const l = await act('net-del', () => api().invoke('net:delete', x.id))
                    if (!l) return
                    setList(l)
                    if (open?.id === x.id) setOpen(null)
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
        </section>
      )}
      {dialog}
    </div>
  )
}

function Sevs({ c }: { c: NetScanInfo['counts'] }): React.JSX.Element {
  return (
    <span className="sev-counts">
      {SEV.filter((x) => c[x] > 0).map((x) => (
        <span key={x} className="sev" data-sev={x}>
          {c[x]} {x}
        </span>
      ))}
    </span>
  )
}

function Result({ s, onAdd }: { s: NetScan; onAdd: (x: SshServerInput) => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const [only, setOnly] = useState<string | null>(null)
  const save = (k: 'pdf' | 'docx'): void => void act('net-report', () => api().invoke('net:export', s.id, k))
  const found = s.findings.filter((f) => !only || f.host === only)
  return (
    <div className="ss-result">
      <div className="ss-head">
        <div>
          <h3>
            {s.hosts.length} {s.hosts.length === 1 ? 'machine' : 'machines'}, {s.findings.length} {s.findings.length === 1 ? 'thing' : 'things'} to look at
          </h3>
          <span className="hint">
            {s.target}. {when(s.createdAt)}.
          </span>
        </div>
        <Sevs c={s.counts} />
        <button className="btn btn-sm" disabled={busy.has('net-report')} onClick={() => save('pdf')}>
          <FileText size={13} /> PDF
        </button>
        <button className="btn btn-sm" disabled={busy.has('net-report')} onClick={() => save('docx')}>
          <FileText size={13} /> Word
        </button>
      </div>
      {s.overall && <p>{s.overall}</p>}
      {!!s.next?.length && (
        <ol className="net-next">
          {s.next.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ol>
      )}
      <div className="net-grid">
        {s.hosts.map((h) => (
          <Machine key={h.ip} h={h} found={s.findings.filter((f) => f.host === h.ip)} on={only === h.ip} onPick={() => setOnly(only === h.ip ? null : h.ip)} onAdd={onAdd} />
        ))}
      </div>
      <h3>
        {only ? `Found on ${only}` : 'What was found'}
        {only && (
          <button className="link" style={{ marginLeft: 10, fontSize: 13 }} onClick={() => setOnly(null)}>
            Show all
          </button>
        )}
      </h3>
      {!found.length && <span className="hint">Nothing stood out{only ? ' on this one' : ''}.</span>}
      {found.map((f) => (
        <Found key={f.id} f={f} compared={!!s.previous} />
      ))}
      {s.gone.length > 0 && (
        <details className="om-log">
          <summary>Gone since last time ({s.gone.length})</summary>
          <div className="ck-fine">
            {s.gone.map((g) => (
              <div key={g}>
                <Check size={13} /> {g}
              </div>
            ))}
          </div>
        </details>
      )}
      <details className="om-log">
        <summary>What was checked, and the limits</summary>
        {s.steps.map((x) => (
          <p key={x.id}>
            <strong>{x.label}.</strong> {x.detail}
          </p>
        ))}
        {s.limits.map((l) => (
          <p key={l} className="hint">
            {l}
          </p>
        ))}
      </details>
    </div>
  )
}

function Machine({ h, found, on, onPick, onAdd }: { h: NetHost; found: NetFinding[]; on: boolean; onPick: () => void; onAdd: (x: SshServerInput) => void }): React.JSX.Element {
  const { setPage } = useApp()
  const worst = SEV.find((x) => found.some((f) => f.severity === x))
  const ssh = h.ports.find((p) => p.service === 'SSH')
  const site = h.ports.find((p) => p.web)
  return (
    <article className="net-box" data-on={on} data-sev={worst}>
      <button className="net-top" onClick={onPick} aria-pressed={on}>
        <span>
          <strong>{h.ai || h.guess}</strong>
          <small className="mono">
            {h.ip}
            {h.name ? ` · ${h.name}` : ''}
          </small>
        </span>
        {h.fresh && <span className="tag">New</span>}
        {worst && (
          <span className="sev" data-sev={worst}>
            {found.length}
          </span>
        )}
      </button>
      <div className="net-ports">
        {h.ports.slice(0, 14).map((p) => (
          <span key={p.port} title={[p.product, p.version, p.title, p.note].filter(Boolean).join(' ')}>
            <b>{p.port}</b> {p.app ?? p.product ?? p.service}
            {p.version ? ` ${p.version}` : ''}
          </span>
        ))}
        {h.ports.length > 14 && <span>and {h.ports.length - 14} more</span>}
        {!h.ports.length && <span>Nothing open</span>}
      </div>
      {(ssh || site) && (
        <div className="net-acts">
          {ssh && (
            <button className="btn btn-sm" title="Add it with your key or password. Its Security tab then looks inside." onClick={() => onAdd({ name: h.name?.split('.')[0] || h.ip, host: h.ip, port: ssh.port, user: '', auth: 'agent' })}>
              <Plus size={12} /> Sign in to scan it fully
            </button>
          )}
          {site?.web && (
            <>
              <button
                className="btn btn-sm"
                onClick={() => {
                  sessionStorage.setItem('laramac.webTarget', site.web!)
                  setPage('webscan')
                }}
              >
                <ShieldCheck size={12} /> Web scan
              </button>
              <button className="icon-btn" aria-label={`Open ${site.web}`} data-tip={site.web} onClick={() => void api().invoke('sites:open-url', site.web!)}>
                <ExternalLink />
              </button>
            </>
          )}
        </div>
      )}
    </article>
  )
}

function Found({ f, compared }: { f: NetFinding; compared: boolean }): React.JSX.Element {
  return (
    <details className="ss-find">
      <summary>
        <span className="sev" data-sev={f.severity}>
          {f.severity}
        </span>
        <strong>{f.title}</strong>
        <span className="hint mono">
          {f.host}
          {f.port ? `:${f.port}` : ''}
        </span>
        {f.status === 'possible' && <span className="tag">Possible</span>}
        {compared && f.fresh && <span className="tag">New</span>}
      </summary>
      <div>
        <p>{f.what}</p>
        <p className="hint">Seen: {f.seen}</p>
        <p>
          <b>Fix:</b> {f.fix}
        </p>
      </div>
    </details>
  )
}
