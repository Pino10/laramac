/**
 * Two review methods that ship with Laramac: a first security review, and the retest of a new version.
 * They are part of the app, so an update of Laramac updates them too.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { SkillItem } from './seckit/skillplan'
import review from './skills/full-code-review.md?raw'
import retest from './skills/full-code-retest.md?raw'

const SHIPPED = [
  { name: 'full-code-review', title: 'Full code review, with evidence', about: 'A first review: evidence for every finding, Confirmed or Possible, and what to do about it.', text: review },
  { name: 'full-code-retest', title: 'Retest a new version', about: 'A new version of something already reviewed: is each finding fixed, partly fixed or still open.', text: retest }
]
const NOTE = '\n> In a Laramac review you only read. Keep the rules about evidence and judging, and leave out any step that runs code or writes files.\n'

export const shippedSkill = (md: string): string => md.replace(/^(---\n[\s\S]*?\n---\n)/, `$1${NOTE}`)
export const shippedNames = SHIPPED.map((s) => s.name)

export function writeShippedSkills(pluginRoot: string): void {
  for (const s of SHIPPED) {
    mkdirSync(join(pluginRoot, 'skills', s.name), { recursive: true })
    writeFileSync(join(pluginRoot, 'skills', s.name, 'SKILL.md'), shippedSkill(s.text))
  }
}

export const shippedItems = (pluginRoot: string): SkillItem[] => SHIPPED.map((s) => ({ id: `own:${s.name}`, name: s.title, source: 'Laramac', about: s.about, guides: 0, kind: 'skill', dir: join(pluginRoot, 'skills', s.name) }))
