import type { CheckupItem } from '../../shared/types'

/**
 * A server check-up: one fixed command that only reads, then plain answers. Nothing typed by a
 * person is ever part of the command, and nothing on the server changes.
 */
export const CHECKUP_COMMAND = [
  "echo '#os'; . /etc/os-release 2>/dev/null; echo \"$PRETTY_NAME\"",
  "echo '#reboot'; [ -f /var/run/reboot-required ] && echo yes",
  "echo '#updates'; if command -v apt-get >/dev/null; then apt-get -s -o Debug::NoLocking=true upgrade 2>/dev/null | grep '^Inst' | head -300; elif command -v dnf >/dev/null; then dnf -q --cacheonly updateinfo list --security 2>/dev/null | head -300 | sed 's/^/Inst -security /'; fi",
  "echo '#cansee'; command -v systemctl >/dev/null && systemctl list-units >/dev/null 2>&1 && echo services; (command -v apt-get || command -v dnf) >/dev/null && echo updates; [ -r /etc/ssh/sshd_config ] && echo sshd",
  "echo '#failed'; systemctl --failed --no-legend --plain 2>/dev/null | awk '{print $1}' | head -20",
  "echo '#disks'; df -Pk -x tmpfs -x devtmpfs -x squashfs -x overlay 2>/dev/null | tail -n +2",
  "echo '#inodes'; df -Pi / 2>/dev/null | tail -n 1",
  "echo '#ports'; (ss -Hltn 2>/dev/null || netstat -ltn 2>/dev/null | tail -n +3) | awk '{for(i=1;i<=NF;i++) if ($i ~ /:[0-9]+$/) {print $i; break}}' | sort -u | head -80",
  "echo '#sshd'; grep -hiE '^[[:space:]]*(PermitRootLogin|PasswordAuthentication|PermitEmptyPasswords)[[:space:]]' /etc/ssh/sshd_config.d/*.conf /etc/ssh/sshd_config 2>/dev/null",
  "echo '#certs'; for d in $(grep -rhsE '^[[:space:]]*(ssl_certificate|SSLCertificateFile)[[:space:]]' /etc/nginx /etc/apache2 /etc/httpd 2>/dev/null | awk '{print $2}' | tr -d ';\"' | sort -u | head -20); do e=$(openssl x509 -enddate -noout -in \"$d\" 2>/dev/null | cut -d= -f2); [ -n \"$e\" ] && echo \"$(date -d \"$e\" +%s 2>/dev/null) $d\"; done",
  "echo '#now'; date +%s",
  "echo '#firewall'; (systemctl is-active ufw firewalld nftables 2>/dev/null; grep -hs '^ENABLED=' /etc/ufw/ufw.conf) | tr '\\n' ' '",
  "echo; echo '#fail2ban'; systemctl is-active fail2ban 2>/dev/null",
  "echo '#php'; command -v php >/dev/null && php -r 'echo PHP_VERSION;' 2>/dev/null",
  "echo; echo '#debug'; grep -lsE '^APP_DEBUG=(true|1)' /var/www/*/.env /var/www/html/*/.env /var/www/html/.env /home/*/*/.env 2>/dev/null | head -10",
  "echo '#exposed'; for f in /var/www/html/.env /var/www/html/*/.git/config /var/www/html/*.sql /var/www/html/*/*.sql /var/www/html/*.zip /var/www/html/*/*.zip /var/www/html/*/phpinfo.php /var/www/html/phpinfo.php; do [ -e \"$f\" ] && echo \"$f\"; done | head -20",
  "echo '#end'"
].join('; ')

const PUBLIC_DB: Record<string, string> = { 3306: 'MySQL or MariaDB', 5432: 'PostgreSQL', 6379: 'Redis', 27017: 'MongoDB', 9200: 'Elasticsearch', 11211: 'Memcached', 1433: 'SQL Server', 2375: 'Docker', 5984: 'CouchDB', 9000: 'PHP-FPM' }
/** The oldest PHP still getting security fixes. PHP 8.2 ends on 31 December 2026. */
const phpFloor = (at: number): string => (at >= Date.UTC(2027, 0, 1) / 1000 ? '8.3' : '8.2')

function parts(out: string): Record<string, string[]> {
  const r: Record<string, string[]> = {}
  let cur = ''
  for (const raw of out.split(/\r?\n/)) {
    const m = /^#([a-z0-9]+)$/.exec(raw.trim())
    if (m) r[(cur = m[1])] = []
    else if (cur && raw.trim()) r[cur].push(raw.trim())
  }
  return r
}
const list = (l: string[], n = 5): string => `${l.slice(0, n).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`

/** Turns the output into a list, worst first. The firewall command keeps the port you connect on open, or it would lock you out. A part the account may not read says so instead of passing. */
export function parseCheckup(out: string, sshPort = 22): { os: string; items: CheckupItem[] } {
  const s = parts(out)
  if (!('end' in s)) throw new Error('This server did not answer like a Linux machine, so it could not be checked.')
  const items: CheckupItem[] = []
  const add = (level: CheckupItem['level'], title: string, text: string, fix?: string): void => void items.push({ level, title, text, ...(fix ? { fix } : {}) })
  const now = Number(s.now?.[0]) || Date.now() / 1000

  const sees = (x: string): boolean => !s.cansee || s.cansee.includes(x)
  const unknown: string[] = []

  const upd = s.updates ?? []
  const security = upd.filter((l) => /security/i.test(l))
  const name = (l: string): string => l.split(/\s+/)[1] ?? ''
  if (security.length) add('bad', `${security.length} security ${security.length === 1 ? 'update is' : 'updates are'} waiting`, `${list(security.map(name).filter(Boolean))}. As of the last time the server refreshed its list.`, 'sudo apt update && sudo apt upgrade')
  else if (upd.length) add('care', `${upd.length} ${upd.length === 1 ? 'update is' : 'updates are'} waiting`, 'None of them is marked as a security update.', 'sudo apt update && sudo apt upgrade')
  else if (!sees('updates')) unknown.push('waiting updates')
  else add('good', 'No updates waiting', 'As of the last time the server refreshed its list.')
  if (s.reboot?.length) add('care', 'It needs a restart', 'An update, usually the system’s core, only takes effect after one. Pick a quiet moment.', 'sudo reboot')

  if (s.failed?.length) add('bad', `${s.failed.length} ${s.failed.length === 1 ? 'service has' : 'services have'} failed`, list(s.failed), `systemctl status ${s.failed[0].replace(/[^\w@.:-]/g, '')}`)
  else if (!sees('services')) unknown.push('which services failed')
  else add('good', 'Every service is running as it should', 'Nothing is marked as failed.')

  for (const l of s.disks ?? []) {
    const f = l.split(/\s+/)
    const pct = Number((f[4] ?? '').replace('%', ''))
    if (pct >= 80 && f[5]) add(pct >= 92 ? 'bad' : 'care', `${f[5]} is ${pct}% full`, `${Math.round(Number(f[3]) / 1048576)} GB left. A full disk stops databases and uploads.`, 'sudo du -xh / --max-depth=2 2>/dev/null | sort -h | tail -20')
  }
  const inode = Number(/(\d+)%/.exec(s.inodes?.[0] ?? '')?.[1])
  if (inode >= 85) add('bad', `The disk is running out of file slots (${inode}%)`, 'There may be space left, but too many small files, often old sessions or cache.')

  const open = [...new Set((s.ports ?? []).filter((p) => /^(\*|0\.0\.0\.0|\[::\]|::|\[?::ffff:0\.0\.0\.0\]?):\d+$/.test(p)).map((p) => p.split(':').pop()!))]
  const db = open.filter((p) => PUBLIC_DB[p])
  const wall = (s.firewall ?? []).join(' ')
  const walled = /ENABLED=yes/i.test(wall) || /(^|\s)active/.test(wall.replace(/inactive/g, ''))
  if (db.length) add(walled ? 'care' : 'bad', `${db.map((p) => PUBLIC_DB[p]).join(', ')} ${db.length === 1 ? 'listens' : 'listen'} to the whole network`, `${db.map((p) => `Port ${p}`).join(', ')}. ${walled ? 'A firewall is on and may block it, but it is safer to listen on 127.0.0.1 only.' : 'Nothing here shows a firewall in front. Make it listen on 127.0.0.1 only, and use a Laramac tunnel to reach it.'}`)
  if (!walled) add('care', 'No firewall was seen', 'Your hosting company may have one in front. If not, allow only the ports you use.', `sudo ufw allow ${Math.floor(sshPort)}/tcp && sudo ufw allow 80,443/tcp && sudo ufw enable`)
  if (open.length) add('info', `${open.length} ${open.length === 1 ? 'port is' : 'ports are'} open to the network`, open.sort((a, b) => Number(a) - Number(b)).join(', '))

  // sshd uses the first value it reads, and the .d files are read first.
  const ssh = new Map<string, string>()
  for (const l of s.sshd ?? []) {
    const [k, v] = l.split(/\s+/)
    if (k && v && !ssh.has(k.toLowerCase())) ssh.set(k.toLowerCase(), v.toLowerCase())
  }
  if (ssh.get('permitemptypasswords') === 'yes') add('bad', 'SSH accepts empty passwords', 'Set PermitEmptyPasswords to no.')
  if (ssh.get('permitrootlogin') === 'yes') add('care', 'The root account can sign in over SSH', 'Use your own account and sudo. Set PermitRootLogin to no or prohibit-password.')
  if (!sees('sshd')) unknown.push('the SSH sign-in settings')
  else if (ssh.get('passwordauthentication') !== 'no') add('care', 'SSH accepts passwords', `Keys are much safer, because passwords can be guessed.${s.fail2ban?.[0] === 'active' ? ' Fail2ban is on, which helps.' : ' Fail2ban, which blocks repeated guesses, is not running.'}`)
  else add('good', 'SSH only accepts keys', 'Password guessing does not work here.')

  for (const l of s.certs ?? []) {
    const m = /^(\d+)\s+(.+)$/.exec(l)
    if (!m) continue
    const days = Math.floor((Number(m[1]) - now) / 86400)
    const which = m[2].split('/').slice(-2).join('/')
    if (days < 0) add('bad', 'A certificate has expired', `${which} ended ${-days} ${days === -1 ? 'day' : 'days'} ago, so browsers show a warning.`, 'sudo certbot renew')
    else if (days < 21) add(days < 8 ? 'bad' : 'care', `A certificate ends in ${days} ${days === 1 ? 'day' : 'days'}`, which, 'sudo certbot renew --dry-run')
    else add('good', `Certificate fine for ${days} days`, which)
  }
  const php = s.php?.[0]
  if (php && /^\d+\.\d+/.test(php)) {
    const [a, b] = php.split('.').map(Number)
    const [x, y] = phpFloor(now).split('.').map(Number)
    if (a < x || (a === x && b < y)) add('bad', `PHP ${php} no longer gets security fixes`, `Move to PHP ${phpFloor(now)} or newer. Try your site on that version in Laramac first.`)
    else add('good', `PHP ${php} still gets security fixes`, '')
  }
  if (s.debug?.length) add('bad', 'Debug mode is on for a live app', `${list(s.debug)}. Visitors can see passwords and code when something fails. Set APP_DEBUG=false.`)
  if (s.exposed?.length) add('bad', 'Files that should not be in a web folder', `${list(s.exposed)}. Check whether a visitor can open them, and move them out.`)
  if (unknown.length) add('info', 'Some things could not be read', `This account may not see ${unknown.join(', ')}. That does not mean they are fine.`)
  const rank = { bad: 0, care: 1, info: 2, good: 3 }
  return { os: s.os?.[0] ?? 'Linux', items: items.sort((a, b) => rank[a.level] - rank[b.level]) }
}
