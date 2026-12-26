# Notes for AI coding assistants

Laramac is a free macOS local development environment (an alternative to Laragon) built with
Electron 45, electron-vite, React 18 and TypeScript. Read MAINTAINING.md for releases and builds.

## Rules

- Security first. The renderer is untrusted: every IPC handler in `src/main/index.ts` validates its input (`ValidationError`, `siteByName`, `sitePath`). Never pass user text to a shell; use `execFile` with argument arrays.
- Secrets (tokens, passwords, API keys) go in the Keychain through `safeStorage` (`secrets.ts`, `models.ts`), never in plain files, logs or commits. Tokens used for one action (cloning, listing repos) are used once and not stored.
- Anything that runs a project's own code (composer install, npm install, migrations) needs the person's consent in the UI first.
- Omega (`omega.ts`, `omegacore.ts`): commands run only inside Claude Code's sandbox with the settings from `omegaSettings` (no unsandboxed retry, fail when the sandbox is missing, home folder unreadable, no internet unless package downloads are ticked). Never give it Grep or Glob (they run outside the sandbox and can search the home folder), never load the person's or the project's Claude settings, hooks or MCP servers, and never put real secrets in the copy. Laramac decides the status from files on disk: Proven needs the test and both outputs. A test checks all of this.
- Scanners (`scanners.ts`): Laramac uses only its own copies, never another app's folder. Install nothing whose fingerprint GitHub does not list. Betterleaks always runs with `--redact` and never with `--validate` or `--analyze` (those send the keys it found to their providers). A scanner that fails is said so and never stops a review. They give hints: only a reviewer or a test makes a finding.
- Omega memory (`omegamemory.ts`): a retest runs every old test again and no earlier finding may vanish without an answer. Code from a zip is unpacked by `unzipForReview` into a session folder that is deleted afterwards. Other models get `omegaguide.ts`; the evidence rules are the same for every model.
- Web scan (`webcheck.ts`, `webruns.ts`, `websignin.ts`): GET only, same origin only, never a form, never an address whose name changes, sends, pays, deletes or signs out (`safeToAsk`). Sign-ins stay in memory and never reach a file, a report, a log or the AI. Confirmed means the answer showed it twice. Claude only suggests addresses; Laramac checks each one and judges the answer. A site that is not on this Mac needs the person's confirmation.
- Browser checks (`browsercheck.ts`, `browserwindow.ts`): a hidden window with its own memory-only session. GET only, `safeToAsk` for pages, nothing but scripts, styles, fonts and pictures from other sites. The marker only sets a variable, and a finding needs it to run twice.
- OpenCode (`opencode.ts`): Laramac's own agent with every tool denied, an empty folder, no plugins. Nothing is sent unless OpenCode lists every tool as off, and an answer that used a tool is thrown away.
- Omega web scan (`webhunt.ts`, `webflow.ts`): the AI only plans and reviews, and never sees values, page text or sign-ins. Laramac sends every request (GET, `safeToAsk`) and judges it; the AI can lower a finding, never raise one. A path between findings is shown as possible. Ideas that need a change are never sent. Recorded traffic keeps methods, paths and field names only, in memory.
- jsluice (`jsluice.ts`) is built at release time from one pinned commit (`scripts/build-jsluice.sh`) and only reads files Laramac saved, never an address.
- Server security scan (`serverscans.ts`, `remote/serverscan.ts`, `remote/facts.ts`, `remote/vulns.ts`, `remote/windows.ts`): fixed scripts that only read, secrets removed before any AI sees anything, no access for the AI, and commands are shown for the person (`NEVER` drops destructive ones). A finding of the AI is confirmed only when the fact it quotes is in what the server said. A rescan never calls something fixed when its part did not run.
- The Fix button (`remote/fix.ts`): runs one command from the saved scan, never one the window sends, only after the person has seen it and said yes. `NEVER` commands and ones with something to fill in are refused, a read-only server is left alone, and a sudo password is used once, on the standard input of sudo, and kept nowhere. The AI never runs it.
- Signing in from a network scan (`signin.ts`): only accounts the person types, at most 4 on at most 16 machines, each once per machine, with a pause, stopping on anything that is not a refusal, after the ownership tick. Only a working account is saved, as a server with its password in the Keychain. Never a word list.
- Omega pauses (`carry-on.json`, `continueOmega`): any failure but running out of time keeps the private copy and the conversation, and goes on later. Never save a key in it, and delete the copy when the review ends or is thrown away. Only an update carries a review on by itself (`omegaresume.ts`, a note read once).
- Omega fixes (`omegafix.ts`): written and tried on the private copy only. Never put a patch in a project, commit or push it: the code may belong to somebody else. Laramac decides "tested" from files: the patch fits, the attack script is unchanged, the attack failed after it, and ordinary use works.
- Smarter web tests (`smarttests.ts`, `twins.ts`): GET only, harmless values, and every finding needs a control answer that differs, twice. Storage is asked only for its list, and only when the site itself names it.
- Network scan (`netscan.ts`): ranges and lists only on private networks, one machine at a time elsewhere, always with the person's confirmation. It connects, reads greetings and asks harmless questions. `netdeep.ts` adds only protocol hellos (SMB, Remote Desktop) and two GETs (/.env, /.git/HEAD) whose values are never kept. The scan itself never guesses a password, never send anything to a printer port, never change anything.
- API security test (`apiscan.ts`): no AI. Only GET and HEAD go as written; anything that could change data is never sent, only asked with OPTIONS. Query values, tokens and answer bodies never reach the saved result or report. A host that is not this Mac or your own network needs the person's tick.
- Restore test (`restoretest.ts`): works in its own folder and its own database name, and removes only those.
- Any AI (`think.ts`): questions go out with no tools, and only to an address the person added or one on this Mac (`checkChoice`). The window never names an address for Omega: `omegaServer` works it out.
- Database check-up and questions (`dbcheck.ts`): structure only, never rows. The SQL is shown, and a question runs through `readOnlyQuery`.
- Deep domain look (`deepsites.ts`, `fuzzwords.ts`): GET only, compared with a page that cannot exist in the same folder, slows down and stops when the site struggles, and keeps field names, never values.
- Redirects (`redirects.ts`) are followed by hand, a few steps, to see where they lead. Leak searches (`shared/leaks.ts`) are links the person opens: Laramac sends nothing to GitHub.
- Domain check (`recon.ts`, `outside.ts`): reads only, and a domain that is not on this Mac needs the person's confirmation. A DNS question nobody answered never becomes a finding. The report says only what was seen.
- Patches (`patchdrop.ts`): show first, write second, snapshot before. Settings, keys and uploads are left alone unless the person ticks them.
- Server check-up (Linux and Windows), compare and the API speed and safety checks only read. Fixes are shown as commands for the person to run.
- `src/main/seckit` is shared with MacSec: keep both copies the same.
- Writing style in the UI and docs: plain, friendly English for non-experts. Never use em dashes; use a colon and a space instead.
- Keep changes isolated: a PHP or service change must not affect other versions or services.

## Layout

- `src/shared/types.ts`: `Channels` (request and response) and `Events` (main to renderer). Add a channel here first.
- `src/main/index.ts`: `handle('channel', fn)` for every channel. Long work goes through `jobs.run` so it shows progress; results go to `activity.push`.
- `src/main/*.ts`: one module per area (php, importer, review, scan, devservers, runtimes...). `src/main/svc/` has one file per service.
- `src/renderer/src/pages/` and `components/`: the UI. `useApp()` from `store.tsx` gives state and `act(key, fn)`, which tracks busy state and shows errors. Styles are all in `theme.css` (smoked glass theme).

## Checks before committing

```sh
npm run typecheck
npx vitest run --exclude tests/v13.test.ts   # v13 creates real projects and is slow
npm run build
```

Add a test file per release (`tests/vNN.test.ts`) for new logic. Bump `package.json` and add notes at the top of `CHANGELOG.md` for each release.
