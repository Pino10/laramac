/**
 * The Health page: one board that answers "is everything fine on this Mac?" in a few rows, each
 * with the one thing to press when it is not. It only reads what Laramac already knows, so it is
 * quick and changes nothing by itself.
 */
import type { BoardRow } from '../shared/types'

export interface BoardInput {
  diskFreeBytes: number | null
  diskTotalBytes: number | null
  services: { id: string; name: string; status: string }[]
  updateCount: number
  phpPatchUpdates: string[]
  problemsLastWeek: number
  lastBackupAt: number | null
  scheduleOn: boolean
  sites: number
  /** What the Overview says needs attention, so the two pages always agree. */
  issues?: { level: string; title: string; detail: string; site?: string }[]
  composerReady: boolean
  nodeVersions: number
  now?: number
}

const GB = 1024 ** 3
const DAY = 86_400_000

export const gb = (bytes: number): string => `${(bytes / GB).toFixed(bytes >= 10 * GB ? 0 : 1)} GB`

export function ago(at: number, now = Date.now()): string {
  const days = Math.floor((now - at) / DAY)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

export function buildBoard(i: BoardInput): BoardRow[] {
  const now = i.now ?? Date.now()
  const rows: BoardRow[] = []

  if (i.diskFreeBytes !== null) {
    const free = i.diskFreeBytes
    const pct = i.diskTotalBytes ? Math.round((free / i.diskTotalBytes) * 100) : null
    const status = free < 3 * GB ? 'bad' : free < 10 * GB ? 'warn' : 'ok'
    rows.push({
      id: 'disk',
      area: 'Disk space',
      status,
      title: status === 'ok' ? `${gb(free)} free` : `Only ${gb(free)} free`,
      detail: status === 'ok' ? `${pct !== null ? `${pct}% of this Mac is free. ` : ''}Plenty of room for sites, databases and downloads.` : 'Databases and downloads need room. Clean old downloads and unused versions on Packages.',
      action: status === 'ok' ? undefined : { kind: 'page', page: 'packages', label: 'Free up space' }
    })
  }

  const stopped = i.services.filter((s) => s.status === 'stopped' || s.status === 'error')
  const running = i.services.filter((s) => s.status === 'running')
  const broken = i.services.filter((s) => s.status === 'error')
  rows.push({
    id: 'services',
    area: 'Services',
    status: broken.length ? 'bad' : 'ok',
    title: broken.length ? `${broken.map((s) => s.name).join(', ')} ${broken.length === 1 ? 'has' : 'have'} a problem` : running.length ? `${running.length} running` : 'Nothing is running',
    detail: broken.length ? 'Open Services to see why and restart it.' : stopped.length ? `${stopped.map((s) => s.name).join(', ')} ${stopped.length === 1 ? 'is' : 'are'} off. That is fine if you do not need ${stopped.length === 1 ? 'it' : 'them'}.` : 'Everything you turned on is running.',
    action: broken.length ? { kind: 'page', page: 'services', label: 'Open Services' } : undefined
  })

  const wrong = (i.issues ?? []).filter((x) => x.level !== 'info')
  rows.push({
    id: 'sites',
    area: 'Sites',
    status: wrong.some((x) => x.level === 'error') ? 'bad' : wrong.length ? 'warn' : 'ok',
    title: wrong.length ? (wrong.length === 1 ? wrong[0].title : `${wrong.length} things need attention`) : i.sites ? 'Every site answers' : 'No sites yet',
    detail: wrong.length === 1 ? wrong[0].detail : wrong.length ? `${wrong.slice(0, 4).map((x) => x.title).join('. ')}.` : 'Each site was asked for its first page.',
    action: wrong.length ? { kind: 'page', page: 'dashboard', label: 'See and fix' } : undefined
  })

  rows.push({
    id: 'updates',
    area: 'Updates',
    status: i.updateCount ? 'warn' : 'ok',
    title: i.updateCount ? `${i.updateCount} ${i.updateCount === 1 ? 'update is' : 'updates are'} waiting` : 'Everything is current',
    detail: i.phpPatchUpdates.length ? `PHP ${i.phpPatchUpdates.join(', ')} ${i.phpPatchUpdates.length === 1 ? 'has' : 'have'} a newer patch release.` : i.updateCount ? 'Nothing installs without you. A safety copy is saved first when a database is involved.' : 'PHP, Node.js, databases, tools and your sites are on their newest versions.',
    action: i.updateCount ? { kind: 'page', page: 'updates', label: 'See updates' } : undefined
  })

  rows.push({
    id: 'tools',
    area: 'Tools',
    status: i.composerReady ? 'ok' : 'warn',
    title: i.composerReady ? 'Composer is ready' : 'Composer is not installed',
    detail: `${i.nodeVersions ? `${i.nodeVersions} Node.js ${i.nodeVersions === 1 ? 'version' : 'versions'} installed.` : 'No Node.js installed yet.'} ${i.composerReady ? '' : 'Install Composer on Tools to add PHP packages.'}`.trim(),
    action: i.composerReady ? undefined : { kind: 'page', page: 'tools', label: 'Open Tools' }
  })

  rows.push({
    id: 'problems',
    area: 'Problems',
    status: i.problemsLastWeek ? 'warn' : 'ok',
    title: i.problemsLastWeek ? `${i.problemsLastWeek} ${i.problemsLastWeek === 1 ? 'thing' : 'things'} failed this week` : 'Nothing failed this week',
    detail: i.problemsLastWeek ? 'They are kept in the Problems list on Updates, with the reason and a Retry button.' : 'Failed updates and installs would be listed here.',
    action: i.problemsLastWeek ? { kind: 'page', page: 'updates', label: 'See problems' } : undefined
  })

  const stale = i.lastBackupAt === null || now - i.lastBackupAt > 7 * DAY
  rows.push({
    id: 'backups',
    area: 'Backups',
    status: i.sites === 0 ? 'ok' : i.lastBackupAt === null ? 'warn' : stale ? 'warn' : 'ok',
    title: i.sites === 0 ? 'No sites to back up yet' : i.lastBackupAt === null ? 'No backup yet' : `Last backup ${ago(i.lastBackupAt, now)}`,
    detail: i.sites === 0 ? 'Once you add a site, backups of its files and database will show here.' : i.scheduleOn ? 'Nightly backups are on.' : 'Nightly backups are off. Turn them on below, or back up now.',
    action: i.sites === 0 ? undefined : { kind: 'backup-now', label: 'Back up now' }
  })
  return rows
}

/** The worst row decides the headline. */
export function headline(rows: BoardRow[]): { status: BoardRow['status']; text: string } {
  const bad = rows.filter((r) => r.status === 'bad').length
  const warn = rows.filter((r) => r.status === 'warn').length
  if (bad) return { status: 'bad', text: `${bad} ${bad === 1 ? 'thing needs' : 'things need'} fixing now` }
  if (warn) return { status: 'warn', text: `${warn} ${warn === 1 ? 'thing is' : 'things are'} worth a look` }
  return { status: 'ok', text: 'Everything looks healthy' }
}
