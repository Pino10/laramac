/** What each tab of a server is for, and what the two checks look at. Keep it true to the scripts in main/remote. */
export const TAB_HELP: Record<string, string> = {
  terminal: 'A command line on the server. What you type runs there.',
  files: 'Browse, upload and download. Changes happen on the server.',
  health: 'Processor, memory, disk and running services, refreshed while you watch. Linux servers.',
  checkup: 'A quick look for what needs care. About a minute. It only reads.',
  security: 'The deep look: every finding with its fix, compared with last time. 2 to 10 minutes, longer with an AI. It only reads.',
  tunnels: 'Makes something only the server can reach, such as its database, answer on your Mac while you work.',
  compare: 'Shows which files differ between a project on your Mac and its folder on the server, before you deploy.'
}

type Row = [string, string, string]

const BASIC: Row[] = [
  ['Updates', 'Waiting security updates, and whether a restart is due', 'Waiting updates, days since the last one, restart, and when Windows support ends'],
  ['Sign-in', 'SSH: passwords, root sign-in, empty passwords', 'SSH settings, Remote Desktop, Guest account, who is administrator, failed sign-ins'],
  ['Network', 'Open ports, databases open to the network, firewall, fail2ban', 'Open ports, databases open to the network, firewall, old SMB1 sharing'],
  ['Disks and services', 'Full disks, too many small files, failed services', 'Full drives, stopped services, recent errors'],
  ['Web', 'Certificates, old PHP, debug mode, files that should not be in a web folder', 'Certificates, files that should not be in a web folder'],
  ['Protection', '', 'Microsoft Defender on and up to date']
]

const DEEP: Row[] = [
  ['Everything above', 'The whole check-up', 'The whole check-up'],
  ['From outside', 'Which of the open ports really answer from this Mac', 'Which of the open ports really answer from this Mac'],
  ['Programs', 'Every installed program against published problems (common Linux systems)', 'Not yet: waiting updates stand in for this'],
  ['Your apps', 'The packages of the sites on it, against published problems', 'Not yet'],
  ['Accounts and files', 'Extra root accounts, programs that run as root from odd places, writable site files, automatic updates, databases Docker leaves open', 'Not yet'],
  ['The AI you pick', 'Also reads sudo, keys, web and database settings, scheduled jobs and backups', 'Reads what the check-up read']
]

export default function WhatIsChecked({ deep }: { deep?: boolean }): React.JSX.Element {
  const rows = (deep ? DEEP : BASIC).filter((r) => r[1] || r[2])
  return (
    <details className="what glass">
      <summary>What it looks at, on Linux and on Windows</summary>
      <table>
        <thead>
          <tr>
            <th />
            <th>Linux</th>
            <th>Windows</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, l, w]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{l || 'Not part of this'}</td>
              <td>{w}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
