/**
 * Extra help for models other than Claude. They are given the same rules and judged by the same
 * evidence, but they do better with a narrow job, a fixed order of work, and examples of what a real
 * finding and a false alarm look like. So the reading is split into three passes, each with its own
 * list, and Laramac puts the lists together.
 */
import { existsSync, writeFileSync } from 'fs'
import { join } from 'path'
import { readJson } from './omegacore'

export interface HuntPass {
  id: 'access' | 'input' | 'platform'
  label: string
  focus: string
}

export const HUNT_PASSES: HuntPass[] = [
  {
    id: 'access',
    label: 'Reading how people sign in and what each one may do',
    focus: `This pass covers ONLY who may do what: sign-in, one-time codes, password reset, sessions, tokens, roles, and whether each action checks that the record belongs to the person asking.
Do it like this:
1. List every route or entry file (for PHP: "grep -rn 'Route::' app/routes", or every .php file in the public folder). Write them to map.md as a table: address, method, who should be allowed, the exact line that checks it.
2. For every row with no checking line, open the file and follow the call. If there is truly no check, it is a candidate.
3. For every action that takes an id (from the address, a form or JSON), find the query that uses it. If the query does not also limit by the signed-in person, their company or their role, it is a candidate.
4. For codes and passwords: how long, how many tries, when they expire, whether they can be used twice, and whether a stranger can lock someone out.`
  },
  {
    id: 'input',
    label: 'Following what people send in to where it is used',
    focus: `This pass covers ONLY what happens to data people send: database queries, commands, templates and pages, files, redirects, and requests the server makes to other addresses.
Do it like this:
1. Search for the dangerous ends first ("grep -rnE" for raw queries, exec, shell_exec, system, eval, unserialize, include with a variable, innerHTML, v-html, dangerouslySetInnerHTML, {!! !!}, file_get_contents, curl, move_uploaded_file, redirect).
2. For each hit, walk backwards to where the value comes from. Only values a person can control count. Name every step with file and line.
3. Look for what stops it on the way: prepared statements, escaping, a fixed list, a type cast. If something stops it, it is not a finding.
4. For uploads and downloads: which types are allowed, where the file goes, whether it can be opened from the web, and whether the name can leave its folder.`
  },
  {
    id: 'platform',
    label: 'Reading payments, settings, secrets and leftovers',
    focus: `This pass covers ONLY money and approvals, settings, secrets, logs, error pages, installers, old copies and packages.
Do it like this:
1. For payments, prices, approvals and anything with steps: is each step checked on the server, can it be repeated or skipped, and does the server trust an amount or a status that came from the browser?
2. Look for installers, setup pages, test pages, backups and old versions that the web server would still serve. Check the server rules (.htaccess, nginx, web.config).
3. Look at settings: debug mode, cookie flags, cross-origin rules, the address used in e-mails (does it come from the visitor's Host header?), and what logs and error pages reveal.
4. Check that the front end and the API agree on names, lengths and addresses.`
  }
]

const HOW = `How to work, step by step:
- Do one small thing at a time: read a file, note what you learned, go on. Do not plan the whole job in your head.
- Save early. Write your JSON file as soon as you have the first entry and add to it as you go, so nothing is lost if you stop.
- Never write from memory. Before you name a file and line, open the file and read that line again with "sed -n '10,30p' app/path".
- After every write, check the file: python3 -m json.tool <file> > /dev/null && echo fine. Repair it until it says fine.

A good entry names the exact line, says who can do it and what they get:
{"id":"F1","title":"Any member can open another member's invoice","severity":"high","file":"app/Http/InvoiceController.php","line":41,"endLine":43,"description":"show() loads the invoice by the id in the address and never checks that it belongs to the signed-in member.","impact":"A member can read other members' names and amounts by changing the number.","recommendation":["Load the invoice through the signed-in member","Answer 404 when it is not theirs"], ...}
A false alarm looks like this, and does not belong in the list: "Uses md5" where md5 only makes a cache name. "Possible SQL injection" where the query uses placeholders. "Missing check" where the route group or a parent class already checks.`

/** What to add to a phase's prompt for a model that is not Claude. */
export function guideFor(phase: 'hunt' | 'prove' | 'recheck', pass?: HuntPass): string {
  if (phase === 'hunt') return `\n\n${HOW}\n\n${pass ? `${pass.focus}\n\nWrite your list to candidates-${pass.id}.json instead of candidates.json, in the same shape, with ids F1, F2 and so on. Other passes cover the rest. Add to map.md, do not replace it.` : ''}`
  if (phase === 'prove') return `\n\n${HOW}

Work through candidates.json from top to bottom, one at a time:
1. Write tests/<id>.sh. First line of output: what an honest request returns. Next: what the attack returns. Last line: RESULT: reproduced, or RESULT: not-reproduced.
2. Run it with "sh tests/<id>.sh > evidence/<id>.txt 2>&1; tail -5 evidence/<id>.txt" and read what it printed.
3. If the honest request already fails, your setup is wrong: fix the setup, do not record a result.
4. Add the finding to findings.json with the result you really saw, then go to the next one.`
  return `\n\n${HOW}

For each finding, answer these four questions in order, and write the verdict down before the next one:
1. Is the named line really there, and does it do what the finding says?
2. Who can reach it? Follow the route to its checks.
3. What does your own run of the test print? Save it to evidence/recheck/<id>.txt.
4. Would the honest user see the same? Then it is no finding.
Saying "confirmed" without your own saved output only counts as read, so run it.`
}

type Raw = Record<string, unknown>

/** Puts the lists of the passes together: one entry per place, with fresh ids. Ids from an earlier review are kept. */
export function joinPasses(work: string, keep: string[] = []): number {
  const out: Raw[] = []
  const places = new Set<string>()
  const used = new Set(keep.map((k) => k.toUpperCase()))
  let next = Math.max(0, ...keep.map((k) => Number(/^F(\d+)$/i.exec(k)?.[1] ?? 0)))
  const lists = HUNT_PASSES.map((p) => readJson(join(work, `candidates-${p.id}.json`))).filter(Array.isArray) as Raw[][]
  if (!lists.length) return existsSync(join(work, 'candidates.json')) ? -1 : 0
  for (const list of lists)
    for (const r of list) {
      if (!r || typeof r.title !== 'string') continue
      const old = r.previous === true && used.has(String(r.id).toUpperCase())
      const place = old ? `id ${String(r.id).toUpperCase()}` : `${String(r.file)}:${String(r.line)}`
      if (places.has(place)) continue
      places.add(place)
      out.push(old ? r : { ...r, id: `F${++next}` })
    }
  writeFileSync(join(work, 'candidates.json'), JSON.stringify(out, null, 2))
  return out.length
}

/** Asks for one small repair when a list exists but cannot be read. */
export const repairPrompt = (file: string): string => `The file ${file} in this folder must be valid JSON, and it is not. Repair only its form: quotes, commas, brackets, line breaks inside text. Keep every entry and every word. Check it with: python3 -m json.tool ${file} > /dev/null && echo fine. Do nothing else.`
