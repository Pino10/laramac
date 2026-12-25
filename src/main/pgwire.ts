/**
 * Just enough of PostgreSQL's and MongoDB's own languages to look a database over. Laramac's servers have
 * no command-line programs of their own to ask, so it speaks to them directly, on this Mac only.
 */
import { connect, type Socket } from 'net'

type Rows = { columns: string[]; rows: string[][]; truncated: boolean }

/** One question to PostgreSQL inside a transaction that cannot write. */
export function pgQuery(database: string, sql: string, o: { port?: number; user?: string; most?: number } = {}): Promise<Rows> {
  const most = o.most ?? 500
  return new Promise((ok, no) => {
    const s: Socket = connect({ host: '127.0.0.1', port: o.port ?? 5432, timeout: 30_000 })
    let buf = Buffer.alloc(0)
    const r: Rows = { columns: [], rows: [], truncated: false }
    let failed: Error | null = null
    let stage = 0
    const msg = (t: string, b: Buffer): Buffer => {
      const h = Buffer.alloc(5)
      h.write(t, 0, 'latin1')
      h.writeInt32BE(b.length + 4, 1)
      return Buffer.concat([h, b])
    }
    const q = (x: string): void => void s.write(msg('Q', Buffer.from(`${x}\0`)))
    s.once('connect', () => {
      const p = Buffer.from(['user', o.user ?? 'postgres', 'database', database, 'client_encoding', 'UTF8', 'statement_timeout', '30000', '', ''].join('\0').replace(/\0+$/, '\0\0'))
      const h = Buffer.alloc(8)
      h.writeInt32BE(p.length + 8, 0)
      h.writeInt32BE(196608, 4)
      s.write(Buffer.concat([h, p]))
    })
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 5) {
        const len = buf.readInt32BE(1)
        if (buf.length < len + 1) return
        const t = String.fromCharCode(buf[0])
        const b = buf.subarray(5, len + 1)
        buf = buf.subarray(len + 1)
        if (t === 'R' && b.readInt32BE(0) !== 0) return void s.destroy(new Error('This PostgreSQL asks for a password. Laramac only knows its own, which has none.'))
        else if (t === 'E') failed = new Error(/(?:^|\0)M([^\0]+)/.exec(b.toString('utf8'))?.[1] ?? 'PostgreSQL refused the question.')
        else if (t === 'T' && stage === 2) {
          let i = 2
          r.columns = Array.from({ length: b.readInt16BE(0) }, () => {
            const e = b.indexOf(0, i)
            const n = b.toString('utf8', i, e)
            i = e + 19
            return n
          })
        } else if (t === 'D' && stage === 2) {
          if (r.rows.length >= most) {
            r.truncated = true
            continue
          }
          let i = 2
          r.rows.push(Array.from({ length: b.readInt16BE(0) }, () => {
            const n = b.readInt32BE(i)
            i += 4
            if (n < 0) return 'NULL'
            const v = b.toString('utf8', i, i + n)
            i += n
            return v
          }))
        } else if (t === 'Z') {
          stage++
          if (failed || stage === 3) {
            s.end(msg('X', Buffer.alloc(0)))
            if (failed) no(failed)
            else ok(r)
            return
          }
          // Read-only first. The question itself comes only when that is in place.
          q(stage === 1 ? 'SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY' : sql)
        }
      }
    })
    s.once('timeout', () => s.destroy(new Error('PostgreSQL took too long to answer.')))
    s.once('error', (e) => no(e))
    s.once('close', () => no(failed ?? new Error('PostgreSQL closed the connection.')))
  })
}

/** Refuses anything but one question that reads. */
export function readsOnly(sql: string): string {
  const s = sql.trim().replace(/;\s*$/, '').trim()
  if (!/^(select|show|explain|with|table|values)\b/i.test(s)) throw new Error('Only SELECT, SHOW and EXPLAIN are allowed.')
  if (s.replace(/'(?:[^']|'')*'/g, '').includes(';')) throw new Error('Send one statement at a time.')
  if (/\b(pg_sleep|pg_read_file|pg_read_binary_file|pg_ls_dir|lo_import|lo_export|dblink|pg_terminate_backend|pg_cancel_backend|set_config|pg_reload_conf|copy)\b/i.test(s)) throw new Error('That statement is not allowed here.')
  return s
}

// ---------------------------------------------------------------- MongoDB

type Doc = Record<string, unknown>
export function bson(d: Doc): Buffer {
  const parts: Buffer[] = []
  const i32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b }
  for (const [k, v] of Object.entries(d)) {
    const head = (t: number): Buffer => Buffer.concat([Buffer.from([t]), Buffer.from(`${k}\0`)])
    if (typeof v === 'string') { const b = Buffer.from(`${v}\0`); parts.push(head(2), i32(b.length), b) }
    else if (typeof v === 'boolean') parts.push(head(8), Buffer.from([v ? 1 : 0]))
    else if (typeof v === 'number') parts.push(head(16), i32(v))
    else if (Array.isArray(v)) parts.push(head(4), bson(Object.fromEntries(v.map((x, i) => [String(i), x]))))
    else if (v && typeof v === 'object') parts.push(head(3), bson(v as Doc))
  }
  const body = Buffer.concat([...parts, Buffer.from([0])])
  return Buffer.concat([i32(body.length + 4), body])
}
export function unbson(b: Buffer, at = 0): Doc {
  const out: Doc = {}
  const end = at + b.readInt32LE(at) - 1
  let i = at + 4
  while (i < end) {
    const t = b[i++]
    const e = b.indexOf(0, i)
    const k = b.toString('utf8', i, e)
    i = e + 1
    if (t === 1) { out[k] = b.readDoubleLE(i); i += 8 }
    else if (t === 2 || t === 13 || t === 14) { const n = b.readInt32LE(i); out[k] = b.toString('utf8', i + 4, i + 3 + n); i += 4 + n }
    else if (t === 3 || t === 4) { const n = b.readInt32LE(i); const d = unbson(b, i); out[k] = t === 4 ? Object.values(d) : d; i += n }
    else if (t === 5) { const n = b.readInt32LE(i); i += 5 + n }
    else if (t === 7) { out[k] = b.toString('hex', i, i + 12); i += 12 }
    else if (t === 8) out[k] = b[i++] === 1
    else if (t === 9 || t === 17 || t === 18) { out[k] = Number(b.readBigInt64LE(i)); i += 8 }
    else if (t === 10 || t === 6) out[k] = null
    else if (t === 11) { i = b.indexOf(0, i) + 1; i = b.indexOf(0, i) + 1 }
    else if (t === 16) { out[k] = b.readInt32LE(i); i += 4 }
    else if (t === 19) i += 16
    else break
  }
  return out
}
/** One command to MongoDB on this Mac. */
export function mongo(db: string, cmd: Doc, port = 27017): Promise<Doc> {
  return new Promise((ok, no) => {
    const s = connect({ host: '127.0.0.1', port, timeout: 20_000 })
    let buf = Buffer.alloc(0)
    s.once('connect', () => {
      const doc = bson({ ...cmd, $db: db })
      const h = Buffer.alloc(21)
      h.writeInt32LE(doc.length + 21, 0)
      h.writeInt32LE(1, 4)
      h.writeInt32LE(2013, 12)
      s.write(Buffer.concat([h, doc]))
    })
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      if (buf.length < 4 || buf.length < buf.readInt32LE(0)) return
      s.end()
      const r = unbson(buf, 21)
      if (r.ok === 1) ok(r)
      else no(new Error(String(r.errmsg ?? 'MongoDB refused the question.')))
    })
    s.once('timeout', () => s.destroy(new Error('MongoDB took too long to answer.')))
    s.once('error', no)
  })
}
