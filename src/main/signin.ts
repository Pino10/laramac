/**
 * Signs in to machines the network scan found, with the accounts the person typed, so their insides can
 * be checked. This is not password guessing: at most four accounts, each tried once on each machine,
 * with a pause between them. Accounts are kept only for machines they open (in the Keychain, as a
 * saved server). The others are forgotten.
 */
import type { SshServer, SshServerInput } from '../shared/types'

export interface Account {
  user: string
  password: string
}
export interface SignInResult {
  ip: string
  status: 'in' | 'refused' | 'no-answer' | 'saved-before'
  user?: string
  server?: string
  note: string
}
export const MOST_ACCOUNTS = 4
export const MOST_MACHINES = 16

export function cleanAccounts(raw: unknown): Account[] {
  if (!Array.isArray(raw) || !raw.length) throw new Error('Type at least one user name and password.')
  if (raw.length > MOST_ACCOUNTS) throw new Error(`At most ${MOST_ACCOUNTS} accounts, so no account gets locked out.`)
  return raw.map((a) => {
    const user = String((a as Account)?.user ?? '').trim()
    const password = String((a as Account)?.password ?? '')
    if (!user || !password || user.length > 64 || password.length > 200 || /[\r\n\0]/.test(user + password)) throw new Error('Each account needs a user name and a password.')
    return { user, password }
  })
}

export interface SignInDeps {
  list: () => SshServer[]
  save: (input: SshServerInput) => SshServer[]
  remove: (id: string) => void
  trust: (id: string, fingerprint: string) => void
  /** Asks who we are. Throws when the sign-in is refused. */
  knock: (id: string) => Promise<{ status: 'ok' } | { status: 'unknown-host'; fingerprint: string }>
  pause?: number
}

const REFUSED = /refused the sign-in|authentication/i

export async function signIn(machines: { ip: string; port: number; name?: string }[], accounts: Account[], d: SignInDeps): Promise<SignInResult[]> {
  const out: SignInResult[] = []
  for (const m of machines.slice(0, MOST_MACHINES)) {
    const known = d.list().find((s) => s.host === m.ip && s.port === m.port)
    if (known) {
      out.push({ ip: m.ip, status: 'saved-before', server: known.id, user: known.user, note: `Already in your servers as ${known.name}. That saved sign-in is used.` })
      continue
    }
    let result: SignInResult = { ip: m.ip, status: 'refused', note: 'None of the accounts were accepted.' }
    for (const a of accounts) {
      let id = ''
      try {
        const before = new Set(d.list().map((s) => s.id))
        const list = d.save({ name: (m.name?.split('.')[0] || m.ip).slice(0, 80), host: m.ip, port: m.port, user: a.user, auth: 'password', password: a.password, group: 'From network scan' })
        id = list.find((s) => !before.has(s.id))!.id
        let k = await d.knock(id)
        if (k.status === 'unknown-host') {
          d.trust(id, k.fingerprint)
          k = await d.knock(id)
        }
        if (k.status !== 'ok') throw new Error('The machine changed its identity while signing in.')
        result = { ip: m.ip, status: 'in', server: id, user: a.user, note: `Signed in as ${a.user}. Saved under Servers.` }
        break
      } catch (e) {
        if (id) d.remove(id)
        const why = (e as Error).message
        // A machine that stops answering is left alone: more tries would only look like an attack.
        if (!REFUSED.test(why)) {
          result = { ip: m.ip, status: 'no-answer', note: why.slice(0, 200) }
          break
        }
        await new Promise((r) => setTimeout(r, d.pause ?? 1500))
      }
    }
    out.push(result)
  }
  return out
}
