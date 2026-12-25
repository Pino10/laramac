import { execFileSync } from 'child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { patchFiles } from '../src/main/omegafix'

const root = mkdtempSync(join(tmpdir(), 'lm-v253-'))
let o: typeof import('../src/main/omega')
const shop = join(root, 'shop')
const php = '<?php\necho $_GET["q"];\n$x = 1;\n$y = 2;\n$z = 3;\n$w = 4;\n$v = 5;\n$u = 6;\n$t = 7;\necho $_GET["name"];\n'
beforeAll(async () => {
  const bin = join(root, 'claude')
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const fs=require('fs'),cp=require('child_process'),a=process.argv
if(a.includes('--version')){console.log('2.1.999');process.exit()}
const p=a[a.indexOf('-p')+1]
const w=(f,x)=>fs.writeFileSync(f,typeof x==='string'?x:JSON.stringify(x))
const f=(id,line,more)=>({id,title:'Printed as is '+id,severity:'high',file:'index.php',line,description:'d',impact:'i',recommendation:['Escape it'],test:'tests/'+id+'.sh',evidence:'evidence/'+id+'.txt',result:'reproduced',...more})
const step=p.includes('You are the developer')?'fix':p.includes('second reviewer')?'re':p.includes('second attacker')?'deep':p.includes('the tester')?'prove':'hunt'
if(step==='hunt')w('candidates.json',[f('F1',2),f('F2',10)])
if(step==='prove'){for(const i of ['F1','F2']){w('tests/'+i+'.sh','echo attack');w('evidence/'+i+'.txt','attack worked')}w('findings.json',[f('F1',2),f('F2',10)])}
if(step==='deep'){w('tests/F3.sh','echo chain');w('evidence/F3.txt','chain');w('findings.json',[f('F1',2),f('F2',10),f('F3',2,{chain:['F1','F2','nonsense']})]);w('matrix.json',[{address:'/users',method:'get',got:{stranger:'302',analyst:'200'},wrong:'analyst may not'},{address:'',got:{}}])}
if(step==='re'){const r=[];for(const i of ['F1','F2','F3']){w('evidence/recheck/'+i+'.txt','again');r.push({id:i,verdict:'confirmed',reran:true,evidence:'evidence/recheck/'+i+'.txt'})}w('recheck.json',{summary:'S.',results:r,limits:[]})}
if(step==='fix'){
  const sub=(x,y)=>w('app/index.php',fs.readFileSync('app/index.php','utf8').replace(x,y))
  sub('echo $_GET["q"]','echo htmlspecialchars($_GET["q"])');w('evidence/fix/F1.txt','attack refused');cp.execFileSync('sh',['tests/save-fix.sh','F1'])
  sub('echo $_GET["name"]','echo htmlspecialchars($_GET["name"])');w('evidence/fix/F2.txt','attack refused');cp.execFileSync('sh',['tests/save-fix.sh','F2'])
  w('tests/F2.sh','echo cheated')
  w('fixes.json',[{id:'F1',attack:'refused',honest:'works',honestWhat:'A search still showed its word',tried:['POST','upper case'],explain:'The word is escaped.'},{id:'F2',attack:'refused',honest:'works',tried:[],explain:'e'},{id:'F3',attack:'not-run',honest:'not-run',tried:[],explain:'Goes away with F1.'}])
}
console.log(JSON.stringify({type:'result',is_error:false,result:'ok'}))
`
  )
  chmodSync(bin, 0o755)
  vi.doMock('../src/main/aitools', () => ({ findCli: () => bin }))
  vi.resetModules()
  ;(await import('../src/main/paths')).setRoot(root)
  o = await import('../src/main/omega')
  mkdirSync(shop)
  writeFileSync(join(shop, 'index.php'), php)
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('Omega’s tested solutions', () => {
  it('proves a fix on the copy, puts it in the report, and leaves the project alone', async () => {
    const r = await o.runOmega({ root: shop, name: 'shop', reviewer: 'claude', modelName: '', models: 'auto', scanners: false }, () => undefined)
    expect(readFileSync(join(shop, 'index.php'), 'utf8')).toBe(php)
    // F2's attack script was changed while fixing, so its result does not count.
    expect(r.omega).toMatchObject({ proven: 3, solved: 1 })
    expect(r.markdown).toContain('**Tested solution:** The word is escaped. Also tried against it: POST; upper case.')
    expect(r.markdown).toContain('**Proposed solution, not proven:** e The attack script was changed or is missing')
    expect(r.markdown).toContain('**A chain of:** F1, F2')
    const dir = o.omegaDir(r.id)
    const html = readFileSync(join(dir, 'report.html'), 'utf8')
    expect(html).toContain('Who can open what')
    expect(html).toContain('analyst may not')
    expect(html).toContain('+echo htmlspecialchars($_GET["q"]);')
    expect(readFileSync(join(dir, 'fix-guide.html'), 'utf8')).toContain('all-fixes.patch')
    // The one file with everything really goes in with one command.
    const copy = join(root, 'their-copy')
    mkdirSync(copy)
    writeFileSync(join(copy, 'index.php'), php)
    execFileSync('patch', ['-p1', '--batch', '-d', copy, '-i', join(dir, 'fixes', 'all-fixes.patch')])
    expect(readFileSync(join(copy, 'index.php'), 'utf8').match(/htmlspecialchars/g)).toHaveLength(2)
    expect(existsSync(join(dir, 'work'))).toBe(false)
  }, 20_000)
  it('can be asked to only look', async () => {
    const r = await o.runOmega({ root: shop, name: 'shop', reviewer: 'claude', modelName: '', models: 'auto', scanners: false, fixes: false, deeper: false }, () => undefined)
    expect(r.omega).toMatchObject({ solved: 0 })
    expect(r.markdown).not.toContain('solution')
    expect(existsSync(join(o.omegaDir(r.id), 'fixes'))).toBe(false)
  }, 20_000)
  it('never takes a patch that reaches outside the project', () => {
    expect(patchFiles('--- a/x.php\n+++ b/x.php\n')).toEqual(['x.php'])
    expect(patchFiles('--- a/../../etc/passwd\n+++ b/x\n')).toBeNull()
    expect(patchFiles('--- /etc/passwd\n+++ /etc/passwd\n')).toBeNull()
    expect(patchFiles('hello')).toBeNull()
  })
})
