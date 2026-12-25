/**
 * What the facts of a Linux server show by fixed rules, with or without an AI: who else is root, files
 * that should not be writable or run as root, updates that wait for a person, and databases that Docker
 * or Redis leave open. Each finding quotes the line it rests on, and never a password.
 */
import { createHash } from 'crypto'
import type { ReconSeverity, ServerFinding } from '../../shared/types'

const id = (s: string): string => `f-${createHash('sha1').update(s).digest('hex').slice(0, 10)}`
const sections = (out: string): Map<string, string[]> => {
  const m = new Map<string, string[]>()
  let cur: string[] = []
  for (const raw of out.split(/\r?\n/)) {
    const h = /^#([a-z0-9-]+)$/.exec(raw.trim())
    if (h) m.set(h[1], (cur = []))
    else if (raw.trim()) cur.push(raw.trim())
  }
  return m
}
const some = (l: string[]): string => `${l.slice(0, 6).join(', ')}${l.length > 6 ? ` and ${l.length - 6} more` : ''}`
const DB_PORTS: Record<string, string> = { 3306: 'MySQL', 5432: 'PostgreSQL', 6379: 'Redis', 27017: 'MongoDB', 9200: 'Elasticsearch', 11211: 'Memcached', 1433: 'SQL Server' }

export function fromFacts(out: string): ServerFinding[] {
  const s = sections(out)
  const found: ServerFinding[] = []
  const add = (key: string, severity: ReconSeverity, title: string, what: string, seen: string, check: string, command?: string): void => {
    found.push({ id: id(key), source: 'accounts and files', severity, status: 'confirmed', title, what, seen, check, ...(command ? { command } : {}) })
  }
  const lines = (k: string): string[] => s.get(k) ?? []

  const roots = lines('people-with-a-shell').filter((l) => / uid=0$/.test(l) && !/^root /.test(l))
  if (roots.length) add('uid0', 'high', 'Another account has full root rights', 'An account with number 0 is root under another name. Attackers add one to get back in.', some(roots), 'If you did not make it, treat the server as broken into.')

  const temp = lines('unusual-root-programs').filter((l) => /^\/(tmp|var\/tmp|home)\//.test(l))
  if (temp.length) add('suid', 'high', 'A program in a temporary or home folder runs as root', 'Whoever starts it gets root rights. This is a common way to keep control of a server.', some(temp), 'Find out who made it. If nobody can say, remove the right and look further.', `sudo chmod u-s '${temp[0].replace(/'/g, "'\\''")}'`)

  const open = lines('anyone-can-write-in-the-web-folder').filter((l) => l.startsWith('/'))
  if (open.length) add('writable', 'medium', 'Anyone on the server can change files of your website', 'One weak program or account is then enough to plant code in the site.', some(open), 'Give write access only to the account the site runs as, then run the scan again.', `sudo chmod o-w '${open[0].replace(/'/g, "'\\''")}'`)

  const auto = lines('automatic-updates')
  if (auto.length && !auto.some((l) => /Unattended-Upgrade\s+"1"/.test(l) || l === 'enabled'))
    add('auto', 'low', 'Security updates do not install by themselves', 'Fixes wait until somebody remembers them.', some(auto), 'Run the scan again afterwards.', 'sudo apt install unattended-upgrades && sudo dpkg-reconfigure -plow unattended-upgrades')

  for (const l of lines('containers')) {
    const hit = [...l.matchAll(/(?:0\.0\.0\.0|\[::\]|::):(\d+)->(\d+)\/tcp/g)].find((m) => DB_PORTS[m[2]])
    if (hit) add(`docker-${hit[1]}`, 'high', `Docker opens ${DB_PORTS[hit[2]]} to every network, on port ${hit[1]}`, 'Docker writes its own firewall rules, so UFW does not stop this.', l.slice(0, 200), `Publish it as 127.0.0.1:${hit[1]}:${hit[2]} and start the container again.`)
  }

  const redis = lines('databases').find((l) => /^protected-mode\s+no\b/i.test(l))
  if (redis) add('redis-protected', 'medium', 'Redis has its protection switched off', 'Without a password it then answers anybody who reaches it.', redis, 'Turn protected-mode on, or set a password and keep it on 127.0.0.1.')

  const failed = Number(lines('signins-that-failed')[0])
  if (failed >= 500 && lines('sshd-effective').some((l) => /^passwordauthentication yes/i.test(l)))
    add('guessing', 'medium', 'Somebody is guessing passwords, and passwords are accepted', 'Given enough tries, a weak password falls.', `${failed} failed password sign-ins in the last day`, 'Sign in with keys only, and turn password sign-in off once your key works.')
  return found
}
