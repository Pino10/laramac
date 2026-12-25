/**
 * Signing in for a web scan. The person signs in themselves, in a plain browser window that has no
 * access to Laramac, and looks around a little. When they close it, Laramac keeps what the browser
 * would send (cookies, a bearer token) in memory for the next check of that site. Nothing is written
 * to disk: the window's storage disappears with it, and quitting Laramac forgets everything.
 */
import { BrowserWindow, session } from 'electron'
import type { WebSignIns } from '../shared/types'
import type { SignIn } from './webcheck'

const kept = new Map<string, Partial<Record<'a' | 'b', SignIn>>>()
let open: BrowserWindow | null = null
let n = 0

export const signInsFor = (origin: string): Partial<Record<'a' | 'b', SignIn>> => kept.get(origin) ?? {}
export const forgetSignIns = (): void => kept.clear()
export function countSignIns(origin: string): WebSignIns {
  const p = signInsFor(origin)
  const one = (s?: SignIn): WebSignIns['a'] => (s ? { cookies: s.cookies.length, seen: s.seen.length } : null)
  return { a: one(p.a), b: one(p.b) }
}

export function signIn(url: string, who: 'a' | 'b', parent: BrowserWindow | null): Promise<void> {
  if (open && !open.isDestroyed()) {
    open.focus()
    return Promise.reject(new Error('A sign-in window is already open. Finish there first.'))
  }
  const origin = new URL(url).origin
  // No "persist:" in the name: this storage lives in memory only. A and B never share one.
  const partition = `laramac-web-${who}-${++n}`
  const ses = session.fromPartition(partition)
  ses.setPermissionRequestHandler((_w, _p, answer) => answer(false))
  ses.on('will-download', (e) => e.preventDefault())
  const seen = new Set<string>()
  let authorization: string | undefined
  ses.webRequest.onBeforeSendHeaders((d, next) => {
    try {
      const u = new URL(d.url)
      if (u.origin === origin && d.method === 'GET' && (d.resourceType === 'xhr' || d.resourceType === 'mainFrame')) {
        u.hash = ''
        if (seen.size < 400) seen.add(u.href)
        const a = Object.entries(d.requestHeaders).find(([k]) => k.toLowerCase() === 'authorization')?.[1]
        if (a) authorization = a
      }
    } catch {
      // Not an address we follow.
    }
    next({ requestHeaders: d.requestHeaders })
  })
  const person = who === 'a' ? 'person A' : 'person B'
  const title = `Sign in as ${person}, open a few pages, then close this window`
  const w = new BrowserWindow({ width: 1180, height: 820, title, parent: parent ?? undefined, webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true } })
  open = w
  w.on('page-title-updated', (e) => e.preventDefault())
  w.webContents.setWindowOpenHandler(({ url: to }) => {
    if (/^https?:/.test(to)) void w.loadURL(to).catch(() => undefined)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e) => {
    if (!/^https?:/.test(e.url)) e.preventDefault()
  })
  void w.loadURL(url).catch(() => undefined)
  return new Promise((done, fail) => {
    w.on('closed', () => {
      open = null
      void ses.cookies
        .get({ url: origin })
        .then(async (list) => {
          await ses.clearStorageData().catch(() => undefined)
          if (!list.length && !authorization) throw new Error('The site left no sign-in behind. Sign in first, then close the window.')
          const all = kept.get(origin) ?? {}
          all[who] = { cookie: list.map((c) => `${c.name}=${c.value}`).join('; '), authorization, seen: [...seen], cookies: list.map((c) => ({ name: c.name, secure: !!c.secure, httpOnly: !!c.httpOnly, sameSite: c.sameSite })) }
          kept.set(origin, all)
          done()
        })
        .catch(fail)
    })
  })
}
