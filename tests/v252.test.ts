import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'lm-v252-'))
const seen = join(root, 'seen.txt')
const mode = join(root, 'mode')
let o: typeof import('../src/main/omega')
let shop = ''
/** A stand-in for Claude Code: `mode` says at which step it hits a weekly limit, or hangs. */
beforeAll(async () => {
  const bin = join(root, 'claude')
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const fs=require('fs'),a=process.argv
if(a.includes('--version')){console.log('2.1.999');process.exit()}
const p=a[a.indexOf('-p')+1],re=a.indexOf('--resume'),sid=a[(re>0?re:a.indexOf('--session-id'))+1],mode=fs.readFileSync(${JSON.stringify(mode)},'utf8')
const w=(f,x)=>fs.writeFileSync(f,typeof x==='string'?x:JSON.stringify(x))
const store=${JSON.stringify(root)}+'/s-'+sid
let step=p.includes('second reviewer')?'recheck':p.includes('the tester')?'prove':'hunt'
if(re>0){if(!fs.existsSync(store)||mode==='lost'){console.log(JSON.stringify({type:'result',is_error:true,result:'No conversation found with session ID: '+sid}));process.exit(1)}step=fs.readFileSync(store,'utf8')}
fs.writeFileSync(store,step)
fs.appendFileSync(${JSON.stringify(seen)},step+(re>0?' again':'')+'\\n')
if(mode==='limit '+step&&re<0){console.log(JSON.stringify({type:'result',is_error:true,result:"You've hit your weekly limit · resets Dec 28, 5pm"}));process.exit(1)}
if(mode==='hang '+step&&re<0){setTimeout(()=>{},60000)}else{
const f={id:'F1',title:'Printed as is',severity:'high',file:'index.php',line:2,description:'d',impact:'i',recommendation:['x'],test:'tests/F1.sh',evidence:'evidence/F1.txt'}
if(step==='hunt')w('candidates.json',[f])
if(step==='prove'){w('tests/F1.sh','curl x');w('evidence/F1.txt','out');w('findings.json',[{...f,result:'reproduced'}])}
if(step==='recheck'){w('evidence/recheck/F1.txt','again');w('recheck.json',{summary:'S.',results:[{id:'F1',verdict:'confirmed',reran:true,evidence:'evidence/recheck/F1.txt'}],limits:[]})}
console.log(JSON.stringify({type:'result',is_error:false,result:'ok'}))}
`
  )
  chmodSync(bin, 0o755)
  vi.doMock('../src/main/aitools', () => ({ findCli: () => bin }))
  vi.resetModules()
  ;(await import('../src/main/paths')).setRoot(root)
  o = await import('../src/main/omega')
  shop = join(root, 'shop')
  mkdirSync(shop)
  writeFileSync(join(shop, 'index.php'), '<?php\necho $_GET["q"];\n')
})
afterAll(() => rmSync(root, { recursive: true, force: true }))
const run = (): Promise<unknown> => o.runOmega({ root: shop, name: 'shop', reviewer: 'claude', modelName: '', models: 'auto', scanners: false, deeper: false, fixes: false }, () => undefined)
const steps = (): string[] => {
  const l = readFileSync(seen, 'utf8').trim().split('\n')
  rmSync(seen)
  return l
}

describe('an Omega review that is cut off', () => {
  it('pauses at a limit, and goes on in the same conversation without starting over', async () => {
    writeFileSync(mode, 'limit recheck')
    await expect(run()).rejects.toThrow(/nothing is lost/)
    expect(o.omegaState()?.status).toBe('paused')
    const [p] = o.pausedOmegas()
    expect(p).toMatchObject({ name: 'shop', phase: 'recheck', canReport: true })
    expect(p.why).toContain('weekly limit')
    expect(steps()).toEqual(['hunt', 'prove', 'recheck'])
    // The code may be gone by then, as with a zip.
    rmSync(shop, { recursive: true })
    const r = await o.continueOmega(p.id, 'go', undefined, () => undefined)
    expect(steps()).toEqual(['recheck again'])
    expect(r.omega).toMatchObject({ proven: 1 })
    expect(o.pausedOmegas()).toEqual([])
    expect(existsSync(join(o.omegaDir(p.id), 'work'))).toBe(false)
    expect(existsSync(join(o.omegaDir(p.id), 'fresh'))).toBe(false)
    mkdirSync(shop)
    writeFileSync(join(shop, 'index.php'), '<?php\necho $_GET["q"];\n')
  })
  it('can write the report without the rest, and says so', async () => {
    writeFileSync(mode, 'limit recheck')
    await expect(run()).rejects.toThrow()
    steps()
    const r = await o.continueOmega(o.pausedOmegas()[0].id, 'report', undefined, () => undefined)
    expect(existsSync(seen)).toBe(false)
    expect(r.omega).toMatchObject({ proven: 0, possible: 1 })
    expect(r.markdown).toContain('asked for the report without the rest')
  })
  it('survives closing Laramac, and starts the step again when its conversation is gone', async () => {
    writeFileSync(mode, 'hang prove')
    const going = run().catch((e: Error) => e)
    await vi.waitFor(() => expect(readFileSync(seen, 'utf8')).toContain('prove'), { timeout: 10_000 })
    await o.leaveOmega()
    expect(String(await going)).toContain('closed while it worked')
    steps()
    const [p] = o.pausedOmegas()
    expect(p.phase).toBe('prove')
    writeFileSync(mode, 'lost')
    const r = await o.continueOmega(p.id, 'go', undefined, () => undefined)
    expect(steps()).toEqual(['prove', 'recheck'])
    expect(r.omega).toMatchObject({ proven: 1 })
  })
  it('keeps no key on disk, and forgets what you throw away', async () => {
    writeFileSync(mode, 'limit prove')
    await o.runOmega({ root: shop, name: 'shop', reviewer: 'claude-local', local: { baseUrl: 'http://127.0.0.1:1234/v1', model: 'm', token: 'sk-verysecret' }, modelName: 'm', models: 'auto', scanners: false, deeper: false, fixes: false }, () => undefined).catch(() => undefined)
    const [p] = o.pausedOmegas()
    expect(readFileSync(join(o.omegaDir(p.id), 'carry-on.json'), 'utf8')).not.toContain('verysecret')
    expect(o.pausedModel(p.id)).toEqual({ baseUrl: 'http://127.0.0.1:1234/v1', model: 'm' })
    o.dropOmega('../../etc')
    o.dropOmega(p.id)
    expect(existsSync(o.omegaDir(p.id))).toBe(false)
    await expect(o.continueOmega(p.id, 'go', undefined, () => undefined)).rejects.toThrow(/can no longer go on/)
  })
  it('still stops for good when you press Stop', async () => {
    rmSync(seen, { force: true })
    writeFileSync(mode, 'hang prove')
    const going = run().catch((e: Error) => e)
    await vi.waitFor(() => expect(readFileSync(seen, 'utf8')).toContain('prove'), { timeout: 10_000 })
    o.cancelOmega()
    await going
    expect(o.omegaState()?.status).toBe('stopped')
    expect(o.pausedOmegas()).toEqual([])
  })
})
