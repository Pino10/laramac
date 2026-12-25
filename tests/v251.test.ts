import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { adviseDb, parseAnswer, questionPrompt, type Shape } from '../src/main/dbcheck'
import { runPhase } from '../src/main/omega'
import { limitEnds, omegaArgs } from '../src/main/omegacore'
import { addUp } from '../src/main/svcdetail'

const shape: Shape = {
  tables: [
    ['orders', 'InnoDB', '5000', '900000', '0', 'utf8mb4_unicode_ci', '2000000000'],
    ['logs', 'MyISAM', '10', '1000', '0', 'latin1_swedish_ci', 'NULL'],
    ['small', 'InnoDB', '3', '100', '0', 'utf8mb4_unicode_ci', '4']
  ],
  columns: [
    ['orders', 'id', 'int', 'int(11)', 'PRI', 'auto_increment', 'NULL'],
    ['orders', 'customer_id', 'int', 'int(11)', '', '', 'NULL'],
    ['orders', 'shop_id', 'int', 'int(11)', 'MUL', '', 'NULL'],
    ['logs', 'text`x', 'text', 'text', '', '', '65535'],
    ['small', 'id', 'int', 'int(11)', 'PRI', 'auto_increment', 'NULL'],
    ['small', 'other_id', 'int', 'int(11)', '', '', 'NULL'],
    ['small', 'password', 'varchar', 'varchar(32)', '', '', '32']
  ],
  indexes: [
    ['orders', 'PRIMARY', '0', 'id'],
    ['orders', 'shop', '1', 'shop_id'],
    ['orders', 'shop_day', '1', 'shop_id,day'],
    ['small', 'PRIMARY', '0', 'id']
  ],
  links: [['orders', 'shop_id', 'shops', 'id']]
}

describe('the check-up of a database', () => {
  it('finds what is wrong and shows the SQL for it', () => {
    const a = adviseDb(shape)
    expect(a[0].title).toBe('orders is running out of numbers')
    expect(a.find((x) => x.title.includes('primary key'))?.text).toContain('logs')
    // A small table is fast without an index, so it is not mentioned.
    expect(a.find((x) => x.title.includes('no index'))?.sql).toBe('ALTER TABLE `orders` ADD INDEX `customer_id_index` (`customer_id`);')
    expect(a.find((x) => x.title.includes('same job'))?.sql).toBe('ALTER TABLE `orders` DROP INDEX `shop`;')
    expect(a.some((x) => x.title.includes('password column'))).toBe(true)
  })
  it('drops only one of two equal indexes, and never the unique one', () => {
    const two = { ...shape, indexes: [['orders', 'PRIMARY', '0', 'id'], ['orders', 'a', '1', 'x'], ['orders', 'b', '0', 'x'], ['orders', 'c', '1', 'y'], ['orders', 'd', '1', 'y']] }
    expect(adviseDb(two).find((x) => x.title.includes('same job'))?.sql).toBe('ALTER TABLE `orders` DROP INDEX `a`;\nALTER TABLE `orders` DROP INDEX `d`;')
  })
})
describe('a question in plain words', () => {
  it('sends the structure, and takes one SELECT back', () => {
    expect(questionPrompt('mysql', 'shop', shape, 'How many orders?')).toContain('orders.shop_id points to shops.id')
    expect(parseAnswer('```json\n{"sql":"SELECT COUNT(*) FROM `orders`;","says":"The count"}\n```').sql).toBe('SELECT COUNT(*) FROM `orders`')
    for (const sql of ['DROP TABLE orders', 'SELECT 1; DELETE FROM orders']) expect(() => parseAnswer(JSON.stringify({ sql }))).toThrow(/one query/)
  })
})
describe('Omega and your Claude limit', () => {
  const now = new Date(2026, 11, 25, 16, 12)
  it('knows when to carry on', () => {
    expect(limitEnds("You've hit your 5-hour limit · resets 5:40pm (Africa/Accra) · out of usage credits", now)).toEqual(new Date(2026, 11, 25, 17, 40))
    expect(limitEnds("You've hit your limit · resets 1am", new Date(2026, 11, 25, 22, 0))).toEqual(new Date(2026, 11, 26, 1, 0))
    expect(limitEnds("You've hit your limit · resets 4pm", now)).toEqual(new Date(2026, 11, 25, 16, 0))
    // A weekly limit, or an ordinary sentence about limits.
    expect(limitEnds("You've hit your weekly limit · resets Dec 28, 5pm", now)).toBeNull()
    expect(limitEnds('The sign-in limit resets 5pm', now)).toBeNull()
  })
  it('goes on in the same conversation', () => {
    const a = omegaArgs({ prompt: 'p', settingsFile: 's', session: 'abc', name: 'n', model: [], resume: true })
    expect(a[a.indexOf('--resume') + 1]).toBe('abc')
    expect(a).not.toContain('--session-id')
  })
  it('does not wait for a server that was left running', async () => {
    const f = join(mkdtempSync(join(tmpdir(), 'lm-phase-')), 'fake')
    writeFileSync(f, `#!/usr/bin/env node\nconst {spawn}=require('child_process');spawn('sleep',['300'],{stdio:'inherit'});console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,result:'ok'}));setTimeout(()=>process.exit(0),200)\n`, { mode: 0o755 })
    const t = Date.now()
    await runPhase(f, [], process.env, '/tmp', 5, () => undefined, () => undefined)
    expect(Date.now() - t).toBeLessThan(25_000)
  }, 40_000)
})
it('adds up a program and everything it started', () => {
  expect(addUp('  10 1 1.5 100\n 11 10 2.0 50\n 12 11 0.5 50\n 99 1 50 9999', 10)).toEqual({ cpu: 4, memory: 200 * 1024 })
})
