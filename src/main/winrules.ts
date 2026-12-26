/** Small rules about Laramac's windows, kept apart so they can be tested. */
const browsing = new WeakSet<object>()

/** A window where the person uses a website themselves (signing in, recording a visit). No preload, its own session. */
export const markBrowsing = (contents: object): void => void browsing.add(contents)

/** Laramac's own windows never leave the app. A browsing window may follow web pages, or nobody could sign in. */
export const mayNavigate = (contents: object, url: string, isApp: boolean): boolean => isApp || (browsing.has(contents) && /^https?:\/\//i.test(url))

/** Waits for the work, but never longer than this: a service that will not stop must not hold Laramac open. */
export function settleWithin(work: Promise<unknown>[], ms: number): Promise<void> {
  return new Promise((done) => {
    const timer = setTimeout(done, ms)
    void Promise.allSettled(work).then(() => {
      clearTimeout(timer)
      done()
    })
  })
}
