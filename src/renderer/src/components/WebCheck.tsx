import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Download, ExternalLink, Globe2, Laptop, Radar, Square, Trash2, UserRound } from 'lucide-react'
import type { AiChoice, ReconSeverity, WebCheckDetail, WebCheckInfo, WebSignIns } from '@shared/types'
import { useApp } from '../store'
import { SevCounts, StepIcon } from '../pages/Recon'
import AiPicker from './AiPicker'
import { OwaspList } from './OwaspList'
import ProofBlock, { ConfidenceTag } from './ProofBlock'

const SEV: ReconSeverity[] = ['critical', 'high', 'medium', 'low', 'info']
const clock = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/** Web scan: a running site, as a stranger and as the people who signed in. */
export default function WebCheck(): React.JSX.Element {
  const { sites, act, busy, services, settings } = useApp()
  const api = window.laramac
  // Arriving from a machine of the network scan.
  const [from] = useState(() => sessionStorage.getItem('laramac.webTarget'))
  useEffect(() => sessionStorage.removeItem('laramac.webTarget'), [])
  const [mode, setMode] = useState<'site' | 'url'>(from ? 'url' : 'site')
  const [site, setSite] = useState(sites[0]?.name ?? '')
  const [url, setUrl] = useState(from ?? '')
  const [depth, setDepth] = useState<'quick' | 'full'>('full')
  const [marker, setMarker] = useState('')
  const [known, setKnown] = useState(true)
  const [ai, setAi] = useState<AiChoice | null>(null)
  const [useAi, setUseAi] = useState(true)
  const [ok, setOk] = useState(false)
  const [people, setPeople] = useState<WebSignIns>({ a: null, b: null })
  const [list, setList] = useState<WebCheckInfo[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const web = services.some((s) => (s.id === 'apache' || s.id === 'nginx') && s.status === 'running')
  useEffect(() => {
    if (!site && sites[0]) setSite(sites[0].name)
  }, [sites, site])
  useEffect(() => {
    void api.invoke('web:list').then(setList)
    return api.on('web:changed', (i) => setList((l) => [i, ...l.filter((x) => x.id !== i.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
  }, [api])
  const target = mode === 'site' ? { kind: 'site' as const, site } : { kind: 'url' as const, url: url.trim() }
  const valid = mode === 'site' ? !!site && web : /^https?:\/\/[^\s/]+\S*$/.test(target.kind === 'url' ? target.url : '')
  const host = mode === 'url' && valid ? url.trim().replace(/^https?:\/\//, '').replace(/[/:?].*$/, '') : ''
  const needsOk = !!host && !/^(localhost|127\.0\.0\.1)$/.test(host) && !host.endsWith(`.${settings?.tld ?? 'test'}`)
  const key = mode === 'site' ? `s:${site}` : `u:${url.trim()}`
  useEffect(() => {
    setOk(false)
    if (!valid) return setPeople({ a: null, b: null })
    void api.invoke('web:people', target).then(setPeople).catch(() => setPeople({ a: null, b: null }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key, valid])

  if (open) return <Result id={open} info={list.find((x) => x.id === open)} onBack={() => setOpen(null)} onList={setList} />
  const signIn = async (who: 'a' | 'b'): Promise<void> => {
    const r = await act('web-signin', () => api.invoke('web:signin', target, who, ok))
    if (r) setPeople(r)
  }
  const why = mode === 'site' ? (!site ? 'Choose a site.' : !web ? 'Start Apache or Nginx first, so the site answers.' : null) : !valid ? 'Type the full address, starting with https://.' : needsOk && !ok ? 'Tick the box first.' : null

  return (
    <>
      <div className="sec-form glass">
        <div className="field">
          <label>What to test</label>
          <div className="seg" role="radiogroup" aria-label="Target">
            <button role="radio" aria-checked={mode === 'site'} onClick={() => setMode('site')}>
              <Laptop size={13} /> A site in www
            </button>
            <button role="radio" aria-checked={mode === 'url'} onClick={() => setMode('url')}>
              <Globe2 size={13} /> A staging or live site
            </button>
          </div>
          {mode === 'site' ? (
            <select className="input" value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site">
              {sites.length === 0 && <option value="">No sites yet</option>}
              {sites.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.domain}
                </option>
              ))}
            </select>
          ) : (
            <input className="input mono" placeholder="https://staging.yoursite.com" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Address" />
          )}
        </div>
        {needsOk && (
          <label className="check-row">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            <span>
              <strong>I own {host}, or have written permission to test it.</strong> Testing other people’s sites can be against the law.
            </span>
          </label>
        )}

        <div className="field">
          <label>Who looks at it</label>
          <div className="wc-people">
            <div className="wc-person" data-on="true">
              <UserRound size={16} />
              <strong>A stranger</strong>
              <small>Always. Nobody signed in.</small>
            </div>
            {(['a', 'b'] as const).map((w) => (
              <div key={w} className="wc-person" data-on={!!people[w]}>
                {people[w] ? <Check size={16} /> : <UserRound size={16} />}
                <strong>Person {w.toUpperCase()}</strong>
                <small>{people[w] ? `Signed in. ${people[w]!.seen} ${people[w]!.seen === 1 ? 'page' : 'pages'} noted.` : w === 'a' ? 'The one with more rights, or any customer.' : 'A different account with fewer rights, or another customer.'}</small>
                <button className="btn btn-sm" disabled={!!why || busy.has('web-signin') || (w === 'b' && !people.a)} onClick={() => void signIn(w)}>
                  {people[w] ? 'Sign in again' : `Sign in as ${w.toUpperCase()}`}
                </button>
              </div>
            ))}
          </div>
          <div className="hint">
            Optional, and where the best findings are. A window opens: sign in yourself, open a few pages, then close it. Laramac never sees the password. It keeps the sign-in in memory until you quit, and only sends it to this site.
            {(people.a || people.b) && (
              <>
                {' '}
                <button className="link" onClick={() => void api.invoke('web:forget').then(() => setPeople({ a: null, b: null }))}>
                  Forget them now
                </button>
              </>
            )}
          </div>
        </div>
        {people.a && (
          <div className="field">
            <label htmlFor="wc-marker">Something only person A should see (optional)</label>
            <input id="wc-marker" className="input" placeholder="A’s e-mail address, name or customer number" value={marker} onChange={(e) => setMarker(e.target.value)} />
            <div className="hint">If this text turns up for anybody else, that is proof. Left empty, Laramac looks for A’s e-mail address by itself.</div>
          </div>
        )}
        <div className="field">
          <label>How far</label>
          <div className="seg" role="radiogroup" aria-label="How far">
            <button role="radio" aria-checked={depth === 'quick'} onClick={() => setDepth('quick')}>
              Quick look
            </button>
            <button role="radio" aria-checked={depth === 'full'} onClick={() => setDepth('full')}>
              Thorough
            </button>
          </div>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> Let an AI suggest more pages to try, the way a curious tester would. It sees addresses and form fields, never what is on the pages or who signed in.
        </label>
        {useAi && <AiPicker value={ai} onChange={setAi} />}
        <label className="check-row">
          <input type="checkbox" checked={known} onChange={(e) => setKnown(e.target.checked)} /> Also compare with thousands of published problems (Nuclei). Adds several minutes.
        </label>
        <div className="step-go">
          <span className="hint">{why ?? 'It only opens pages. It never sends a form, presses a button or opens a link that deletes, pays or signs out.'}</span>
          <button
            className="btn btn-primary"
            disabled={!!why || busy.has('web-start') || list.some((x) => x.status === 'running')}
            onClick={async () => {
              const r = await act('web-start', () => api.invoke('web:start', { target, depth, marker: marker.trim() || undefined, known, ai: useAi ? ai : null, authorized: ok }))
              if (r) {
                setList((l) => [r, ...l.filter((x) => x.id !== r.id)])
                setOpen(r.id)
              }
            }}
          >
            <Radar size={14} /> Start the scan
          </button>
        </div>
      </div>
      {list.length > 0 && (
        <>
          <h2 className="section-title">Past scans</h2>
          <div className="panel">
            {list.map((r) => (
              <button key={r.id} className="ms-row link-row" style={{ width: '100%' }} onClick={() => setOpen(r.id)}>
                <Radar size={16} style={{ color: 'var(--ink-3)' }} />
                <div className="row-main">
                  <div className="row-title">{r.target.replace(/^https?:\/\//, '').replace(/\/$/, '')}</div>
                  <div className="row-sub">
                    {new Date(r.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {['stranger', ...r.people.map((p) => `person ${p.toUpperCase()}`)].join(', ')}
                    {r.status === 'failed' ? ' · did not finish' : r.status === 'cancelled' ? ' · stopped' : ''}
                  </div>
                </div>
                {r.status === 'running' ? <span className="tag">Running</span> : <SevCounts c={r.counts} />}
                <ChevronRight size={15} style={{ color: 'var(--ink-3)' }} />
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function Result({ id, info, onBack, onList }: { id: string; info?: WebCheckInfo; onBack: () => void; onList: (l: WebCheckInfo[]) => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [d, setD] = useState<WebCheckDetail | null>(null)
  const [tab, setTab] = useState<'findings' | 'pages' | 'steps'>('findings')
  const [lines, setLines] = useState<string[]>([])
  const box = useRef<HTMLPreElement>(null)
  const stamp = `${info?.status}|${info?.steps.map((s) => s.status).join(',')}`
  useEffect(() => void api.invoke('web:get', id).then(setD), [api, id, stamp])
  useEffect(() => api.on('web:line', (l) => l.id === id && setLines((x) => [...x.slice(-299), l.text])), [api, id])
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines])
  const findings = useMemo(() => (d?.findings ?? []).slice().sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || Number(b.confidence === 'confirmed') - Number(a.confidence === 'confirmed')), [d])
  if (!d) return <div className="empty dim">Opening…</div>
  const s = { ...d, ...(info ?? {}) }
  const running = s.status === 'running'
  const origin = new URL(s.target).origin
  return (
    <>
      <button className="link" onClick={onBack} style={{ marginBottom: 10 }}>
        <ArrowLeft size={14} /> All web scans
      </button>
      <div className="report-head" style={{ marginBottom: 14 }}>
        <div>
          <strong>{origin.replace(/^https?:\/\//, '')}</strong>
          <span className="hint">
            {new Date(s.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}, as {['a stranger', ...s.people.map((p) => `person ${p.toUpperCase()}`)].join(', ')}
          </span>
        </div>
        <span style={{ display: 'flex', gap: 8 }}>
          {running ? (
            <button className="btn btn-sm" onClick={() => void act('web-stop', () => api.invoke('web:cancel', id))}>
              <Square size={12} /> Stop
            </button>
          ) : (
            <>
              <button className="btn btn-sm btn-primary" disabled={busy.has('web-export')} onClick={() => void act('web-export', () => api.invoke('web:export', id, 'pdf'))}>
                <Download size={12} /> Report (PDF)
              </button>
              <button className="btn btn-sm" disabled={busy.has('web-export')} onClick={() => void act('web-export', () => api.invoke('web:export', id, 'docx'))}>
                Word
              </button>
              <button
                className="icon-btn danger-text"
                aria-label="Delete this scan"
                onClick={async () => {
                  const r = await act('web-del', () => api.invoke('web:delete', id))
                  if (r) {
                    onList(r)
                    onBack()
                  }
                }}
              >
                <Trash2 />
              </button>
            </>
          )}
        </span>
      </div>
      {s.error && <div className="errbox">{s.error}</div>}
      {running && (
        <div className="liverun glass">
          <div className="live-top">
            <span className="live-dot" />
            <b>{s.steps.find((x) => x.status === 'running')?.label ?? 'Starting'}</b>
          </div>
          <pre ref={box} className="code-block dev-out" style={{ maxHeight: 200, marginTop: 12 }}>
            {lines.join('\n') || 'What it opens appears here.'}
          </pre>
        </div>
      )}
      <div className="seg-tabs" role="tablist" style={{ marginBottom: 12 }}>
        {(
          [
            ['findings', `Findings ${findings.length}`],
            ['pages', `Who can open what ${d.pages.length}`],
            ['steps', 'What was checked']
          ] as const
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'findings' && (
        <>
          <div className="panel">
            {findings.length === 0 && <div className="empty dim">{running ? 'Findings appear as the steps finish.' : s.status === 'done' ? 'Nothing stood out in what could be checked. Look at “What was checked” to see how far it got.' : 'It stopped before it could say anything.'}</div>}
            {findings.map((f) => (
              <details key={f.id} className="rc-finding">
                <summary>
                  <span className="sev" data-sev={f.severity}>
                    {f.severity}
                  </span>
                  <span className="row-title">{f.title}</span>
                  {f.confidence === 'possible' && <span className="tag tag-warn">Possible</span>}
                </summary>
                {f.url && (
                  <button className="link mono" onClick={() => /^https?:\/\//.test(f.url!) && void api.invoke('sites:open-url', f.url!)}>
                    {f.url} {/^https?:\/\//.test(f.url) && <ExternalLink size={11} />}
                  </button>
                )}
                <p>
                  <ConfidenceTag f={f} />
                </p>
                {f.description && <p>{f.description}</p>}
                <ProofBlock f={f} />
                {f.fix && (
                  <p style={{ whiteSpace: 'pre-line' }}>
                    <strong>How to fix it</strong>
                    {'\n'}
                    {f.fix}
                  </p>
                )}
              </details>
            ))}
          </div>
          {!running && d.owasp && <OwaspList list={d.owasp} />}
        </>
      )}
      {tab === 'pages' && (
        <div className="panel wc-table">
          <table>
            <thead>
              <tr>
                <th>Address</th>
                <th>Stranger</th>
                {s.people.map((p) => (
                  <th key={p}>Person {p.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.pages.map((p) => (
                <tr key={p.url}>
                  <td title={p.title}>{p.url.replace(origin, '') || '/'}</td>
                  {[p.out, ...s.people.map((w) => p[w])].map((v, i) => (
                    <td key={i} data-v={v === '200' ? 'open' : v ? 'shut' : ''}>
                      {v === '200' ? 'Opens' : (v ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="hint" style={{ padding: '10px 14px' }}>
            “Opens” means a page was shown. A number is a refusal or a redirect. Empty means nothing led that visitor there.
          </div>
        </div>
      )}
      {tab === 'steps' && (
        <div className="panel">
          {s.steps.map((st) => (
            <div key={st.id} className="rt-row">
              <StepIcon s={st.status} />
              <div className="row-main">
                <div className="row-title" style={{ fontWeight: 500 }}>
                  {st.label}
                </div>
              </div>
              <span className="hint">
                {st.detail ?? ''}
                {st.ms ? ` · ${clock(st.ms)}` : ''}
              </span>
            </div>
          ))}
          {[...d.notes, ...(d.tries ?? [])].map((n) => (
            <div key={n} className="rt-row">
              <span className="hint">{n}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
