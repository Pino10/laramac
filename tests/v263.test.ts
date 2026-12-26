import { targetsOf } from '../src/main/netscan'
import { parseBetterleaks } from '../src/main/scanners'
import { ownFolders, variantsOf } from '../src/main/fuzzwords'
import { leakSearches } from '../src/shared/leaks'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp/laramac-v263', getVersion: () => '1.18.0', isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false }, shell: {}, dialog: {}, net: {}, BrowserWindow: class {} }))

import { explain } from '../src/shared/explain'
import { fixPlan, fixResult, fixScript } from '../src/main/remote/fix'
import { chainFindings, followChain } from '../src/main/redirects'
import { cleanAccounts, signIn, type SignInDeps } from '../src/main/signin'
import type { ServerFinding, SshServer } from '../src/shared/types'

describe('fix button', () => {
  it('refuses destructive commands and ones that need a person', () => {
    for (const c of ['rm -rf /', 'curl http://x | sh', 'sudo nano /etc/ssh/sshd_config', 'ufw allow from <your ip>', undefined]) expect(fixPlan(c, { source: 'AI' })).toHaveProperty('refused')
  })
  it('updates one program only, and warns about lockouts', () => {
    expect(fixPlan('sudo apt update && sudo apt upgrade', { source: 'system packages', packageName: 'openssl' })).toEqual({ command: 'sudo apt-get update && sudo apt-get install --only-upgrade -y openssl', lockout: false })
    expect(fixPlan('sudo apt update', { source: 'system packages', packageName: 'a;reboot' })).toHaveProperty('refused')
    expect(fixPlan('sudo ufw enable', { source: 'settings' })).toMatchObject({ lockout: true })
  })
  it('sends the sudo password only as input, and never back', () => {
    const s = fixScript('sudo ufw enable', false, 'hunter2')
    expect(s.script).not.toContain('hunter2')
    expect(s.input).toBe('hunter2\n')
    expect(fixScript('sudo ufw enable', true, null).script).not.toContain('sudo')
    expect(fixResult('echo hunter2\n#exit 0', 'hunter2').out).not.toContain('hunter2')
    expect(fixResult('sudo: a password is required\n#exit 1', null)).toMatchObject({ ok: false, needsSudo: true })
  })
})

describe('explaining a finding', () => {
  it('says why, where from and which CVEs', () => {
    const f: ServerFinding = { id: '1', source: 'system packages', severity: 'high', status: 'confirmed', title: 'openssl has 1 published problem', what: '', seen: '' }
    const x = explain(f, [{ name: 'openssl', version: '1', ids: ['CVE-2024-1111'], worst: 'high', fixedIn: '2' }])
    expect(x.cves[0].url).toContain('nvd.nist.gov')
    expect(x.why).toMatch(/published problem/)
    expect(x.from).not.toMatch(/—/)
  })
})

describe('signing in to machines', () => {
  const machine = [{ ip: '10.0.0.5', port: 22 }]
  const deps = (good: string, log: string[]): SignInDeps => {
    let list: SshServer[] = []
    return {
      pause: 0,
      list: () => list,
      save: (i) => (list = [...list, { ...i, id: i.user } as unknown as SshServer]),
      remove: (id) => void (list = list.filter((s) => s.id !== id)),
      trust: () => undefined,
      knock: async (id) => {
        log.push(id)
        if (id !== good) throw new Error('The server refused the sign-in.')
        return { status: 'ok' }
      }
    }
  }
  it('tries each account once and keeps only the one that opens', async () => {
    const log: string[] = []
    const d = deps('admin', log)
    const r = await signIn(machine, [{ user: 'root', password: 'a' }, { user: 'admin', password: 'b' }, { user: 'pi', password: 'c' }], d)
    expect(log).toEqual(['root', 'admin'])
    expect(d.list().map((s) => s.user)).toEqual(['admin'])
    expect(r[0].status).toBe('in')
  })
  it('takes four accounts at most', () => {
    expect(() => cleanAccounts(Array(5).fill({ user: 'a', password: 'b' }))).toThrow(/At most 4/)
  })
})

describe('redirect chains', () => {
  it('sees a drop from https to http and a circle', async () => {
    const to: Record<string, string> = { 'http://a.com/': 'https://a.com/', 'https://a.com/': 'http://a.com/x?token=abc', 'http://a.com/x?token=abc': 'http://a.com/' }
    const c = await followChain('http://a.com/', (async (u: string) => new Response(null, { status: 302, headers: { location: to[u] } })) as unknown as typeof fetch)
    expect(c.loop).toBe(true)
    const f = chainFindings(c)
    expect(f.map((x) => x.severity)).toContain('medium')
    expect(JSON.stringify(f)).not.toContain('abc')
  })
})

describe('digging deeper in the domain check', () => {
  it('looks for copies beside real files, never beside libraries', () => {
    const v = variantsOf(['/admin/config.php', 'js/jquery-3.min.js', '../etc/passwd', 'img/a.png'])
    expect(v).toContain('admin/config.php.bak')
    expect(v).toContain('admin/.config.php.swp')
    expect(v.every((p) => p.startsWith('admin/'))).toBe(true)
  })
  it('learns the folders a site uses from addresses seen for it', () => {
    const f = ownFolders(['https://shop.example.com/portal/v2/a.php', '/portal/b', '/images/x.png', 'https://other.com/secret/x'], 'shop.example.com')
    expect(f).toContain('portal')
    expect(f).toContain('portal/v2')
    expect(f).not.toContain('secret')
    expect(f).not.toContain('images')
  })
  it('builds GitHub searches only for public domains', () => {
    expect(leakSearches('example.com')[0].url).toContain('https://github.com/search?type=code&q=%22example.com%22')
    expect(leakSearches('shop.test')).toEqual([])
    expect(leakSearches('a"b.com')).toEqual([])
  })
})

describe('secrets in old commits', () => {
  it('reads what the real Betterleaks 2 writes for a Git history', () => {
    const real = JSON.stringify({ schema_version: '1', findings: [{ rule_id: 'aws-access-token', description: 'An AWS key pair.', confidence: 'high', location: { path: 'config.ini', start_line: 1, end_line: 1 } }], scan: {} })
    expect(parseBetterleaks(real, '/tmp/repo')).toEqual(['[Betterleaks] config.ini:1 aws-access-token: An AWS key pair.'])
  })
})

describe('several targets at once', () => {
  it('takes a list on your own network, and only one machine on the internet', async () => {
    expect(await targetsOf('192.168.1.5, 192.168.1.9 192.168.1.20 - 21', false)).toEqual(['192.168.1.5', '192.168.1.9', '192.168.1.20', '192.168.1.21'])
    await expect(targetsOf('192.168.1.5, 8.8.8.8', true)).rejects.toThrow(/one machine at a time/)
  })
})
