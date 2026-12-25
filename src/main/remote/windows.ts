import type { CheckupItem } from '../../shared/types'

/**
 * The check-up for Windows servers with OpenSSH. One fixed PowerShell script that only reads. It is sent
 * through the connection's input, not as an encoded command: security software on the server sees plain text,
 * and it can be read by anyone who wants to know what Laramac asked.
 */

/** Tells Linux, macOS and Windows apart, whatever shell answers. */
export const WHICH_COMMAND = 'uname -s || ver'
export const isWindows = (out: string): boolean => !/^\s*(Linux|Darwin|FreeBSD|OpenBSD|NetBSD|SunOS|AIX)\b/im.test(out) && /Microsoft Windows|uname.+(not recognized|not find|n.est pas reconnu|nicht (erkannt|gefunden))|CommandNotFoundException|'\|\|'|"\|\|"/i.test(out)

export const WINDOWS_COMMAND = 'powershell -NoProfile -NonInteractive -Command -'

const part = (name: string, body: string): string => `Write-Output '#${name}'; try { ${body} } catch { Write-Output '?' }`
export const WINDOWS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'",
  part('os', "$o = Get-CimInstance Win32_OperatingSystem; Write-Output ($o.Caption + '|' + $o.Version + '|' + [int]((Get-Date) - $o.LastBootUpTime).TotalDays)"),
  part('admin', "Write-Output ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"),
  part('reboot', "Write-Output ((Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending'))"),
  part('updates', "$s = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher(); $s.Online = $false; foreach ($u in $s.Search('IsInstalled=0 and IsHidden=0').Updates) { Write-Output ([string]$u.MsrcSeverity + '|' + $u.Title) }"),
  part('lastfix', "$h = Get-HotFix | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 1; if ($h) { Write-Output ([string][int]((Get-Date) - $h.InstalledOn).TotalDays + '|' + $h.HotFixID) }"),
  part('disks', "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { if ($_.Size -gt 0) { Write-Output ($_.DeviceID + '|' + [int](100 - 100 * $_.FreeSpace / $_.Size) + '|' + [int]($_.FreeSpace / 1GB)) } }"),
  part('services', "Get-CimInstance Win32_Service -Filter \"StartMode='Auto' AND State<>'Running' AND DelayedAutoStart=FALSE\" | Where-Object { $_.ExitCode -ne 0 } | Select-Object -First 20 | ForEach-Object { Write-Output ($_.Name + '|' + $_.DisplayName) }"),
  part('ports', "Get-NetTCPConnection -State Listen | Where-Object { $_.LocalAddress -eq '0.0.0.0' -or $_.LocalAddress -eq '::' } | Where-Object { $_.LocalPort -lt 49152 } | Select-Object -ExpandProperty LocalPort -Unique | Sort-Object | ForEach-Object { Write-Output $_ }"),
  part('firewall', "Get-NetFirewallProfile | ForEach-Object { Write-Output ([string]$_.Name + '|' + [string]$_.Enabled) }"),
  part('defender', "$d = Get-MpComputerStatus; Write-Output ([string]$d.RealTimeProtectionEnabled + '|' + [string]$d.AntivirusSignatureAge)"),
  part('rdp', "$r = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server'; $n = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp'; Write-Output ([string]$r.fDenyTSConnections + '|' + [string]$n.UserAuthentication)"),
  part('smb1', 'Write-Output (Get-SmbServerConfiguration).EnableSMB1Protocol'),
  part('admins', "foreach ($m in (Get-LocalGroupMember -SID 'S-1-5-32-544')) { Write-Output ([string]$m.ObjectClass + '|' + $m.Name) }"),
  part('guest', "Get-LocalUser | Where-Object { $_.SID -like '*-501' } | ForEach-Object { Write-Output $_.Enabled }"),
  part('certs', "Get-ChildItem Cert:\\LocalMachine\\My | Where-Object { $_.HasPrivateKey } | Select-Object -First 30 | ForEach-Object { Write-Output ([string][int]($_.NotAfter - (Get-Date)).TotalDays + '|' + $_.Subject) }"),
  part('sshd', "Get-Content (Join-Path $env:ProgramData 'ssh\\sshd_config') | Where-Object { $_ -match '^\\s*(PasswordAuthentication|PermitEmptyPasswords)\\s' } | ForEach-Object { Write-Output $_.Trim() }"),
  part('exposed', "$w = 'C:\\inetpub\\wwwroot'; if (Test-Path $w) { Get-ChildItem $w -Recurse -Depth 3 -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^(\\.env|\\.git|phpinfo\\.php)$|\\.(sql|bak|zip|config\\.old)$' } | Select-Object -First 20 | ForEach-Object { Write-Output $_.FullName } }"),
  part('failed', "Write-Output (Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddDays(-1) } -MaxEvents 500).Count"),
  part('errors', "Get-WinEvent -FilterHashtable @{ LogName = 'System', 'Application'; Level = 1, 2; StartTime = (Get-Date).AddDays(-2) } -MaxEvents 200 | Group-Object ProviderName | Sort-Object Count -Descending | Select-Object -First 8 | ForEach-Object { Write-Output ([string]$_.Count + '|' + $_.Name) }"),
  "Write-Output '#end'",
  'exit',
  ''
].join('\n')

const PUBLIC_DB: Record<string, string> = { 3306: 'MySQL or MariaDB', 5432: 'PostgreSQL', 6379: 'Redis', 27017: 'MongoDB', 9200: 'Elasticsearch', 1433: 'SQL Server', 1434: 'SQL Server', 11211: 'Memcached' }
/** When Microsoft stops free security fixes. */
const ENDS: [RegExp, string, number][] = [
  [/2008|2003/, 'long ago', 0],
  [/2012/, 'in October 2023', Date.UTC(2023, 9, 10)],
  [/2016/, 'on 12 January 2027', Date.UTC(2027, 0, 12)],
  [/2019/, 'on 9 January 2029', Date.UTC(2029, 0, 9)],
  [/2022/, 'on 14 October 2031', Date.UTC(2031, 9, 14)]
]
const list = (l: string[], n = 5): string => `${l.slice(0, n).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`

/** Turns the script's output into the same list as a Linux check-up. '?' means this account may not read it. */
export function parseWindows(out: string, now = Date.now()): { os: string; items: CheckupItem[] } {
  const s: Record<string, string[]> = {}
  let cur = ''
  // Newer PowerShell versions put screen codes between the lines.
  for (const raw of out.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').split(/\r?\n/)) {
    const m = /^#([a-z0-9]+)$/.exec(raw.trim())
    if (m) {
      if (m[1] === 'stderr') break
      s[(cur = m[1])] = []
    } else if (cur && raw.trim()) s[cur].push(raw.trim())
  }
  if (!('end' in s)) throw new Error('This Windows server did not finish the check. PowerShell may be blocked for this account.')
  const items: CheckupItem[] = []
  const unknown: string[] = []
  const add = (level: CheckupItem['level'], title: string, text: string, fix?: string): void => void items.push({ level, title, text, ...(fix ? { fix } : {}) })
  /** The lines of one part, or null (and a note) when they could not be read. */
  const get = (k: string, what: string): string[] | null => {
    const l = s[k]
    if (l && !l.includes('?')) return l
    unknown.push(what)
    return null
  }
  const yes = (v?: string): boolean => /^(true|1)$/i.test(v ?? '')

  const [caption = 'Windows', , up] = (s.os?.[0] ?? '').split('|')
  const end = ENDS.find(([re]) => re.test(caption))
  if (end) {
    const days = Math.floor((end[2] - now) / 86_400_000)
    if (days < 0) add('bad', `${caption} no longer gets free security fixes`, `Support ended ${end[1]}. Plan a move to a newer Windows Server, or check that you pay for extended updates.`)
    else if (days < 365) add('care', `${caption} stops getting security fixes soon`, `Support ends ${end[1]}, in ${days} days. Plan the move now.`)
    else add('good', `${caption} still gets security fixes`, `Until ${end[1].replace(/^on /, '')}.`)
  }

  const upd = get('updates', 'waiting updates')
  if (upd) {
    const serious = upd.filter((u) => /^(critical|important)\|/i.test(u) || /security|cumulative/i.test(u))
    const names = (l: string[]): string => list(l.map((u) => u.split('|').slice(1).join('|').slice(0, 90)), 3)
    if (serious.length) add('bad', `${serious.length} security ${serious.length === 1 ? 'update is' : 'updates are'} waiting`, `${names(serious)}. As of the last time Windows looked.`, 'Start-Process ms-settings:windowsupdate')
    else if (upd.length) add('care', `${upd.length} ${upd.length === 1 ? 'update is' : 'updates are'} waiting`, names(upd))
    else add('good', 'No updates waiting', 'As of the last time Windows looked.')
  }
  const fix = s.lastfix?.[0]?.split('|')
  if (fix && Number(fix[0]) > 45) add(Number(fix[0]) > 90 ? 'bad' : 'care', `The last update went in ${fix[0]} days ago`, `Microsoft publishes security fixes every month. The newest one here is ${fix[1]}.`)
  if (yes(s.reboot?.[0])) add('care', 'It needs a restart', 'An update only takes effect after one. Pick a quiet moment.', 'Restart-Computer')
  if (Number(up) > 60) add('info', `It has been running for ${up} days`, 'Updates that need a restart may be waiting for it.')

  const sv = get('services', 'which services failed')
  if (sv?.length) add('bad', `${sv.length} ${sv.length === 1 ? 'service' : 'services'} should be running and stopped with an error`, list(sv.map((x) => x.split('|')[1] || x.split('|')[0])), `Get-Service -Name '${sv[0].split('|')[0].replace(/[^\w .$-]/g, '')}'`)
  else if (sv) add('good', 'No service stopped with an error', '')

  for (const d of get('disks', 'disk space') ?? []) {
    const [drive, pct, free] = d.split('|')
    if (Number(pct) >= 80) add(Number(pct) >= 92 ? 'bad' : 'care', `Drive ${drive} is ${pct}% full`, `${free} GB left. A full disk stops databases and updates.`)
    else add('good', `Drive ${drive} has room (${free} GB free)`, '')
  }

  const fw = get('firewall', 'the firewall')
  const off = (fw ?? []).filter((f) => !yes(f.split('|')[1])).map((f) => f.split('|')[0])
  if (off.length) add('bad', `Windows Firewall is off for ${off.join(' and ').toLowerCase()} networks`, 'Every open port can be reached unless something in front blocks it.', 'Set-NetFirewallProfile -All -Enabled True')
  else if (fw?.length) add('good', 'Windows Firewall is on', '')
  const ports = get('ports', 'open ports')
  if (ports) {
    const db = [...new Set(ports.filter((p) => PUBLIC_DB[p]).map((p) => PUBLIC_DB[p]))]
    if (db.length) add(off.length || !fw ? 'bad' : 'care', `${db.join(', ')} ${db.length === 1 ? 'listens' : 'listen'} to the whole network`, `${off.length ? 'The firewall is off, so it can be reached.' : 'The firewall may block it, but it is safer to listen on this server only.'} Use a Laramac tunnel to reach it.`)
    if (ports.includes('445') || ports.includes('139')) add('info', 'File sharing (SMB) is open to the network', 'Normal inside an office. It should never be reachable from the internet.')
    if (ports.length) add('info', `${ports.length} ${ports.length === 1 ? 'port is' : 'ports are'} open to the network`, list(ports, 30))
  }

  const df = get('defender', 'the virus scanner')?.[0]?.split('|')
  if (df && !yes(df[0])) add('bad', 'Microsoft Defender is not watching', 'Real-time protection is off. If another scanner is in charge, check that it runs.')
  else if (df && Number(df[1]) > 7) add('care', `The virus list is ${df[1]} days old`, 'It should refresh every day.', 'Update-MpSignature')
  else if (df) add('good', 'Microsoft Defender is on and up to date', '')

  const rdp = get('rdp', 'Remote Desktop')?.[0]?.split('|')
  if (rdp?.[0] === '0') add(rdp[1] === '1' ? 'care' : 'bad', rdp[1] === '1' ? 'Remote Desktop is on' : 'Remote Desktop is on, without the sign-in check first', `${rdp[1] === '1' ? 'It asks for a sign-in before it opens, which is right.' : 'Turn on Network Level Authentication.'} It must not be reachable from the internet: put it behind a VPN or a gateway.`)
  else if (rdp) add('good', 'Remote Desktop is off', '')
  if (yes(s.smb1?.[0])) add('bad', 'The old SMB1 file sharing is on', 'WannaCry spread through it. Nothing modern needs it.', 'Set-SmbServerConfiguration -EnableSMB1Protocol $false')
  if (yes(s.guest?.[0])) add('bad', 'The Guest account is on', 'Anyone can use it without a password.', 'Disable-LocalUser -Name Guest')
  const adm = get('admins', 'who is an administrator')
  if (adm && adm.length > 4) add('care', `${adm.length} accounts or groups are administrators`, `${list(adm.map((a) => a.split('|')[1]), 8)}. Take out the ones that do not need it.`)
  else if (adm?.length) add('info', `${adm.length} ${adm.length === 1 ? 'account or group is' : 'accounts or groups are'} administrator`, list(adm.map((a) => a.split('|')[1])))
  const tries = Number(s.failed?.[0])
  if (tries >= 50) add(tries >= 300 ? 'bad' : 'care', `${tries >= 500 ? '500 or more' : tries} failed sign-ins in the last day`, 'Somebody or something is guessing passwords. Check which ports the internet can reach.')

  const pass = s.sshd?.find((l) => /^PasswordAuthentication/i.test(l))
  if (s.sshd && !s.sshd.includes('?')) {
    if (/PermitEmptyPasswords\s+yes/i.test(s.sshd.join('\n'))) add('bad', 'SSH accepts empty passwords', 'Set PermitEmptyPasswords to no.')
    if (/\sno\b/i.test(pass ?? '')) add('good', 'SSH only accepts keys', '')
    else add('care', 'SSH accepts passwords', 'Keys are much safer, because passwords can be guessed. Set PasswordAuthentication to no once your key works.')
  } else unknown.push('the SSH sign-in settings')

  for (const c of (s.certs ?? []).filter((x) => x !== '?')) {
    const [days, who] = c.split('|')
    const n = Number(days)
    const cn = /CN=([^,]+)/.exec(who ?? '')?.[1] ?? who
    if (n < 0) add('care', 'A certificate has expired', `${cn}, ${-n} days ago. Remove it if nothing uses it.`)
    else if (n < 21) add(n < 8 ? 'bad' : 'care', `A certificate ends in ${n} days`, cn ?? '')
  }
  if (s.exposed?.length && !s.exposed.includes('?')) add('bad', 'Files that should not be in a web folder', `${list(s.exposed)}. Check whether a visitor can open them, and move them out.`)
  const errs = (s.errors ?? []).filter((e) => e !== '?')
  if (errs.length) add('info', 'What complained most in the last two days', list(errs.map((e) => `${e.split('|')[1]} (${e.split('|')[0]})`)))
  if (unknown.length) add('info', 'Some things could not be read', `This account may not see ${unknown.join(', ')}. That does not mean they are fine.${yes(s.admin?.[0]) ? '' : ' An administrator account sees more.'}`)
  const rank = { bad: 0, care: 1, info: 2, good: 3 }
  return { os: caption, items: items.sort((a, b) => rank[a.level] - rank[b.level]) }
}
