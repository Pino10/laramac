/**
 * The Omega report: written by Laramac from the checked findings, never by the AI directly.
 * One Markdown version for the app, and two printable pages (the report and the fix guide) that
 * become PDF and Word files.
 */
import type { PackageProblem } from './scanners'
import type { OmegaFinding, OmegaResult, OmegaSeverity, OmegaStatus } from './omegacore'

export interface OmegaMeta {
  name: string
  when: Date
  reviewer: string
  files: number
  retestOf?: string
  /** Retest: what changed in the code since then, in one line. */
  changes?: string
  secrets: { file: string; line: number; kind: string }[]
  swapped: number
}

export const STATUS_WORDS: Record<OmegaStatus, string> = { proven: 'Proven', read: 'Clear in the code', possible: 'Possible', disproved: 'Disproved' }
const STATUS_MEANS: Record<OmegaStatus, string> = {
  proven: 'attacked on the test copy by one reviewer, then again by a second one',
  read: 'clear from the code to both reviewers, or tested only once',
  possible: 'plausible, but not settled: check it by hand',
  disproved: 'looked wrong, but the tests or the code showed it is safe'
}
const FIX_WORDS = { fixed: 'Fixed', partly: 'Partly fixed', 'not-fixed': 'Not fixed', retired: 'Retired' } as const
const SEV_WORD: Record<OmegaSeverity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Informational' }

/** House style: no long dashes anywhere, whoever wrote the text. */
export const plain = (s: string): string => s.replace(/\s*[\u2014\u2013]\s*(?=\D|$)/g, ': ').replace(/[\u2014\u2013]/g, '-')
const where = (f: OmegaFinding): string => (f.file ? `${f.file}${f.line ? `:${f.line}` : ''}` : 'not tied to one file')
const one = (s: string): string => plain(s).replace(/\s*\n+\s*/g, ' ').trim()

export function omegaCounts(list: OmegaFinding[]): Record<'critical' | 'high' | 'medium' | 'low', number> {
  const c = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const f of list) if (f.severity !== 'info') c[f.severity]++
  return c
}

const DECIDED = { fixed: 'you marked it as fixed.', accepted: 'you accepted this risk. It stays open in the report.', 'not-a-problem': 'you marked it as not a problem. It is listed because it was found again.' } as const
const pkgWords = (r: OmegaResult): string => (r.packages?.length ? ` ${r.packages.length} ${r.packages.length === 1 ? 'package has' : 'packages have'} published problems.` : '')
const leadWords = (f: OmegaFinding): string => (f.lead ? `${f.lead} pointed at it, and the reviewers checked it` : 'By the reviewers themselves, not by a scanner')
const pkgFix = (p: PackageProblem): string => (p.fixedIn ? `Update to ${p.fixedIn} or newer` : 'No version fixes all of them yet')

const fixWord = (f: OmegaFinding): string => (f.fix?.tested ? 'Tested solution' : f.fix?.patch ? 'Proposed solution, not proven' : 'About the solution')
const fixShort = (f: OmegaFinding): string => (f.fix?.tested ? 'Tested' : f.fix?.patch ? 'Proposed' : f.fix ? 'Needs a decision' : 'Steps only')
const solvedLine = (r: OmegaResult): string => {
  const n = r.findings.filter((f) => f.fix?.tested).length
  return n ? ` ${n} ${n === 1 ? 'has' : 'have'} a solution that was written and tested on the copy.` : ''
}
/** A patch with its added and removed lines coloured, so it can be read in print. */
const patchHtml = (p: string): string => {
  const l = p.trimEnd().split('\n')
  return `<pre>${l.slice(0, 160).map((x) => (/^\+(?!\+\+ )/.test(x) ? `<span style="background-color:#dcf5e3">${rawEsc(x)}</span>` : /^-(?!-- )/.test(x) ? `<span style="background-color:#fbe0e2">${rawEsc(x)}</span>` : rawEsc(x))).join('\n')}${l.length > 160 ? '\n[The rest is in the patch file.]' : ''}</pre>`
}
// Code is shown as it is: no dash is swapped in it.
const rawEsc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const solutionHtml = (f: OmegaFinding): string =>
  !f.fix
    ? ''
    : `<h4>${fixWord(f)}</h4>${f.fix.explain ? `<p>${esc(f.fix.explain)}</p>` : ''}${f.fix.why ? `<p>${esc(f.fix.why)}</p>` : ''}${f.fix.patch ? patchHtml(f.fix.patch) : ''}${f.fix.output ? `<p>The same attack after the change</p><pre>${esc(f.fix.output)}</pre>` : ''}${f.fix.honest ? `<p>Still works: ${esc(f.fix.honest)}</p>` : ''}${f.fix.tried.length ? `<p>Also tried against the fix, and refused: ${esc(f.fix.tried.join('; '))}.</p>` : ''}${f.fix.patch ? `<p>File: fixes/${esc(f.id)}.patch.${f.fix.applies ? '' : ' It builds on the fixes before it, or the code has changed since: apply them in order.'}</p>` : ''}`

export function summaryLine(r: OmegaResult): string {
  const n = (s: OmegaStatus): number => r.findings.filter((f) => f.status === s).length
  const total = r.findings.length
  if (!total && !r.fixed.length) return `Nothing was found that both reviewers could stand behind. ${r.disproved.length} ${r.disproved.length === 1 ? 'suspicion was' : 'suspicions were'} checked and ruled out.${pkgWords(r)}`
  return `${total} open ${total === 1 ? 'finding' : 'findings'}: ${n('proven')} proven, ${n('read')} clear in the code, ${n('possible')} possible. ${r.disproved.length} ruled out${r.fixed.length ? `, and ${r.fixed.length} from last time ${r.fixed.length === 1 ? 'is' : 'are'} fixed or gone` : ''}.${solvedLine(r)}${pkgWords(r)}`
}

/** The app's own format: "### [HIGH] Title" with File:, What: and Fix: lines, so every Laramac page can read it. */
export function omegaMarkdown(r: OmegaResult, m: OmegaMeta): string {
  const fence = (s: string): string => '```\n' + plain(s).replace(/```/g, "'''") + '\n```'
  const f1 = (f: OmegaFinding): string =>
    [
      `### [${f.severity === 'info' ? 'LOW' : f.severity.toUpperCase()}] ${f.id} ${one(f.title)}`,
      f.file ? `File: ${where(f)}` : '',
      `What: ${one(f.description)}`,
      `Fix: ${one(f.recommendation.map((x, i) => `${i + 1}. ${x}`).join(' ')) || 'See the fix guide.'}`,
      f.owasp || f.cwe ? `OWASP: ${[f.owasp, f.cwe].filter(Boolean).join(', ')}` : '',
      `**Status:** ${STATUS_WORDS[f.status]}${f.fixState ? `, ${FIX_WORDS[f.fixState]}` : ''}${f.severity === 'info' ? ', for information' : ''}`,
      `**How it was found:** ${leadWords(f)}.`,
      f.impact ? `**Impact:** ${one(f.impact)}` : '',
      f.code ? `**The code**\n${fence(f.code)}` : '',
      f.output ? `**What the test showed**\n${fence(f.output)}` : '',
      f.recheckOutput ? `**What the second reviewer saw**\n${fence(f.recheckOutput)}` : '',
      f.reason ? `**Second reviewer:** ${one(f.reason)}` : '',
      f.decision ? `**Your decision:** ${DECIDED[f.decision]}` : '',
      f.chain?.length ? `**A chain of:** ${f.chain.join(', ')}` : '',
      f.fix ? `**${fixWord(f)}:** ${one(f.fix.explain)}${f.fix.why ? ` ${one(f.fix.why)}` : ''}${f.fix.tried.length ? ` Also tried against it: ${one(f.fix.tried.join('; '))}.` : ''}` : '',
      f.fix?.patch ? `**The change**\n${fence(f.fix.patch.length > 5000 ? `${f.fix.patch.slice(0, 5000)}\n[The rest is in the patch file.]` : f.fix.patch)}` : '',
      f.fix?.output ? `**The same attack after the change**\n${fence(f.fix.output)}` : '',
      f.note ? `**Note:** ${one(f.note)}.` : ''
    ]
      .filter(Boolean)
      .join('\n\n')
  return [
    `# Omega review: ${m.name}`,
    `Reviewer: ${m.reviewer}. ${m.files} files. Tested on a private copy with made-up data; your project was not changed.${m.retestOf ? ` Retest of the review from ${m.retestOf}. ${m.changes ?? ''}` : ''}`,
    `## Summary\n${plain(r.summary) || summaryLine(r)}\n\n${r.summary ? summaryLine(r) : ''}`.trim(),
    r.findings.length ? `## Findings\n${r.findings.map(f1).join('\n\n')}` : '## Findings\nNo open findings.',
    r.packages?.length ? `## Packages with published problems\n${r.packages.slice(0, 60).map((p) => `- ${p.name} ${p.version} (${p.file}): ${one(p.summary || p.ids.join(', '))}${p.score ? `, worst score ${p.score}` : ''}. ${pkgFix(p)}. ${p.ids.slice(0, 6).join(', ')}`).join('\n')}` : '',
    r.fixed.length ? `## Fixed since last time\n${r.fixed.map((f) => `- ${f.id} ${one(f.title)}: ${FIX_WORDS[f.fixState ?? 'fixed']}. ${one(f.reason ?? '')}`).join('\n')}` : '',
    r.disproved.length ? `## Checked and ruled out\n${r.disproved.map((f) => `- ${one(f.title)}: ${one(f.reason ?? 'the test did not reproduce it')}`).join('\n')}` : '',
    r.tests.length ? `## Tests run\n${r.tests.map((t) => `- ${one(t.name)}: ${one(t.what)} Result: ${one(t.result)}`).join('\n')}` : '',
    r.limits.length ? `## What was not tested\n${r.limits.map((l) => `- ${one(l)}`).join('\n')}` : '',
    r.problems.length ? `## Corrections Laramac made\n${r.problems.map((p) => `- ${one(p)}`).join('\n')}` : '',
    m.secrets.length ? `## Keys and passwords in files\n${m.secrets.map((s) => `- ${s.kind} in \`${s.file}:${s.line}\``).join('\n')}\n\nMove them to environment variables and rotate any that were ever pushed.` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n')
}

export const esc = (s: string): string => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const SEV_BG: Record<OmegaSeverity, string> = { critical: '#B00020', high: '#E5484D', medium: '#FDE6C8', low: '#CFE3FA', info: '#E3E5E8' }
export const sevCell = (s: OmegaSeverity): string => `<span class="sev" style="background-color:${SEV_BG[s]};color:${s === 'critical' || s === 'high' ? '#ffffff' : '#000000'}">&nbsp;${SEV_WORD[s]}&nbsp;</span>`

const CSS = `body{font-family:Candara,Calibri,'Helvetica Neue',Arial,sans-serif;font-size:11pt;color:#000;line-height:1.45;margin:0}
h1{font-size:20pt;margin:0 0 4pt}h2{font-size:14pt;margin:20pt 0 6pt}h3{font-size:12pt;margin:16pt 0 4pt}h4{font-size:11pt;margin:9pt 0 2pt}
p{margin:0 0 6pt}table{border-collapse:collapse;width:100%;margin:6pt 0}th,td{border:1px solid #b9bec7;padding:4pt 6pt;text-align:left;vertical-align:top;font-size:10pt}
th{background-color:#eef0f4}pre{font-family:Menlo,Consolas,monospace;font-size:8.5pt;background-color:#f4f5f7;border:1px solid #d9dce2;padding:6pt;white-space:pre-wrap;word-break:break-word;margin:2pt 0 6pt}
.sev{font-weight:bold;font-size:10pt}.meta{color:#333}ol,ul{margin:0 0 6pt;padding-left:18pt}li{margin:0 0 2pt}h3,h4{break-after:avoid}tr{break-inside:avoid}`

export const page = (title: string, body: string): string => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`
const paras = (s: string): string => plain(s).split(/\n{2,}/).filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('')
const day = (d: Date): string => d.toLocaleDateString('en-GB', { dateStyle: 'long' })

function matrixHtml(r: OmegaResult): string {
  const m = r.matrix ?? []
  if (!m.length) return ''
  const roles = [...new Set(m.flatMap((x) => Object.keys(x.got)))].slice(0, 6)
  const rows = [...m].sort((a, b) => Number(!!b.wrong) - Number(!!a.wrong)).slice(0, 80)
  return `<h2>Who can open what</h2><p>${m.length} addresses and actions were asked for as each kind of user, on the copy. ${m.filter((x) => x.wrong).length || 'None'} gave more than they should.${m.length > 80 ? ' The first 80 are here.' : ''}</p><table><tr><th>Address</th>${roles.map((x) => `<th>${esc(x)}</th>`).join('')}<th>Wrong</th></tr>${rows.map((x) => `<tr><td>${esc(`${x.method} ${x.address}`)}</td>${roles.map((y) => `<td>${esc(x.got[y] ?? '')}</td>`).join('')}<td>${esc(x.wrong ?? '')}</td></tr>`).join('')}</table>`
}

export function omegaReportHtml(r: OmegaResult, m: OmegaMeta): string {
  const finding = (f: OmegaFinding): string =>
    `<h3>${esc(f.id)}: ${esc(f.title)}</h3>` +
    `<table><tr><th>Severity</th><th>Status</th><th>OWASP Top 10 2025</th><th>Affected code</th></tr><tr><td>${sevCell(f.severity)}</td><td>${STATUS_WORDS[f.status]}${f.fixState ? `<br>${FIX_WORDS[f.fixState]}` : ''}</td><td>${esc([f.owasp, f.cwe].filter(Boolean).join(', ') || 'Not mapped')}</td><td>${esc(where(f))}</td></tr></table>` +
    `<h4>Description</h4>${paras(f.description)}` +
    `<h4>Evidence</h4>${f.code ? `<p>Code in ${esc(where(f))}</p><pre>${esc(f.code)}</pre>` : ''}${f.output ? `<p>Test output</p><pre>${esc(f.output)}</pre>` : '<p>This finding was read in the code. It was not run.</p>'}${f.recheckOutput ? `<p>Second reviewer’s own run</p><pre>${esc(f.recheckOutput)}</pre>` : ''}${f.reason ? `<p>Second reviewer: ${esc(f.reason)}</p>` : ''}${f.note ? `<p>Note: ${esc(f.note)}.</p>` : ''}` +
    `<p><b>How it was found:</b> ${esc(leadWords(f))}.</p>` +
    (f.decision ? `<p><b>Owner’s decision:</b> ${esc(DECIDED[f.decision].replace(/^you /, 'the owner ').replace('you ', ''))}</p>` : '') +
    `<h4>Impact</h4>${paras(f.impact || 'Not described.')}${f.chain?.length ? `<p>This is a chain of ${esc(f.chain.join(', '))}: fixing one of them breaks it.</p>` : ''}` +
    `<h4>Recommendation</h4><ol>${f.recommendation.map((x) => `<li>${esc(x)}</li>`).join('') || '<li>Agree the fix with the developer who owns this code.</li>'}</ol>` +
    solutionHtml(f)
  const c = omegaCounts(r.findings)
  return page(
    `Security review: ${m.name}`,
    `<h1>Security review: ${esc(m.name)}</h1><p class="meta">${day(m.when)}. Reviewed with ${esc(m.reviewer)} in Laramac Omega.${m.retestOf ? ` Retest of the review from ${esc(m.retestOf)}. ${esc(m.changes ?? '')}` : ''}</p>` +
      `<h2>Executive summary</h2>${paras(r.summary)}<p>${esc(summaryLine(r))}</p>` +
      `<table><tr><th>Critical</th><th>High</th><th>Medium</th><th>Low</th></tr><tr><td>${c.critical}</td><td>${c.high}</td><td>${c.medium}</td><td>${c.low}</td></tr></table>` +
      `<h2>Results</h2>${r.findings.length + r.fixed.length ? `<table><tr><th>ID</th><th>Finding</th><th>Severity</th><th>Status</th><th>Solution</th></tr>${[...r.findings, ...r.fixed].map((f) => `<tr><td>${esc(f.id)}</td><td>${esc(f.title)}</td><td>${sevCell(f.severity)}</td><td>${f.fixState ? FIX_WORDS[f.fixState] : STATUS_WORDS[f.status]}</td><td>${f.fixState === 'fixed' || f.fixState === 'retired' ? 'Done' : fixShort(f)}</td></tr>`).join('')}</table>` : '<p>No open findings.</p>'}` +
      `<p>${(['proven', 'read', 'possible'] as const).map((s) => `<b>${STATUS_WORDS[s]}</b>: ${STATUS_MEANS[s]}.`).join(' ')}${r.findings.some((f) => f.fix) ? ' <b>Tested</b> solution: written on the copy, after which the same attack was refused and ordinary use still worked. It is a proposal: nothing was changed in the project.' : ''}</p>` +
      (r.findings.length ? `<h2>Findings</h2>${r.findings.map(finding).join('')}` : '') +
      matrixHtml(r) +
      (r.packages?.length ? `<h2>Packages with published problems</h2><p>From Google’s open list of published problems. Whether this project uses the affected part is said in the findings, when a reviewer could tell.</p><table><tr><th>Package</th><th>Worst score</th><th>Problem</th><th>What to do</th></tr>${r.packages.slice(0, 60).map((p) => `<tr><td>${esc(p.name)} ${esc(p.version)}<br>${esc(p.file)}</td><td>${p.score ?? 'Not rated'}</td><td>${esc(p.summary)}<br>${esc(p.ids.slice(0, 6).join(', '))}</td><td>${esc(pkgFix(p))}</td></tr>`).join('')}</table>` : '') +
      (r.fixed.length ? `<h2>Fixed since last time</h2>${r.fixed.map(finding).join('')}` : '') +
      (r.disproved.length ? `<h2>Checked and ruled out</h2><table><tr><th>Suspicion</th><th>Why it is safe</th></tr>${r.disproved.map((f) => `<tr><td>${esc(f.title)}</td><td>${esc(f.reason ?? 'The test did not reproduce it.')}</td></tr>`).join('')}</table>` : '') +
      (r.tests.length ? `<h2>Tests run</h2><table><tr><th>Test</th><th>What it does</th><th>Result</th></tr>${r.tests.map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.what)}</td><td>${esc(t.result)}</td></tr>`).join('')}</table>` : '') +
      (m.secrets.length ? `<h2>Keys and passwords in files</h2><p>Values are not shown. Move them out of the code and replace any that were ever shared.</p><table><tr><th>Kind</th><th>Where</th></tr>${m.secrets.slice(0, 100).map((s) => `<tr><td>${esc(s.kind)}</td><td>${esc(`${s.file}:${s.line}`)}</td></tr>`).join('')}</table>` : '') +
      `<h2>Scope and limits</h2><p>${m.files} source files were in scope. Tests ran on a private copy on this Mac, with made-up data and stand-ins for outside services. ${m.swapped ? `${m.swapped} passwords, keys or key files were swapped for made-up ones first. ` : ''}The live system was not contacted. A review finds problems; it cannot promise there are no others.</p>` +
      (r.limits.length || r.problems.length ? `<ul>${[...r.limits, ...r.problems].map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '')
  )
}

export function omegaFixGuideHtml(r: OmegaResult, m: OmegaMeta): string {
  return page(
    `Fix guide: ${m.name}`,
    `<h1>Fix guide: ${esc(m.name)}</h1><p class="meta">${day(m.when)}. For developers.</p><p>${r.findings.some((f) => f.fix?.tested) ? 'A solution marked “Tested” was written on a private copy with made-up data: the attack that worked before was refused, and ordinary use still worked. That is not a promise for your live system, so review it and run your own tests first. The patch files come with this guide: “patch -p1 < fixes/all-fixes.patch” puts them all in, and one file per finding is there too. ' : ''}Anything else here is a suggestion that was not tested.</p>` +
      (r.findings.length
        ? r.findings
            .map((f) => `<h3>${esc(f.id)}: ${esc(f.title)}</h3><p>${sevCell(f.severity)} ${esc(where(f))}</p>${f.code ? `<h4>Now</h4><pre>${esc(f.code)}</pre>` : ''}<h4>Steps</h4><ol>${f.recommendation.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${solutionHtml(f)}${f.fixCode && !f.fix?.patch ? `<h4>Example</h4><pre>${esc(f.fixCode)}</pre>` : ''}${f.test ? `<h4>Check it worked</h4><p>Run ${esc(f.test)} from the test pack: the attack should now be refused.</p>` : ''}`)
            .join('')
        : '<p>Nothing to fix.</p>')
  )
}

export function testPackReadme(r: OmegaResult, m: OmegaMeta): string {
  return plain(
    `Test pack: ${m.name}\n${day(m.when)}\n\nRun these only on a copy of the project on your own machine, with made-up data. Never against a live system.\n\n1. Put a copy of the project next to this file in a folder called app.\n2. Read tests/setup.sh, then run it to start the copy.\n3. Run a test, for example: sh tests/F1.sh\n4. Compare with evidence/ to see what it printed during the review.\n\nSolutions\nfixes/ holds a patch per finding, and all-fixes.patch with all of them in order. Try them on the copy first: cd app && patch -p1 < ../fixes/all-fixes.patch\n${r.findings.filter((f) => f.fix?.patch).map((f) => `${f.id}: ${f.fix!.tested ? 'tested on the copy' : 'proposed, not proven'}`).join('\n') || 'None were made.'}\n\nTests in this pack\n${r.findings.concat(r.fixed).filter((f) => f.test).map((f) => `${f.id}: ${f.title} (${f.test})`).join('\n') || 'None were saved.'}\n`
  )
}
