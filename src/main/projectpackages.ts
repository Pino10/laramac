import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { OutdatedPackage, PackageAdvisory, ProjectPackage } from '../shared/types'

/**
 * The packages a project asks for, the versions installed, what is newer and which have a published security
 * warning. Everything here only reads files and reports: nothing from the project is run.
 */
type Manager = ProjectPackage['manager']
type Json = Record<string, unknown>

function readJson(file: string): Json | null {
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as unknown
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Json) : null
  } catch {
    return null
  }
}

const NAME: Record<Manager, RegExp> = { npm: /^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i, composer: /^[a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*$/i }
const keys = (v: unknown, manager: Manager): string[] => (v && typeof v === 'object' ? Object.keys(v).filter((n) => NAME[manager].test(n)) : [])
const bare = (v: unknown): string | null => (typeof v === 'string' ? v.replace(/^v/, '') : null)

/** Direct packages with their installed versions, straight from the project's own files. */
export function declaredPackages(dir: string): ProjectPackage[] {
  const out: ProjectPackage[] = []
  const add = (name: string, manager: Manager, installed: string | null, dev: boolean): void =>
    void out.push({ name, manager, installed, latest: null, safe: null, status: 'unknown', dev, abandoned: false, advisories: [] })

  const composer = readJson(join(dir, 'composer.json'))
  if (composer) {
    const lock = readJson(join(dir, 'composer.lock'))
    const locked = new Map<string, string>()
    for (const p of [...((lock?.packages as Json[]) ?? []), ...((lock?.['packages-dev'] as Json[]) ?? [])]) if (typeof p?.name === 'string') locked.set(p.name, bare(p.version) ?? '')
    for (const [field, dev] of [['require', false], ['require-dev', true]] as const) for (const name of keys(composer[field], 'composer')) add(name, 'composer', locked.get(name) ?? null, dev)
  }
  const pkg = readJson(join(dir, 'package.json'))
  if (pkg) {
    for (const [field, dev] of [['dependencies', false], ['devDependencies', true]] as const)
      for (const name of keys(pkg[field], 'npm')) add(name, 'npm', bare(readJson(join(dir, 'node_modules', name, 'package.json'))?.version), dev)
  }
  return out.sort((a, b) => a.manager.localeCompare(b.manager) || a.name.localeCompare(b.name))
}

const SEVERITY = ['critical', 'high', 'medium', 'low'] as const
const severity = (v: unknown): PackageAdvisory['severity'] => {
  const s = String(v ?? '').toLowerCase()
  return s === 'moderate' ? 'medium' : ((SEVERITY as readonly string[]).includes(s) ? (s as PackageAdvisory['severity']) : 'unknown')
}
const link = (v: unknown): string | null => (typeof v === 'string' && v.startsWith('https://') ? v : null)

/** `composer audit --format=json`: advisories by package name (an empty list when there are none). */
export function parseComposerAudit(json: string): Map<string, PackageAdvisory[]> | null {
  try {
    const j = JSON.parse(json) as { advisories?: Record<string, Json[] | Record<string, Json>> }
    if (!j || typeof j.advisories !== 'object') return null
    const out = new Map<string, PackageAdvisory[]>()
    for (const [name, list] of Object.entries(j.advisories)) {
      if (!NAME.composer.test(name)) continue
      out.set(
        name,
        Object.values(list).map((a) => ({ id: String(a.advisoryId ?? a.cve ?? ''), title: String(a.title ?? 'Security warning').slice(0, 200), link: link(a.link), severity: severity(a.severity) }))
      )
    }
    return out
  } catch {
    return null
  }
}

/** `npm audit --json`: only warnings about a package the project names itself or one of its parts. */
export function parseNpmAudit(json: string): Map<string, PackageAdvisory[]> | null {
  try {
    const j = JSON.parse(json) as { vulnerabilities?: Record<string, { severity?: string; via?: unknown[] }> }
    if (!j || typeof j.vulnerabilities !== 'object') return null
    const out = new Map<string, PackageAdvisory[]>()
    for (const [name, v] of Object.entries(j.vulnerabilities)) {
      const own = (v.via ?? []).filter((a): a is Json => !!a && typeof a === 'object')
      const list = own.map((a) => ({ id: String(a.source ?? ''), title: String(a.title ?? 'Security warning').slice(0, 200), link: link(a.url), severity: severity(a.severity) }))
      out.set(name, list.length ? list : [{ id: '', title: `Uses a package with a security warning (${(v.via ?? []).slice(0, 3).join(', ')})`, link: null, severity: severity(v.severity) }])
    }
    return out
  } catch {
    return null
  }
}

/** Puts the newer versions and warnings next to each declared package. A missing report stays "unknown". */
export function mergePackages(
  declared: ProjectPackage[],
  outdated: Record<Manager, OutdatedPackage[] | null>,
  audits: Record<Manager, Map<string, PackageAdvisory[]> | null>
): ProjectPackage[] {
  return declared.map((p) => {
    const report = outdated[p.manager]
    const newer = report?.find((o) => o.name === p.name)
    const advisories = audits[p.manager]?.get(p.name) ?? []
    if (!report || !p.installed) return { ...p, advisories }
    if (!newer) return { ...p, latest: p.installed, status: 'current', advisories }
    const latest = bare(newer.latest)
    const wanted = bare(newer.wanted)
    const safe = wanted && wanted !== p.installed ? wanted : null
    return { ...p, latest, safe, status: newer.major ? 'major' : latest && latest !== p.installed ? 'update' : 'current', abandoned: !!newer.abandoned, advisories }
  })
}

/** Composer moves a package to require-dev or out of it depending on the flag, so split by where it lives now. */
export function composerRequireGroups(dir: string, wanted: { name: string; latest: string }[]): { dev: boolean; specs: string[] }[] {
  const dev = new Set(keys(readJson(join(dir, 'composer.json'))?.['require-dev'], 'composer'))
  return [false, true]
    .map((isDev) => ({
      dev: isDev,
      specs: wanted.filter((w) => dev.has(w.name) === isDev && /^v?\d+(\.\d+)*$/.test(w.latest)).map((w) => `${w.name}:^${w.latest.replace(/^v/, '')}`)
    }))
    .filter((g) => g.specs.length)
}
