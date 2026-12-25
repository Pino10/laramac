/**
 * One SSH sign-in per server, shared by the files, health, check-up, security scan and terminal.
 * Signing in again for each of them looks like an attack to a server: it slows or refuses new
 * connections, and everything times out.
 */

export interface Poolable {
  once(event: 'close', fn: () => void): unknown
  end(): void
}

export interface Lease<T> {
  client: T
  /** Says this user has finished. The connection closes a while after the last one has. */
  release(): void
  /** This connection would not take more on it: nobody else is put on it. */
  full(): void
}

interface Slot<T> {
  result: Promise<unknown>
  client?: T
  users: number
  dead: boolean
  full: boolean
  timer?: NodeJS.Timeout
}

export function createPool<T extends Poolable>(o: { perConnection?: number; idleMs?: number } = {}): {
  lease<R>(key: string, open: () => Promise<{ client: T } | R>): Promise<Lease<T> | R>
  drop(prefix: string): void
  closeAll(): void
} {
  const per = o.perConnection ?? 6
  const idle = o.idleMs ?? 90_000
  const slots = new Map<string, Slot<T>[]>()

  const forget = (key: string, slot: Slot<T>): void => {
    slot.dead = true
    clearTimeout(slot.timer)
    const left = (slots.get(key) ?? []).filter((s) => s !== slot)
    if (left.length) slots.set(key, left)
    else slots.delete(key)
  }

  const lease = async <R>(key: string, open: () => Promise<{ client: T } | R>): Promise<Lease<T> | R> => {
    let slot = slots.get(key)?.find((s) => !s.dead && !s.full && s.users < per)
    if (!slot) {
      const made: Slot<T> = { result: Promise.resolve(), users: 0, dead: false, full: false }
      slot = made
      slots.set(key, [...(slots.get(key) ?? []), made])
      made.result = open().then(
        (r) => {
          const client = (r as { client?: T }).client
          if (!client) forget(key, made)
          else {
            made.client = client
            client.once('close', () => forget(key, made))
          }
          return r
        },
        (e) => {
          forget(key, made)
          throw e
        }
      )
    }
    const mine = slot
    mine.users++
    clearTimeout(mine.timer)
    const r = (await mine.result) as { client?: T }
    const client = r.client
    if (!client) return r as R
    let done = false
    return {
      client,
      release: () => {
        if (done) return
        done = true
        if (--mine.users > 0) return
        const end = (): void => {
          forget(key, mine)
          client.end()
        }
        if (mine.dead) client.end()
        else {
          mine.timer = setTimeout(end, mine.full ? 0 : idle)
          mine.timer.unref?.()
        }
      },
      full: () => {
        mine.full = true
      }
    }
  }

  /** Nothing new uses these connections: idle ones close now, busy ones when their last user leaves. */
  const drop = (prefix: string): void => {
    for (const [key, list] of [...slots]) {
      if (!key.startsWith(prefix)) continue
      for (const s of [...list]) {
        forget(key, s)
        if (!s.users) s.client?.end()
      }
    }
  }

  const closeAll = (): void => {
    for (const [key, list] of [...slots])
      for (const s of [...list]) {
        forget(key, s)
        s.client?.end()
      }
  }

  return { lease, drop, closeAll }
}

/** The server would not open one more channel on a connection, or the connection has quietly gone. */
export const needsNewConnection = (e: unknown): boolean => /channel open failure|open failed|not connected|no response from server/i.test((e as Error)?.message ?? '')
