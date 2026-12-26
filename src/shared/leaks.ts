/**
 * Ready-made searches for secrets about a domain that people paste into public code. Laramac only builds
 * the addresses: the person opens them in their own browser, signed in to their own GitHub.
 */
export function leakSearches(domain: string): { label: string; url: string }[] {
  if (!/^[a-z0-9.-]{3,120}$/i.test(domain) || !domain.includes('.') || /\.(test|localhost)$/i.test(domain)) return []
  const look = (label: string, words: string): { label: string; url: string } => ({ label, url: `https://github.com/search?type=code&q=${encodeURIComponent(`"${domain}" ${words}`.trim())}` })
  return [look('Passwords', 'password'), look('API keys and tokens', '(api_key OR apikey OR secret OR token)'), look('Settings files', 'path:.env'), look('Database addresses', '(DB_HOST OR mysql OR postgres OR mongodb)'), look('Every mention', '')]
}
