import { ArrowDownToLine, Boxes, HeartPulse, Package } from 'lucide-react'
import { useApp, type Page } from '../store'

export const CARE: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'updates', label: 'Updates', icon: <ArrowDownToLine size={14} /> },
  { id: 'health', label: 'Health and backups', icon: <HeartPulse size={14} /> },
  { id: 'projects', label: 'Project packages', icon: <Boxes size={14} /> },
  { id: 'packages', label: 'Installed', icon: <Package size={14} /> }
]

/** The four pages that keep everything in shape are one place, with these on top. */
export default function CareNav(): React.JSX.Element {
  const { page, setPage, update, updates } = useApp()
  const n = (updates?.items.length ?? 0) + (update ? 1 : 0)
  return (
    <div className="seg-tabs care-nav" role="tablist" aria-label="Upkeep">
      {CARE.map((c) => (
        <button key={c.id} role="tab" aria-selected={page === c.id} onClick={() => setPage(c.id)}>
          {c.icon} {c.label}
          {c.id === 'updates' && n > 0 && <span className="nav-count">{n}</span>}
        </button>
      ))}
    </div>
  )
}
