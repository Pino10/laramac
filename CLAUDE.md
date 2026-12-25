# Notes for AI coding assistants

Laramac is a free macOS local development environment (an alternative to Laragon) built with
Electron 45, electron-vite, React 18 and TypeScript. Read MAINTAINING.md for releases and builds.

## Rules

- Security first. The renderer is untrusted: every IPC handler in `src/main/index.ts` validates its input (`ValidationError`, `siteByName`, `sitePath`). Never pass user text to a shell; use `execFile` with argument arrays.
- Secrets (tokens, passwords, API keys) go in the Keychain through `safeStorage` (`secrets.ts`, `models.ts`), never in plain files, logs or commits. Tokens used for one action (cloning, listing repos) are used once and not stored.
- Anything that runs a project's own code (composer install, npm install, migrations) needs the person's consent in the UI first.
- Omega (`omega.ts`, `omegacore.ts`): commands run only inside Claude Code's sandbox with the settings from `omegaSettings` (no unsandboxed retry, fail when the sandbox is missing, home folder unreadable, no internet unless package downloads are ticked). Never give it Grep or Glob (they run outside the sandbox and can search the home folder), never load the person's or the project's Claude settings, hooks or MCP servers, and never put real secrets in the copy. Laramac decides the status from files on disk: Proven needs the test and both outputs. A test checks all of this.
- Scanners (`scanners.ts`): Laramac uses only its own copies, never another app's folder. Install nothing whose fingerprint GitHub does not list. Betterleaks always runs with `--redact` and never with `--validate` or `--analyze` (those send the keys it found to their providers). A scanner that fails is said so and never stops a review. They give hints: only a reviewer or a test makes a finding.
- Domain check (`recon.ts`, `outside.ts`): reads only, and a domain that is not on this Mac needs the person's confirmation. A DNS question nobody answered never becomes a finding. The report says only what was seen.
- Patches (`patchdrop.ts`): show first, write second, snapshot before. Settings, keys and uploads are left alone unless the person ticks them.
- Server check-up, compare and the API speed and safety checks only read. Fixes are shown as commands for the person to run.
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

Add a test file per release (`tests/vNN.test.ts`) for new logic. Bump `package.json` and add notes at the top of `RELEASE_NOTES.md` for each release.
