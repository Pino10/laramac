/** The hidden window the web scan looks through. See browsercheck.ts for what it may do. */
import { BrowserWindow, session } from 'electron'
import { randomBytes } from 'crypto'
import { mayLoad, type Seen, type Visit } from './browsercheck'
import type { SignIn, WebTarget } from './webcheck'
import type { Who } from './webcheck'

const soon = <T>(p: Promise<T>, ms: number, other: T): Promise<T> => Promise.race([p.catch(() => other), new Promise<T>((ok) => setTimeout(() => ok(other), ms))])

export function openBrowser(target: WebTarget, people: Partial<Record<'a' | 'b', SignIn>>, o: { cap?: number; settle?: number; cancelled?: () => boolean } = {}): { visit: Visit; close: () => void } {
  const origin = new URL(target.url).origin
  const windows = new Map<Who, BrowserWindow>()
  const asked = new Map<number, Set<string>>()
  let sent = 0
  const make = (who: Who): BrowserWindow => {
    // Its own memory-only session: nothing it sets or stores is shared or kept.
    const ses = session.fromPartition(`laramac-probe-${randomBytes(6).toString('hex')}`)
    const me = who === 'out' ? undefined : people[who]
    ses.webRequest.onBeforeRequest((d, done) => {
      const ok = sent < (o.cap ?? 4000) && mayLoad(d, origin)
      if (ok) sent++
      if (ok && d.resourceType === 'xhr' && d.url.startsWith(`${origin}/`) && d.webContentsId !== undefined) asked.get(d.webContentsId)?.add(d.url)
      done({ cancel: !ok })
    })
    ses.webRequest.onBeforeSendHeaders((d, done) => {
      const headers = { ...d.requestHeaders }
      if (me && d.url.startsWith(`${origin}/`)) {
        if (me.cookie) headers.Cookie = me.cookie
        if (me.authorization) headers.Authorization = me.authorization
      }
      done({ requestHeaders: headers })
    })
    ses.setPermissionRequestHandler((_c, _p, done) => done(false))
    ses.on('will-download', (e) => e.preventDefault())
    const w = new BrowserWindow({ show: false, width: 1200, height: 800, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } })
    w.webContents.setAudioMuted(true)
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    return w
  }
  const visit: Visit = async (url, who, mark) => {
    if (o.cancelled?.() || sent >= (o.cap ?? 4000) || !/^__lm\w+$/.test(mark) || !mayLoad({ url, method: 'GET', resourceType: 'mainFrame' }, origin)) return null
    let w = windows.get(who)
    if (!w || w.isDestroyed()) windows.set(who, (w = make(who)))
    const c = w.webContents
    const mine = new Set<string>()
    asked.set(c.id, mine)
    // A blank page between visits, so a change after # loads the page again.
    await soon(c.loadURL('about:blank'), 5000, undefined)
    const loaded = await soon(c.loadURL(url).then(() => true), 12_000, false)
    await new Promise((r) => setTimeout(r, o.settle ?? 900))
    const read = await soon(c.executeJavaScript(`({ ran: window[${JSON.stringify(mark)}] === 1, links: [...document.querySelectorAll('a[href]')].slice(0, 300).map((a) => a.href), text: (document.body && document.body.innerText || '').length })`) as Promise<Omit<Seen, 'asked'>>, 5000, null as never)
    if (!read) {
      // A page that hangs takes its window with it.
      w.destroy()
      return loaded ? { ran: false, links: [], asked: [...mine], text: 0 } : null
    }
    return { ...read, asked: [...mine] }
  }
  return { visit, close: () => windows.forEach((w) => !w.isDestroyed() && w.destroy()) }
}
