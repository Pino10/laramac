<p align="center">
  <img src="build/icon.png" width="120" alt="Laramac icon">
</p>

<h1 align="center">Laramac</h1>

<p align="center">
  <strong>The local development environment for macOS.</strong><br>
  Build, run and check your projects in one free, open source app.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-is-inside">What is inside</a> ·
  <a href="#coming-from-laragon">Coming from Laragon</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#security">Security</a> ·
  <a href="CHANGELOG.md">Change log</a>
</p>

<img src="docs/screenshots/sites.png" alt="The Sites page" width="820">

---

## What is Laramac?

Put a project folder in `~/Laramac/www` and it is a site at `https://folder.test`, with the PHP version you choose, a database, trusted HTTPS and email caught on your Mac. It was built for people moving from **Laragon** on Windows, and also covers new projects, servers, Git, API testing and security checks.

## Install

**You need:** macOS 12 or later, Apple Silicon or Intel. [Homebrew](https://brew.sh) is needed for some services (Apache, Nginx, MariaDB, Redis, Memcached and RabbitMQ).

**One line in Terminal (recommended):**

```sh
curl -fsSL https://raw.githubusercontent.com/Pino10/laramac/main/install.sh | bash
```

It downloads the newest release, checks its SHA-256 checksum and code signature, and installs it in Applications.

**Or the DMG:** download it from [Releases](https://github.com/Pino10/laramac/releases) and drag Laramac to Applications. Laramac is not signed with an Apple developer certificate, so the first time you open **System Settings, Privacy & Security** and click **Open Anyway**.

**First run:** on **Overview**, press **Set up my stack**. It installs PHP, Apache, MySQL, phpMyAdmin and Mailpit, turns on `.test` addresses and trusts local HTTPS. macOS asks for your password.

## What is inside

The sidebar follows what you do.

### Overview and Sites

**Overview** shows your stack as a live map, each service with its switch, and a Doctor that checks for problems and offers a **Fix** button.

**Sites** lists every folder as a list or a gallery. Each site has its own page:

| Tab | What you can do |
| --- | --- |
| Overview, Notes | Open, share with a public link, snapshot, ask the Site Doctor, keep notes. |
| Run | The project's commands, queue workers and schedulers, tests. |
| Data | Read-only database queries and `.env` files (secrets hidden until shown). |
| Logs | Live logs, requests with timings, the profiler. |
| Packages | Composer and npm packages: newer versions and published security problems. |
| Security | Findings from code reviews. |
| Ship | Push to GitHub or Azure DevOps, deploy over SSH, or use a hosting service. |

PHP and Node.js versions are chosen per site. **Import** brings in a zip, a folder, a SQL dump or a Git address. A `laramac.yml` file in a project records what it needs, so a teammate can set it up in one step.

## Build

### New project

<img src="docs/screenshots/new-project.png" alt="New project" width="820">

Each starter runs the framework's own setup tool, so you get its newest version. Laramac installs the language first if it is missing.

| Group | Starters |
| --- | --- |
| Full-stack | Next.js, Nuxt, SvelteKit, React Router (Remix), Astro |
| Frontend | React, Vue, Angular, and Vite with Solid, Preact, Svelte, Lit, Qwik or plain TypeScript |
| PHP | Laravel (React, Vue, Svelte or Livewire starter kit, MySQL, PostgreSQL or SQLite, optional Filament admin), Symfony, Statamic, Drupal, Craft CMS, Slim, CodeIgniter, plus WordPress and blank PHP under **New project** |
| APIs | NestJS, Hono, Elysia on Bun |
| Python | FastAPI, Django, Flask, Streamlit |
| C# and .NET | ASP.NET Core (Web API, Blazor, MVC, Razor Pages, gRPC), console apps, workers and libraries |
| Go and Rust | Go (standard library or Gin), Rust with Axum |
| Mobile and desktop | Expo (React Native), Tauri, Electron |
| Swift | SwiftUI apps for iPhone, iPad or Mac (opens in Xcode), Vapor, Swift packages |


### Laramac Code

A code editor built on open source VS Code, installed from this page. It adds tools for each project, AI in a side panel, breakpoints, and a terminal that uses your site's versions. Omega findings show on the lines they are about. Three looks.

### Git

GitHub and Azure DevOps: see your repositories, clone them, and push a site to main, a branch, a tag or a release. Connect with a personal access token, or your GitHub CLI sign-in.

### API client

<img src="docs/screenshots/api-client.png" alt="API client" width="820">

Collections, environments, tests, whole-collection runs, Postman, Insomnia, OpenAPI and cURL import, and code in several languages. It can build requests from a site's own routes. A **security test** checks a collection for missing sign-in and similar gaps without sending anything that changes data.

## Run

### Services and Databases

<img src="docs/screenshots/services.png" alt="Services" width="820">

Apache, Nginx, PHP, MySQL, MariaDB, PostgreSQL, Redis, Memcached, MongoDB, Meilisearch, S3 storage, RabbitMQ and Mailpit.

<img src="docs/screenshots/databases.png" alt="Databases" width="820">

Import, back up and delete MySQL and MariaDB databases, open them in phpMyAdmin or Adminer, run a check-up, and ask questions in plain words. MySQL and MariaDB start with user `root` and no password, and you can set one.

### Languages

PHP, Node.js, Python, Bun, .NET, Go, Rust and Swift. Laramac uses copies you already have, or installs its own without changing the rest of your Mac.

## Security

Only test code, sites and machines that are yours or that you have permission to test. No check finds everything.

### Code review

<img src="docs/screenshots/code-review.png" alt="Code review" width="820">

Reviews a site, a repository (GitHub, Azure DevOps or any Git address) or a zip.

- **Quick review:** an AI reads the code, helped by free scanners (Opengrep, Betterleaks, OSV-Scanner), and a second look tries to prove each finding wrong. Secrets in old Git commits are looked for too.
- **Omega review:** attacks a private copy of the project. A finding is called **Proven** only when two separate runs left evidence. You get a report, a fix guide and a test pack, and can retest later.

The reviewer is Claude Code, or another AI you add. Two review methods (a full review with evidence, and a retest) come with Laramac. For scans and questions OpenCode works too, with its tools switched off. When you choose an online AI, your code is sent to that provider.

### Web scan

<img src="docs/screenshots/web-scan.png" alt="Web scan" width="820">

Opens a running site as a stranger and as up to two people you sign in yourself, then compares who can open what. It only opens pages: it never sends a form or presses a button. Full scans also open pages in a hidden browser and put a harmless marker in the address, to prove script holes, and try the names people often leave open. The Omega level adds AI-planned attack scenarios from how the site is really used, proves each one itself and shows possible attack paths. Optional: an AI that suggests pages, a comparison with published problems (Nuclei), and addresses imported from Burp Suite or a HAR file.

### Domain check

<img src="docs/screenshots/domain-check.png" alt="Domain check" width="820">

Reads what a stranger can learn about a domain: subdomains, DNS and mail settings, forgotten test sites, scripts, exposed files and redirects. **Go into each site** tries many names for hidden pages and forgotten backups. It also gives ready-made GitHub searches for leaked secrets.

### Servers and network

<img src="docs/screenshots/servers.png" alt="Servers and network" width="820">

- **Servers:** SSH terminal, SFTP and FTP files, health, check-up, tunnels, and comparing files with your Mac.
- **Security scan:** reads a Linux or Windows server over SSH and explains each finding, with CVE links where there are any. **Fix it** shows the exact command and runs it only when you say yes. Scan again to see what was fixed.
- **Network scan:** finds the machines on your own network and what they run, without guessing passwords. **Sign in and look inside** uses only the accounts you type (up to 4), over SSH.

## Upkeep, AI tools and Settings

- **Upkeep:** updates with their notes, health, nightly backups of your sites, and everything installed.
- **AI tools:** set up Claude Code and other tools, let Claude Code work with Laramac, add model servers, mail delivery and public links.
- **Settings:** three looks (**Hound**, the default, **Spectrum** and **Ion**), light or dark, addresses, web servers, connections and reset.

## Shortcuts and Terminal

`⌘K` searches everything, `⌘1` to `⌘9` switch pages, `⌘N` starts a project, `⌘I` imports one and `⌘\` slims the sidebar. The menu bar icon switches services on and off.

**Add to Terminal** on the AI tools page installs the `laramac` command: `laramac status`, `laramac start mysql`, `laramac open shop`.

---

## Coming from Laragon

Most projects run without any changes:

| In Laragon | In Laramac |
| --- | --- |
| `C:\laragon\www\project` | `~/Laramac/www/project` |
| `http://project.test` | `https://project.test` (HTTP works too) |
| `http://localhost/project` | `http://localhost/project` |
| MySQL `localhost`, user `root`, no password | The same, unchanged |
| Mailpit on `127.0.0.1:1025` | The same |
| HeidiSQL | phpMyAdmin or Adminer, or connect any client to `127.0.0.1:3306` |
| Menu, PHP, Version | Per site, on the Sites page |

To move a site: zip the project folder together with its `.sql` export (from HeidiSQL or phpMyAdmin) and open it with **Import** (⌘I). Laramac loads the database and points the config at it.

---

## Where things live

| What | Where |
| --- | --- |
| Your projects | `~/Laramac/www` (an existing `~/www` is used if you have one) |
| PHP, databases, tools, downloads | `~/.laramac` |
| Node.js, Python (uv), .NET, Go, Rust, Bun | `~/.laramac/runtimes` |
| Dev server output | `~/.laramac/logs/dev-<site>.log` |
| Database data | `~/.laramac/data` |
| Settings | `~/.laramac/settings.json` |
| Your own PHP settings | `~/.laramac/conf/php-<version>.custom.ini` |
| Logs | `~/.laramac/logs` |
| Snapshots | `~/.laramac/snapshots` |

Updating Laramac replaces only the app, so all of this stays.

**Ports used:** Apache 80 and 443, Nginx 8080 and 8443, PHP-FPM 9080 to 9085 (one per version), databases as listed above, Mailpit 1025 and 8025, dev servers from 5170, the `.test` DNS resolver on 53535, and the Claude Code connection on 53536 (only when turned on). All but the web servers listen on `127.0.0.1` only.

---

## Troubleshooting

**`.test` addresses do not open.** On the Overview, press **Turn on** under ".test addresses". This writes one file, `/etc/resolver/test`, and asks for your password once.

**The browser warns about the certificate.** Press **Trust** under "Trust local HTTPS" on the Overview. Firefox keeps its own certificate list: import `~/.laramac/certs/laramac-ca.pem` there.

**`SQLSTATE[HY000] [2002] No such file or directory`.** Make sure MySQL is running. Laramac points PHP at its MySQL socket, so `localhost` works; if you changed `php.ini` yourself, remove any `pdo_mysql.default_socket` line.

**A service will not start.** Its row shows the reason. The most common one is another app using the same port (an old MAMP or Homebrew MySQL, for example): stop that app, or change Laramac's ports in Settings.

**Apache or Nginx says Homebrew is needed.** Install Homebrew from [brew.sh](https://brew.sh), then press Install again.

**After an update, a saved sign-in or AI key seems to be gone.** It is normally still saved. Each release has a new ad-hoc signature, so macOS can treat it as a different app and block it from unlocking what the last one saved. Quit and reopen Laramac, and if macOS asks about "Laramac Safe Storage", enter your Mac password and choose **Always Allow**. This can happen again after the next update.

**"Laramac is damaged and cannot be opened."** That only affected builds before 0.5.1. Reinstall with the one-line installer above.

**Start over.** Settings, Reset clears whatever you choose. To uninstall completely, quit Laramac, delete it from Applications and delete `~/.laramac`.

---

## Security

- Sites, databases and mail answer only on your Mac unless you turn on "Open to other devices".
- Passwords, tokens and keys that Laramac saves are encrypted using the macOS Keychain.
- The interface is sandboxed, and every request it makes is checked before anything runs.
- Admin rights are asked for only when needed, such as for `.test` addresses and the local certificate.
- Server identities are pinned on first connect, and a changed one is refused.
- Downloads and updates are checked against published checksums.
- Deploys never delete files on the server.

Please report security issues privately through GitHub security advisories.

---

## Development

```sh
npm install
npm run dev        # run with hot reload
npm run typecheck
npm test           # tests (some need real servers and are skipped without them)
npm run dist       # build a DMG (macOS)
```

| Folder | What is in it |
| --- | --- |
| `src/main` | The Electron main process. `configgen.ts` writes Apache, Nginx, PHP and MySQL config; `svc/` has one file per service; `importer.ts`, `snapshots.ts`, `deploy.ts`, `github.ts`, `apiclient.ts` and `mcp.ts` hold the features of the same names. |
| `src/renderer` | The React interface. One file per page in `src/pages`. |
| `src/shared` | Types shared by both, including the typed IPC channel map. |
| `tests` | Unit and end-to-end tests. |
| `.github/workflows` | Builds the DMGs, and builds each new PHP release for macOS. |

For releases, PHP builds and fixing things, see [MAINTAINING.md](MAINTAINING.md).

## Contributing

Issues and pull requests are welcome.

## License

MIT. Laramac is not affiliated with Laragon, Laravel or GitHub.
