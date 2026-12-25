/**
 * "Safe" or "might break your PDFs": what a package update means for YOUR code. Laramac looks at
 * what the package offers (its classes) and where your own files use them. It only reads files.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import type { PackageRisk } from '../shared/types'
import { listSourceFiles } from './review'

const TOPICS: [RegExp, string][] = [
  [/barcode|qr-?code/i, 'barcodes and QR codes'],
  [/pdf|fpdi|mpdf|snappy/i, 'your PDFs'],
  [/mail|swift|postmark|sendgrid|resend/i, 'your emails'],
  [/stripe|paypal|cashier|braintree|mollie|payment/i, 'payments'],
  [/jwt|oauth|passport|sanctum|socialite|fortify|auth|saml|webauthn|2fa|totp/i, 'sign-in'],
  [/excel|spreadsheet|csv/i, 'your spreadsheets'],
  [/image|imagick|sharp|gd-|media/i, 'images'],
  [/chart|graph/i, 'charts'],
  [/doctrine|eloquent|database|mysql|pg|sequelize|prisma|typeorm|mongoose|redis/i, 'your database'],
  [/guzzle|axios|http-client|curl/i, 'calls to other services'],
  [/laravel\/framework|symfony\/(framework|http-kernel)|codeigniter|^next$|^nuxt$|^react$|^vue$|^svelte$|^@angular\/core$/i, 'the whole app'],
  [/vite|webpack|rollup|esbuild|tailwind|postcss|sass/i, 'how the site is built'],
  [/phpunit|pest|jest|vitest|mocha|cypress|playwright/i, 'your tests, not the live site']
]
export const topicOf = (name: string): string | null => TOPICS.find(([re]) => re.test(name))?.[1] ?? null

const strip = (php: string): string => php.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|#(?!\[)).*$/gm, '')

/** Classes, interfaces, traits and enums in a package, with their namespace. */
export function classesIn(dir: string, max = 4000): Set<string> {
  const out = new Set<string>()
  let files = 0
  const walk = (d: string, depth: number): void => {
    if (depth > 10 || files > max) return
    let names: string[]
    try {
      names = readdirSync(d)
    } catch {
      return
    }
    for (const n of names) {
      const p = join(d, n)
      let st
      try {
        st = statSync(p)
      } catch {
        continue
      }
      if (st.isDirectory()) {
        if (!/^(tests?|examples?|docs?|vendor|node_modules|\.git)$/i.test(n)) walk(p, depth + 1)
      } else if (/\.(php|inc)$/.test(n) && st.size < 3_000_000 && ++files <= max) {
        const t = strip(readFileSync(p, 'utf8'))
        const ns = /^\s*namespace\s+([\w\\]+)\s*[;{]/m.exec(t)?.[1]
        for (const m of t.matchAll(/^\s*(?:(?:abstract|final|readonly)\s+)*(?:class|interface|trait|enum)\s+(\w+)/gm)) out.add(ns ? `${ns}\\${m[1]}` : m[1])
      }
    }
  }
  walk(dir, 0)
  return out
}

export interface Use {
  symbol: string
  files: string[]
}

/** Which of these classes your own PHP files mention, and where. */
export function phpUses(root: string, classes: Set<string>, files = listSourceFiles(root).filter((f) => f.endsWith('.php'))): Use[] {
  const global = new Set([...classes].filter((c) => !c.includes('\\')))
  const spaced = new Map([...classes].filter((c) => c.includes('\\')).map((c) => [c.toLowerCase(), c]))
  const roots = new Set([...spaced.values()].map((c) => c.split('\\')[0]))
  const uses = new Map<string, Set<string>>()
  const add = (s: string, f: string): void => void uses.set(s, (uses.get(s) ?? new Set()).add(f))
  for (const f of files) {
    let t: string
    try {
      t = strip(readFileSync(join(root, f), 'utf8'))
    } catch {
      continue
    }
    if (global.size)
      for (const m of t.matchAll(/\b(?:new|extends|instanceof|implements)\s+\\?([A-Za-z_]\w*)|\bclass_exists\(\s*['"]\\{0,2}([A-Za-z_]\w*)['"]|(?<![\w\\$>:])\\?([A-Za-z_]\w*)::/g)) {
        const c = m[1] ?? m[2] ?? m[3]
        if (global.has(c)) add(c, f)
      }
    if ([...roots].some((r) => t.includes(`${r}\\`)))
      for (const m of t.matchAll(/\\?([A-Z]\w*(?:\\{1,2}\w+)+)/g)) {
        const c = spaced.get(m[1].replace(/\\\\/g, '\\').toLowerCase())
        if (c) add(c, f)
      }
  }
  return [...uses].map(([symbol, set]) => ({ symbol, files: [...set].sort() }))
}

/** Files that import an npm package. */
export function npmUses(root: string, name: string): string[] {
  const q = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const re = new RegExp(`(?:from\\s+|import\\s+|import\\(\\s*|require\\(\\s*|@import\\s+|@plugin\\s+)['"]${q}(?:/[^'"]*)?['"]`)
  return listSourceFiles(root)
    .filter((f) => /\.(m?[jt]sx?|cjs|vue|svelte|astro)$/.test(f))
    .filter((f) => {
      try {
        return re.test(readFileSync(join(root, f), 'utf8'))
      } catch {
        return false
      }
    })
}

export function judge(o: { name: string; jump: 'major' | 'minor' | 'patch'; files: string[]; dev?: boolean; warned?: boolean }): PackageRisk {
  const topic = topicOf(o.name)
  const where = o.files.length ? `${o.files.slice(0, 3).join(', ')}${o.files.length > 3 ? ` and ${o.files.length - 3} more` : ''}` : ''
  const fix = o.warned ? ' It also closes a known security problem, so do not leave it long.' : ''
  if (o.dev && o.jump === 'major') return { level: 'care', title: 'Only affects development', text: `Visitors never touch this package.${fix}`, files: o.files }
  if (o.jump !== 'major') return { level: 'safe', title: 'Safe', text: `A small update that keeps the same features.${fix}`, files: o.files }
  if (!o.files.length) return { level: 'care', title: 'Probably fine', text: `A big jump, but none of your own files use it directly.${fix}`, files: [] }
  return { level: 'risk', title: topic ? `Might break ${topic}` : 'Might break something', text: `A big jump, and ${o.files.length} of your files ${o.files.length === 1 ? 'uses' : 'use'} it: ${where}. Try it on a copy first.${fix}`, files: o.files }
}

/** The verdict for one package of a site. */
export function packageRisk(root: string, p: { name: string; manager: 'composer' | 'npm'; jump: 'major' | 'minor' | 'patch'; dev?: boolean; warned?: boolean }): PackageRisk {
  if (p.jump !== 'major') return judge({ ...p, files: [] })
  const dir = join(root, 'vendor', p.name)
  const files = p.manager === 'npm' ? npmUses(root, p.name) : existsSync(dir) ? [...new Set(phpUses(root, classesIn(dir)).flatMap((u) => u.files))] : []
  return judge({ ...p, files })
}

/** What your code uses that the new version no longer has. This is what breaks a page. */
export function goneClasses(root: string, before: Set<string>, after: Set<string>): Use[] {
  const lost = new Set([...before].filter((c) => !after.has(c)))
  return lost.size ? phpUses(root, lost) : []
}
