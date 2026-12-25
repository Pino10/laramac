/** PostgreSQL and MongoDB on the Databases page: what is there, a check-up, and questions in plain words. */
import type { DbAdvice, OtherDb } from '../shared/types'
import { adviseDb, type Shape } from './dbcheck'
import { mongo, pgQuery, readsOnly } from './pgwire'

const PG_NAME = /^[^\0"\\]{1,63}$/
export const pgName = (n: string): string => {
  if (!PG_NAME.test(n)) throw new Error('That is not a database name.')
  return n
}
const num = (s: string): number => Number(s) || 0

export async function pgDatabases(port?: number): Promise<OtherDb[]> {
  const l = await pgQuery('postgres', "SELECT datname, pg_database_size(datname) FROM pg_database WHERE NOT datistemplate ORDER BY datname", { port })
  return Promise.all(
    l.rows.map(async ([name, bytes]) => {
      const t = await pgQuery(name, "SELECT count(*), COALESCE(sum(GREATEST(c.reltuples, 0)), 0) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema')", { port }).catch(() => null)
      return { engine: 'postgres' as const, name, bytes: num(bytes), tables: num(t?.rows[0]?.[0] ?? '0'), rows: Math.round(num(t?.rows[0]?.[1] ?? '0')) }
    })
  )
}
export const pgTables = async (db: string, port?: number): Promise<{ name: string; rows: string }[]> =>
  (await pgQuery(pgName(db), "SELECT CASE WHEN n.nspname = 'public' THEN c.relname ELSE n.nspname || '.' || c.relname END, GREATEST(c.reltuples, 0)::bigint FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY 1", { port })).rows.map(([name, rows]) => ({ name, rows }))
export const pgAsk = (db: string, sql: string, port?: number): ReturnType<typeof pgQuery> => pgQuery(pgName(db), readsOnly(sql), { port, most: 500 })

/** The same picture of a database that the MySQL check-up works from. */
export async function pgShape(db: string, port?: number): Promise<Shape> {
  const ask = async (sql: string): Promise<string[][]> => (await pgQuery(pgName(db), sql, { port, most: 20_000 })).rows
  const mine = "n.nspname NOT IN ('pg_catalog','information_schema')"
  return {
    tables: await ask(`SELECT c.relname, 'heap', GREATEST(c.reltuples,0)::bigint, pg_total_relation_size(c.oid), 0, 'utf8mb4', '0' FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND ${mine} ORDER BY 1`),
    columns: await ask(`SELECT table_name, column_name, data_type, data_type, '', CASE WHEN column_default LIKE 'nextval%' OR is_identity='YES' THEN 'auto_increment' ELSE '' END, COALESCE(character_maximum_length,0) FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_name, ordinal_position`),
    indexes: await ask(`SELECT t.relname, CASE WHEN x.indisprimary THEN 'PRIMARY' ELSE i.relname END, CASE WHEN x.indisunique THEN 0 ELSE 1 END, (SELECT string_agg(COALESCE(a.attname,'expr'), ',' ORDER BY k.ord) FROM unnest(x.indkey) WITH ORDINALITY k(att,ord) LEFT JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.att) FROM pg_index x JOIN pg_class i ON i.oid=x.indexrelid JOIN pg_class t ON t.oid=x.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_am m ON m.oid=i.relam WHERE m.amname='btree' AND x.indpred IS NULL AND ${mine}`),
    links: await ask(`SELECT c.conrelid::regclass::text, a.attname, c.confrelid::regclass::text, b.attname FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1] JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=c.confkey[1] WHERE c.contype='f'`)
  }
}
const pq = (s: string): string => `"${s.replace(/"/g, '""')}"`

/** What PostgreSQL itself needs: the shared findings in its own words, and the ones only it has. */
export async function pgCheckup(db: string, port?: number): Promise<DbAdvice[]> {
  const s = await pgShape(db, port)
  const own = (sql: string): string => sql.replace(/`([^`]+)`/g, (_m, x: string) => pq(x))
  const out: DbAdvice[] = adviseDb({ ...s, tables: s.tables.map((t) => [...t.slice(0, 1), 'InnoDB', ...t.slice(2)]) })
    .filter((a) => !/running out|keep every character|given back/.test(a.title))
    .map((a) => ({ ...a, sql: a.sql && own(a.sql).replace(/ADD COLUMN id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST/g, 'ADD COLUMN id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY').replace(/ALTER TABLE ("[^;]+?") ADD INDEX ("[^;]+?") \(("[^;]+?")\);/g, 'CREATE INDEX CONCURRENTLY $2 ON $1 ($3);').replace(/ALTER TABLE "[^;]+?" DROP INDEX ("[^;]+?");/g, 'DROP INDEX CONCURRENTLY $1;') }))
  const ask = async (sql: string): Promise<string[][]> => (await pgQuery(pgName(db), sql, { port, most: 200 }).catch(() => ({ rows: [] as string[][] }))).rows
  for (const [t, c, last] of await ask("SELECT s.relname_t, s.att, s.last_value FROM (SELECT t.relname relname_t, a.attname att, format_type(a.atttypid, a.atttypmod) ty, q.last_value FROM pg_depend d JOIN pg_class sq ON sq.oid=d.objid AND sq.relkind='S' JOIN pg_class t ON t.oid=d.refobjid JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=d.refobjsubid JOIN pg_namespace n ON n.oid=sq.relnamespace JOIN pg_sequences q ON q.schemaname=n.nspname AND q.sequencename=sq.relname WHERE d.deptype IN ('a','i')) s WHERE s.ty='integer' AND s.last_value > 1500000000"))
    out.unshift({ level: 'bad', title: `${t} is running out of numbers`, text: `Its ${c} is at ${num(last).toLocaleString('en-GB')} of 2,147,483,647. When it is full, nothing can be added any more.`, sql: `ALTER TABLE ${pq(t)} ALTER COLUMN ${pq(c)} TYPE bigint;`, careful: 'The table is locked while it is rewritten. Columns that point here need the same type.' })
  const dead = (await ask('SELECT relname, n_dead_tup, n_live_tup FROM pg_stat_user_tables WHERE n_dead_tup > 10000 AND n_dead_tup > n_live_tup * 0.2 ORDER BY n_dead_tup DESC LIMIT 10')).map(([t, d]) => `${t} (${num(d).toLocaleString('en-GB')})`)
  if (dead.length) out.push({ level: 'care', title: `${dead.length} ${dead.length === 1 ? 'table carries' : 'tables carry'} many dead rows`, text: `${dead.join(', ')}. Old versions of rows were not cleaned up, so reading gets slower.`, sql: 'VACUUM (ANALYZE);' })
  const idle = (await ask("SELECT s.indexrelname, pg_size_pretty(pg_relation_size(s.indexrelid)) FROM pg_stat_user_indexes s JOIN pg_index x ON x.indexrelid=s.indexrelid WHERE s.idx_scan=0 AND NOT x.indisunique AND pg_relation_size(s.indexrelid) > 5000000 LIMIT 10")).map(([i, b]) => `${i} (${b})`)
  if (idle.length) out.push({ level: 'info', title: `${idle.length} big ${idle.length === 1 ? 'index was' : 'indexes were'} never used here`, text: `${idle.join(', ')}. On this Mac that may only mean nobody tried. Check the same on the live server before removing one.` })
  return out
}

// ---------------------------------------------------------------- MongoDB

const SYSTEM = new Set(['admin', 'config', 'local'])
const n = (v: unknown): number => (typeof v === 'number' ? v : 0)
export async function mongoDatabases(port?: number): Promise<OtherDb[]> {
  const l = (await mongo('admin', { listDatabases: 1 }, port)).databases as { name: string; sizeOnDisk: number }[]
  return Promise.all(
    l.filter((d) => !SYSTEM.has(d.name)).map(async (d) => {
      const s = await mongo(d.name, { dbStats: 1 }, port).catch(() => ({}) as Record<string, unknown>)
      return { engine: 'mongodb' as const, name: d.name, bytes: n(d.sizeOnDisk), tables: n(s.collections), rows: n(s.objects) }
    })
  )
}
export async function mongoCheckup(db: string, port?: number): Promise<DbAdvice[]> {
  if (!/^[^\0/\\. "$*<>:|?]{1,63}$/.test(db)) throw new Error('That is not a database name.')
  const out: DbAdvice[] = []
  const list = ((await mongo(db, { listCollections: 1, nameOnly: true }, port)).cursor as { firstBatch: { name: string; type?: string }[] }).firstBatch.filter((c) => c.type !== 'view' && !c.name.startsWith('system.'))
  const bare: string[] = []
  const fat: string[] = []
  const twice: string[] = []
  const many: string[] = []
  const drop: string[] = []
  for (const c of list.slice(0, 300)) {
    const s = await mongo(db, { collStats: c.name }, port).catch(() => ({}) as Record<string, unknown>)
    const idx = ((await mongo(db, { listIndexes: c.name }, port).catch(() => ({ cursor: { firstBatch: [] } }))).cursor as { firstBatch: { name: string; key: Record<string, unknown>; unique?: boolean }[] }).firstBatch
    if (n(s.count) >= 1000 && idx.length <= 1) bare.push(`${c.name} (${n(s.count).toLocaleString('en-GB')})`)
    if (n(s.avgObjSize) > 1_000_000) fat.push(`${c.name} (${(n(s.avgObjSize) / 1e6).toFixed(1)} MB each)`)
    if (idx.length > 12) many.push(`${c.name} (${idx.length})`)
    for (const i of idx) {
      const k = Object.keys(i.key).join(',')
      if (i.name !== '_id_' && !i.unique && idx.some((j) => j.name !== i.name && `${Object.keys(j.key).join(',')},`.startsWith(`${k},`) && (Object.keys(j.key).length > Object.keys(i.key).length || j.name < i.name))) {
        twice.push(`${c.name}.${i.name}`)
        drop.push(`db.getCollection(${JSON.stringify(c.name)}).dropIndex(${JSON.stringify(i.name)})`)
      }
    }
  }
  if (bare.length) out.push({ level: 'care', title: `${bare.length} ${bare.length === 1 ? 'collection has' : 'collections have'} no index besides _id`, text: `${bare.slice(0, 8).join(', ')}. Every search by another field reads all of it. Add an index for the fields your app searches and sorts by.`, sql: bare.slice(0, 3).map((b) => `db.getCollection(${JSON.stringify(b.split(' (')[0])}).createIndex({ theFieldYouSearch: 1 })`).join('\n') })
  if (fat.length) out.push({ level: 'care', title: 'Some documents are very large', text: `${fat.join(', ')}. MongoDB stops at 16 MB, and every read carries the whole document. Move files and long lists out.` })
  if (twice.length) out.push({ level: 'info', title: `${twice.length} ${twice.length === 1 ? 'index does' : 'indexes do'} the same job as another`, text: `${twice.slice(0, 8).join(', ')}. Each one slows down every insert a little.`, sql: drop.slice(0, 8).join('\n') })
  if (many.length) out.push({ level: 'info', title: 'Some collections have a lot of indexes', text: `${many.join(', ')}. Each insert has to update all of them.` })
  return out
}
