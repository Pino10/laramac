/**
 * Nightly backups: when one is due, and which old ones to let go. Pure, so the timing is tested
 * without a clock or a disk. The backups themselves are the same Snapshots as everywhere else
 * (files and database saved together), tagged so they can be told apart from the ones you make.
 */
import type { BackupSchedule, SnapshotInfo } from '../shared/types'

export const NIGHTLY = 'Nightly backup'
export const DEFAULT_SCHEDULE: BackupSchedule = { on: true, hour: 2, keep: 7 }

export function cleanSchedule(v: unknown): BackupSchedule {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<BackupSchedule>
  const hour = Number(o.hour)
  const keep = Number(o.keep)
  return {
    // On until you say no: a backup nobody asked for has never hurt anybody.
    on: o.on !== false,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_SCHEDULE.hour,
    keep: Number.isInteger(keep) && keep >= 1 && keep <= 30 ? keep : DEFAULT_SCHEDULE.keep
  }
}

/** True when today's backup time has passed and none has run since it. A Mac that was asleep at 2 am catches up when it wakes. */
export function backupDue(now: Date, lastRunAt: number | null, s: BackupSchedule): boolean {
  if (!s.on) return false
  const today = new Date(now)
  today.setHours(s.hour, 0, 0, 0)
  if (now.getTime() < today.getTime()) return false
  return lastRunAt === null || lastRunAt < today.getTime()
}

/** The nightly backups beyond the newest `keep`. Ones you made yourself are never listed. */
export function toPrune(list: SnapshotInfo[], keep: number): SnapshotInfo[] {
  return list
    .filter((s) => s.note.startsWith(NIGHTLY))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(Math.max(1, keep))
}

/** Updates that change a database: a safety copy of every site that uses one is saved first. */
export const needsSafetyCopy = (ids: string[]): boolean => ids.some((id) => id.startsWith('db:') || id === 'brew:mariadb')

/** Room a night of backups must leave on the disk. */
export const ROOM = 8 * 1024 ** 3
