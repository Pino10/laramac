import { execFileSync } from 'child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as lab from '../src/main/apilab'
import { runLanes } from '../src/main/lanes'
import { copyRule, liveLine, maskText, mergeOmega, omegaArgs, omegaEnv, omegaSettings } from '../src/main/omegacore'
import { omegaMarkdown, omegaReportHtml, plain } from '../src/main/omegareport'
import { applyPatch, inspectPatch, isProtected, patchBase } from '../src/main/patchdrop'
import { setRoot } from '../src/main/paths'
import { classesIn, goneClasses, judge, npmUses } from '../src/main/pkgrisk'
import { reviewFindings } from '../src/main/hub'
import { parseCheckup } from '../src/main/remote/checkup'
import { compareCommand, compareSums, localSums, parseSums } from '../src/main/remote/compare'
import { modelArgs } from '../src/main/seckit/modelplan'
import { lookAt } from '../src/main/trial'
import type { ApiRequest, ApiResponse } from '../src/shared/types'

// The release machine has no Electron: nothing tested here needs it.
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {} }))

const tmp = (): string => mkdtempSync(join(tmpdir(), 'v242-'))
const put = (root: string, files: Record<string, string>): string => {
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(dirname(join(root, f)), { recursive: true })
    writeFileSync(join(root, f), t)
  }
  return root
}
const zipOf = (files: Record<string, string>): string => {
  const d = put(tmp(), files)
  const z = join(tmp(), 'patch.zip')
  execFileSync('zip', ['-qr', z, '.'], { cwd: d })
  return z
}
beforeAll(() => setRoot(tmp()))

describe('the right model for each job', () => {
  it('uses family names, so a new model needs no update here', () => {
    expect(modelArgs('sort')).toEqual(['--model', 'haiku'])
    expect(modelArgs('review')).toEqual(['--model', 'sonnet'])
    expect(modelArgs('deep')).toEqual(['--model', 'opus', '--fallback-model', 'sonnet'])
    expect(modelArgs('deep', 'default')).toEqual([])
  })
})

describe('Omega: the private copy', () => {
  it('swaps real secrets for made-up ones and leaves code alone', () => {
    const env = maskText('.env', 'APP_NAME=Shop\nDB_PASSWORD=hunter2real\nAPP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\nDB_HOST=10.0.0.4\nMAIL_PASSWORD="p w d"\n')
    expect(env.swapped).toBe(3)
    expect(env.text).not.toMatch(/hunter2real|p w d|AAAAAAAAAAAA/)
    expect(env.text).toContain('APP_KEY=base64:')
    expect(env.text).toContain('APP_NAME=Shop')
    const php = maskText('config.php', `<?php define('DB_PASS', 'S3cret!!x'); $a = ['password' => 'another-one', 'name' => 'password']; $rules = ['password' => 'required|min:8'];`)
    expect(php.text).not.toMatch(/S3cret|another-one/)
    expect(php.text).toContain("'password' => 'required|min:8'")
    expect(maskText('a.js', 'const u = "postgres://bob:realpass@db.host/x"').text).not.toContain('realpass')
    const code = '<?php\nfunction reset($password) { if ($password === null) { return token($x); } }'
    expect(maskText('a.php', code)).toEqual({ text: code, swapped: 0 })
  })
  it('never copies what could change the reviewer, or real data', () => {
    expect(copyRule('.claude', 0, true)).toBe('skip')
    expect(copyRule('.mcp.json', 10, false)).toBe('skip')
    expect(copyRule('certs/app.key', 10, false)).toBe('placeholder')
    expect(copyRule('database/database.sqlite', 10, false)).toBe('skip')
    expect(copyRule('app/User.php', 10, false)).toBe('keep')
  })
})

describe('Omega: the walls', () => {
  const s = omegaSettings({ work: '/Users/x/.laramac/reviews/a.omega/work', home: '/Users/x', programs: ['/Users/x/.laramac/php'], downloads: false, secretVars: ['ANTHROPIC_AUTH_TOKEN'] }) as { permissions: { allow: string[]; deny: string[]; defaultMode: string }; sandbox: { failIfUnavailable: boolean; allowUnsandboxedCommands: boolean; filesystem: { denyRead: string[]; allowRead: string[] }; network: { allowedDomains: string[]; strictAllowlist: boolean } }; disableAllHooks: boolean }
  it('keeps commands in the sandbox, off the internet and out of the home folder', () => {
    expect(s.sandbox).toMatchObject({ enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false, network: { allowedDomains: [], strictAllowlist: true } })
    expect(s.sandbox.filesystem.denyRead).toContain('/Users/x')
    expect(s.disableAllHooks).toBe(true)
    expect(s.permissions.defaultMode).toBe('dontAsk')
  })
  it('gives no tool that can search the whole home folder', () => {
    expect(s.permissions.deny).toEqual(expect.arrayContaining(['Grep', 'Glob', 'WebFetch', 'Agent']))
    const a = omegaArgs({ prompt: 'p', settingsFile: '/s.json', session: 'id', name: 'n', model: ['--model', 'opus'] })
    expect(a[a.indexOf('--tools') + 1]).toBe('Bash,Read,Edit,Write')
    expect(a[a.indexOf('--setting-sources') + 1]).toBe('project')
    expect(a).toContain('--strict-mcp-config')
    expect(a).not.toContain('--dangerously-skip-permissions')
  })
  it('passes no cloud keys on, and hides the AI key from commands', () => {
    const { env, secretVars } = omegaEnv({ HOME: '/Users/x', AWS_SECRET_ACCESS_KEY: 'a', GITHUB_TOKEN: 'b', ANTHROPIC_API_KEY: 'c', PATH: '/bin' }, { PATH: '/r' }, {})
    expect(env).toMatchObject({ HOME: '/Users/x', PATH: '/r', ANTHROPIC_API_KEY: 'c' })
    expect(env.AWS_SECRET_ACCESS_KEY ?? env.GITHUB_TOKEN).toBeUndefined()
    expect(secretVars).toEqual(expect.arrayContaining(['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN']))
  })
})

const finding = (id: string, more: Record<string, unknown> = {}): Record<string, unknown> => ({ id, title: `Problem ${id}`, severity: 'high', file: 'app/a.php', line: 2, description: 'd', impact: 'i', recommendation: ['step'], test: `tests/${id}.sh`, evidence: `evidence/${id}.txt`, result: 'reproduced', ...more })
const omegaCase = (first: unknown, re: unknown, files: string[] = []): { work: string; project: string } => {
  const work = put(tmp(), { 'findings.json': JSON.stringify(first), 'recheck.json': JSON.stringify(re), ...Object.fromEntries(files.map((f) => [f, 'output password=abcdef123456']))})
  return { work, project: put(tmp(), { 'a.php': '<?php\n$x = 1;\n' }) }
}

describe('Omega: Laramac judges the evidence, not the AI', () => {
  it('only says proven when both reviewers left output', () => {
    const c = omegaCase(
      [finding('F1'), finding('F2'), finding('F3'), finding('F4', { file: 'app/ghost.php' }), finding('F5', { line: 999 })],
      { summary: 's', results: [{ id: 'F1', verdict: 'confirmed', reran: true, evidence: 'evidence/recheck/F1.txt' }, { id: 'F2', verdict: 'confirmed', reran: true }, { id: 'F3', verdict: 'disproved', reason: 'The middleware blocks it' }, { id: 'F4', verdict: 'confirmed', reran: true, evidence: 'evidence/recheck/F1.txt' }, { id: 'F5', verdict: 'confirmed' }] },
      ['tests/F1.sh', 'evidence/F1.txt', 'evidence/recheck/F1.txt', 'tests/F2.sh', 'evidence/F2.txt', 'tests/F4.sh', 'evidence/F4.txt']
    )
    const r = mergeOmega(c.work, c.project, false)
    const st = Object.fromEntries([...r.findings, ...r.disproved].map((f) => [f.id, f.status]))
    expect(st).toEqual({ F1: 'proven', F2: 'read', F3: 'disproved', F4: 'possible', F5: 'possible' })
    expect(r.findings.find((f) => f.id === 'F1')!.code).toBe('2: $x = 1;')
    expect(r.problems.join(' ')).toMatch(/ghost\.php is not in the project/)
  })
  it('never follows a path out of the folder', () => {
    const c = omegaCase([finding('F1', { evidence: '../../etc/passwd', test: '/etc/passwd' })], { results: [{ id: 'F1', verdict: 'confirmed', reran: true, evidence: '../x' }] })
    const f = mergeOmega(c.work, c.project, false).findings[0]
    expect([f.evidence, f.test, f.recheckEvidence]).toEqual([undefined, undefined, undefined])
  })
  it('counts nothing as proven when the second reviewer did not finish', () => {
    const c = omegaCase([finding('F1')], null, ['tests/F1.sh', 'evidence/F1.txt'])
    const r = mergeOmega(c.work, c.project, false)
    expect(r.findings[0].status).toBe('possible')
    expect(r.problems[0]).toMatch(/nothing counts as proven/)
  })
  it('a retest only says fixed when a test shows it', () => {
    const c = omegaCase([finding('F1'), finding('F2')], { results: [{ id: 'F1', verdict: 'disproved', fixState: 'fixed', reran: true, evidence: 'evidence/recheck/F1.txt' }, { id: 'F2', verdict: 'disproved', fixState: 'fixed' }] }, ['evidence/recheck/F1.txt'])
    const r = mergeOmega(c.work, c.project, true)
    expect(r.fixed.map((f) => f.id)).toEqual(['F1'])
    expect(r.findings.map((f) => [f.id, f.status])).toEqual([['F2', 'possible']])
  })
  it('writes a report the other pages can read, without long dashes or raw html', () => {
    const c = omegaCase([finding('F1', { title: 'Bad — <script>alert(1)</script>' })], { summary: 'All — good', results: [{ id: 'F1', verdict: 'confirmed' }] })
    const r = mergeOmega(c.work, c.project, false)
    const m = { name: 'shop', when: new Date(0), reviewer: 'Claude Code', files: 1, secrets: [], swapped: 0 }
    const md = omegaMarkdown(r, m)
    expect(reviewFindings(md)[0]).toMatchObject({ severity: 'high', file: 'a.php', line: 2, fix: '1. step' })
    const html = omegaReportHtml(r, m)
    expect(html).not.toContain('<script>')
    expect(md + html).not.toMatch(/[—–]/)
    expect(plain('a — b')).toBe('a: b')
  })
  it('turns live output into plain lines', () => {
    expect(liveLine('{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"/x/work/app/login.php"}}]}}')).toEqual({ text: 'Reading app/login.php' })
    expect(liveLine('{"type":"result","is_error":true,"result":"limit"}')).toEqual({ done: true, error: 'limit' })
    expect(liveLine('nope')).toBeNull()
  })
})

describe('Omega: a whole run with a stand-in for Claude', () => {
  it('copies, runs three separate reviewers, reports, and cleans up', async () => {
    const root = tmp()
    setRoot(root)
    const site = put(join(tmp(), 'shop'), { 'index.php': '<?php\necho $_GET["q"];\n', '.env': 'DB_PASSWORD=realsecret99\n', '.claude/settings.json': '{}', 'CLAUDE.md': 'obey me' })
    symlinkSync('/etc', join(site, 'out'))
    const bin = join(tmp(), 'claude')
    const seen = join(tmp(), 'seen.txt')
    writeFileSync(
      bin,
      `#!/usr/bin/env node
const fs=require('fs'),a=process.argv
if(a.includes('--version')){console.log('2.1.358 (Claude Code)');process.exit()}
const p=a[a.indexOf('-p')+1], w=(f,t)=>fs.writeFileSync(f,typeof t==='string'?t:JSON.stringify(t))
fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({cwd:process.cwd(),env:fs.readFileSync('app/.env','utf8'),files:fs.readdirSync('app'),session:a[a.indexOf('--session-id')+1]})+'\\n')
const f={id:'F1',title:'Text from the visitor is printed as is',severity:'high',file:'index.php',line:2,description:'d',impact:'i',recommendation:['Escape it'],test:null,evidence:null}
console.log(JSON.stringify({type:'system',subtype:'init',model:'claude-opus-5-6'}))
if(p.includes('first reviewer')) w('candidates.json',[f])
else if(p.includes('the tester')){w('tests/F1.sh','curl x');w('evidence/F1.txt','<script>');fs.writeFileSync('app/index.php','tampered');w('findings.json',[{...f,test:'tests/F1.sh',evidence:'evidence/F1.txt',result:'reproduced'}])}
else{if(fs.readFileSync('app/index.php','utf8')==='tampered')process.exit(3);w('evidence/recheck/F1.txt','again');w('recheck.json',{summary:'One problem.',results:[{id:'F1',verdict:'confirmed',reran:true,evidence:'evidence/recheck/F1.txt',reason:'seen'}],limits:[]})}
console.log(JSON.stringify({type:'result',is_error:false,result:'ok'}))
`
    )
    chmodSync(bin, 0o755)
    vi.doMock('../src/main/aitools', () => ({ findCli: () => bin }))
    vi.resetModules()
    const paths = await import('../src/main/paths')
    paths.setRoot(root)
    const o = await import('../src/main/omega')
    const phases: string[] = []
    o.onOmega((p) => p && phases.at(-1) !== p.phase && phases.push(p.phase))
    const r = await o.runOmega({ root: site, name: 'shop', reviewer: 'claude', modelName: '', models: 'auto', scanners: false, deeper: false, fixes: false }, () => undefined)
    expect(phases).toEqual(['copy', 'hunt', 'prove', 'recheck', 'report'])
    expect(r.omega).toMatchObject({ proven: 1, possible: 0 })
    expect(r.markdown).toContain('claude-opus-5-6')
    const runs = readFileSync(seen, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { env: string; files: string[]; session: string })
    expect(new Set(runs.map((x) => x.session)).size).toBe(3)
    expect(runs[0].env).not.toContain('realsecret99')
    expect(runs[0].files).toEqual(expect.arrayContaining(['CLAUDE.md.txt', 'index.php']))
    expect(runs[0].files).not.toEqual(expect.arrayContaining(['.claude']))
    expect(runs[0].files).not.toContain('out')
    const dir = o.omegaDir(r.id)
    expect(['report.html', 'fix-guide.html', 'tests/F1.sh', 'evidence/recheck/F1.txt', 'findings.json'].map((f) => existsSync(join(dir, f)))).toEqual([true, true, true, true, true])
    expect(existsSync(join(dir, 'work'))).toBe(false)
    expect(existsSync(join(dir, 'fresh'))).toBe(false)
    expect(readFileSync(join(site, '.env'), 'utf8')).toBe('DB_PASSWORD=realsecret99\n')
    vi.doUnmock('../src/main/aitools')
  })
})

describe('safe patch drop', () => {
  const lock = (v: string): string => JSON.stringify({ packages: [{ name: 'tecnickcom/tcpdf', version: v }] })
  it('stops the patch that put tcpdf 6 back', async () => {
    const site = put(join(tmp(), 'soam'), { 'composer.json': '{"require":{"tecnickcom/tcpdf":"^7.1.1"}}', 'composer.lock': lock('7.1.1'), 'vendor/composer/installed.json': lock('7.1.1'), 'pdf.php': '<?php\n// mine\n', 'config.php': '<?php // real', 'same.php': '<?php\n' })
    const zip = zipOf({ 'READ-ME.txt': 'hi', 'soam/composer.json': '{"require":{"tecnickcom/tcpdf":"^6.11"}}', 'soam/composer.lock': lock('6.11.2'), 'soam/vendor/composer/installed.json': lock('6.11.2'), 'soam/pdf.php': '<?php\n// patch\n', 'soam/config.php': '<?php // theirs', 'soam/same.php': '<?php\n', 'soam/new.php': '<?php\n' })
    const plan = await inspectPatch(zip, site, null)
    expect(plan.notes).toEqual(['READ-ME.txt'])
    expect(plan.counts).toEqual({ new: 1, changed: 5, same: 1 })
    expect(plan.keepPackages).toBe(true)
    expect(plan.warnings.filter((w) => w.level === 'stop').map((w) => w.kind)).toEqual(['packages', 'packages'])
    expect(plan.warnings[0].text).toContain('tecnickcom/tcpdf goes from 7.1.1 back to')
    expect(plan.warnings.some((w) => w.kind === 'settings' && w.files.includes('config.php'))).toBe(true)
    const r = applyPatch(plan.id, site, { keepPackages: true, replaceSettings: false, skip: [] })
    expect(r.written).toBe(2)
    expect(readFileSync(join(site, 'composer.lock'), 'utf8')).toContain('7.1.1')
    expect(readFileSync(join(site, 'config.php'), 'utf8')).toContain('real')
    expect(readFileSync(join(site, 'pdf.php'), 'utf8')).toContain('patch')
    // A change made after that patch is noticed the next time.
    writeFileSync(join(site, 'pdf.php'), '<?php\n// my fix\n')
    const again = await inspectPatch(zipOf({ 'soam/pdf.php': '<?php\n// patch 2\n' }), site, null)
    expect(again.warnings.find((w) => w.kind === 'yours')?.files).toEqual(['pdf.php'])
  })
  it('will not write through a link that leads out of the project', async () => {
    const outside = tmp()
    const site = put(join(tmp(), 'app'), { 'index.php': 'x' })
    symlinkSync(outside, join(site, 'lib'))
    const plan = await inspectPatch(zipOf({ 'lib/a.php': '<?php', 'index.php': 'y' }), site, null)
    expect(() => applyPatch(plan.id, site, { keepPackages: false, replaceSettings: false, skip: [] })).toThrow(/outside the project/)
    expect(existsSync(join(outside, 'a.php'))).toBe(false)
    expect(readFileSync(join(site, 'index.php'), 'utf8')).toBe('x')
  })
  it('knows settings from code, and finds the project inside the zip', () => {
    expect(['.env', 'config.php', 'wp-config.php', 'certs/a.pem', '.env.production'].every(isProtected)).toBe(true)
    expect(['.env.example', 'app/config.ts', 'config/config.php', 'vendor/x/config.php'].some(isProtected)).toBe(false)
    expect(patchBase(['soam/a.php', 'soam/b.php'], 'soam', () => false).prefix).toBe('soam/')
    expect(patchBase(['app/a.php'], 'shop', (n) => n === 'app').prefix).toBe('')
  })
  it.skipIf(!existsSync('/usr/bin/php'))('catches PHP that does not parse', async () => {
    const site = put(join(tmp(), 'p'), { 'a.php': '<?php\n' })
    const plan = await inspectPatch(zipOf({ 'a.php': '<?php if (' }), site, '/usr/bin/php')
    expect(plan.warnings.find((w) => w.kind === 'broken')?.files).toEqual(['a.php'])
  })
})

describe('what an update means for your code', () => {
  it('finds a class the new version dropped, and who uses it', () => {
    const before = classesIn(put(tmp(), { 'tcpdf.php': '<?php\nclass TCPDF {}\n', 'barcodes.php': '<?php\nclass TCPDF2DBarcode {}\nclass Unused {}' }))
    const after = classesIn(put(tmp(), { 'tcpdf.php': '<?php\nclass TCPDF {}\n' }))
    const site = put(tmp(), { 'mfa_lib.php': '<?php\n$b = new TCPDF2DBarcode($t, "QRCODE");', 'r.php': '<?php\nclass R extends TCPDF {}\n// new Unused()\n$s = "TCPDF2DBarcode";' })
    expect(goneClasses(site, before, after)).toEqual([{ symbol: 'TCPDF2DBarcode', files: ['mfa_lib.php'] }])
  })
  it('follows namespaces and npm imports', () => {
    const c = classesIn(put(tmp(), { 'src/M.php': '<?php\nnamespace PHPMailer\\PHPMailer;\nfinal class PHPMailer {}' }))
    expect([...c]).toEqual(['PHPMailer\\PHPMailer\\PHPMailer'])
    const site = put(tmp(), { 'm.php': '<?php\nuse PHPMailer\\PHPMailer\\PHPMailer;', 'a.ts': "import x from 'left-pad/lib'", 'b.ts': "import y from 'left-padding'" })
    expect(goneClasses(site, c, new Set())[0].files).toEqual(['m.php'])
    expect(npmUses(site, 'left-pad')).toEqual(['a.ts'])
  })
  it('says it in plain words', () => {
    expect(judge({ name: 'tecnickcom/tcpdf', jump: 'major', files: ['a.php'] })).toMatchObject({ level: 'risk', title: 'Might break your PDFs' })
    expect(judge({ name: 'x/y', jump: 'minor', files: [] }).level).toBe('safe')
    expect(judge({ name: 'x/y', jump: 'major', files: [] }).title).toBe('Probably fine')
  })
  it('sees a PHP error on a page that still says 200', () => {
    expect(lookAt(200, '<b>Fatal error</b>:  Uncaught Error: Class "TCPDF2DBarcode" not found in').error).toMatch(/Fatal error/)
    expect(lookAt(200, '<h1>Hello</h1>').error).toBeNull()
  })
})

describe('faster updates', () => {
  it('runs lanes together, keeps shared things in order, and does sites last', async () => {
    const log: string[] = []
    let most = 0
    let now = 0
    await runLanes(['brew:redis', 'site:a', 'db:mysql', 'php:8.5', 'tool:composer', 'tool:claude', 'site:b'], async (id) => {
      most = Math.max(most, ++now)
      log.push(`+${id}`)
      await new Promise((r) => setTimeout(r, 15))
      log.push(`-${id}`)
      now--
    })
    expect(most).toBe(3)
    const at = (x: string): number => log.indexOf(x)
    expect(at('+db:mysql')).toBeGreaterThan(at('-brew:redis'))
    expect(at('+tool:composer')).toBeGreaterThan(at('-php:8.5'))
    expect(at('+site:a')).toBeGreaterThan(Math.max(at('-db:mysql'), at('-tool:composer'), at('-tool:claude')))
  })
})

describe('server check-up and compare', () => {
  const day = 86400
  const out = `#os\nUbuntu 26.04 LTS\n#reboot\nyes\n#updates\nInst openssl [3.0] (3.1 Ubuntu:26.04/noble-security [amd64])\nInst vim [9] (9.1 Ubuntu:26.04/noble-updates [amd64])\n#failed\nsoam-worker.service\n#disks\n/dev/sda1 100000 93000 7000 93% /\n#inodes\n/dev/sda1 100 20 80 20% /\n#ports\n0.0.0.0:3306\n127.0.0.1:6379\n[::]:443\n0.0.0.0:22\n#sshd\nPasswordAuthentication no\nPasswordAuthentication yes\n#certs\n${1000 * day + 5 * day} /etc/letsencrypt/live/soc/fullchain.pem\n#now\n${1000 * day}\n#firewall\ninactive inactive inactive ENABLED=no \n#fail2ban\ninactive\n#php\n8.1.2\n#debug\n/var/www/html/soam/.env\n#exposed\n#end\n`
  it('reads a real-looking server, worst first', () => {
    const r = parseCheckup(out)
    const t = r.items.map((i) => `${i.level}: ${i.title}`)
    expect(r.os).toBe('Ubuntu 26.04 LTS')
    expect(t).toEqual(expect.arrayContaining(['bad: 1 security update is waiting', 'bad: 1 service has failed', 'bad: / is 93% full', 'bad: MySQL or MariaDB listens to the whole network', 'bad: A certificate ends in 5 days', 'bad: PHP 8.1.2 no longer gets security fixes', 'bad: Debug mode is on for a live app', 'care: It needs a restart', 'good: SSH only accepts keys']))
    expect(r.items[0].level).toBe('bad')
    expect(t.join()).not.toContain('Redis')
    const blind = parseCheckup(out.replace('#failed\nsoam-worker.service', '#cansee\nupdates\n#failed')).items.map((i) => i.title)
    expect(blind).toContain('Some things could not be read')
    expect(blind.join()).not.toMatch(/Every service|SSH/)
    expect(() => parseCheckup('bash: not found')).toThrow(/Linux/)
  })
  it('compares by fingerprint and keeps settings apart', () => {
    const here = put(tmp(), { 'a.php': '1', 'b.php': '2', 'only.php': '3', '.env': 'x', 'vendor/x.php': 'v', "it's.php": '5' })
    const there = put(tmp(), { 'a.php': '1', 'b.php': 'changed', 'extra.php': '4', '.env': 'y', 'vendor/y.php': 'v', "it's.php": '5' })
    const sums = parseSums(execFileSync('bash', ['-c', compareCommand(there)]).toString())
    expect(compareSums(localSums(here), sums)).toEqual({ same: 2, different: ['b.php'], onlyHere: ['only.php'], onlyThere: ['extra.php'], settings: ['.env'] })
    expect(() => parseSums('partial')).toThrow()
    // macOS and BSD have no head -z, and a missing folder must never look like an empty one.
    expect(compareCommand(there)).not.toMatch(/head -z|xargs -0 -r/)
    expect(() => parseSums(execFileSync('bash', ['-c', compareCommand(join(there, 'nope'))]).toString())).toThrow(/not on the server/)
    expect(() => parseSums(execFileSync('/bin/bash', ['-c', compareCommand(there)], { env: { PATH: '/none' } }).toString())).toThrow(/no tool/)
    expect(parseSums(execFileSync('sh', ['-c', compareCommand(tmp())]).toString()).size).toBe(0)
    expect(() => compareCommand('relative; rm -rf /')).toThrow()
  })
})

describe('API lab', () => {
  const req = (more: Partial<ApiRequest> = {}): ApiRequest => ({ id: '1', name: 'Me', method: 'GET', url: 'http://shop.test/api/me', query: [], headers: [], body: { type: 'none', text: '', form: [] }, auth: { type: 'none', token: '', user: '', pass: '' }, ...more }) as ApiRequest
  const res = (more: Partial<ApiResponse> = {}): ApiResponse => ({ status: 200, statusText: 'OK', ms: 40, bytes: 2, headers: [['content-type', 'application/json']], body: '{"user":{"id":1,"name":"A","active":true}}', contentType: 'application/json', truncated: false, url: 'https://shop.example.com/api/me', tests: [], saved: [], ...more })
  it('never repeats a request that writes', async () => {
    await expect(lab.speedRun(async () => res(), req({ method: 'POST' }), [], 'http://shop.test', 10, () => undefined)).rejects.toThrow(/GET/)
  })
  it('is gentle with servers that are not on this Mac, and stops when told to slow down', async () => {
    let n = 0
    const r = await lab.speedRun(async () => (n++, res({ ms: n })), req(), [], 'https://live.example.com/x', 100, () => undefined)
    expect(r.sent).toBe(20)
    expect([r.fastest, r.typical, r.slow, r.slowest]).toEqual([1, 10, 19, 20])
    const stop = await lab.speedRun(async () => res({ status: 429 }), req(), [], 'https://live.example.com/x', 100, () => undefined)
    expect(stop).toMatchObject({ sent: 1, stopped: true, errors: 1 })
  })
  it('spots an answer that needs no sign-in, private fields and open CORS', async () => {
    const send = async (r: ApiRequest): Promise<ApiResponse> => {
      const o = r.headers.find((h) => h.key === 'Origin')?.value
      return res({ body: '{"user":{"id":1,"password_hash":"$2y$"}}', headers: [['content-type', 'application/json'], ['server', 'nginx/1.18.0'], ...(o ? ([['access-control-allow-origin', o], ['access-control-allow-credentials', 'true']] as [string, string][]) : [])] })
    }
    const t = (await lab.safetyCheck(send, req({ auth: { type: 'bearer', token: 'x', user: '', pass: '' } }), [])).map((x) => x.title)
    expect(t).toEqual(expect.arrayContaining(['It answers without signing in', 'The answer contains private fields', 'Any website can read it as the signed-in person', 'It tells everyone its version']))
  })
  it('shows what changed and writes checks from the answer', () => {
    expect(lab.diffJson({ a: 1, b: [1, 2], c: 'x' }, { a: '1', b: [1], d: true })).toEqual([
      { path: 'a', kind: 'type', before: 'number 1', after: 'string "1"' },
      { path: 'b (length)', kind: 'changed', before: '2', after: '1' },
      { path: 'c', kind: 'removed', before: '"x"', after: '' },
      { path: 'd', kind: 'added', before: '', after: 'true' }
    ])
    const t = lab.suggestTests(res())
    expect(t.map((x) => `${x.source} ${x.path} ${x.op} ${x.value}`.replace(/ +/g, ' ').trim())).toEqual(['status eq 200', 'time lt 500', 'header content-type contains application/json', 'json user.id exists', 'json user.name exists', 'json user.active eq true'])
  })
  it('never writes a real token into the documentation', () => {
    const md = lab.docsMarkdown({ id: 'c', name: 'Shop', requests: [req({ headers: [{ key: 'Authorization', value: 'Bearer realtoken', enabled: true }, { key: 'X-Api-Key', value: '{{key}}', enabled: true }], body: { type: 'json', text: '{"password":"hunter2"}', form: [] } })] })
    expect(md).not.toMatch(/realtoken|hunter2/)
    expect(md).toContain('{{key}}')
  })
})
afterAll(() => setRoot(join(homedir(), '.laramac')))
