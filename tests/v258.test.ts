import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'events'
import { createPool, needsNewConnection } from '../src/main/remote/pool'
import { explainUpdateError } from '../src/main/updatehelp'

class Fake extends EventEmitter {
  ended = false
  end(): void {
    this.ended = true
    this.emit('close')
  }
}

describe('one sign-in per server', () => {
  it('shares it between everything that asks, even at the same moment', async () => {
    const pool = createPool<Fake>({ idleMs: 5 })
    let signIns = 0
    const open = async (): Promise<{ client: Fake }> => (signIns++, { client: new Fake() })
    const all = await Promise.all([1, 2, 3].map(() => pool.lease('a', open)))
    expect(signIns).toBe(1)
    const l = all[0] as { client: Fake; release(): void }
    for (const x of all) (x as typeof l).release()
    await pool.lease('a', open).then((x) => (x as typeof l).release())
    expect(signIns).toBe(1)
    await new Promise((r) => setTimeout(r, 30))
    expect(l.client.ended).toBe(true)
    await pool.lease('a', open)
    expect(signIns).toBe(2)
    pool.closeAll()
  })

  it('opens another when one is full, gone, or changed', async () => {
    const pool = createPool<Fake>({ perConnection: 2 })
    let signIns = 0
    const open = async (): Promise<{ client: Fake }> => (signIns++, { client: new Fake() })
    type L = { client: Fake; release(): void; full(): void }
    const a = (await pool.lease('a', open)) as L
    await pool.lease('a', open)
    const c = (await pool.lease('a', open)) as L
    expect(signIns).toBe(2)
    c.full()
    await pool.lease('a', open)
    expect(signIns).toBe(3)
    a.client.emit('close')
    pool.drop('a')
    await pool.lease('a', open)
    expect(signIns).toBe(4)
  })

  it('passes on what is not a connection, and keeps nothing of a failure', async () => {
    const pool = createPool<Fake>()
    expect(await pool.lease('a', async () => ({ status: 'unknown-host' }))).toEqual({ status: 'unknown-host' })
    await expect(pool.lease('b', async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(await pool.lease('b', async () => ({ status: 'again' }))).toEqual({ status: 'again' })
  })

  it('knows when a new connection is worth a try, and does not blame a download site', () => {
    expect(needsNewConnection(new Error('(SSH) Channel open failure: open failed'))).toBe(true)
    expect(needsNewConnection(new Error('Permission denied'))).toBe(false)
    expect(explainUpdateError('Timed out while waiting for handshake').hint).toBeNull()
  })
})
