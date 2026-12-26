/**
 * The long form of a finding, worked out from what was actually seen: what was sent, what came back
 * (names only, never values), how to see it again, what it can lead to and how to check the fix.
 * The screen and the report use the same words.
 */
import type { ReconFindingInfo } from './types'

/** What somebody can do with it, and what that costs. */
export const VIEW: Record<string, [attacker: string, risk: string]> = {
  mail: ['A message can carry your address as its sender. Staff, customers and suppliers have no easy way to tell.', 'Fake invoices, fake password resets and damage to your name.'],
  headers: ['These headers are the second line of defence. Without them, any other mistake on the page goes further.', 'A small flaw elsewhere can become a bigger one.'],
  cookies: ['A sign-in cookie that travels unencrypted, or that script can read, is a sign-in that can be taken over.', 'Someone else can act as a signed-in visitor.'],
  transport: ['Anyone on the same network can read or change what passes.', 'Visitors’ data and what they see can be altered on the way.'],
  takeover: ['Whoever registers the abandoned service next decides what this address shows.', 'A convincing fake page under your own name.'],
  secret: ['Every visitor receives this file, so the key is already public.', 'The key can be used until it is replaced. Removing it from the file is not enough.'],
  sourcemap: ['The original source shows how the front end works, with its comments and hidden routes.', 'It makes every other weakness easier to find.'],
  exposure: ['These file names are among the first that automated scanners ask for.', 'What the file holds is public until it is removed.'],
  listing: ['A folder listing hands over every file name, including the ones nobody linked to.', 'Backups and uploads can be found without guessing.'],
  errorpage: ['Error details name folders, versions and sometimes queries.', 'It shortens the work of finding a real weakness.'],
  cors: ['A page on another site can ask this one for data in a visitor’s name and read the answer.', 'Data meant for one visitor can reach someone else.'],
  version: ['Known flaws for a known version can be looked up in minutes.', 'If the flaw applies here, ready-made attacks may exist.'],
  access: ['The address is enough. It can be guessed, found in history or copied from a colleague’s screen.', 'People see or change what belongs to somebody else.'],
  xss: ['A link in a message is enough to run script as whoever opens it.', 'Someone else can act as a signed-in visitor.'],
  sql: ['This is one of the first things automated tools look for, and it leads straight to the data.', 'The whole database can be read, and sometimes changed.'],
  redirect: ['The link starts with your real address, so people trust it.', 'Fake sign-in pages that look like yours.'],
  hosthdr: ['Someone can ask for another person’s password reset and choose where the link points.', 'An account can be taken over with one click in a real e-mail from you.'],
  privacy: ['Shared computers, history and logs keep more than people think.', 'Personal pages or sign-ins can be picked up later by somebody else.'],
  csrf: ['A page on another site can send this form in the name of a signed-in visitor.', 'Changes nobody meant to make.'],
  found: ['Automated scanners try these same names on every site, all day.', 'Whatever is there will be found by somebody.'],
  known: ['Published problems come with ready-made ways to use them.', 'It depends on the version and the settings: check it first.'],
  subdomain: ['Test and admin systems are often older, less watched and connected to real data.', 'A forgotten system can be the easiest way in.']
}

/** What the same request should show once it is fixed. */
const FIXED: Record<string, string> = {
  access: 'the request is refused (401, 403 or 404) or sends the visitor to the sign-in page, and none of the details are in the answer.',
  xss: 'the marker shows up as ordinary text on the page, and nothing runs.',
  sql: 'one quote gives the same ordinary page as two quotes, with no database error.',
  redirect: 'the answer stays on your own site instead of the made-up address.',
  exposure: 'the address answers 403 or 404 and none of the file is sent. Keys that were in it have been changed.',
  secret: 'the file no longer holds the key, and the old key no longer works.',
  cors: 'the made-up origin is not repeated in Access-Control-Allow-Origin.',
  hosthdr: 'the made-up host appears nowhere in the answer.',
  errorpage: 'a plain error page, with no paths, versions or queries.',
  cookies: 'the sign-in cookie is set with HttpOnly, Secure and SameSite.',
  headers: 'the headers are in the answer.',
  listing: 'the folder address answers 403 or 404 instead of a list of files.'
}

export interface FindingDetail {
  /** Names of the settings or fields in the answer. Never their values. */
  fields: string[]
  steps: string[]
  attacker?: string
  risk?: string
  recheck: string
}

export function explain(f: ReconFindingInfo): FindingDetail {
  const view = VIEW[f.kind]
  const p = f.proof
  const who = p ? / \(as (person [AB])\)$/.exec(p.request)?.[1] : undefined
  const steps = p
    ? [
        who ? `Open a private window and sign in as ${who}.` : 'Open a private window and do not sign in.',
        p.browser ? `Open this link in that window: ${p.reproduce}` : who ? `Open ${p.request.replace(/^GET /, '').replace(/ \(as person [AB]\)$/, '')}` : `In Terminal, run: ${p.reproduce}`,
        ...(p.shows.length ? [`Look for: ${p.shows[0]}`] : [])
      ]
    : f.url
      ? [`Open ${f.url} and compare it with what is described above.`]
      : []
  return { fields: p?.fields ?? [], steps, attacker: view?.[0], risk: view?.[1], recheck: `Run the scan again, or repeat the steps. It is fixed when ${FIXED[f.kind] ?? 'the same request no longer shows what is described above.'}` }
}
