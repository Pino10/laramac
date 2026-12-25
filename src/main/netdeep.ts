/**
 * Three questions the network scan asks beyond the greeting. Each is the first step any ordinary program
 * takes: which file sharing version, does Remote Desktop want a sign-in first, and are two files that
 * should be private handed out. Nothing is signed in to, and no value from a file is kept.
 */
import { connect } from 'net'

export const ask = (host: string, port: number, say: Buffer, ms = 3000): Promise<Buffer> =>
  new Promise((ok) => {
    let got = Buffer.alloc(0)
    const s = connect({ host, port, timeout: ms })
    const end = (): void => {
      clearTimeout(t)
      s.destroy()
      ok(got)
    }
    const t = setTimeout(end, ms)
    s.once('connect', () => s.write(say))
    s.on('data', (d) => {
      got = Buffer.concat([got, d])
      // Both protocols say how long the answer is in their first four bytes.
      if (got.length >= 4 && got.length >= (got[0] === 3 ? got.readUInt16BE(2) : got.readUIntBE(1, 3) + 4)) end()
    })
    for (const e of ['timeout', 'error', 'close'] as const) s.once(e, end)
  })

const framed = (body: Buffer): Buffer => {
  const head = Buffer.alloc(4)
  head.writeUIntBE(body.length, 1, 3)
  return Buffer.concat([head, body])
}

/** "Do you speak the first version of file sharing?" */
export function smb1Ask(): Buffer {
  const header = Buffer.alloc(32)
  header.write('\xffSMB', 0, 'latin1')
  header[4] = 0x72
  header[9] = 0x18
  header.writeUInt16LE(0xc801, 10)
  const dialect = Buffer.from('\x02NT LM 0.12\0', 'latin1')
  const body = Buffer.alloc(3)
  body.writeUInt16LE(dialect.length, 1)
  return framed(Buffer.concat([header, body, dialect]))
}
export const saysSmb1 = (a: Buffer): boolean => a.length > 37 && a.subarray(4, 8).toString('latin1') === '\xffSMB' && a.readUInt16LE(37) !== 0xffff

/** "Which newer version do you speak, and must messages be signed?" */
export function smb2Ask(): Buffer {
  const header = Buffer.alloc(64)
  header.write('\xfeSMB', 0, 'latin1')
  header.writeUInt16LE(64, 4)
  const body = Buffer.alloc(36 + 4)
  body.writeUInt16LE(36, 0)
  body.writeUInt16LE(2, 2)
  body.writeUInt16LE(1, 4)
  body.writeUInt16LE(0x0202, 36)
  body.writeUInt16LE(0x0210, 38)
  return framed(Buffer.concat([header, body]))
}
/** True when the server signs only if asked; null when it did not answer as expected. */
export const signingOptional = (a: Buffer): boolean | null => (a.length >= 72 && a.subarray(4, 8).toString('latin1') === '\xfeSMB' && a.readUInt32LE(12) === 0 ? !(a.readUInt16LE(70) & 2) : null)

/** A Remote Desktop hello that offers only the old way, without a sign-in before the screen. */
export const rdpAsk = (): Buffer => Buffer.from([3, 0, 0, 19, 14, 0xe0, 0, 0, 0, 0, 0, 1, 0, 8, 0, 0, 0, 0, 0])
export const rdpWithoutSignIn = (a: Buffer): boolean => a.length >= 19 && a[0] === 3 && a[5] === 0xd0 && a[11] === 2 && a.readUInt32LE(15) === 0

export const isEnvFile = (status: number, body: string): boolean => status === 200 && !/<html|<!doctype/i.test(body) && /^(APP_KEY|DB_PASSWORD|SECRET_KEY|[A-Z_]*(SECRET|PASSWORD|TOKEN))=/m.test(body)
export const isGitHead = (status: number, body: string): boolean => status === 200 && /^ref: refs\/heads\/\S+\s*$/.test(body)
