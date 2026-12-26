/** Why a server finding matters and where it comes from, in plain words, for the screen and the report. */
import type { ServerFinding, ServerPackage } from './types'

const WHY: [RegExp, string][] = [
  [/root.*(sign|log|password|ssh)|(sign|log|ssh).*root/i, 'root can do anything on the server. If strangers may try to sign in as root, one guessed or stolen password gives them everything, with no second step.'],
  [/password/i, 'Passwords can be guessed or reused from another leak. Attackers try thousands of them automatically against every server on the internet.'],
  [/firewall|ufw/i, 'Without a firewall, every program that listens can be reached by anyone, including ones you never meant to publish.'],
  [/fail2ban|guess/i, 'Without a limit, somebody can keep trying passwords day and night until one works.'],
  [/update|published problem|out of date|support/i, 'A published problem has instructions that anyone can read. Scanners look for unpatched servers within days of the announcement.'],
  [/certificate|https|tls|ssl/i, 'Without a good certificate, visitors see warnings, and anyone on the way can read or change what is sent.'],
  [/mysql|mariadb|postgres|redis|mongo|database|elastic|memcached/i, 'A database holds the data itself. When the network can reach it, a weak or missing password is the only thing left in the way.'],
  [/writ|permission|777|runs as root|temporary/i, 'When the wrong account can change a file, one small break-in grows into control of the site or the whole server.'],
  [/docker|container/i, 'Docker goes around the normal firewall, and whoever controls Docker controls the server.'],
  [/debug|\.env|web folder|listing|version/i, 'It tells strangers how the site is built, or hands them its secrets, which is what they need for the next step.'],
  [/disk|space|memory|log/i, 'When a server runs out of room or keeps no record, it stops working, or nobody can tell what happened.'],
  [/telnet|ftp|smb|file sharing/i, 'These are old or internal services. Strangers on the internet should not be able to talk to them at all.']
]

const FROM: Record<ServerFinding['source'], string> = {
  settings: 'The server’s own settings, read over SSH.',
  'accounts and files': 'The accounts, files and programs on the server, read over SSH.',
  'system packages': 'The list of installed programs, compared with the published problems (OSV and CISA).',
  'app packages': 'The package list of an app on the server, compared with the published problems (OSV).',
  'reached from outside': 'A knock on the port from this Mac: it answered.',
  AI: 'The AI read the facts and pointed at this. A second look could not prove it wrong.'
}

export interface Explained {
  why: string
  from: string
  cves: { id: string; url: string }[]
  packages: ServerPackage[]
}

export function explain(f: ServerFinding, packages: ServerPackage[] = []): Explained {
  const mine = packages.filter((p) => (f.source === 'system packages' ? !p.app && f.title.startsWith(`${p.name} has `) : f.source === 'app packages' ? !!p.app && f.title.startsWith(`${p.app} uses ${p.name} ${p.version},`) : false))
  const ids = [...new Set([...mine.flatMap((p) => p.ids), ...(`${f.title} ${f.what} ${f.seen}`.match(/CVE-\d{4}-\d{4,7}/g) ?? [])])]
  const about = `${f.title} ${f.source.includes('packages') ? 'published problem' : ''}`
  return {
    why: f.why || (f.source.includes('packages') ? WHY[4][1] : WHY.find(([re]) => re.test(about))?.[1]) || 'It makes the server easier to break into, or harder to notice when somebody has.',
    from: FROM[f.source],
    cves: ids.filter((i) => /^[A-Z]+-/.test(i)).map((id) => ({ id, url: id.startsWith('CVE') ? `https://nvd.nist.gov/vuln/detail/${id}` : `https://osv.dev/vulnerability/${id}` })),
    packages: mine
  }
}
