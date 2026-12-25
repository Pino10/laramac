import { execFileSync } from 'child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {} }))
import { guideFor, HUNT_PASSES, joinPasses } from '../src/main/omegaguide'
import { carryForward, compareFiles, readMemory, sameCode } from '../src/main/omegamemory'
import type { OmegaFinding, OmegaResult } from '../src/main/omegacore'
import { setRoot } from '../src/main/paths'
import { endReviewSession, unzipForReview } from '../src/main/review'
import { applySecondLook, blocksOf, parseSecondLook, secondLookPrompt } from '../src/main/secondlook'
import { reviewFindings } from '../src/main/hub'
import { sameProject } from '../src/renderer/src/components/Omega'

const tmp = (): string => mkdtempSync(join(tmpdir(), 'v245-'))
const put = (root: string, files: Record<string, string>): string => {
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(dirname(join(root, f)), { recursive: true })
    writeFileSync(join(root, f), t)
  }
  return root
}
const zipOf = (files: Record<string, string>, name = 'code.zip'): { path: string; name: string } => {
  const z = join(tmp(), name)
  execFileSync('zip', ['-qr', z, '.'], { cwd: put(tmp(), files) })
  return { path: z, name }
}

describe('code from a zip', () => {
  it('unpacks one zip to its project folder, and several side by side', async () => {
    setRoot(tmp())
    const one = await unzipForReview([zipOf({ 'shop-main/app/index.php': '<?php', 'shop-main/a.txt': 'x', '__MACOSX/._x': '' })])
    expect(existsSync(join(one, 'app/index.php'))).toBe(true)
    const two = await unzipForReview([zipOf({ 'api/x.php': '1' }, 'My API.zip'), zipOf({ 'src/x.js': '2', 'package.json': '{}' }, 'web.zip')])
    expect([existsSync(join(two, 'my-api/x.php')), existsSync(join(two, 'web/src/x.js'))]).toEqual([true, true])
    for (const d of [one, two]) endReviewSession(d)
    expect(existsSync(one) || existsSync(two)).toBe(false)
    await expect(unzipForReview([{ path: join(put(tmp(), { 'x.zip': 'not a zip' }), 'x.zip'), name: 'x.zip' }])).rejects.toThrow(/could not be read/)
  })
  it('sees that a newer zip is the same project', () => {
    expect(sameProject('imperial-radio', 'Imperial Radio v2.1 final')).toBe(true)
    expect(sameProject('shop', 'shop-main (3)')).toBe(true)
    expect(sameProject('shop', 'shop-admin')).toBe(false)
    expect(sameProject('v2', 'final')).toBe(false)
  })
})

const f = (id: string, more: Partial<OmegaFinding> = {}): OmegaFinding => ({ id, title: `T${id}`, severity: 'high', status: 'proven', description: 'd', impact: 'i', recommendation: ['r'], ...more })
const result = (o: Partial<OmegaResult>): OmegaResult => ({ summary: 's', findings: [], disproved: [], fixed: [], tests: [], limits: [], problems: [], ...o })

describe('what Omega remembers', () => {
  it('knows what the developers changed', () => {
    const c = compareFiles({ a: '1', b: '2', c: '3' }, { a: '1', b: 'x', d: '4' })
    expect(c).toEqual({ known: true, changed: ['b'], added: ['d'], removed: ['c'] })
    expect(sameCode(compareFiles({ a: '1' }, { a: '1' }))).toBe(true)
    expect(sameCode(compareFiles(null, {}))).toBe(false)
  })
  it('never lets an old finding disappear, and notices one that came back', () => {
    const dir = put(tmp(), { 'findings.json': JSON.stringify(result({ findings: [f('F1'), f('F2'), f('F3', { severity: 'low' })], fixed: [f('F4', { fixState: 'fixed' }), f('F5', { fixState: 'fixed' })], limits: ['Payments: no key', 'Left out of the test copy: x'], disproved: [f('F9', { reason: 'safe' })] })) })
    const m = readMemory(dir, {}, { 1: 'accepted' })
    expect(m.untested).toEqual(['Payments: no key'])
    expect(m.decisions).toEqual({ F2: 'accepted' })
    const r = carryForward(result({ findings: [f('F2', { fixState: 'not-fixed' }), f('F4', { fixState: 'not-fixed' })], fixed: [f('F1', { fixState: 'fixed' })] }), m)
    expect(r.findings.map((x) => x.id)).toEqual(['F2', 'F4', 'F3'])
    expect(r.findings[0].decision).toBe('accepted')
    expect(r.findings[1].note).toContain('came back')
    expect(r.findings[2]).toMatchObject({ status: 'read', note: expect.stringContaining('not run again') })
    expect(r.fixed.map((x) => x.id)).toEqual(['F1', 'F5'])
  })
})

describe('other models', () => {
  it('read in three narrow passes, and the lists become one', () => {
    const w = put(tmp(), {
      'candidates-access.json': JSON.stringify([{ id: 'F1', title: 'a', file: 'x.php', line: 1 }, { id: 'F2', previous: true, title: 'old', file: 'o.php', line: 9 }]),
      'candidates-input.json': '```json\n' + JSON.stringify([{ id: 'F1', title: 'same place', file: 'x.php', line: 1 }, { id: 'F2', title: 'b', file: 'y.php', line: 2 }]) + '\n```'
    })
    expect(joinPasses(w, ['F2', 'F7'])).toBe(3)
    expect((JSON.parse(readFileSync(join(w, 'candidates.json'), 'utf8')) as { id: string }[]).map((x) => x.id)).toEqual(['F8', 'F2', 'F9'])
    for (const p of HUNT_PASSES) expect(guideFor('hunt', p)).toContain(`candidates-${p.id}.json`)
  })
})

describe('the second look of a quick review', () => {
  const md = '## Summary\nOk.\n\n## Findings\n### [HIGH] One\nFile: a.php:2\nWhat: w\nFix: x\n\n### [LOW] Two\nFile: b.php:1\nWhat: w\nFix: y\n\n## Notes\nend'
  it('moves what was wrong, keeps what holds, adds only real places', () => {
    const root = put(tmp(), { 'a.php': '1\n2\n', 'c.php': '1\n2\n3' })
    const look = parseSecondLook(`Sure:\n\`\`\`json\n${JSON.stringify({ verdicts: [{ n: 1, verdict: 'wrong', reason: 'The middleware checks it' }, { n: 2, verdict: 'real', reason: 'Seen' }], missed: [{ severity: 'critical', title: 'New', file: 'c.php', line: 3, what: 'w', fix: 'f' }, { severity: 'high', title: 'Ghost', file: 'zz.php', line: 1 }, { severity: 'high', title: 'Out', file: '../../etc/passwd', line: 1 }] })}\n\`\`\``)!
    const r = applySecondLook(md, look, root)
    expect(reviewFindings(r.md).map((x) => `${x.severity} ${x.title} ${x.file}`)).toEqual(['critical New c.php', 'low Two b.php'])
    expect(r.md).toContain('## Checked and ruled out\n- One: The middleware checks it')
    expect(r.md).toContain('## Notes\nend')
    expect(r.md).not.toMatch(/Ghost|passwd/)
    expect(r.note).toBe('A second reviewer checked it: 1 agreed, 1 proved wrong, 1 added.')
  })
  it('works on an empty report, and refuses an unreadable answer', () => {
    const none = '## Summary\nOk.\n\n## Findings\nNothing found.'
    expect(blocksOf(none).blocks).toEqual([])
    expect(secondLookPrompt('x', [])).toContain('found nothing')
    const root = put(tmp(), { 'c.php': '1' })
    const r = applySecondLook(none, { verdicts: [], missed: [{ severity: 'high', title: 'N', file: 'c.php', line: 1, what: 'w', fix: 'f' }] }, root)
    expect(reviewFindings(r.md)).toHaveLength(1)
    expect(r.md).not.toContain('Nothing found')
    expect(applySecondLook(none, { verdicts: [], missed: [] }, root).md).toContain('Nothing found')
    expect(parseSecondLook('no idea')).toBeNull()
  })
})

describe('a whole retest: DeepSeek tests, Claude checks', () => {
  it('runs the old tests from memory on the new code and uses the right sign-in for each', async () => {
    const root = tmp()
    const bin = join(tmp(), 'claude')
    const seen = join(tmp(), 'seen.txt')
    writeFileSync(
      bin,
      `#!/usr/bin/env node
const fs=require('fs'),a=process.argv
if(a.includes('--version')){console.log('2.1.358 (Claude Code)');process.exit()}
const p=a[a.indexOf('-p')+1], w=(f,t)=>fs.writeFileSync(f,typeof t==='string'?t:JSON.stringify(t)), has=(f)=>fs.existsSync(f)
fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({p:p.slice(0,60),base:process.env.ANTHROPIC_BASE_URL||'',model:a[a.indexOf('--model')+1],old:has('previous/tests/F1.sh'),mem:has('previous/memory.json')?JSON.parse(fs.readFileSync('previous/memory.json','utf8')):null})+'\\n')
const f={id:'F1',title:'Printed as is',severity:'high',file:'index.php',line:2,description:'d',impact:'i',recommendation:['Escape it'],test:null,evidence:null}
const again=has('previous')
if(p.includes('Repair only its form')) w('findings.json',[{...f,test:'tests/F1.sh',evidence:'evidence/F1.txt',result:again?'not-reproduced':'reproduced'}])
else if(p.includes('first reviewer')){const m=/candidates-(\\w+)\\.json instead/.exec(p); if(m&&m[1]==='input') process.exit(4); w(m?'candidates-'+m[1]+'.json':'candidates.json',m&&m[1]!=='access'?[]:[{...f,previous:again}])}
else if(p.includes('the tester')){if(!again)w('tests/F1.sh','curl x');w('evidence/F1.txt','out');w('findings.json','[{broken')}
else{w('evidence/recheck/F1.txt','again');w('recheck.json',{summary:'S.',results:[{id:'F1',verdict:'confirmed',reran:true,evidence:'evidence/recheck/F1.txt',...(again?{fixState:'fixed'}:{})}],limits:['Mail: no server']})}
console.log(JSON.stringify({type:'result',is_error:false,result:'ok'}))
`
    )
    chmodSync(bin, 0o755)
    vi.doMock('../src/main/aitools', () => ({ findCli: () => bin }))
    vi.resetModules()
    ;(await import('../src/main/paths')).setRoot(root)
    const o = await import('../src/main/omega')
    const local = { baseUrl: 'https://api.deepseek.com/anthropic', model: 'deepseek-v4-pro', token: 't' }
    const v1 = put(tmp(), { 'index.php': '<?php\necho $_GET["q"];\n' })
    const one = await o.runOmega({ root: v1, name: 'shop', reviewer: 'claude-local', local, modelName: '', models: 'auto', scanners: false, claudeRechecks: true }, () => undefined)
    expect(one.omega).toMatchObject({ proven: 1 })
    expect(one.markdown).toContain('One reading pass')
    expect(one.markdown).toContain('checked by Claude')
    const v2 = put(tmp(), { 'index.php': '<?php\necho htmlspecialchars($_GET["q"]);\n', 'new.php': '<?php' })
    const two = await o.runOmega({ root: v2, name: 'shop v2', reviewer: 'claude-local', local, modelName: '', models: 'auto', scanners: false, claudeRechecks: true, retest: one.id }, () => undefined)
    expect(two.omega).toMatchObject({ fixed: 1, proven: 0 })
    expect(two.markdown).toContain('Since last time 1 file changed, 1 new and 0 removed.')
    const runs = readFileSync(seen, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { p: string; base: string; model: string; old: boolean; mem: { notTestedLastTime: string[]; changedFiles: { changed: string[] } } | null })
    const re = runs.filter((r) => r.p.includes('second reviewer'))
    expect(re.map((r) => [/deepseek/.test(r.base), r.model])).toEqual([[false, 'opus'], [false, 'opus']])
    expect(runs.find((r) => r.p.includes('the tester'))).toMatchObject({ base: 'https://api.deepseek.com/anthropic', model: 'deepseek-v4-pro', old: false })
    const last = runs.at(-1)!
    expect(last.old).toBe(true)
    expect(last.mem).toMatchObject({ notTestedLastTime: ['Mail: no server'], changedFiles: { changed: ['index.php'], added: ['new.php'] } })
    // The proof travels on to the next retest.
    expect(existsSync(join(o.omegaDir(two.id), 'tests/F1.sh'))).toBe(true)
    vi.doUnmock('../src/main/aitools')
  })
})
