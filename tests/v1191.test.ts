import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { secretsShown } from '../src/main/webhunt'
import { markBrowsing, mayNavigate, settleWithin } from '../src/main/winrules'

describe('1.19.1 what a stranger is given', () => {
  it('sees passwords and money fields, and not the examples in an API description', () => {
    expect(secretsShown('{"users":[{"username":"x","password":"hunter2","account_number":"123"}]}')).toEqual({ passwords: true, money: ['account_number'] })
    expect(secretsShown('{"openapi":"3.0.0","components":{"password":"secret","balance":10}}')).toEqual({ passwords: false, money: [] })
    expect(secretsShown('<form><input type="password" name="password"></form>')).toEqual({ passwords: false, money: [] })
    expect(secretsShown('{"password":""}').passwords).toBe(false)
  })
})

describe('1.19.1 windows', () => {
  it('lets only a browsing window follow web pages', () => {
    const app = {}
    const site = {}
    markBrowsing(site)
    expect(mayNavigate(app, 'https://vulnbank.org/login', false)).toBe(false)
    expect(mayNavigate(site, 'https://vulnbank.org/login', false)).toBe(true)
    expect(mayNavigate(site, 'file:///etc/passwd', false)).toBe(false)
    expect(readFileSync('src/main/websignin.ts', 'utf8')).toContain('markBrowsing(w.webContents)')
  })

  it('does not wait for ever for a service to stop', async () => {
    const started = Date.now()
    await settleWithin([new Promise(() => undefined)], 50)
    await settleWithin([Promise.reject(new Error('no'))], 5000)
    expect(Date.now() - started).toBeLessThan(2000)
  })
})
