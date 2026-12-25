import { execFileSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { createServer, type AddressInfo } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { cleanSchedule } from '../src/main/backupplan'
import { mongoCheckup, pgAsk, pgCheckup, pgDatabases, pgTables } from '../src/main/otherdbs'
import { bson, mongo, pgQuery, readsOnly, unbson } from '../src/main/pgwire'

vi.mock('../src/main/dbadmin', () => ({ createDatabase: vi.fn(async () => undefined), dropDatabase: vi.fn(async () => undefined), listDatabases: vi.fn(async () => [{ name: made.name, tables: 4 }, { name: 'shop', tables: 5 }]) }))
vi.mock('../src/main/importer', () => ({ importSql: vi.fn(async (_f: string, t: { database: string }) => { made.name = t.database; return 0 }) }))
const made = { name: '' }
import { dropDatabase } from '../src/main/dbadmin'
import { testRestore } from '../src/main/restoretest'

const root = mkdtempSync(join(tmpdir(), 'lm-v256-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('trying a backup', () => {
  const site = join(root, 'shop')
  const snap = { id: 'x', site: 'shop', note: '', createdAt: 1, bytes: 1, database: { engine: 'mysql', name: 'shop' }, databaseSkipped: null } as never
  it('loads it under another name, compares, and removes only that', async () => {
    mkdirSync(site)
    writeFileSync(join(site, 'index.php'), 'x')
    writeFileSync(join(root, 'shop.sql.gz'), 'x')
    const bundle = join(root, 'b.tar.gz')
    execFileSync('tar', ['-czf', bundle, '-C', root, 'shop', 'shop.sql.gz'])
    const r = await testRestore(site, snap, bundle, { target: () => ({ engine: 'mysql', client: 'x', port: 1 }) as never })
    expect(r).toMatchObject({ ok: true, files: 1, tables: 4, tablesNow: 5 })
    expect(r.note).toContain('its database changed since')
    expect(vi.mocked(dropDatabase).mock.calls.map((c) => c[1])).toEqual([made.name])
    expect(made.name).toMatch(/^laramac_test_/)
    expect(existsSync(join(site, 'index.php'))).toBe(true)
  })
  it('says so when it does not come back', async () => {
    writeFileSync(join(root, 'bad.tar.gz'), 'not a tar')
    expect(await testRestore(site, snap, join(root, 'bad.tar.gz'), { target: () => null })).toMatchObject({ ok: false })
  })
  it('is on until you turn it off', () => {
    expect(cleanSchedule(undefined).on).toBe(true)
    expect(cleanSchedule({ on: false }).on).toBe(false)
  })
})

describe('PostgreSQL and MongoDB', () => {
  it('only reads', () => {
    expect(readsOnly("select ';' ;")).toBe("select ';'")
    for (const q of ['drop table x', 'select 1; delete from x', "select pg_read_file('/etc/passwd')", 'select pg_sleep(9)']) expect(() => readsOnly(q)).toThrow()
  })
  it('speaks MongoDB', async () => {
    const d = { a: 1, b: 'é', c: true, d: { e: ['x', 2] } }
    expect(unbson(bson(d))).toEqual(d)
    const reply = (cmd: Record<string, unknown>): Record<string, unknown> => ('listCollections' in cmd ? { ok: true, cursor: { firstBatch: [{ name: 'people' }] } } : 'collStats' in cmd ? { count: 5000, avgObjSize: 100 } : { cursor: { firstBatch: [{ name: '_id_', key: { _id: 1 } }] } })
    const s = createServer((c) => c.on('data', (b) => {
      const doc = bson({ ...reply(unbson(b, 21)), ok: 1 })
      // MongoDB says "ok" as a decimal number.
      const h = Buffer.alloc(21)
      h.writeInt32LE(doc.length + 21, 0)
      h.writeInt32LE(2013, 12)
      c.write(Buffer.concat([h, doc]))
    }))
    await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
    const port = (s.address() as AddressInfo).port
    expect(await mongo('x', { ping: 1 }, port)).toMatchObject({ ok: 1 })
    expect((await mongoCheckup('shop', port))[0].title).toBe('1 collection has no index besides _id')
    await expect(mongoCheckup('a b', port)).rejects.toThrow()
    s.close()
  })
  // With a real PostgreSQL beside it: LARAMAC_PG=5544 npx vitest run tests/v256.test.ts
  const port = Number(process.env.LARAMAC_PG)
  it.skipIf(!port)('looks a real PostgreSQL over', async () => {
    expect((await pgDatabases(port)).find((d) => d.name === 'shop')).toMatchObject({ tables: 2, rows: 5000 })
    expect((await pgTables('shop', port)).map((t) => t.name)).toEqual(['logs', 'orders'])
    expect((await pgAsk('shop', 'select count(*) n from orders', port)).rows).toEqual([['5000']])
    const c = await pgCheckup('shop', port)
    writeFileSync('/tmp/pg-checkup.json', JSON.stringify(c, null, 1))
    expect(c[0].title).toBe('orders is running out of numbers')
    expect(c.map((x) => x.sql).join('\n')).toContain('CREATE INDEX CONCURRENTLY "customer_id_index" ON "orders" ("customer_id");')
    expect(c.map((x) => x.sql).join('\n')).toContain('DROP INDEX CONCURRENTLY "s1";')
    await expect(pgQuery('shop', 'delete from orders', { port })).rejects.toThrow(/read-only/)
    await expect(pgQuery('nope', 'select 1', { port })).rejects.toThrow(/does not exist/)
  })
})
