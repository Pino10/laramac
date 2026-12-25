import { useEffect, useState } from 'react'
import { AlertTriangle, Bot, Cable, Check, Copy, GitCompareArrows, Info, OctagonAlert, RefreshCw, X } from 'lucide-react'
import type { CheckupItem, CompareResult, ServerAdvice, SshServer, TunnelInfo } from '@shared/types'
import { useApp } from '../../store'

const api = (): Window['laramac'] => window.laramac
type Unknown = (fingerprint: string, retry: () => void) => void
interface Props {
  server: SshServer
  passphrase: string | null
  onUnknownHost: Unknown
}
const ICON = { bad: <OctagonAlert size={16} />, care: <AlertTriangle size={16} />, info: <Info size={16} />, good: <Check size={16} /> }

/** Looks a server over and says what needs doing. It reads only: the commands to fix things are yours to run. */
export function Checkup({ server, passphrase, onUnknownHost }: Props): React.JSX.Element {
  const { act, busy, notify } = useApp()
  const [res, setRes] = useState<{ os: string; items: CheckupItem[] } | null>(null)
  const run = async (): Promise<void> => {
    const r = await act('ssh-checkup', () => api().invoke('ssh:checkup', server.id, passphrase))
    if (!r) return
    if (r.status === 'unknown-host') return onUnknownHost(r.fingerprint, () => void run())
    setRes(r)
  }
  useEffect(() => {
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id])
  const n = (l: CheckupItem['level']): number => res?.items.filter((i) => i.level === l).length ?? 0
  const todo = res?.items.filter((i) => i.level !== 'good') ?? []
  const fine = res?.items.filter((i) => i.level === 'good') ?? []
  return (
    <div className="ck">
      <div className="ck-top glass">
        <div>
          <strong>{!res ? 'Looking the server over…' : n('bad') ? `${n('bad')} ${n('bad') === 1 ? 'thing needs' : 'things need'} doing soon` : n('care') ? 'In good shape, with a few things to tidy' : 'In good shape'}</strong>
          <span className="hint">{res ? `${res.os}. ${n('care')} to tidy, ${n('good')} fine. Nothing on the server was changed.` : 'Updates, certificates, open ports, sign-in settings, disk space and more. It only reads.'}</span>
        </div>
        <button className="btn btn-sm" disabled={busy.has('ssh-checkup')} onClick={run}>
          <RefreshCw size={13} /> {busy.has('ssh-checkup') ? 'Checking…' : 'Check again'}
        </button>
      </div>
      {todo.map((i, x) => (
        <div key={x} className="pd-note" data-level={i.level === 'bad' ? 'stop' : i.level}>
          {ICON[i.level]}
          <div>
            <strong>{i.title}</strong>
            <span>{i.text}</span>
            {i.fix && (
              <span className="ck-fix">
                <code>{i.fix}</code>
                <button className="icon-btn" aria-label="Copy the command" onClick={() => void navigator.clipboard.writeText(i.fix!).then(() => notify({ kind: 'info', text: 'Copied. Read it, then paste it in the Terminal tab.' }))}>
                  <Copy />
                </button>
              </span>
            )}
          </div>
        </div>
      ))}
      {fine.length > 0 && (
        <details className="om-log">
          <summary>{fine.length} {fine.length === 1 ? 'thing is' : 'things are'} fine</summary>
          <div className="ck-fine">
            {fine.map((i, x) => (
              <div key={x}>
                <Check size={13} /> {i.title}
              </div>
            ))}
          </div>
        </details>
      )}
      <Advice server={server} passphrase={passphrase} onUnknownHost={onUnknownHost} />
    </div>
  )
}

const WHEN = { now: 'Do this now', soon: 'Soon', later: 'When you have time' }

/** Claude reads the facts and says what to change. It never gets into the server. */
function Advice({ server, passphrase, onUnknownHost }: Props): React.JSX.Element {
  const { act, busy, notify, settings, updateSettings } = useApp()
  const [a, setA] = useState<ServerAdvice | null>(null)
  useEffect(() => {
    setA(null)
    void api().invoke('ssh:advice-last', server.id).then(setA).catch(() => undefined)
  }, [server.id])
  const on = settings?.serversClaude === true
  const ask = async (): Promise<void> => {
    if (!on) await updateSettings({ serversClaude: true })
    const r = await act('ssh-advice', () => api().invoke('ssh:advice', server.id, passphrase))
    if (!r) return
    if (r.status === 'unknown-host') return onUnknownHost(r.fingerprint, () => void ask())
    setA(r.advice)
  }
  const copy = (t: string): void => void navigator.clipboard.writeText(t).then(() => notify({ kind: 'info', text: 'Copied. Read it, then paste it in the Terminal tab.' }))
  return (
    <>
      <div className="ck-top glass" style={{ marginTop: 10 }}>
        <Bot size={18} />
        <div>
          <strong>Ask Claude what to change</strong>
          <span className="hint">
            Laramac reads more facts (accounts, sign-in rules, firewall, programs, backups), takes passwords and keys out, and sends them to Claude. Claude gets no way into the server and nothing is installed there. You get a list with the command for each step, how to check it, and how to undo it.
          </span>
        </div>
        {a && (
          <button className="btn btn-sm" onClick={() => void act('advice-save', () => api().invoke('ssh:advice-save', server.id))}>
            Save
          </button>
        )}
        <button className="btn btn-sm btn-primary" disabled={busy.has('ssh-advice')} onClick={() => void ask()}>
          {busy.has('ssh-advice') ? 'Reading and thinking…' : a ? 'Ask again' : on ? 'Ask Claude' : 'Allow and ask'}
        </button>
      </div>
      {a && (
        <div className="ck-advice">
          <p>{a.overall}</p>
          <span className="hint">{new Date(a.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. Claude can be wrong: read each command before you run it.</span>
          {a.items.map((i, x) => (
            <div key={x} className="pd-note" data-level={i.level === 'now' ? 'stop' : i.level === 'soon' ? 'care' : 'info'}>
              {i.level === 'now' ? <OctagonAlert size={16} /> : i.level === 'soon' ? <AlertTriangle size={16} /> : <Info size={16} />}
              <div>
                <strong>{i.title}</strong>
                <span>
                  {WHEN[i.level]}. {i.why}
                </span>
                {i.seen && <span className="hint">Seen on the server: {i.seen}</span>}
                {i.careful && (
                  <span>
                    <b>Careful:</b> {i.careful}
                  </span>
                )}
                {i.command && (
                  <span className="ck-fix">
                    <code style={{ whiteSpace: 'pre-wrap' }}>{i.command}</code>
                    <button className="icon-btn" aria-label="Copy the command" onClick={() => copy(i.command)}>
                      <Copy />
                    </button>
                  </span>
                )}
                {(i.check || i.undo) && (
                  <details className="om-log">
                    <summary>Check it, or undo it</summary>
                    {i.check && <p>Check: {i.check}</p>}
                    {i.undo && <p>Undo: {i.undo}</p>}
                  </details>
                )}
              </div>
            </div>
          ))}
          {a.good.length > 0 && <p className="hint">Already right: {a.good.join('. ')}.</p>}
          {a.unknown.length > 0 && <p className="hint">Could not be seen: {a.unknown.join('. ')}.</p>}
        </div>
      )}
    </>
  )
}

const PORTS: [number, string][] = [
  [3306, 'MySQL or MariaDB'],
  [5432, 'PostgreSQL'],
  [6379, 'Redis'],
  [27017, 'MongoDB']
]

/** Reach a database that only listens inside the server, as if it were on this Mac. */
export function Tunnels({ server, passphrase, onUnknownHost }: Props): React.JSX.Element {
  const { act, busy, notify } = useApp()
  const [list, setList] = useState<TunnelInfo[]>([])
  const [port, setPort] = useState('')
  useEffect(() => {
    void api().invoke('ssh:tunnels').then(setList)
    return api().on('tunnels:changed', setList)
  }, [])
  const open = async (p: number): Promise<void> => {
    const r = await act('tunnel', () => api().invoke('ssh:tunnel-open', server.id, passphrase, p))
    if (!r) return
    if (r.status === 'unknown-host') onUnknownHost(r.fingerprint, () => void open(p))
  }
  const mine = list.filter((t) => t.serverId === server.id)
  const name = (p: number): string => PORTS.find(([x]) => x === p)?.[1] ?? `Port ${p}`
  return (
    <div className="ck">
      <div className="ck-top glass">
        <Cable size={18} />
        <div>
          <strong>Tunnels</strong>
          <span className="hint">Open a database that is only reachable inside {server.name}, through your SSH connection. Only this Mac can use it, and it closes when you quit Laramac.</span>
        </div>
      </div>
      {mine.map((t) => (
        <div key={t.id} className="pd-note" data-level="good">
          <Cable size={16} />
          <div>
            <strong>{name(t.remotePort)} is open</strong>
            <span className="ck-fix">
              <code>127.0.0.1:{t.localPort}</code>
              <button className="icon-btn" aria-label="Copy the address" onClick={() => void navigator.clipboard.writeText(`127.0.0.1:${t.localPort}`).then(() => notify({ kind: 'info', text: 'Copied. Use it as the host and port in any database app.' }))}>
                <Copy />
              </button>
            </span>
          </div>
          <button className="btn btn-sm" onClick={() => void api().invoke('ssh:tunnel-close', t.id).then(setList)}>
            <X size={13} /> Close
          </button>
        </div>
      ))}
      <div className="ck-ports">
        {PORTS.filter(([p]) => !mine.some((t) => t.remotePort === p)).map(([p, n]) => (
          <button key={p} className="btn" disabled={busy.has('tunnel')} onClick={() => void open(p)}>
            Open {n}
          </button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); void open(Number(port)) }}>
          <input className="input mono" inputMode="numeric" placeholder="Another port" aria-label="Another port" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, '').slice(0, 5))} />
          <button className="btn" disabled={!port || busy.has('tunnel')}>Open</button>
        </form>
      </div>
    </div>
  )
}

const GROUPS: { key: 'different' | 'onlyHere' | 'onlyThere' | 'settings'; title: string; text: string }[] = [
  { key: 'different', title: 'Different', text: 'On both sides, but not the same' },
  { key: 'onlyHere', title: 'Only on this Mac', text: 'Not uploaded yet, or not needed there' },
  { key: 'onlyThere', title: 'Only on the server', text: 'Made there, or left from an older version' },
  { key: 'settings', title: 'Settings and keys', text: 'Usually meant to differ' }
]

/** Is the live site the same as the one on this Mac? Compares fingerprints and copies nothing. */
export function Compare({ server, passphrase, onUnknownHost }: Props): React.JSX.Element {
  const { sites, act, busy } = useApp()
  const [site, setSite] = useState(sites[0]?.name ?? '')
  const [folder, setFolder] = useState(server.startDir ?? `/var/www/html/${sites[0]?.name ?? ''}`)
  const [res, setRes] = useState<CompareResult | null>(null)
  const run = async (): Promise<void> => {
    setRes(null)
    const r = await act('compare', () => api().invoke('ssh:compare', server.id, passphrase, site, folder))
    if (!r) return
    if (r.status === 'unknown-host') return onUnknownHost(r.fingerprint, () => void run())
    setRes(r.result)
  }
  const off = res ? res.different.length + res.onlyHere.length + res.onlyThere.length : 0
  return (
    <div className="ck">
      <form className="ck-top glass ck-form" onSubmit={(e) => { e.preventDefault(); void run() }}>
        <label className="field">
          <span>On this Mac</span>
          <select className="input" value={site} onChange={(e) => { setSite(e.target.value); if (/^\/var\/www\/html\//.test(folder)) setFolder(`/var/www/html/${e.target.value}`) }}>
            {sites.map((s) => (
              <option key={s.name}>{s.name}</option>
            ))}
          </select>
        </label>
        <label className="field grow">
          <span>Folder on {server.name}</span>
          <input className="input mono" value={folder} onChange={(e) => setFolder(e.target.value)} />
        </label>
        <button className="btn btn-primary" disabled={!site || !folder.startsWith('/') || busy.has('compare')}>
          <GitCompareArrows size={14} /> {busy.has('compare') ? 'Comparing…' : 'Compare'}
        </button>
      </form>
      {!res && <div className="hint">Checks every file by its fingerprint, without copying or changing anything. Packages, caches, logs and uploads are left out.</div>}
      {res && (
        <div className="pd-note" data-level={off ? 'care' : 'good'}>
          {off ? <AlertTriangle size={16} /> : <Check size={16} />}
          <div>
            <strong>{off ? `${off} ${off === 1 ? 'file is' : 'files are'} not the same` : 'Both sides match'}</strong>
            <span>{res.same} files are identical.</span>
          </div>
        </div>
      )}
      {res &&
        GROUPS.filter((g) => res[g.key].length).map((g) => (
          <details key={g.key} className="om-log" open={g.key === 'different'}>
            <summary>
              {g.title} ({res[g.key].length}) <span className="hint">{g.text}</span>
            </summary>
            <div className="om-lines">
              {res[g.key].map((f) => (
                <div key={f}>{f}</div>
              ))}
            </div>
          </details>
        ))}
    </div>
  )
}
