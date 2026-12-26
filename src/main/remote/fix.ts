/**
 * Runs the fix of one finding, after the person has read it and said yes. The command comes from the
 * saved scan, never from the window. Destructive ones are refused, and a sudo password is used once,
 * sent only to the server's sudo, and kept nowhere.
 */
import { NEVER } from './facts'
import { q } from './ops'

/** Commands that wait for a person at the keyboard, or still have a blank to fill in. */
const NEEDS_PERSON = /<[A-Za-z][^>\n]*>|\bYOUR[_ -]|example\.com|\b(nano|vim?|visudo|passwd|mysql_secure_installation)\b|\bedit\b/
/** A change here can close the door behind you. */
const LOCKOUT = /sshd|ssh_config|\bufw\b|iptables|nft\b|firewall|PasswordAuthentication|PermitRootLogin|NetFirewall|usermod|deluser|userdel/i

export function fixPlan(command: string | undefined, f: { source: string; packageName?: string; system?: string }): { command: string; lockout: boolean } | { refused: string } {
  let c = (command ?? '').trim()
  // One program from the list: update only that one.
  if (f.packageName) {
    if (!/^[a-z0-9][a-z0-9+._-]{0,80}$/i.test(f.packageName)) return { refused: 'That program name cannot be updated from here.' }
    c = /apt/.test(c) ? `sudo apt-get update && sudo apt-get install --only-upgrade -y ${f.packageName}` : /apk/.test(c) ? `sudo apk upgrade ${f.packageName}` : /dnf/.test(c) ? `sudo dnf upgrade -y ${f.packageName}` : ''
  }
  if (!c) return { refused: 'There is no ready command for this one. Follow the steps written under it.' }
  if (c.length > 1500 || NEVER.test(c)) return { refused: 'Laramac does not run this command: it could destroy data.' }
  if (NEEDS_PERSON.test(c)) return { refused: 'This one needs you: it has something to fill in or edit. Copy it into the Terminal tab.' }
  c = c.replace(/\bufw enable\b/, 'ufw --force enable').replace(/\bapt(-get)? upgrade\b(?!.* -y)/, '$& -y').replace(/\bapt(-get)? install\b(?!.* -y)/, '$& -y').replace(/\bdnf upgrade\b(?!.* -y)/, '$& -y')
  // The firewall it talks about may not be there yet. This is shown with the rest before it runs.
  if (/^sudo ufw /.test(c)) c = `(command -v ufw >/dev/null || sudo apt-get install -y ufw) && ${c}`
  return { command: c, lockout: LOCKOUT.test(c) }
}

/** What is sent to a Linux server: the command in one shell, with sudo asked for once. */
export function fixScript(command: string, root: boolean, sudoPassword: string | null): { script: string; input?: string } {
  const env = 'export DEBIAN_FRONTEND=noninteractive; '
  if (!/\bsudo\b/.test(command)) return { script: `sh -c ${q(env + command)} 2>&1; echo "#exit $?"` }
  const inner = q(env + command.replace(/\bsudo\s+/g, ''))
  if (root) return { script: `sh -c ${inner} 2>&1; echo "#exit $?"` }
  if (sudoPassword === null) return { script: `sudo -n sh -c ${inner} 2>&1; echo "#exit $?"` }
  return { script: `sudo -k -S -p '' sh -c ${inner} 2>&1; echo "#exit $?"`, input: `${sudoPassword}\n` }
}

export function fixResult(out: string, sudoPassword: string | null): { ok: boolean; needsSudo: boolean; out: string } {
  const code = Number(/#exit (\d+)\s*$/.exec(out)?.[1] ?? 1)
  const needsSudo = code !== 0 && /a password is required|a terminal is required|incorrect password|Sorry, try again/i.test(out)
  let text = out.replace(/#exit \d+\s*$/, '').replace(/\r\n/g, '\n').replace(/[^\n]*\r/g, '').trim().slice(-6000)
  if (sudoPassword) text = text.split(sudoPassword).join('(password)')
  return { ok: code === 0, needsSudo, out: text }
}
