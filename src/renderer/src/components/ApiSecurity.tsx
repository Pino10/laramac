import { useEffect, useState } from 'react'
import { FileDown, Loader2, ShieldCheck, Trash2, X } from 'lucide-react'
import type { ApiCollection, ApiEnvironment, ApiScan } from '@shared/types'
import { useApp } from '../store'
import DoFirst from './DoFirst'
import History from './History'
import ReportButtons from './ReportButtons'

/** Tests a whole collection for security problems, from outside or inside the network. No AI. */
export default function ApiSecurity({ collections, environments, envId, onImport, onClose }: { collections: ApiCollection[]; environments: ApiEnvironment[]; envId: string | null; onImport: () => void; onClose: () => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [col, setCol] = useState(collections[0]?.id ?? '')
  const [envB, setEnvB] = useState('')
  const [from, setFrom] = useState<'outside' | 'inside'>('outside')
  const [hosts, setHosts] = useState<string[]>([])
  const [ok, setOk] = useState(false)
  const [list, setList] = useState<ApiScan[]>([])
  const [open, setOpen] = useState<ApiScan | null>(null)
  useEffect(() => void api.invoke('api:scans').then((l) => { setList(l); setOpen(l[0] ?? null) }), [api])
  useEffect(() => {
    if (!collections.some((c) => c.id === col)) setCol(collections[0]?.id ?? '')
  }, [collections, col])
  useEffect(() => {
    setOk(false)
    if (col) void api.invoke('api:scan-hosts', col, envId).then(setHosts).catch(() => setHosts([]))
  }, [api, col, envId])
  const run = async (): Promise<void> => {
    const r = await act('api-scan', () => api.invoke('api:scan', { collection: col, env: envId, envB: envB || null, from, authorized: ok }))
    if (!r) return
    setOpen(r)
    setList((l) => [r, ...l])
  }
  const running = busy.has('api-scan')
  const other = open && list.find((x) => x.collection === open.collection && x.from !== open.from)
  return (
    <section className="apisec glass">
      <header className="apisec-head">
        <ShieldCheck size={18} />
        <div>
          <h2>Security test</h2>
          <p>Sign-in checks, made-up tokens, second account, address-list tricks and exposed files. Only reading requests are sent: nothing that could change data.</p>
        </div>
        <button className="icon-btn" aria-label="Close the security test" onClick={onClose}>
          <X />
        </button>
      </header>
      {!collections.length ? (
        <div className="apisec-go">
          <span className="hint">Bring in a Postman collection, or save a few requests first.</span>
          <button className="btn btn-primary" onClick={onImport}>
            <FileDown size={14} /> Import from Postman
          </button>
        </div>
      ) : (
        <>
          <div className="apisec-grid">
            <label>
              <span>Collection</span>
              <select className="input" value={col} onChange={(e) => setCol(e.target.value)}>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.requests.length})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Second account (optional)</span>
              <select className="input" value={envB} onChange={(e) => setEnvB(e.target.value)}>
                <option value="">None</option>
                {environments.filter((e) => e.id !== envId).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span>I am testing from</span>
              <div className="seg" role="radiogroup" aria-label="Where you are testing from">
                <button role="radio" aria-checked={from === 'outside'} onClick={() => setFrom('outside')}>
                  Outside the network
                </button>
                <button role="radio" aria-checked={from === 'inside'} onClick={() => setFrom('inside')}>
                  Inside or on VPN
                </button>
              </div>
            </div>
          </div>
          <p className="hint">Your active environment is used to sign in. Test once from your phone’s hotspot and once from the office or VPN, and the report puts both side by side. The second account is an environment with another person’s token.</p>
          {hosts.length > 0 && (
            <label className="check-row">
              <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
              <span>
                <strong>I own {hosts.slice(0, 3).join(', ')}, or have written permission to test it.</strong>
              </span>
            </label>
          )}
          <div className="apisec-go">
            <button className="btn" onClick={onImport}>
              <FileDown size={14} /> Import from Postman
            </button>
            <button className="btn btn-primary" disabled={running || !col || (hosts.length > 0 && !ok)} onClick={() => void run()}>
              {running ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />} {running ? 'Testing…' : 'Run the test'}
            </button>
          </div>
        </>
      )}
      {open && (
        <div className="apisec-result">
          <div className="ss-head">
            <div>
              <h3>{open.findings.length ? `${open.findings.length} to look at in ${open.name}` : `Nothing stood out in ${open.name}`}</h3>
              <span className="hint">
                From {open.from}, {open.rows.length} requests. {other ? `Compared with the test from ${other.from} in the report.` : `Run it from ${open.from === 'outside' ? 'inside' : 'outside'} too to compare.`}
              </span>
            </div>
            <ReportButtons busy={busy.has('api-report')} onSave={(kind) => void act('api-report', () => api.invoke('api:scan-export', open.id, kind))} />
          </div>
          <DoFirst items={open.findings} />
          {open.findings.map((f, i) => (
            <details key={i} className="ss-find">
              <summary>
                <span className="sev" data-sev={f.severity}>
                  {f.severity}
                </span>
                <strong>{f.title}</strong>
                <span className="tag">{f.request}</span>
                {f.status === 'possible' && <span className="tag">Possible</span>}
              </summary>
              <div>
                <p className="mono hint">{f.url}</p>
                <p>{f.detail}</p>
                <p>
                  <b>Fix:</b> {f.fix}
                </p>
              </div>
            </details>
          ))}
          <details className="om-log">
            <summary>What answered ({open.rows.length})</summary>
            <div className="dbb-grid">
              <table>
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Signed in</th>
                    <th>Signed out</th>
                  </tr>
                </thead>
                <tbody>
                  {open.rows.map((r, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{r.name}</strong>
                        <div className="hint mono">
                          {r.method} {r.url}
                        </div>
                        {r.note && <div className="hint">{r.note}</div>}
                      </td>
                      <td className="num">{r.status ?? '·'}</td>
                      <td className="num">{r.signedOut ?? '·'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
      <History
        title="Earlier tests"
        acts={34}
        runs={list.map((x) => ({
          id: x.id,
          group: x.name,
          at: x.createdAt,
          note: `From ${x.from} the network`,
          counts: x.counts,
          onOpen: () => setOpen(x),
          actions: (
            <button className="icon-btn" aria-label="Delete this test" onClick={() => void act('api-scan-del', () => api.invoke('api:scan-delete', x.id)).then((l) => { if (l) { setList(l); if (open?.id === x.id) setOpen(l[0] ?? null) } })}>
              <Trash2 />
            </button>
          )
        }))}
      />
    </section>
  )
}
