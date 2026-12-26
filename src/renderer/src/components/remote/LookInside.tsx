import { useState } from 'react'
import { KeyRound, Loader2, Plus, X } from 'lucide-react'
import type { NetScan } from '@shared/types'
import { useApp } from '../../store'

type Result = { ip: string; status: string; note: string }

/** The signed-in half of a network scan: your accounts, tried once each, then a full check of each machine that opens. */
export default function LookInside({ scan }: { scan: NetScan }): React.JSX.Element | null {
  const { act, busy } = useApp()
  const machines = scan.hosts.filter((h) => h.ports.some((p) => p.service.toLowerCase() === 'ssh'))
  const [picked, setPicked] = useState<string[]>([])
  const [accounts, setAccounts] = useState([{ user: '', password: '' }])
  const [owned, setOwned] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  if (!machines.length) return null
  const chosen = picked.filter((ip) => machines.some((m) => m.ip === ip))
  const ready = chosen.length > 0 && owned && accounts.every((a) => a.user.trim() && a.password)
  const edit = (i: number, x: Partial<{ user: string; password: string }>): void => setAccounts((l) => l.map((a, n) => (n === i ? { ...a, ...x } : a)))
  const go = async (): Promise<void> => {
    const r = await act('net-signin', () => window.laramac.invoke('net:signin', scan.id, chosen, accounts, owned))
    if (!r) return
    setResults(r)
    setAccounts([{ user: '', password: '' }])
  }
  return (
    <details className="ss-find look-in">
      <summary>
        <KeyRound size={15} />
        <strong>Sign in and look inside ({machines.length} with SSH)</strong>
      </summary>
      <div>
        <p className="hint">Like a signed-in scan in Nessus: programs, settings, accounts and keys of each machine. Linux, and Windows with SSH switched on. Remote Desktop cannot be used to read a machine.</p>
        <div className="look-hosts">
          {machines.map((m) => (
            <label key={m.ip}>
              <input type="checkbox" checked={picked.includes(m.ip)} onChange={(e) => setPicked((l) => (e.target.checked ? [...l, m.ip] : l.filter((x) => x !== m.ip)))} />
              {m.name ? `${m.name} (${m.ip})` : m.ip}
            </label>
          ))}
        </div>
        {accounts.map((a, i) => (
          <div key={i} className="look-acc">
            <input className="input" placeholder="User name" aria-label="User name" autoComplete="off" value={a.user} onChange={(e) => edit(i, { user: e.target.value })} />
            <input className="input" type="password" placeholder="Password" aria-label="Password" autoComplete="new-password" value={a.password} onChange={(e) => edit(i, { password: e.target.value })} />
            {accounts.length > 1 && (
              <button className="icon-btn" aria-label="Remove this account" onClick={() => setAccounts((l) => l.filter((_, n) => n !== i))}>
                <X />
              </button>
            )}
          </div>
        ))}
        {accounts.length < 4 && (
          <button className="btn btn-sm btn-quiet" onClick={() => setAccounts((l) => [...l, { user: '', password: '' }])}>
            <Plus size={13} /> Another account
          </button>
        )}
        <label className="check-row">
          <input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} />
          <span>These machines are mine, or I have permission to test them.</span>
        </label>
        <p className="hint">Each account is tried once on each machine, never more, so nothing gets locked out. An account that works is saved in your Keychain with that server.</p>
        <button className="btn btn-primary" disabled={!ready || busy.has('net-signin')} onClick={() => void go()}>
          {busy.has('net-signin') ? <Loader2 size={14} className="spin" /> : <KeyRound size={14} />} {busy.has('net-signin') ? 'Signing in…' : 'Sign in and check'}
        </button>
        {results.map((r) => (
          <p key={r.ip} data-st={r.status}>
            <strong>{r.ip}:</strong> {r.note} {r.status === 'in' || r.status === 'saved-before' ? 'Its check is running: open it under Servers, Security.' : ''}
          </p>
        ))}
      </div>
    </details>
  )
}
