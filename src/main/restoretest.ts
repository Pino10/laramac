/**
 * A backup nobody has tried is a hope. This opens the newest backup of a site in a folder of its own,
 * loads its database into a new one with another name, compares both with the real site, and removes
 * everything again. The site and its database are never touched.
 */
import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { basename, join } from 'path'
import type { RestoreTest, SnapshotInfo } from '../shared/types'
import { createDatabase, dropDatabase, listDatabases } from './dbadmin'
import { importSql } from './importer'
import type { SnapshotDeps } from './snapshots'

const files = (dir: string, depth = 0): number => (depth > 30 ? 0 : readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.name === 'node_modules' || e.name === '.DS_Store' ? 0 : e.isDirectory() ? files(join(dir, e.name), depth + 1) : 1), 0))

export async function testRestore(sitePath: string, snap: SnapshotInfo, bundle: string, deps: SnapshotDeps, say: (t: string) => void = () => undefined): Promise<RestoreTest> {
  const site = basename(sitePath)
  const r: RestoreTest = { site, id: snap.id, at: Date.now(), backupAt: snap.createdAt, ok: false, files: 0, filesNow: 0, note: '' }
  const work = mkdtempSync(join(tmpdir(), 'laramac-restore-test-'))
  const name = `laramac_test_${randomBytes(4).toString('hex')}`
  let made = false
  const t = snap.database ? deps.target(snap.database.engine) : null
  try {
    say('Opening the backup')
    await new Promise<void>((ok, no) => execFile('tar', ['-xzf', bundle, '-C', work], { maxBuffer: 16e6 }, (e, _o, err) => (e ? no(new Error(`The backup could not be opened: ${String(err || e.message).trim().split('\n').pop()}`)) : ok())))
    if (!existsSync(join(work, site))) throw new Error('The backup does not hold the site’s files.')
    r.files = files(join(work, site))
    r.filesNow = existsSync(sitePath) ? files(sitePath) : 0
    if (!r.files) throw new Error('The backup holds no files.')
    if (snap.database) {
      const dump = join(work, `${site}.sql.gz`)
      if (!existsSync(dump)) throw new Error('The backup does not hold the database.')
      if (!t) {
        r.note = 'The files came back. The database server is off, so the database was not tried.'
        r.ok = true
        return r
      }
      say('Loading its database under another name')
      await createDatabase(t, name)
      made = true
      await importSql(dump, { client: t.client, engine: t.engine, port: t.port, database: name })
      const all = await listDatabases(t)
      r.tables = all.find((d) => d.name === name)?.tables ?? 0
      r.tablesNow = all.find((d) => d.name === snap.database!.name)?.tables
      if (!r.tables && r.tablesNow) throw new Error('The database came back empty.')
    }
    r.ok = true
    r.note = snap.database ? `Files and database came back: ${r.files.toLocaleString('en-GB')} files and ${r.tables} tables.` : `The files came back: ${r.files.toLocaleString('en-GB')} of them.`
    if (r.tablesNow !== undefined && r.tables !== r.tablesNow) r.note += ` The site has ${r.tablesNow} tables now, so its database changed since.`
  } catch (e) {
    r.note = (e as Error).message
  } finally {
    if (made && t) await dropDatabase(t, name).catch(() => undefined)
    rmSync(work, { recursive: true, force: true })
  }
  return r
}
