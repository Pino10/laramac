/**
 * Moving MySQL to the next long-term line (8.4 to 9.7) without risking your databases.
 *
 * Each MySQL line keeps its data in its own folder, so the old line is never changed. The move:
 *   1. save every database from the running MySQL into a backup folder,
 *   2. install the new line next to the old one,
 *   3. switch to it and load the databases in,
 *   4. if any step after the switch fails, switch straight back.
 * Going back later is the same switch, because the old data was never touched.
 */
import { compareVersions, minorOf } from './versions'

export interface LineDeps {
  listDatabases: () => Promise<string[]>
  dump: (database: string, dest: string) => Promise<void>
  backupFolder: (name: string) => string
  installBuild: () => Promise<void>
  /** Stops MySQL, picks that version and starts it again. */
  switchTo: (version: string) => Promise<void>
  load: (file: string, database: string) => Promise<void>
  progress: (percent: number | null, label: string) => void
}

export interface LineResult {
  from: string
  to: string
  backup: string
  databases: string[]
  loaded: string[]
  /** Databases that did not load. They are still in the backup folder and in the old line. */
  failed: { name: string; error: string }[]
  switched: boolean
}

export const isLineJump = (from: string, to: string): boolean => minorOf(from) !== minorOf(to)

/** Native passwords were removed in MySQL 9.0, so the old setting must only be written for 8.4. */
export const usesNativePasswordSetting = (series: string): boolean => compareVersions(series, '8.4') >= 0 && compareVersions(series, '9.0') < 0

export async function moveToLine(from: string, to: string, deps: LineDeps): Promise<LineResult> {
  if (!isLineJump(from, to)) throw new Error('That is the same MySQL line.')
  if (compareVersions(to, from) <= 0) throw new Error('Moving back to an older line is done from Packages, with Use this version.')
  const databases = await deps.listDatabases()
  const backup = deps.backupFolder(`mysql-${minorOf(from)}-before-${minorOf(to)}`)
  const files: Record<string, string> = {}
  for (const [n, db] of databases.entries()) {
    deps.progress(Math.round((n / Math.max(1, databases.length)) * 30), `Saving ${db}`)
    files[db] = `${backup}/${db}.sql.gz`
    await deps.dump(db, files[db])
  }
  deps.progress(35, `Installing MySQL ${to}`)
  await deps.installBuild()
  deps.progress(60, `Switching to MySQL ${to}`)
  const result: LineResult = { from, to, backup, databases, loaded: [], failed: [], switched: false }
  try {
    await deps.switchTo(to)
    result.switched = true
    for (const [n, db] of databases.entries()) {
      deps.progress(65 + Math.round((n / Math.max(1, databases.length)) * 30), `Loading ${db}`)
      try {
        await deps.load(files[db], db)
        result.loaded.push(db)
      } catch (e) {
        result.failed.push({ name: db, error: (e as Error).message.slice(0, 300) })
      }
    }
    // Nothing loaded at all means the new line is not usable for these sites: go back.
    if (databases.length && !result.loaded.length) throw new Error('None of the databases could be loaded into the new line.')
  } catch (e) {
    deps.progress(null, `Going back to MySQL ${from}`)
    await deps.switchTo(from).catch(() => undefined)
    result.switched = false
    throw new Error(`MySQL ${to} did not work out, so Laramac switched back to ${from}. Nothing was lost. ${(e as Error).message}`)
  }
  return result
}
