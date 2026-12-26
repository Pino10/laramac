import History from '../History'
import { explain } from '@shared/explain'
import FixButton from './FixButton'
import ReportButtons from '../ReportButtons'
import DoFirst from '../DoFirst'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Loader2, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import type { AiChoice, ReconSeverity, ServerFinding, ServerScan, ServerScanInfo, SshServer } from '@shared/types'
import { useApp } from '../../store'
import { Switch } from '../../ui'
import AiPicker from '../AiPicker'
import { useAsk } from '../Ask'

const api = (): Window['laramac'] => window.laramac
const SEV: { id: ReconSeverity; label: string }[] = [
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' }
]
const STATE = { new: 'New', still: 'Still there', back: 'Came back', 'not looked at': 'Not looked at this time' } as const
const when = (iso: string): string => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

function Counts({ s }: { s: ServerScanInfo }): React.JSX.Element {
  return (
    <span className="sev-counts">
      {SEV.filter((x) => s.counts[x.id] > 0).map((x) => (
        <span key={x.id} className="sev" data-sev={x.id}>
          {s.counts[x.id]} {x.label}
        </span>
      ))}
      {s.status === 'done' && SEV.every((x) => !s.counts[x.id]) && (
        <span className="sev" data-sev="ok">
          Nothing open
        </span>
      )}
    </span>
  )
}

/** Finds what is unsafe on a server, writes it up with the fix, and checks again later what was really fixed. */
export default function SecurityScan({ server, passphrase, onUnknownHost }: { server: SshServer; passphrase: string | null; onUnknownHost: (fingerprint: string, retry: () => void) => void }): React.JSX.Element {
  const { act, busy, settings, refreshAll } = useApp()
  const [ask, dialog] = useAsk()
  const [list, setList] = useState<ServerScanInfo[]>([])
  const [open, setOpen] = useState<ServerScan | null>(null)
  const [ai, setAi] = useState<AiChoice | null>(null)
  const show = useCallback((id: string) => void api().invoke('server:scan-get', server.id, id).then(setOpen).catch(() => setOpen(null)), [server.id])
  useEffect(() => {
    setOpen(null)
    void api().invoke('server:scans', server.id).then((l) => {
      setList(l)
      if (l[0]?.status === 'done') show(l[0].id)
    })
    return api().on('server:scan-changed', (i) => {
      if (i.server !== server.id) return
      setList((l) => [i, ...l.filter((x) => x.id !== i.id)].sort((a, b) => b.id.localeCompare(a.id)))
      if (i.status === 'done') show(i.id)
    })
  }, [server.id, show])
  const now = list.find((x) => x.status === 'running')
  const done = list.filter((x) => x.status === 'done')
  const start = async (): Promise<void> => {
    const r = await act('server-scan', () => api().invoke('server:scan', server.id, passphrase, ai))
    if (!r) return
    if (r.status === 'unknown-host') return onUnknownHost(r.fingerprint, () => void start())
    setOpen(null)
  }
  const remove = async (s: ServerScanInfo): Promise<void> => {
    if (!(await ask({ title: 'Delete this scan? The next one can then not be compared with it.', yesNo: true, confirm: 'Delete', danger: true }))) return
    const l = await act('server-scan-del', () => api().invoke('server:scan-delete', server.id, s.id))
    if (!l) return
    setList(l)
    if (open?.id === s.id) setOpen(null)
  }
  return (
    <div className="ck">
      <div className="glass ss-start">
        <div className="ck-top" style={{ padding: 0 }}>
          <ShieldCheck size={18} />
          <div>
            <strong>{done.length ? `Scan ${server.name} again` : `Find what is unsafe on ${server.name}`}</strong>
            <span className="hint">
              Every installed program and every app package against the published problems, the settings, the accounts, the firewall, and which ports really answer from outside. {done.length ? 'Laramac says what was fixed, what is still there and what is new.' : 'You get a report with the fix for each problem.'} It only reads.
            </span>
          </div>
          <button className="btn btn-primary" disabled={!!now || busy.has('server-scan')} onClick={() => void start()}>
            {now || busy.has('server-scan') ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} {now ? 'Scanning…' : busy.has('server-scan') ? 'Connecting…' : done.length ? 'Scan again' : 'Start the scan'}
          </button>
        </div>
        {!now && <AiPicker prefer value={ai} onChange={setAi} label="Who reads the facts" off="Only the fixed checks, no AI" note="The AI gets the facts with passwords and keys taken out, and never a way into the server. A second look then tries to prove its findings wrong." />}
        {!now && done.length > 0 && (
          <div className="ss-watch">
            <span>
              <strong>Look again every week</strong>
              <small>Quietly, without an AI. You hear about it only when something serious is new. It needs a key without a passphrase, or a saved password.</small>
            </span>
            <Switch on={!!settings?.watchServers?.includes(server.id)} label="Look again every week" onChange={async () => { await act('server-watch', () => api().invoke('server:watch', server.id, !settings?.watchServers?.includes(server.id))); await refreshAll() }} />
          </div>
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
      {open && !now && <Result s={open} passphrase={passphrase} onAgain={() => void start()} />}
      <History
        title="Scans"
        acts={34}
        runs={list
          .filter((x) => x.status !== 'running')
          .map((x) => ({
            id: x.id,
            group: server.name,
            at: x.createdAt,
            note: x.status === 'failed' ? `Did not finish. ${x.error ?? ''}` : `${x.ai ? `Read by ${x.ai}` : 'No AI'}${x.fixed !== undefined ? `, ${x.fixed} fixed since the one before` : ''}`,
            counts: x.status === 'done' ? x.counts : undefined,
            onOpen: x.status === 'done' ? () => show(x.id) : undefined,
            actions: (
              <button className="icon-btn" aria-label={`Delete the scan of ${when(x.createdAt)}`} onClick={() => void remove(x)}>
                <Trash2 />
              </button>
            )
          }))}
      />
      {dialog}
    </div>
  )
}

function Result({ s, passphrase, onAgain }: { s: ServerScan; passphrase: string | null; onAgain: () => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const packs = s.findings.filter((f) => f.source === 'system packages')
  const rest = s.findings.filter((f) => f.source !== 'system packages')
  const save = (kind: 'pdf' | 'docx'): void => void act('server-report', () => api().invoke('server:scan-export', s.server, s.id, kind))
  return (
    <div className="ss-result">
      <div className="ss-head">
        <div>
          <h3>{s.findings.length ? [rest.length && `${rest.length} to look at`, packs.length && `${packs.length} ${packs.length === 1 ? 'program' : 'programs'} to update`].filter(Boolean).join(', ') : 'Nothing open'}{s.fixed !== undefined ? `, ${s.fixed} fixed` : ''}</h3>
          <span className="hint">
            {s.os}. {when(s.createdAt)}.
          </span>
        </div>
        <Counts s={s} />
        <ReportButtons busy={busy.has('server-report')} onSave={save} />
      </div>
      {s.overall && <p className="ss-overall">{s.overall}</p>}
      <DoFirst items={rest.map((f) => ({ severity: f.severity, title: f.title, fix: f.what }))} />
      {s.fixedNow.length > 0 && (
        <details className="om-log" open>
          <summary>Fixed since last time ({s.fixedNow.length})</summary>
          <div className="ck-fine">
            {s.fixedNow.map((f) => (
              <div key={f.id}>
                <Check size={13} /> {f.title}
              </div>
            ))}
          </div>
        </details>
      )}
      {rest.map((f) => (
        <Finding key={f.id} f={f} scan={s} passphrase={passphrase} onAgain={onAgain} />
      ))}
      {packs.length > 0 && (
        <>
          <h3>Programs to update ({packs.length})</h3>
          {packs[0].command && (
            <span className="ck-fix">
              <CopyCode text={packs[0].command} />
              <span className="hint">One update cures all of these. Take a snapshot or a backup first, and plan a restart when the kernel is among them.</span>
            </span>
          )}
          {s.packages
            .filter((p) => !p.app)
            .map((p) => (
              <details key={p.name} className="ss-find">
                <summary>
                  <span className="sev" data-sev={p.worst}>
                    {p.worst}
                  </span>
                  <strong>{p.name}</strong>
                  <span className="tag">
                    {p.version} to {p.fixedIn}
                  </span>
                  {p.exploited && <span className="tag">Used in real attacks</span>}
                </summary>
                <div>
                  <p>{p.summary || 'The published notes are linked below.'}</p>
                  <p>
                    <b>Why it matters:</b> A published problem has instructions that anyone can read. Scanners look for unpatched servers within days of the announcement.
                  </p>
                  <p className="hint">Where it comes from: {p.name} {p.version} is installed. The fixed version is {p.fixedIn}.</p>
                  <Cves list={p.ids.map((id) => ({ id, url: id.startsWith('CVE') ? `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(id)}` : `https://osv.dev/vulnerability/${encodeURIComponent(id)}` }))} />
                  <FixButton server={s.server} scan={s.id} pick={{ program: p.name }} passphrase={passphrase} onAgain={onAgain} careful="Take a snapshot or a backup first. A kernel update needs a restart." />
                </div>
              </details>
            ))}
        </>
      )}
      {s.waiting > 0 && <p className="hint">{s.waiting} more {s.waiting === 1 ? 'program has' : 'programs have'} a published problem without a fix yet. There is nothing to install for those.</p>}
      {s.ruledOut.length > 0 && (
        <details className="om-log">
          <summary>Checked and ruled out ({s.ruledOut.length})</summary>
          {s.ruledOut.map((r) => (
            <p key={r.title}>
              <strong>{r.title}.</strong> {r.reason}
            </p>
          ))}
        </details>
      )}
      {s.good.length > 0 && (
        <details className="om-log">
          <summary>Already right ({s.good.length})</summary>
          <div className="ck-fine">
            {s.good.map((g) => (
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
            <strong>{x.label}.</strong> {x.status === 'done' ? x.detail : `Did not finish: ${x.detail ?? ''}`}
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

function CopyCode({ text }: { text: string }): React.JSX.Element {
  const { notify } = useApp()
  return (
    <>
      <code style={{ whiteSpace: 'pre-wrap' }}>{text}</code>
      <button className="icon-btn" aria-label="Copy the command" onClick={() => void navigator.clipboard.writeText(text).then(() => notify({ kind: 'info', text: 'Copied. Read it, then paste it in the Terminal tab.' }))}>
        <Copy />
      </button>
    </>
  )
}

function Cves({ list }: { list: { id: string; url: string }[] }): React.JSX.Element | null {
  if (!list.length) return null
  return (
    <p className="cves">
      {list.slice(0, 12).map((c) => (
        <button key={c.id} type="button" onClick={() => void api().invoke('tools:open-external', c.url)}>
          {c.id}
        </button>
      ))}
      {list.length > 12 && <span className="hint">and {list.length - 12} more, in the report</span>}
    </p>
  )
}

function Finding({ f, scan, passphrase, onAgain }: { f: ServerFinding; scan: ServerScan; passphrase: string | null; onAgain: () => void }): React.JSX.Element {
  const x = explain(f, scan.packages)
  return (
    <details className="ss-find">
      <summary>
        <span className="sev" data-sev={f.severity}>
          {f.severity}
        </span>
        <strong>{f.title}</strong>
        {f.status === 'possible' && <span className="tag">Possible</span>}
        {scan.previous && f.state && <span className="tag">{STATE[f.state]}</span>}
      </summary>
      <div>
        <p>{f.what}</p>
        <p>
          <b>Why it matters:</b> {x.why}
        </p>
        <p className="hint">Where it comes from: {x.from}</p>
        <p className="hint">Seen on the server: {f.seen}</p>
        <Cves list={x.cves} />
        {f.careful && (
          <p>
            <b>Careful:</b> {f.careful}
          </p>
        )}
        {f.command && (
          <span className="ck-fix">
            <CopyCode text={f.command} />
          </span>
        )}
        {f.check && <p>{f.command ? `Check it: ${f.check}` : f.check}</p>}
        {f.undo && <p>Undo it: {f.undo}</p>}
        {f.command && <FixButton server={scan.server} scan={scan.id} pick={{ finding: f.id }} passphrase={passphrase} onAgain={onAgain} careful={f.careful} />}
      </div>
    </details>
  )
}
