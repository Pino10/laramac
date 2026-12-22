import { describe, expect, it } from 'vitest'
import { buildBoard, headline } from '../src/main/healthboard'
import { backupDue, cleanSchedule, needsSafetyCopy, NIGHTLY, toPrune } from '../src/main/backupplan'
import { moveToLine, usesNativePasswordSetting, type LineDeps } from '../src/main/mysqlline'
import { generateMyCnf } from '../src/main/configgen'
import type { SnapshotInfo } from '../src/shared/types'

const GB = 1024 ** 3
const base = { diskFreeBytes: 200 * GB, diskTotalBytes: 500 * GB, services: [{ id: 'mysql', name: 'MySQL', status: 'running' }], updateCount: 0, phpPatchUpdates: [], problemsLastWeek: 0, lastBackupAt: Date.now(), scheduleOn: true, sites: 3, composerReady: true, nodeVersions: 2 }

describe('health board', () => {
  it('is healthy when everything is fine', () => {
    const rows = buildBoard(base)
    expect(rows.every((r) => r.status === 'ok')).toBe(true)
    expect(headline(rows)).toEqual({ status: 'ok', text: 'Everything looks healthy' })
  })
  it('warns about low disk space and points to Packages', () => {
    const r = buildBoard({ ...base, diskFreeBytes: 6 * GB }).find((x) => x.id === 'disk')!
    expect(r.status).toBe('warn')
    expect(r.action?.page).toBe('packages')
    expect(buildBoard({ ...base, diskFreeBytes: 1 * GB }).find((x) => x.id === 'disk')!.status).toBe('bad')
  })
  it('counts updates and problems, and names the page to open', () => {
    const rows = buildBoard({ ...base, updateCount: 3, phpPatchUpdates: ['8.5'], problemsLastWeek: 2 })
    expect(rows.find((x) => x.id === 'updates')!.title).toBe('3 updates are waiting')
    expect(rows.find((x) => x.id === 'problems')!.action?.page).toBe('updates')
    expect(headline(rows).text).toBe('2 things are worth a look')
  })
  it('flags a service in error as the worst thing', () => {
    const rows = buildBoard({ ...base, services: [{ id: 'mysql', name: 'MySQL', status: 'error' }] })
    expect(headline(rows)).toEqual({ status: 'bad', text: '1 thing needs fixing now' })
  })
  it('asks for a first backup, and calls an old one stale', () => {
    const none = buildBoard({ ...base, lastBackupAt: null }).find((x) => x.id === 'backups')!
    expect(none.status).toBe('warn')
    expect(none.action?.kind).toBe('backup-now')
    const old = buildBoard({ ...base, lastBackupAt: Date.now() - 10 * 86_400_000 }).find((x) => x.id === 'backups')!
    expect(old.status).toBe('warn')
    expect(old.title).toBe('Last backup 10 days ago')
    expect(buildBoard({ ...base, sites: 0, lastBackupAt: null }).find((x) => x.id === 'backups')!.status).toBe('ok')
  })
})

describe('backup schedule', () => {
  const on = { on: true, hour: 2, keep: 7 }
  it('is due once the hour has passed and no backup ran since', () => {
    const at = (h: number, d = 10): Date => new Date(2026, 11, d, h, 30)
    expect(backupDue(at(1), null, on)).toBe(false)
    expect(backupDue(at(3), null, on)).toBe(true)
    expect(backupDue(at(3), at(2).getTime(), on)).toBe(false)
    expect(backupDue(at(3, 11), at(3, 10).getTime(), on)).toBe(true)
    expect(backupDue(at(3), null, { ...on, on: false })).toBe(false)
  })
  it('catches up after a sleep: a missed 2 am runs when the Mac wakes at 9', () => {
    expect(backupDue(new Date(2026, 11, 11, 9, 0), new Date(2026, 11, 10, 2, 5).getTime(), on)).toBe(true)
  })
  it('cleans odd values', () => {
    expect(cleanSchedule({ on: true, hour: 99, keep: 0 })).toEqual({ on: true, hour: 2, keep: 7 })
    expect(cleanSchedule('x')).toEqual({ on: false, hour: 2, keep: 7 })
    expect(cleanSchedule({ on: true, hour: 23, keep: 30 })).toEqual({ on: true, hour: 23, keep: 30 })
  })
  it('prunes only old nightly backups and never ones you made', () => {
    const mk = (id: string, note: string, at: number): SnapshotInfo => ({ id, site: 's', note, createdAt: at, bytes: 1, database: null, databaseSkipped: null })
    const list = [mk('a', NIGHTLY, 5), mk('b', NIGHTLY, 4), mk('c', 'Mine', 1), mk('d', NIGHTLY, 3), mk('e', NIGHTLY, 2)]
    expect(toPrune(list, 2).map((s) => s.id)).toEqual(['d', 'e'])
    expect(toPrune(list, 0).map((s) => s.id)).toEqual(['b', 'd', 'e'])
  })
  it('saves a safety copy only for database updates', () => {
    expect(needsSafetyCopy(['db:mysql'])).toBe(true)
    expect(needsSafetyCopy(['brew:mariadb', 'tool:composer'])).toBe(true)
    expect(needsSafetyCopy(['tool:composer', 'php:8.5', 'site:blog'])).toBe(false)
  })
})

describe('moving MySQL to the next line', () => {
  const make = (over: Partial<LineDeps> = {}): { deps: LineDeps; log: string[] } => {
    const log: string[] = []
    const deps: LineDeps = {
      listDatabases: async () => ['shop', 'blog'],
      dump: async (db) => void log.push(`dump ${db}`),
      backupFolder: (n) => `/b/${n}`,
      installBuild: async () => void log.push('install'),
      switchTo: async (v) => void log.push(`switch ${v}`),
      load: async (_f, db) => void log.push(`load ${db}`),
      progress: () => undefined,
      ...over
    }
    return { deps, log }
  }
  it('saves, installs, switches and loads in that order', async () => {
    const { deps, log } = make()
    const r = await moveToLine('8.4.13', '9.7.4', deps)
    expect(log).toEqual(['dump shop', 'dump blog', 'install', 'switch 9.7.4', 'load shop', 'load blog'])
    expect(r.loaded).toEqual(['shop', 'blog'])
    expect(r.switched).toBe(true)
    expect(r.backup).toBe('/b/mysql-8.4-before-9.7')
  })
  it('keeps going when one database will not load and reports it', async () => {
    const { deps } = make({ load: async (_f, db) => { if (db === 'shop') throw new Error('bad dump') } })
    const r = await moveToLine('8.4.13', '9.7.4', deps)
    expect(r.loaded).toEqual(['blog'])
    expect(r.failed[0]).toEqual({ name: 'shop', error: 'bad dump' })
  })
  it('switches back by itself when nothing loads', async () => {
    const { deps, log } = make({ load: async () => { throw new Error('nope') } })
    await expect(moveToLine('8.4.13', '9.7.4', deps)).rejects.toThrow(/switched back to 8\.4\.13/)
    expect(log.filter((l) => l.startsWith('switch'))).toEqual(['switch 9.7.4', 'switch 8.4.13'])
  })
  it('switches back when the new line will not start', async () => {
    const calls: string[] = []
    const { deps } = make({ switchTo: async (v) => { calls.push(v); if (v === '9.7.4') throw new Error('would not start') } })
    await expect(moveToLine('8.4.13', '9.7.4', deps)).rejects.toThrow(/Nothing was lost/)
    expect(calls).toEqual(['9.7.4', '8.4.13'])
  })
  it('does not start before the databases are saved: a failed save stops everything', async () => {
    const { deps, log } = make({ dump: async () => { throw new Error('disk full') } })
    await expect(moveToLine('8.4.13', '9.7.4', deps)).rejects.toThrow('disk full')
    expect(log).toEqual([])
  })
  it('refuses a same-line or backwards move', async () => {
    await expect(moveToLine('8.4.12', '8.4.13', make().deps)).rejects.toThrow(/same MySQL line/)
    await expect(moveToLine('9.7.4', '8.4.13', make().deps)).rejects.toThrow(/older line/)
  })
})

describe('MySQL 9 settings', () => {
  it('writes the native password setting only for 8.4', () => {
    expect(usesNativePasswordSetting('8.4')).toBe(true)
    expect(usesNativePasswordSetting('9.7')).toBe(false)
    expect(usesNativePasswordSetting('8.0')).toBe(false)
    const cfg = (series: string): string => generateMyCnf({ baseDir: '/b', dataDir: '/d', socket: '/s', pidFile: '/p', errorLog: '/e', port: 3306, nativePassword: usesNativePasswordSetting(series) })
    expect(cfg('8.4')).toContain('mysql_native_password = ON')
    expect(cfg('9.7')).not.toContain('mysql_native_password')
  })
})
