import { app } from 'electron'
import { execFile } from 'child_process'
import { existsSync, mkdtempSync, renameSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join, resolve } from 'path'
import type { ReleaseNote, UpdateInfo } from '../shared/types'
import { downloadFile, sha256File } from './download'
import { appReleases, openAsset } from './distribution'
import { dirs } from './paths'
import { hashFor } from './versions'
import { changelog, dmgArch, pickUpdate, type Release } from './updatecheck'

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((res, rej) =>
    execFile(cmd, args, { maxBuffer: 8 * 1024 * 1024 }, (err, out, errOut) => (err ? rej(new Error(errOut.trim() || err.message)) : res(out)))
  )
}

let pending: { info: UpdateInfo; dmg: string; sums: string } | null = null

let lastReleases: Release[] = []

async function fetchReleases(): Promise<Release[]> {
  lastReleases = await appReleases()
  return lastReleases
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  pending = pickUpdate(await fetchReleases(), app.getVersion())
  return pending?.info ?? null
}

export async function releaseNotes(): Promise<ReleaseNote[]> {
  return changelog(lastReleases.length ? lastReleases : await fetchReleases())
}

/** The .app bundle this process runs from. */
function currentBundle(): string {
  return resolve(dirname(app.getPath('exe')), '..', '..')
}

const dmgFile = (version: string): string => join(dirs.downloads(), `Laramac-${version}-${dmgArch()}.dmg`)

/** Is this download exactly what the release published? */
async function verified(file: string, name: string, sums: string): Promise<boolean> {
  const expected = hashFor(await (await openAsset(sums)).text(), name)
  return !!expected && (await sha256File(file)) === expected
}

let readyVersion: string | null = null
/** The version already downloaded and checked, so pressing Update only has to install it. */
export const updateReady = (): string | null => readyVersion

/** Quietly downloads a new version ahead of time. Nothing is installed until you press Update. */
export async function prepareUpdate(): Promise<string | null> {
  if (!pending) return null
  const { info, dmg, sums } = pending
  if (readyVersion === info.version && existsSync(dmgFile(info.version))) return readyVersion
  const file = dmgFile(info.version)
  const part = `${file}.ahead`
  await downloadFile(dmg, part, () => undefined)
  if (!(await verified(part, `Laramac-${info.version}-${dmgArch()}.dmg`, sums))) {
    rmSync(part, { force: true })
    return null
  }
  renameSync(part, file)
  readyVersion = info.version
  return readyVersion
}

/**
 * Downloads the new DMG, checks it against the release's SHA256SUMS.txt, checks the app inside is
 * a correctly signed Laramac, swaps it in place of the running copy and restarts. Your settings,
 * PHP versions, databases and sites live outside the app and are untouched.
 */
export async function installUpdate(update: (pct: number | null, label?: string) => void): Promise<void> {
  if (!pending) await checkForUpdate()
  if (!pending) throw new Error('Laramac is up to date.')
  const { info, dmg, sums } = pending

  const bundle = currentBundle()
  if (!bundle.endsWith('.app') || bundle.includes('/AppTranslocation/') || bundle.startsWith('/Volumes/')) {
    throw new Error('Move Laramac to your Applications folder first, then update.')
  }

  const file = dmgFile(info.version)
  // Already here from the background: still checked again below before anything is installed.
  if (!(readyVersion === info.version && existsSync(file))) await downloadFile(dmg, file, (p) => update(p, `Downloading Laramac ${info.version}`))

  update(null, 'Checking the download')
  if (!(await verified(file, `Laramac-${info.version}-${dmgArch()}.dmg`, sums))) {
    rmSync(file, { force: true })
    readyVersion = null
    throw new Error('The update did not match its published checksum and was deleted. Press Update again to download a fresh copy.')
  }

  const mount = mkdtempSync(join(tmpdir(), 'laramac-update-'))
  await run('hdiutil', ['attach', '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', mount, file])
  try {
    const fresh = join(mount, 'Laramac.app')
    if (!existsSync(fresh)) throw new Error('The update does not contain Laramac.app.')
    await run('codesign', ['--verify', '--deep', '--strict', fresh])
    const id = (await run('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', join(fresh, 'Contents', 'Info.plist')])).trim()
    if (id !== 'dev.laramac.app') throw new Error('The update is not a Laramac build.')

    update(null, 'Installing the update')
    const incoming = `${bundle}.new`
    const previous = `${bundle}.old`
    rmSync(incoming, { recursive: true, force: true })
    rmSync(previous, { recursive: true, force: true })
    await run('ditto', [fresh, incoming])
    // Already verified above; clear the download flag so macOS does not ask again.
    await run('xattr', ['-dr', 'com.apple.quarantine', incoming]).catch(() => '')
    renameSync(bundle, previous)
    try {
      renameSync(incoming, bundle)
    } catch (err) {
      renameSync(previous, bundle)
      throw err
    }
    rmSync(previous, { recursive: true, force: true })
  } finally {
    await run('hdiutil', ['detach', mount, '-quiet']).catch(() => undefined)
    rmSync(file, { force: true })
  }

  update(100, 'Restarting')
  app.relaunch()
  app.quit()
}
