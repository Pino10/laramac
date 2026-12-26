import type { ReconSeverity, ServerPackage } from '../../shared/types'

/**
 * Which programs on a server have a published security problem. The server only lists what is installed.
 * The names and versions are then looked up in OSV, Google's open list, from this Mac: nothing is
 * installed on the server, and OSV is not told which server asked.
 */

/** Source package names and versions, with the system they belong to. Fixed, and it only reads. */
export const PACKAGES_COMMAND = [
  "echo '#system'; . /etc/os-release 2>/dev/null; echo \"$ID|$VERSION_ID|$ID_LIKE\"",
  "echo '#packages'; if command -v dpkg-query >/dev/null 2>&1; then dpkg-query -W -f='${db:Status-Status}|${source:Package}|${source:Version}|${Package}\\n' 2>/dev/null | sort -u; elif command -v rpm >/dev/null 2>&1; then rpm -qa --qf 'installed|%{NAME}|%|EPOCH?{%{EPOCH}:}|%{VERSION}-%{RELEASE}|%{NAME}\\n' 2>/dev/null | sort -u; elif command -v apk >/dev/null 2>&1; then apk info -v 2>/dev/null | sed -E 's/^(.+)-([0-9][^-]*-r[0-9]+)$/installed|\\1|\\2|\\1/'; fi",
  "echo '#locks'; find /var/www /srv /opt /home /usr/share/nginx -xdev -maxdepth 6 \\( -name node_modules -o -name vendor -o -name .git -o -name .cache \\) -prune -o -type f \\( -name composer.lock -o -name package-lock.json -o -name yarn.lock -o -name pnpm-lock.yaml -o -name requirements.txt -o -name Pipfile.lock -o -name poetry.lock -o -name Gemfile.lock -o -name go.mod \\) -size -3000k -print 2>/dev/null | head -25",
  "echo '#end'"
].join('; ')

/** The name OSV uses for this system, or null when it has no list for it. */
export function ecosystemOf(id: string, version: string): string | null {
  const v = version.split('.')
  if (id === 'ubuntu' && v.length >= 2) return `Ubuntu:${v[0]}.${v[1]}${Number(v[0]) % 2 === 0 && v[1] === '04' ? ':LTS' : ''}`
  if (id === 'debian' && v[0]) return `Debian:${v[0]}`
  if (id === 'almalinux' && v[0]) return `AlmaLinux:${v[0]}`
  if (id === 'rocky' && v[0]) return `Rocky Linux:${v[0]}`
  if (id === 'alpine' && v.length >= 2) return `Alpine:v${v[0]}.${v[1]}`
  return null
}

export interface Installed {
  system: string
  ecosystem: string | null
  packages: { name: string; version: string; programs: string[] }[]
  locks: string[]
}
export function parseInstalled(out: string): Installed {
  const part: Record<string, string[]> = {}
  let cur = ''
  for (const l of out.split(/\r?\n/)) {
    const m = /^#([a-z]+)$/.exec(l.trim())
    if (m) part[(cur = m[1])] = []
    else if (cur && l.trim()) part[cur].push(l.trim())
  }
  const [id = '', version = ''] = (part.system?.[0] ?? '').split('|')
  const by = new Map<string, { name: string; version: string; programs: string[] }>()
  for (const l of part.packages ?? []) {
    const f = l.split('|')
    if (f[0] !== 'installed' || f.length < 4 || !f[1] || !f[2]) continue
    // RPM: the epoch stands apart from the version.
    const [name, ver, program] = f.length >= 5 ? [f[1], `${f[2]}${f[3]}`, f[4]] : [f[1], f[2], f[3]]
    const was = by.get(name)
    // An older kernel kept for safety is not the one in use: the newest of each counts.
    if (!was || compareLoose(ver, was.version) > 0) by.set(name, { name, version: ver, programs: [...(was?.version === ver ? was.programs : []), program] })
    else if (was.version === ver ) was.programs.push(program)
  }
  return { system: `${id} ${version}`.trim(), ecosystem: ecosystemOf(id, version), // Header files of a kernel are not a kernel.
    packages: [...by.values()].filter((p) => !/^linux(-|$)/.test(p.name) || p.name === 'linux-firmware' || p.programs.some((x) => /^(linux-(image|modules|virt|lts)|kernel)/.test(x))), locks: (part.locks ?? []).filter((p) => p.startsWith('/') && !/[\0\r\n]/.test(p)) }
}
/** Good enough to tell the newer of two versions of the same package. */
export function compareLoose(a: string, b: string): number {
  const x = a.split(/[^0-9a-z]+/i)
  const y = b.split(/[^0-9a-z]+/i)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const [p, q] = [x[i] ?? '0', y[i] ?? '0']
    const d = /^\d+$/.test(p) && /^\d+$/.test(q) ? Number(p) - Number(q) : p.localeCompare(q)
    if (d) return d
  }
  return 0
}

// ---------------------------------------------------------------- How bad

/** The CVSS 3 base score, worked out from its vector. */
export function cvss3(vector: string): number | null {
  const m = Object.fromEntries(vector.split('/').slice(1).map((x) => x.split(':')))
  const S = m.S === 'C'
  const av = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[m.AV as 'N']
  const ac = { L: 0.77, H: 0.44 }[m.AC as 'L']
  const pr = { N: 0.85, L: S ? 0.68 : 0.62, H: S ? 0.5 : 0.27 }[m.PR as 'N']
  const ui = { N: 0.85, R: 0.62 }[m.UI as 'N']
  const w = (v: string): number | undefined => ({ H: 0.56, L: 0.22, N: 0 })[v as 'H']
  const [c, i, a] = [w(m.C), w(m.I), w(m.A)]
  if ([av, ac, pr, ui, c, i, a].some((x) => x === undefined)) return null
  const iss = 1 - (1 - c!) * (1 - i!) * (1 - a!)
  const impact = S ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss
  if (impact <= 0) return 0
  const e = 8.22 * av! * ac! * pr! * ui!
  return Math.ceil(Math.min(S ? 1.08 * (impact + e) : impact + e, 10) * 10 - 1e-9) / 10
}
export const severityOfScore = (n: number | null): ReconSeverity => (n === null ? 'medium' : n >= 9 ? 'critical' : n >= 7 ? 'high' : n >= 4 ? 'medium' : 'low')

interface OsvVuln {
  id: string
  summary?: string
  details?: string
  aliases?: string[]
  upstream?: string[]
  severity?: { type: string; score: string }[]
  affected?: { package?: { name?: string; ecosystem?: string }; ranges?: { events?: { introduced?: string; fixed?: string }[] }[] }[]
}
/** The system's own judgement first (it knows how the package was built), then the score, then the words. */
export function severityOf(v: OsvVuln): ReconSeverity {
  const own = v.severity?.find((s) => !s.type.startsWith('CVSS'))?.score.toLowerCase() ?? /^(critical|important|moderate|low)\b/i.exec(v.summary ?? '')?.[1].toLowerCase()
  const word = { critical: 'critical', important: 'high', high: 'high', moderate: 'medium', medium: 'medium', low: 'low', negligible: 'low', untriaged: 'medium' } as const
  if (own && own in word) return word[own as 'high']
  const s = v.severity?.find((x) => x.type === 'CVSS_V3')
  return severityOfScore(s ? cvss3(s.score) : null)
}

type Post = (url: string, body?: unknown) => Promise<unknown>
const post: Post = async (url, body) => {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Laramac' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(40_000) })
  if (!r.ok) throw new Error(`The list of published problems answered ${r.status}.`)
  return r.json()
}
const RANK: ReconSeverity[] = ['critical', 'high', 'medium', 'low', 'info']

/** Looks every package up. Only problems with a fix make the list: for the others there is nothing to do yet. */
export async function lookUp(i: Installed, onLine: (t: string) => void, get: Post = post): Promise<{ packages: ServerPackage[]; waiting: number; skipped: number }> {
  if (!i.ecosystem) return { packages: [], waiting: 0, skipped: 0 }
  const hits: { p: Installed['packages'][number]; ids: string[] }[] = []
  for (let n = 0; n < i.packages.length; n += 500) {
    const part = i.packages.slice(n, n + 500)
    onLine(`Looking up ${n + part.length} of ${i.packages.length} packages`)
    const r = (await get('https://api.osv.dev/v1/querybatch', { queries: part.map((p) => ({ package: { name: p.name, ecosystem: i.ecosystem }, version: p.version })) })) as { results?: { vulns?: { id: string }[] }[] }
    r.results?.forEach((x, k) => x.vulns?.length && hits.push({ p: part[k], ids: x.vulns.map((v) => v.id) }))
  }
  const exploited = new Set<string>()
  await get('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json')
    .then((j) => (j as { vulnerabilities?: { cveID?: string }[] }).vulnerabilities?.forEach((v) => v.cveID && exploited.add(v.cveID)))
    .catch(() => onLine('CISA’s list of problems used in attacks could not be read'))
  // Each problem once. Newest first, and a limit, so an old server does not take an hour.
  const all = [...new Set(hits.flatMap((h) => h.ids))].sort((a, b) => (/(\d{4})-\d+/.exec(b)?.[1] ?? '').localeCompare(/(\d{4})-\d+/.exec(a)?.[1] ?? ''))
  const todo = all.slice(0, 1500)
  const known = new Map<string, OsvVuln>()
  let done = 0
  const queue = [...todo]
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        await get(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`).then((v) => known.set(id!, v as OsvVuln)).catch(() => undefined)
        if (++done % 100 === 0) onLine(`Reading about ${done} of ${todo.length} published problems`)
      }
    })
  )
  const packages: ServerPackage[] = []
  let waiting = 0
  for (const { p, ids } of hits) {
    const fixed: { v: OsvVuln; at: string }[] = []
    let open = 0
    for (const id of ids) {
      const v = known.get(id)
      if (!v) continue
      const at = (v.affected ?? [])
        .filter((a) => a.package?.name === p.name && a.package.ecosystem === i.ecosystem)
        .flatMap((a) => a.ranges ?? [])
        .flatMap((r) => r.events ?? [])
        .flatMap((e) => (e.fixed ? [e.fixed] : []))
        .sort(compareLoose)
        .pop()
      if (at) fixed.push({ v, at })
      else open++
    }
    if (!fixed.length) {
      if (open) waiting++
      continue
    }
    const cves = [...new Set(fixed.flatMap(({ v }) => [...(/CVE-\d+-\d+/.exec(v.id) ?? []), ...(v.upstream ?? []), ...(v.aliases ?? [])].filter((x) => /^CVE-/.test(x))))]
    const hot = cves.filter((c) => exploited.has(c))
    const worst = fixed.map(({ v }) => severityOf(v)).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0]
    const top = fixed.find(({ v }) => severityOf(v) === worst && (v.summary || v.details))?.v
    packages.push({ name: p.name, version: p.version, ids: (cves.length ? [...hot, ...cves.filter((c) => !hot.includes(c))] : fixed.map(({ v }) => v.id)).slice(0, 40), worst: hot.length ? 'critical' : worst, fixedIn: fixed.map((f) => f.at).sort(compareLoose).pop() ?? null, ...(hot.length ? { exploited: true } : {}), summary: (top?.details ?? top?.summary ?? '').replace(/\s+/g, ' ').replace(/^(.{200}\S*)\s[\s\S]*$/, '$1…').slice(0, 240) })
  }
  return { packages: packages.sort((a, b) => RANK.indexOf(a.worst) - RANK.indexOf(b.worst) || b.ids.length - a.ids.length), waiting, skipped: all.length - todo.length }
}

/** Published problems of JavaScript libraries, by name and version. */
export async function lookUpNpm(list: { name: string; version: string }[], get: Post = post): Promise<{ name: string; version: string; ids: string[]; severity: ReconSeverity; fixedIn: string | null; summary: string }[]> {
  const r = (await get('https://api.osv.dev/v1/querybatch', { queries: list.map((p) => ({ package: { name: p.name, ecosystem: 'npm' }, version: p.version })) })) as { results?: { vulns?: { id: string }[] }[] }
  const out: Awaited<ReturnType<typeof lookUpNpm>> = []
  for (const [k, p] of list.entries()) {
    const ids = (r.results?.[k]?.vulns ?? []).slice(0, 25).map((v) => v.id)
    const all = (await Promise.all(ids.map((id) => get(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`).catch(() => null)))).filter((v): v is OsvVuln => !!v)
    if (!all.length) continue
    const top = [...all].sort((a, b) => RANK.indexOf(severityOf(a)) - RANK.indexOf(severityOf(b)))[0]
    // The lowest version that is past every range it is in: a fix of another line does not help here.
    const fixes = all.flatMap((v) => (v.affected ?? []).filter((a) => a.package?.name === p.name).flatMap((a) => (a.ranges ?? []).flatMap((x) => (x.events ?? []).flatMap((e) => (e.fixed && compareLoose(e.fixed, p.version) > 0 ? [e.fixed] : []))).sort(compareLoose).slice(0, 1)))
    out.push({ ...p, ids: [...new Set(all.map((v) => (v.aliases ?? []).find((x) => /^CVE-/.test(x)) ?? v.id))], severity: severityOf(top), fixedIn: fixes.sort(compareLoose).pop() ?? null, summary: (top.summary ?? top.details ?? '').replace(/\s+/g, ' ').replace(/^(.{200}\S*)\s[\s\S]*$/, '$1…').slice(0, 240) })
  }
  return out
}

/** Programs a network scan can recognise by name, as the US list of problems (NVD) knows them. */
const CPE: Record<string, string> = { nginx: 'f5:nginx', apache: 'apache:http_server', 'apache tomcat': 'apache:tomcat', 'microsoft-iis': 'microsoft:internet_information_services', lighttpd: 'lighttpd:lighttpd', php: 'php:php', openssh: 'openbsd:openssh', redis: 'redis:redis', memcached: 'memcached:memcached', mysql: 'oracle:mysql', mariadb: 'mariadb:mariadb', docker: 'docker:docker', elasticsearch: 'elastic:elasticsearch', exim: 'exim:exim', proftpd: 'proftpd:proftpd', vsftpd: 'vsftpd_project:vsftpd', jetty: 'eclipse:jetty', 'filezilla server': 'filezilla-project:filezilla_server', goahead: 'embedthis:goahead' }
let lastNvd = 0
/** What is published about one version of a program. NVD allows five questions in half a minute. */
export async function lookUpProduct(product: string, version: string, get: Post = post, wait = 6500): Promise<{ ids: string[]; total: number; worst: ReconSeverity; exploited: boolean } | null> {
  const cpe = CPE[product.toLowerCase()]
  const v = /^(\d+(?:\.\d+)+)(p\d+)?/.exec(version)
  if (!cpe || !v) return null
  const left = lastNvd + wait - Date.now()
  if (left > 0) await new Promise((r) => setTimeout(r, left))
  lastNvd = Date.now()
  const name = `cpe:2.3:a:${cpe}:${v[1]}:${v[2] ?? '*'}:*:*:*:*:*:*`
  const j = (await get(`https://services.nvd.nist.gov/rest/json/cves/2.0?cpeName=${encodeURIComponent(name)}&isVulnerable&noRejected&resultsPerPage=300`)) as { totalResults?: number; vulnerabilities?: { cve: { id: string; cisaExploitAdd?: string; metrics?: Record<string, { cvssData?: { baseScore?: number } }[]> } }[] }
  const list = (j.vulnerabilities ?? []).map(({ cve }) => ({ id: cve.id, hot: !!cve.cisaExploitAdd, score: Math.max(0, ...Object.entries(cve.metrics ?? {}).filter(([k]) => /V3|V4/.test(k)).flatMap(([, m]) => m.map((x) => x.cvssData?.baseScore ?? 0))) })).sort((a, b) => Number(b.hot) - Number(a.hot) || b.score - a.score)
  if (!list.length) return null
  return { ids: list.slice(0, 20).map((x) => x.id), total: j.totalResults ?? list.length, worst: severityOfScore(Math.max(...list.map((x) => x.score)) || null), exploited: list.some((x) => x.hot) }
}
