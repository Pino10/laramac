import { describe, expect, it } from 'vitest'
import { createServer, type Server } from 'net'
import { createServer as web } from 'http'
import { fromFacts } from '../src/main/remote/factrules'
import { isEnvFile, rdpWithoutSignIn, saysSmb1, signingOptional } from '../src/main/netdeep'
import { identify } from '../src/main/netscan'

const facts = `#people-with-a-shell
root uid=0
backup2 uid=0
#unusual-root-programs
/tmp/.x/sh
/opt/google/chrome/chrome-sandbox
#anyone-can-write-in-the-web-folder
/var/www/html/uploads
#automatic-updates
APT::Periodic::Unattended-Upgrade "0";
#containers
mysql:8 0.0.0.0:3306->3306/tcp, :::3306->3306/tcp Up 3 days
redis:7 127.0.0.1:6379->6379/tcp Up 3 days
#databases
requirepass s3cret
protected-mode no
#signins-that-failed
900
#sshd-effective
passwordauthentication yes
#end`

describe('what the facts of a server show', () => {
  it('finds each problem once and never quotes a password', () => {
    const f = fromFacts(facts)
    expect(f.map((x) => x.severity).sort()).toEqual(['high', 'high', 'high', 'low', 'medium', 'medium', 'medium'])
    expect(JSON.stringify(f)).not.toContain('s3cret')
    expect(JSON.stringify(f)).not.toContain('chrome-sandbox')
  })
  it('says nothing about a tidy server', () => {
    expect(fromFacts('#people-with-a-shell\nroot uid=0\n#automatic-updates\nenabled\n#end')).toEqual([])
  })
})

const listen = async (s: Server | ReturnType<typeof web>): Promise<number> => {
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r))
  return (s.address() as { port: number }).port
}

describe('the network scan looks further', () => {
  it('reads the Remote Desktop and file sharing answers', () => {
    expect(rdpWithoutSignIn(Buffer.from([3, 0, 0, 19, 14, 0xd0, 0, 0, 0, 0, 0, 2, 0, 8, 0, 0, 0, 0, 0]))).toBe(true)
    expect(rdpWithoutSignIn(Buffer.from([3, 0, 0, 19, 14, 0xd0, 0, 0, 0, 0, 0, 3, 0, 8, 0, 5, 0, 0, 0]))).toBe(false)
    const two = Buffer.alloc(80)
    two.write('\xfeSMB', 4, 'latin1')
    two.writeUInt16LE(1, 70)
    expect(signingOptional(two)).toBe(true)
    two.writeUInt16LE(3, 70)
    expect(signingOptional(two)).toBe(false)
    expect(saysSmb1(two)).toBe(false)
  })
  it('reports a public settings file without keeping its values', async () => {
    const s = web((q, res) => {
      if (q.url === '/.env') return void res.end('APP_NAME=x\nDB_PASSWORD=hunter2\n')
      if (q.url === '/.git/HEAD') return void res.end('<html>not found</html>')
      res.end('<title>Shop</title>')
    })
    const port = await listen(s)
    const found: { title: string; seen: string }[] = []
    await identify('127.0.0.1', port, (f) => found.push(f))
    expect(found.map((f) => f.title).join()).toContain('.env')
    expect(found.map((f) => f.title).join()).not.toContain('source code')
    expect(JSON.stringify(found)).not.toContain('hunter2')
    expect(isEnvFile(200, '<!doctype html>\nTOKEN=1')).toBe(false)
    s.close()
  })
})
