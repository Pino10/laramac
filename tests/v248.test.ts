import { execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { createRequire } from 'module'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getVersion: () => '0.0.0' }, Notification: class {}, safeStorage: {}, shell: {}, BrowserWindow: class {}, session: {} }))
import { working } from '../src/main/github'
import { buildBoard, headline } from '../src/main/healthboard'
import { extensionsFor, IDE_EXTENSIONS } from '../src/main/idecore'
import { PACKS, packsOf } from '../src/main/idepacks'

const ext = createRequire(import.meta.url)('../src/main/idext/extension.cjs') as { omegaFindings: (reviews: string, root: string) => { items: { file: string; line: number; severity: string; message: string }[] } | null }
const put = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), 'v248-'))
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(dirname(join(root, f)), { recursive: true })
    writeFileSync(join(root, f), t)
  }
  return root
}

describe('Laramac Code brings what a project needs', () => {
  it('sees what it is made of, also one folder down', () => {
    expect(packsOf(put({ 'api/composer.json': '{"require":{"laravel/framework":"^12"}}', 'web/package.json': '{"dependencies":{"vue":"3"}}', 'docker-compose.yml': '' }))).toEqual(['php', 'laravel', 'js', 'vue', 'docker'])
    expect(packsOf(put({ 'manage.py': '', 'vendor/x.php': '' }))).toEqual(['python'])
    expect(packsOf(put({ 'Shop.sln': '', 'src/Shop.csproj': '' }))).toEqual(['csharp'])
    expect(packsOf('/nowhere')).toEqual([])
  })
  it('installs a small set, and no second engine or assistant by itself', () => {
    const py = extensionsFor(['python'])
    expect(py).not.toContain('bmewburn.vscode-intelephense-client')
    for (const id of ['phpactor.vscode-phpactor', 'saoudrizwan.claude-dev', 'continue.continue']) expect(extensionsFor([...PACKS])).not.toContain(id)
    for (const p of PACKS) expect(IDE_EXTENSIONS.some((e) => e.group === p), p).toBe(true)
  })
  it('shows Omega’s findings where the code is now', () => {
    const root = put({ 'a.php': '<?php\n\n\n$x = 1;\n', 'b.php': '<?php\n// rewritten\n' })
    const f = (id: string, file: string, code: string): object => ({ id, title: 'T', severity: 'high', status: 'proven', file, line: 2, code, impact: 'i', recommendation: ['r'] })
    const reviews = put({ 'x-1.json': JSON.stringify({ id: 'x-1', folder: root, omega: {}, at: '2026-12-01', triage: { 2: 'fixed' } }), 'x-0.json': JSON.stringify({ id: 'x-0', folder: root, omega: {}, at: '2025-01-01' }), 'x-1.omega/findings.json': JSON.stringify({ findings: [f('F1', 'a.php', '2: $x = 1;'), f('F2', 'b.php', '2: $gone = 1;'), f('F3', 'a.php', '2: $x = 1;'), f('F4', '../../etc/passwd', '')] }) })
    const r = ext.omegaFindings(reviews, root)!
    expect(r.items.map((i) => [i.line, i.severity])).toEqual([[4, 'error'], [2, 'info']])
    expect(r.items[1].message).toContain('changed since the review')
    expect(ext.omegaFindings(reviews, '/other')).toBeNull()
  })
})

describe('Git and Health', () => {
  it('knows what is not saved and not pushed, without a password in the address', async () => {
    const root = put({ 'a.txt': '1' })
    const git = (...a: string[]): void => void execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...a], { cwd: root, stdio: 'ignore' })
    const bare = put({})
    execFileSync('git', ['init', '--bare', '-q'], { cwd: bare })
    git('init', '-b', 'main'); git('add', '.'); git('commit', '-m', 'x'); git('remote', 'add', 'origin', bare); git('push', '-u', 'origin', 'main')
    writeFileSync(join(root, 'a.txt'), '2'); git('commit', '-am', 'y'); writeFileSync(join(root, 'b.txt'), '3')
    git('remote', 'set-url', 'origin', 'https://me:secret@dev.azure.com/o/p/_git/r')
    const w = await working('shop', root)
    expect(w).toMatchObject({ site: 'shop', branch: 'main', host: 'azure', changed: 1, ahead: 1 })
    expect(w.remote).not.toContain('secret')
    expect(Date.now() - w.at).toBeLessThan(60_000)
  })
  it('Health repeats what the Overview says', () => {
    const base = { diskFreeBytes: null, diskTotalBytes: null, services: [], updateCount: 0, phpPatchUpdates: [], problemsLastWeek: 0, lastBackupAt: Date.now(), scheduleOn: true, sites: 2, composerReady: true, nodeVersions: 1 }
    expect(headline(buildBoard(base)).status).toBe('ok')
    const rows = buildBoard({ ...base, issues: [{ level: 'warn', title: 'invariant is stopped', detail: 'Start it.' }, { level: 'info', title: 'fyi', detail: '' }] })
    expect(rows.find((r) => r.id === 'sites')).toMatchObject({ status: 'warn', title: 'invariant is stopped', action: { page: 'dashboard' } })
    expect(headline(rows).status).toBe('warn')
  })
})
