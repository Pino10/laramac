import { execFile, spawn, type ChildProcess } from 'child_process'
import { createWriteStream, existsSync, readFileSync } from 'fs'
import { connect } from 'net'
import { EventEmitter } from 'events'

/** Every managed process reports unexpected exits here, so the app can tell the user. */
export const processEvents = new EventEmitter()

export function waitForPort(port: number, timeoutMs: number, host = '127.0.0.1'): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve) => {
    const attempt = (): void => {
      const socket = connect({ port, host })
      socket.once('connect', () => {
        socket.destroy()
        resolve(true)
      })
      socket.once('error', () => {
        socket.destroy()
        if (Date.now() > deadline) resolve(false)
        else setTimeout(attempt, 200)
      })
    }
    attempt()
  })
}

export function isPortOpen(port: number, host = '127.0.0.1'): Promise<boolean> {
  return waitForPort(port, 0, host)
}

export function tailFile(path: string, lines = 12): string {
  try {
    if (!existsSync(path)) return ''
    return readFileSync(path, 'utf8').trim().split('\n').slice(-lines).join('\n')
  } catch {
    return ''
  }
}

export interface ProcessSpec {
  command: string
  args: string[]
  cwd?: string
  env?: NodeJS.ProcessEnv
  logFile: string
  /** Runs in its own process group, so stopping also stops everything it started (npm, then Vite). */
  group?: boolean
}

/**
 * Copies of this exact command that are already running but that Laramac lost track of, for
 * example after a force quit. Only an identical command line counts, so another app's server
 * is never touched.
 */
export function leftovers(command: string, args: string[], list: string): number[] {
  const wanted = [command, ...args].join(' ')
  return list
    .split('\n')
    .map((line) => /^\s*(\d+)\s+(.*?)\s*$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m && m[2] === wanted)
    .map((m) => Number(m[1]))
    .filter((pid) => pid > 1 && pid !== process.pid)
}

function processList(): Promise<string> {
  return new Promise((resolve) => {
    execFile('ps', ['-axww', '-o', 'pid=,command='], { maxBuffer: 1024 * 1024 * 8 }, (err, out) => resolve(err ? '' : out))
  })
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Asks them to stop and waits, so their files and port are free before a new one starts. */
async function stopLeftovers(pids: number[], timeoutMs = 12000): Promise<void> {
  for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGTERM')
  const deadline = Date.now() + timeoutMs
  while (pids.some(alive) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200))
  for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGKILL')
}

/** Every managed process Laramac has, for the Overview's live list. */
const ALL = new Set<ManagedProcess>()
export function runningProcesses(): { name: string; pid: number; since: number }[] {
  return [...ALL].filter((p) => p.running && p.pid).map((p) => ({ name: p.name, pid: p.pid as number, since: p.startedAt }))
}

/** A long-running child process with log capture, readiness checks and graceful shutdown. */
export class ManagedProcess extends EventEmitter {
  private child: ChildProcess | null = null
  private stopping = false
  /** A stop in progress: a start waits for it. */
  private ending: Promise<void> | null = null
  /** A start in progress: a second one joins it. */
  private beginning: Promise<void> | null = null
  /** Between being asked to start and the process existing. */
  private preparing = false
  private group = false
  /** When it last started, for its uptime. */
  startedAt = 0

  constructor(public readonly name: string) {
    super()
    ALL.add(this)
  }

  get running(): boolean {
    // One that is stopping no longer counts, so it can be started again (the start waits for it).
    return !!this.child && !this.stopping && this.child.exitCode === null && this.child.signalCode === null
  }

  get pid(): number | undefined {
    return this.child?.pid
  }

  start(spec: ProcessSpec, readyPort?: number, timeoutMs = 15000): Promise<void> {
    if (this.beginning) return this.beginning
    this.beginning = this.begin(spec, readyPort, timeoutMs).finally(() => {
      this.beginning = null
    })
    return this.beginning
  }

  private async clearTheWay(spec: ProcessSpec, readyPort: number | undefined): Promise<void> {
    if (!spec.group) await stopLeftovers(leftovers(spec.command, spec.args, await processList()))
    // Something else answering on the port would look like a successful start.
    if (readyPort !== undefined && (await isPortOpen(readyPort))) {
      throw new Error(`${this.name} could not start: port ${readyPort} is already used by another program. Close it, then try again.`)
    }
  }

  private async begin(spec: ProcessSpec, readyPort: number | undefined, timeoutMs: number): Promise<void> {
    if (this.ending) await this.ending
    if (this.running) return
    this.stopping = false
    this.preparing = true
    try {
      await this.clearTheWay(spec, readyPort)
    } finally {
      this.preparing = false
    }

    const log = createWriteStream(spec.logFile, { flags: 'a' })
    log.write(`\n--- ${new Date().toISOString()} starting ${this.name} ---\n`)

    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: { ...process.env, ...spec.env },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: !!spec.group
    })
    this.group = !!spec.group
    this.child = child
    this.startedAt = Date.now()
    child.stdout?.pipe(log, { end: false })
    child.stderr?.pipe(log, { end: false })

    const exited = new Promise<number | null>((resolve) => {
      child.once('exit', (code) => {
        log.end()
        if (this.child === child) this.child = null
        resolve(code)
        if (!this.stopping) {
          this.emit('crashed', code)
          processEvents.emit('crashed', this.name, code, spec.logFile)
        }
      })
      child.once('error', () => resolve(-1))
    })

    if (readyPort === undefined) return

    const ready = waitForPort(readyPort, timeoutMs)
    const winner = await Promise.race([ready.then(() => 'ready' as const), exited.then(() => 'exited' as const)])
    if (winner === 'exited') {
      throw new Error(`${this.name} stopped right after starting.\n${tailFile(spec.logFile)}`)
    }
    if (!(await ready)) {
      await this.stop()
      throw new Error(`${this.name} did not become ready in time.\n${tailFile(spec.logFile)}`)
    }
  }

  stop(timeoutMs = 6000, signal: NodeJS.Signals = 'SIGTERM'): Promise<void> {
    if (this.ending) return this.ending
    // Asked to stop while still getting ready: stop it once it exists.
    if (this.preparing && this.beginning) return this.beginning.then(() => this.stop(timeoutMs, signal), () => undefined)
    const child = this.child
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      this.child = null
      return Promise.resolve()
    }
    this.stopping = true
    this.ending = new Promise<void>((resolve) => {
      const kill = (sig: NodeJS.Signals): void => {
        if (this.group && child.pid) {
          try {
            process.kill(-child.pid, sig)
            return
          } catch {
            // The group is gone; fall back to the process itself.
          }
        }
        child.kill(sig)
      }
      const timer = setTimeout(() => kill('SIGKILL'), timeoutMs)
      child.once('exit', () => {
        clearTimeout(timer)
        // Children that outlived the leader still go.
        if (this.group && child.pid) {
          try {
            process.kill(-child.pid, 'SIGKILL')
          } catch {
            // Already gone.
          }
        }
        resolve()
      })
      kill(signal)
    }).then(() => {
      // Only forget the process that was stopped, never a newer one.
      if (this.child === child) this.child = null
      this.ending = null
    })
    return this.ending
  }

  signal(sig: NodeJS.Signals): void {
    this.child?.kill(sig)
  }
}
