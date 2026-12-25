import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'

/** The kinds of project Laramac Code has a set of extensions for. */
export const PACKS = ['php', 'laravel', 'js', 'vue', 'python', 'go', 'rust', 'java', 'csharp', 'docker'] as const
export type Pack = (typeof PACKS)[number]
export const PACK_NAMES: Record<Pack, string> = { php: 'PHP', laravel: 'Laravel', js: 'JavaScript and TypeScript', vue: 'Vue', python: 'Python', go: 'Go', rust: 'Rust', java: 'Java', csharp: 'C# and .NET', docker: 'Docker' }

const text = (f: string): string => {
  try {
    return readFileSync(f, 'utf8').slice(0, 200_000)
  } catch {
    return ''
  }
}

/** What a project is made of, from the files at its top and one folder down (an API next to its front end). */
export function packsOf(root: string): Pack[] {
  const out = new Set<Pack>()
  const look = (dir: string, deeper: boolean): void => {
    let names: { name: string; dir: boolean }[]
    try {
      names = readdirSync(dir, { withFileTypes: true }).slice(0, 600).map((e) => ({ name: e.name, dir: e.isDirectory() }))
    } catch {
      return
    }
    const has = (re: RegExp): boolean => names.some((n) => !n.dir && re.test(n.name))
    if (has(/^composer\.json$|\.php$/)) out.add('php')
    if (existsSync(join(dir, 'artisan')) || /"laravel\/framework"/.test(text(join(dir, 'composer.json')))) out.add('laravel')
    if (has(/^package\.json$|^tsconfig\.json$/)) out.add('js')
    if (/"(vue|nuxt)"\s*:/.test(text(join(dir, 'package.json')))) out.add('vue')
    if (has(/^(pyproject\.toml|requirements.*\.txt|setup\.py|manage\.py|Pipfile)$/)) out.add('python')
    if (has(/^go\.mod$/)) out.add('go')
    if (has(/^Cargo\.toml$/)) out.add('rust')
    if (has(/^(pom\.xml|build\.gradle(\.kts)?)$/)) out.add('java')
    if (has(/\.(csproj|sln|slnx)$/)) out.add('csharp')
    if (has(/^(Dockerfile|(docker-)?compose(\..+)?\.ya?ml)$/i)) out.add('docker')
    if (deeper) for (const n of names.filter((x) => x.dir && !/^(\.|node_modules$|vendor$|storage$|public$|dist$|build$)/.test(x.name)).slice(0, 40)) look(join(dir, n.name), false)
  }
  look(root, true)
  return PACKS.filter((p) => out.has(p))
}
