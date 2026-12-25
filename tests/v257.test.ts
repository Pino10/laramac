import { describe, expect, it } from 'vitest'
import { mkdtempSync } from 'fs'
import { createServer } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { spawn } from 'child_process'
import { leftovers, ManagedProcess } from '../src/main/process'

const log = (): string => join(mkdtempSync(join(tmpdir(), 'v257-')), 'x.log')
// Takes a moment to stop, like a database does.
const slow = { command: process.execPath, args: ['-e', "process.on('SIGTERM',()=>setTimeout(()=>process.exit(0),300));setInterval(()=>{},1000)", 'v257-slow'] }
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

describe('stopping and starting', () => {
  it('a start during a stop waits, and is not forgotten', async () => {
    const proc = new ManagedProcess('Test')
    const spec = { ...slow, logFile: log() }
    await proc.start(spec)
    await pause(300)
    const first = proc.pid
    const stopping = proc.stop()
    expect(proc.running).toBe(false)
    await proc.start(spec)
    await stopping
    expect(proc.running).toBe(true)
    expect(proc.pid).not.toBe(first)
    await proc.stop()
    expect(proc.running).toBe(false)
  })

  it('two starts at once make one process', async () => {
    const proc = new ManagedProcess('Test')
    const spec = { ...slow, args: [...slow.args, 'twice'], logFile: log() }
    await Promise.all([proc.start(spec), proc.start(spec)])
    const pid = proc.pid
    await proc.start(spec)
    expect(proc.pid).toBe(pid)
    await proc.stop()
    const early = proc.start(spec)
    await proc.stop()
    await early
    expect(proc.running).toBe(false)
  })

  it('stops a copy it lost track of, and only an identical one', async () => {
    expect(leftovers('/a/mysqld', ['--x'], ' 41 /a/mysqld --x\n 42 /a/mysqld --y\n 43 /b/mysqld --x\n')).toEqual([41])
    const args = [...slow.args, 'lost']
    const lost = spawn(slow.command, args, { stdio: 'ignore' })
    const gone = new Promise((r) => lost.once('exit', r))
    await pause(300)
    const proc = new ManagedProcess('Test')
    await proc.start({ command: slow.command, args, logFile: log() })
    await gone
    expect(proc.running).toBe(true)
    await proc.stop()
  })

  it('does not call it started when another program holds the port', async () => {
    const other = createServer().listen(0, '127.0.0.1')
    await new Promise((r) => other.once('listening', r))
    const port = (other.address() as { port: number }).port
    const proc = new ManagedProcess('Test')
    await expect(proc.start({ ...slow, args: [...slow.args, 'port'], logFile: log() }, port)).rejects.toThrow('already used')
    expect(proc.running).toBe(false)
    other.close()
  })
})
