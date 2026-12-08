import { ArrowDownToLine } from 'lucide-react'
import { useApp } from '../store'

/** Overview: a PHP you use has a newer patch release. One button installs it; the Updates page has the rest. */
export default function PhpUpdateBanner(): React.JSX.Element | null {
  const { updates, act, busy, setPage } = useApp()
  const php = (updates?.items ?? []).filter((i) => i.group === 'php')
  if (!php.length) return null
  const ids = php.map((i) => i.id)
  const label = php.map((i) => `PHP ${i.latest}${i.current ? ` (you have ${i.current})` : ''}`).join(', ')
  return (
    <div className="banner" role="status">
      <span className="banner-icon">
        <ArrowDownToLine size={17} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>{php.length === 1 ? 'A PHP update is ready' : `${php.length} PHP updates are ready`}</div>
        <div className="row-sub" style={{ whiteSpace: 'normal' }}>
          {label}. Your sites keep their PHP version; only the fixes are added.
        </div>
      </div>
      <button className="btn btn-quiet" onClick={() => setPage('updates')}>
        Details
      </button>
      <button className="btn btn-primary" disabled={busy.has('php-update')} onClick={() => act('php-update', () => window.laramac.invoke('updates:apply', ids, false))}>
        {busy.has('php-update') ? 'Updating' : 'Update PHP'}
      </button>
    </div>
  )
}
