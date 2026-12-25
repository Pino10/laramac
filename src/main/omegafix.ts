/**
 * The two steps that make Omega go further: a second round of attacks that a single pass misses, and
 * fixes that are written and tested on the private copy.
 *
 * A fix is a proposal. It goes in the report as a patch, and Laramac never puts it in the project: the
 * code may belong to somebody else. Laramac, not the AI, says whether a fix is tested: the patch must
 * apply, the attack script must be the same one that proved the problem, and its new output must be there.
 */
import { createHash } from 'crypto'
import { execFile } from 'child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { maskText, readJson, RULES, SETUP, type OmegaFinding } from './omegacore'

export interface OmegaFixed {
  /** Tested: the same attack was refused and the honest request still worked. */
  tested: boolean
  patch: string
  /** What the attack script printed after the fix. */
  output?: string
  honest?: string
  /** Other ways in that were tried against the fix. */
  tried: string[]
  explain: string
  /** Applies to the project exactly as it is on this Mac. */
  applies: boolean
  why?: string
}
export interface MatrixRow {
  address: string
  method: string
  /** role -> what happened */
  got: Record<string, string>
  wrong?: string
}

export const deeperPrompt = (o: { name: string }): string => `You are the second attacker in an Omega security review of "${o.name}". The first tester worked through a list. You work like a patient, inventive attacker who knows this project's code. map.md, findings.json, tests/ and evidence/ are from the first tester: read them, then go where they did not.

${RULES}

${SETUP}

Start the copy with tests/setup.sh. Then do all of these that fit this project, and write one line in tests.json for each, also when it holds:
1. The access table. List every address and action of the app (routes, files, API actions, exports, downloads). Ask for each one as a stranger, as an ordinary user, as another ordinary user, and as each higher role, with a script that does it for you (tests/matrix.sh or .py). Include the actions a page hides from a role. Write matrix.json: [{"address":"/users.php?action=edit","method":"POST","got":{"stranger":"302 to sign-in","analyst":"200 changed"},"wrong":"analyst may not do this, or null"}]. Every "wrong" becomes a finding.
2. Records of others. For every id in an address, form, JSON, file name or export, ask for one that belongs to somebody else: read, change, delete, attach. Try a list or an object where a number is expected.
3. Fields nobody offered. Send extra fields (role, is_admin, user_id, status, price, verified, created_by) to every create and update action.
4. Steps out of order. Skip a step, repeat it, go back, use a code or link twice, use one person's code for another, finish with another account than you started with.
5. Two at once. Send up to 20 equal requests at the same moment to every action that must happen once: redeem, pay, approve, sign up, use a code, take a number.
6. The type and shape of values: 0, "0", "", null, [], {}, true, very long, negative, 1e3, a unicode look-alike, trailing dots and spaces, upper and lower case, the same name twice, JSON where a form is expected and the other way round. Look for loose comparisons, wrong e-mail matches and errors that say too much.
7. Values that wait. Store a harmless marker with quotes, tags, template signs, formula signs and line breaks in every field, then visit every page, export, e-mail stand-in, log and admin screen that shows it. Problems often appear in a second place.
8. Files. Two endings, wrong type with right content, path parts and encoded path parts in names, a zip with a path in it, an SVG with a script, a name that exists already. See whether an uploaded file can be opened or run.
9. The server's own requests. Wherever it fetches an address, reads a file or parses XML, point it at your own stand-in on 127.0.0.1, with redirects and other spellings of the address.
10. Sessions and tokens. Fixed session ids, a session after a password or role change, sign-out on all devices, tokens with another algorithm, no signature or an old date, reset links with a foreign Host header, actions that work without their token or by GET.
11. What a cache or another site can see: private answers that can be cached or are shared between users, cross-origin answers with cookies.
12. Chains. Take every low and medium finding and ask what it gives when it is used together with another one. Try the best two or three chains from start to finish. A chain that works is a finding of its own, with "chain": ["F2","F7"], the severity of what it reaches, and a test that runs it all.

Do not stop at the first refusal: read the check that refused you, and try to get round it. But stay honest: an attack that needs something an attacker cannot have is not a finding.
Add what you find to findings.json in the same shape, with the next free ids, a test, its output and "result". Do not change the first tester's entries, unless your own run shows one is wrong: then say so in its description. Keep the file valid JSON.

Finish with one short paragraph about the best thing you tried that did not work.`

export const fixPrompt = (o: { name: string; ids: string[] }): string => `You are the developer in an Omega security review of "${o.name}". The problems were found and proven by others. Write the fix a careful colleague would want to receive, and prove that it works. The owner's developers get your patches: nobody applies them for them.

${RULES}

${SETUP}

"app/" is a fresh, untouched copy. findings.json, recheck.json, tests/ and evidence/ hold the problems and the attacks that proved them. Fix these, most serious first: ${o.ids.join(', ')}.

For each one:
1. Read the code around it and how the project already solves this elsewhere: use its own helpers, names and style. Make the smallest change that removes the cause, not the symptom. If the same mistake is made in other places, fix those too.
2. Change nothing else: no clean-up, no new packages, no renamed things, no changed settings or passwords. A value that starts with "omega-made-up" is a stand-in for something real: never touch that line.
3. Run "sh tests/<id>.sh" (or how the script is run) again and save everything it prints to evidence/fix/<id>.txt. The attack must now be refused, and the honest request in it must still work. You may not change the scripts in tests/: if one cannot run, say so.
4. Try at least two other ways round your fix (another method, spelling, role, address or order) and repair it when one works.
5. Run "sh tests/save-fix.sh <id>". It saves what you changed since the last fix as fixes/<id>.patch.
Then the next one, on top of what you have. When a fix needs a decision only the owner can take, or a change outside the code (the web server, a firewall, a password), do not invent it: write no patch and say what has to be decided.

At the end run every honest check once more, so fixes together do not break the app. Write fixes.json:
[{"id":"F1","attack":"refused|still-works|not-run","honest":"works|broken|not-run","honestWhat":"what an ordinary user did that still worked","tried":["other way that was refused"],"explain":"two plain sentences for a developer: what changed and why there"}]

Finish with one short paragraph. fixes.json must exist and be valid JSON.`

/** Saves what changed since the last fix. Diff and copy only: nothing here runs the project. */
const SAVE = `#!/bin/sh
# Saves the change since the last fix as a patch. Run from the folder that holds app/.
id="$1"
case "$id" in F[0-9]*|[A-Z][0-9]*) ;; *) echo "Say which finding, for example: sh tests/save-fix.sh F1"; exit 1;; esac
mkdir -p fixes
rm -rf .a .b; cp -Rp .last .a; cp -Rp app .b
diff -ruN .a .b | sed -e 's|^--- .a/|--- a/|' -e 's|^+++ .b/|+++ b/|' -e '/^diff -ruN /d' > "fixes/$id.patch"
rm -rf .a .last; mv .b .last
[ -s "fixes/$id.patch" ] && echo "Saved fixes/$id.patch" || { rm -f "fixes/$id.patch"; echo "Nothing changed since the last fix."; }
`
const sha = (p: string): string => createHash('sha256').update(readFileSync(p)).digest('hex')

/** Puts everything in place for the fixes, and remembers what the attack scripts looked like. */
export function prepareFixes(work: string): Record<string, string> {
  for (const d of ['fixes', 'evidence/fix']) mkdirSync(join(work, d), { recursive: true })
  rmSync(join(work, '.last'), { recursive: true, force: true })
  cpSync(join(work, 'app'), join(work, '.last'), { recursive: true, verbatimSymlinks: true })
  writeFileSync(join(work, 'tests', 'save-fix.sh'), SAVE)
  chmodSync(join(work, 'tests', 'save-fix.sh'), 0o755)
  return Object.fromEntries(readdirSync(join(work, 'tests')).filter((n) => statSync(join(work, 'tests', n)).isFile()).map((n) => [n, sha(join(work, 'tests', n))]))
}

/** Does a patch fit? Only asks: `patch` changes nothing with --dry-run. */
export const fits = (patch: string, dir: string): Promise<boolean> =>
  new Promise((ok) => {
    if (!existsSync(dir)) return ok(false)
    const c = execFile('patch', ['-p1', '--dry-run', '--batch', '--silent', '-d', dir], { timeout: 30_000 }, (e) => ok(!e))
    c.stdin?.on('error', () => undefined)
    c.stdin?.end(patch)
  })
const put = (patch: string, dir: string): Promise<boolean> =>
  new Promise((ok) => {
    const c = execFile('patch', ['-p1', '--batch', '--silent', '-d', dir], { timeout: 30_000 }, (e) => ok(!e))
    c.stdin?.on('error', () => undefined)
    c.stdin?.end(patch)
  })

/** The files a patch touches, or null when it tries to reach outside the project. */
export function patchFiles(patch: string): string[] | null {
  const l = [...patch.matchAll(/^(?:---|\+\+\+) (\S[^\t\n]*)/gm)].map((m) => m[1]).filter((p) => p !== '/dev/null')
  if (!l.length || l.some((p) => !/^[ab]\//.test(p) || p.split('/').includes('..') || /[\0]/.test(p))) return null
  return [...new Set(l.map((p) => p.slice(2)))]
}

const text = (v: unknown, n: number): string => (typeof v === 'string' ? maskText('x.txt', v.trim()).text.slice(0, n) : '')
const outputOf = (p: string): string | undefined => (existsSync(p) && statSync(p).size > 0 && statSync(p).size < 5e6 ? maskText(p, readFileSync(p, 'utf8').replace(/\u001b\[[0-9;]*m/g, '')).text.trim().slice(0, 2600) : undefined)

/** Reads the fixes and judges each one. `fresh` is the untouched copy, `project` the real one (only read). */
export async function readFixes(work: string, fresh: string, project: string, findings: OmegaFinding[], scripts: Record<string, string>): Promise<Record<string, OmegaFixed>> {
  const said = readJson(join(work, 'fixes.json'))
  const out: Record<string, OmegaFixed> = {}
  if (!Array.isArray(said)) return out
  const trial = join(work, '.trial')
  rmSync(trial, { recursive: true, force: true })
  cpSync(fresh, trial, { recursive: true, verbatimSymlinks: true })
  for (const r of said as Record<string, unknown>[]) {
    const id = typeof r?.id === 'string' ? r.id.toUpperCase() : ''
    const f = findings.find((x) => x.id === id)
    if (!f || out[id]) continue
    const explain = text(r.explain, 900)
    const tried = Array.isArray(r.tried) ? r.tried.map((x) => text(x, 240)).filter(Boolean).slice(0, 8) : []
    const file = join(work, 'fixes', `${id}.patch`)
    const patch = existsSync(file) && statSync(file).size < 400_000 ? readFileSync(file, 'utf8') : ''
    if (!patch) {
      if (explain) out[id] = { tested: false, patch: '', tried, explain, applies: false, why: 'No patch: this needs a decision or a change outside the code.' }
      continue
    }
    const files = patchFiles(patch)
    // Each patch builds on the one before, so they are tried in the order they were made.
    if (!files || /omega-made-up/.test(patch) || maskText('x.txt', patch).text !== patch || !(await put(patch, trial))) {
      out[id] = { tested: false, patch: '', tried, explain, applies: false, why: 'The patch was left out: it does not fit the code it was made for, or it touches a password or key.' }
      continue
    }
    const output = outputOf(join(work, 'evidence', 'fix', `${id}.txt`))
    const name = f.test?.replace(/^tests\//, '') ?? ''
    const same = !!name && !!scripts[name] && existsSync(join(work, 'tests', name)) && sha(join(work, 'tests', name)) === scripts[name]
    const why = r.attack !== 'refused' ? 'The attack was not seen to fail after this change.' : r.honest !== 'works' ? 'It was not shown that ordinary use still works.' : !output ? 'No output of the attack after the fix was saved.' : !same ? 'The attack script was changed or is missing, so the result does not count.' : f.status !== 'proven' ? 'The problem itself was not proven by a repeated test.' : undefined
    out[id] = { tested: !why, patch, output, honest: text(r.honestWhat, 300) || undefined, tried, explain, applies: false, why }
  }
  rmSync(trial, { recursive: true, force: true })
  // The first patch of a file fits the project as it is. A later one may need the earlier ones first.
  for (const x of Object.values(out)) if (x.patch) x.applies = await fits(x.patch, project)
  return out
}

/** All fixes as one patch, from the copies themselves. */
export function wholePatch(before: string, after: string): Promise<string> {
  return new Promise((ok) =>
    execFile('diff', ['-ruN', before, after], { maxBuffer: 20e6, timeout: 60_000 }, (_e, out) => ok(String(out).split('\n').filter((l) => !/^diff -ruN /.test(l)).map((l) => l.replace(`--- ${before}/`, '--- a/').replace(`+++ ${after}/`, '+++ b/')).join('\n')))
  )
}

export function readMatrix(work: string): MatrixRow[] {
  const v = readJson(join(work, 'matrix.json'))
  if (!Array.isArray(v)) return []
  return (v as Record<string, unknown>[])
    .flatMap((r) => {
      const address = text(r?.address, 200)
      const got = r?.got && typeof r.got === 'object' ? Object.fromEntries(Object.entries(r.got as Record<string, unknown>).slice(0, 8).map(([k, x]) => [k.slice(0, 30), text(String(x ?? ''), 80)])) : {}
      return address && Object.keys(got).length ? [{ address, method: text(r.method, 10).toUpperCase() || 'GET', got, wrong: text(r.wrong, 240) || undefined }] : []
    })
    .slice(0, 400)
}
