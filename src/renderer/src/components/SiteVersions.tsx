import { useState } from 'react'
import { ArrowDownToLine, CheckCircle2 } from 'lucide-react'
import type { SiteInfo, UpdateItem } from '@shared/types'
import { useApp } from '../store'

/**
 * What this one site runs on (its PHP, its Node.js and its packages) and what is newer, with one
 * button for all of it. It uses the same update list as the Updates page, so nothing new is checked.
 */
export default function SiteVersions({ site, nodeMajor }: { site: SiteInfo; nodeMajor: string | null }): React.JSX.Element | null {
  const { updates, act, busy, setUpdates, notify } = useApp()
  const [consent, setConsent] = useState(false)
  const items = updates?.items ?? []
  const mine: UpdateItem[] = items.filter(
    (i) => (i.group === 'php' && site.php && i.id === `php:${site.php}` && !!i.current) || (i.group === 'node' && nodeMajor && (i.id === `node:${nodeMajor}` || (i.id === 'node:main' && i.name.includes(` ${nodeMajor}`)))) || i.id === `site:${site.name}`
  )
  if (!site.php && !nodeMajor && !mine.length) return null
  const needsConsent = mine.some((i) => i.runsProjectCode)
  const go = async (): Promise<void> => {
    const r = await act(`site-versions-${site.name}`, () => window.laramac.invoke('updates:apply', mine.map((i) => i.id), consent))
    if (!r) return
    setUpdates(r.report)
    setConsent(false)
    notify(r.failed.length ? { kind: 'error', text: r.failed.map((f) => f.error).join(' ') } : { kind: 'info', text: `${site.name} is up to date.` })
  }
  return (
    <div className="panel pad">
      <div className="row-title">What this site runs on</div>
      <div className="row-sub" style={{ whiteSpace: 'normal', marginBottom: 8 }}>
        {site.php ? `PHP ${site.php}` : 'No PHP'}
        {nodeMajor ? ` · Node.js ${nodeMajor}` : ''}
      </div>
      {mine.length === 0 ? (
        <div className="upd-clear" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <CheckCircle2 size={16} /> Everything this site uses is current.
        </div>
      ) : (
        <>
          {mine.map((i) => (
            <div key={i.id} className="row" style={{ padding: '6px 0' }}>
              <div className="row-main">
                <div className="row-title">{i.group === 'site' ? 'Packages' : i.name}</div>
                <div className="row-sub" style={{ whiteSpace: 'normal' }}>{i.detail}</div>
              </div>
              <div className="upd-ver mono">
                {i.current && <span>{i.current} →</span>} <strong>{i.latest}</strong>
              </div>
            </div>
          ))}
          {needsConsent && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '8px 0' }}>
              <input type="checkbox" checked={consent} onChange={() => setConsent(!consent)} />
              <span className="hint">Updating packages runs this project’s own install scripts. A snapshot is saved first.</span>
            </label>
          )}
          <button className="btn btn-primary" disabled={busy.has(`site-versions-${site.name}`) || (needsConsent && !consent)} onClick={() => void go()}>
            <ArrowDownToLine size={14} /> {busy.has(`site-versions-${site.name}`) ? 'Updating…' : `Update ${mine.length === 1 ? 'it' : `all ${mine.length}`}`}
          </button>
        </>
      )}
    </div>
  )
}
