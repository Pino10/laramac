/**
 * Turns a failed update's raw output into a plain sentence and keeps enough of the original to act on.
 * Composer 2.9 and later refuses versions with known security problems, which looks like "could not be
 * resolved" and used to be cut off before the reason.
 */
export interface UpdateExplanation {
  /** One or two plain sentences, or null when the output is not one we recognise. */
  hint: string | null
  /** The packages the message is about, such as phpmailer/phpmailer. */
  packages: string[]
}

const PKG = /([a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*)/gi

/** Composer cannot update a source install whose .git folder is missing; the vendor folder has to be rebuilt. */
export function needsFreshVendor(raw: string): boolean {
  // The terminal may wrap the path across lines, so ignore line breaks when matching.
  return /\.git directory is missing from/i.test(String(raw ?? '').replace(/\s+/g, ' '))
}

export function explainUpdateError(raw: string): UpdateExplanation {
  const text = String(raw ?? '')
  if (/affected by security advisories|PKSA-|block-insecure/i.test(text)) {
    const requires = [...text.matchAll(/requires ([a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*) (\S+)/gi)].map((m) => ({ name: m[1].toLowerCase(), range: m[2].replace(/[,;.]$/, '') }))
    const seen = new Map<string, string>()
    for (const r of requires) if (!r.name.startsWith('ext-') && !seen.has(r.name)) seen.set(r.name, r.range)
    const named = [...seen.keys()]
    const ids = [...new Set([...text.matchAll(/\b(PKSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}|GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}|CVE-\d{4}-\d{4,})\b/gi)].map((m) => m[1]))]
    const who = named.length ? named.slice(0, 3).map((n) => `${n} ${seen.get(n)}`).join(', ') : 'a package'
    const first = named[0] ?? 'the package'
    return {
      hint: `Composer will not install ${who}: every version your composer.json allows has a known security problem${ids.length ? ` (${ids.slice(0, 3).join(', ')})` : ''}. Two ways forward. 1) Move to a newer major version of ${first} that fixes it: open Project packages, pick this project and press Move. Your code may need small changes. 2) If you have checked that the problem cannot be reached in your code, tell Composer to accept that one advisory: add it under config.policy.advisories.ignore-id in composer.json with a reason (Composer 2.10 and newer), then update again. Do not turn security blocking off for everything.`,
      packages: named
    }
  }
  if (/requires ext-([a-z0-9_]+)[^\n]*missing from your system/i.test(text) || /ext-([a-z0-9_]+) \* -> it is missing/i.test(text)) {
    const ext = /ext-([a-z0-9_]+)/i.exec(text)?.[1] ?? 'an extension'
    return { hint: `This site's PHP does not have the ${ext} extension that a package needs. Pick a PHP version that has it on the site page, or install the extension.`, packages: [] }
  }
  if (needsFreshVendor(text)) {
    return { hint: 'A package in this site was installed from source and its .git folder is missing, so Composer cannot update it in place. Delete the vendor folder and run composer install, then update again.', packages: [] }
  }
  // A server you sign in to is not a download site: its own words say more.
  if (/waiting for handshake|did not answer the sign-in|server took too long/i.test(text)) return { hint: null, packages: [] }
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo|Could not resolve host|curl error 6\b|ECONNREFUSED|ETIMEDOUT|ECONNRESET|timed out|curl error 28\b|network is unreachable/i.test(text)) {
    return { hint: 'Laramac could not reach the download site. Check your internet or VPN and try again.', packages: [] }
  }
  if (/ENOSPC|no space left on device|disk quota/i.test(text)) {
    return { hint: 'Your Mac is out of disk space. Free some room (Storage in Laramac can clean old downloads), then try again.', packages: [] }
  }
  if (/EACCES|EPERM|permission denied|operation not permitted/i.test(text)) {
    return { hint: 'macOS did not let Laramac change a file. Check that the folder is yours and not locked, then try again.', packages: [] }
  }
  if (/checksum|sha-?256|sha-?512|integrity|signature/i.test(text) && /mismatch|does not match|did not match|failed|invalid|verify/i.test(text)) {
    return { hint: 'The download did not match its published checksum, so Laramac threw it away. This is usually a broken download: try again.', packages: [] }
  }
  if (/\b404\b|not found/i.test(text) && /download|http|node-v|\.tar|\.zip|\.phar/i.test(text)) {
    return { hint: 'The download address no longer has this version. Check for updates again to get the current one.', packages: [] }
  }
  if (/memory size .* exhausted|Allowed memory size/i.test(text)) {
    return { hint: 'Composer ran out of memory. Close other apps and try again.', packages: [] }
  }
  if (/could not be resolved|Your requirements could not be resolved/i.test(text)) {
    const names = [...new Set([...text.matchAll(PKG)].map((m) => m[1].toLowerCase()))].filter((p) => !p.startsWith('ext-') && !/^https?/.test(p) && !p.includes('.json'))
    return { hint: 'Composer could not find versions of your packages that work together. The lines below say which ones clash.', packages: names.slice(0, 4) }
  }
  return { hint: null, packages: [] }
}

/** The hint first, then the start of Composer's own words, kept long enough to read the reason. */
export function friendlyUpdateError(raw: string, limit = 1500): string {
  const text = String(raw ?? '').trim()
  const { hint } = explainUpdateError(text)
  const body = text.length > limit ? `${text.slice(0, limit)}…` : text
  return hint ? `${hint}\n\n${body}` : body
}
