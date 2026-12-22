import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setRoot } from '../src/main/paths'
import { cleanError, clearErrors, errorLogPath, logError, makeEntry, readErrors } from '../src/main/errorlog'
import { explainUpdateError } from '../src/main/updatehelp'
import { mysqlUrls } from '../src/main/versions'

let root = ''
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'laramac-v238-'))
  setRoot(root)
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('error log', () => {
  it('keeps a failure, newest first, with the plain reason', () => {
    clearErrors()
    logError({ source: 'update', what: 'Updating Composer', message: 'getaddrinfo ENOTFOUND getcomposer.org', updateId: 'tool:composer' })
    logError({ source: 'job', what: 'Installing Node.js 24', message: 'ENOSPC: no space left on device, write' })
    const all = readErrors()
    expect(all.map((e) => e.what)).toEqual(['Installing Node.js 24', 'Updating Composer'])
    expect(all[1].updateId).toBe('tool:composer')
    expect(all[1].plain).toMatch(/could not reach the download site/i)
    expect(all[0].plain).toMatch(/out of disk space/i)
  })
  it('blanks secrets and colour codes before writing', () => {
    clearErrors()
    logError({ source: 'job', what: 'Cloning', message: '\u001b[31mfatal\u001b[0m token=ghp_abcdefghijklmnopqrstuvwxyz0123 and password: hunter2hunter2' })
    const raw = readFileSync(errorLogPath(), 'utf8')
    expect(raw).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123')
    expect(raw).not.toContain('hunter2hunter2')
    expect(raw).not.toContain('\\u001b')
    expect(cleanError('a\u001b[1mb')).toBe('ab')
  })
  it('keeps only the newest entries and skips junk lines', () => {
    clearErrors()
    for (let i = 0; i < 400; i++) logError({ source: 'job', what: `job ${i}`, message: 'x' })
    expect(readErrors(1000).length).toBeLessThanOrEqual(350)
    expect(readErrors(1)[0].what).toBe('job 399')
  })
  it('makes an entry with the message cut to a sane size', () => {
    const e = makeEntry({ source: 'job', what: 'x'.repeat(500), message: 'y'.repeat(20000) })
    expect(e.what.length).toBe(160)
    expect(e.message.length).toBe(6000)
  })
})

describe('plain reasons', () => {
  it('knows the common download, disk, permission and checksum failures', () => {
    expect(explainUpdateError('curl error 6 while downloading https://getcomposer.org').hint).toMatch(/reach the download site/)
    expect(explainUpdateError('EACCES: permission denied, rename').hint).toMatch(/did not let Laramac change a file/)
    expect(explainUpdateError('SHA-256 checksum mismatch for node-v24.tar.gz').hint).toMatch(/checksum/)
    expect(explainUpdateError('download failed: HTTP 404 https://nodejs.org/dist/node-v99.tar.gz').hint).toMatch(/no longer has this version/)
  })
  it('still recognises the Composer cases from before', () => {
    expect(explainUpdateError('Package phpmailer/phpmailer is affected by security advisories PKSA-1').hint).toMatch(/security problem/)
  })
})

describe('MySQL 9.7 lookup', () => {
  it('asks the CDN for the right file names', () => {
    expect(mysqlUrls('9.7.4', 'arm64')[0]).toBe('https://cdn.mysql.com/Downloads/MySQL-9.7/mysql-9.7.4-macos15-arm64.tar.gz')
  })
})

describe('notifications are readable on both looks', () => {
  const css = readFileSync(join(__dirname, '../src/renderer/src/theme.css'), 'utf8')
  it('sets the surface and the words together for light and dark', () => {
    expect(css).toMatch(/html:root:root\[data-tone='light'\] \.toast-mini[\s\S]*?background: #ffffff;[\s\S]*?color: #141826;/)
    expect(css).toMatch(/html:root:root:not\(\[data-tone='light'\]\) \.toast-mini[\s\S]*?background: #1b1826;[\s\S]*?color: #f5f3fb;/)
  })
})
