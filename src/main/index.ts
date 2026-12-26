import * as signin from './signin'
import { fixPlan, fixResult, fixScript } from './remote/fix'
import * as apiscan from './apiscan'
import type { ReviewResult } from '../shared/types'
import { dropNote, noteForRestart, takeNote } from './omegaresume'
import { importedAddresses } from './webimport'
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, nativeTheme, session, shell, systemPreferences, Tray, type IpcMainInvokeEvent } from 'electron'
import * as phpdev from './phpdev'
import { failedExtensions, ideInstalled, ideLatest, ideLookChanged, ideNoteUpdate, ideOnStart, ideStatus, ideVersion, installApp, installExtensions, installIde, missingFor, openIdeApp, openInIde, removeExtension } from './ide'
import { IDE_EXTENSIONS } from './idecore'
import { packsOf } from './idepacks'
import { EDITORS, isAppBundle, isEditorChoice } from './seckit/editors'
import { latestRelease, resetGitHubCache } from './seckit/ghapi'
import { chmodSync, existsSync, mkdirSync, rmSync, statfsSync, statSync, writeFileSync } from 'fs'
import { cancelImport, importSql, inspect, inspectGit, runImport } from './importer'
import { runtimesFor } from './importsetup'
import { expandCommand } from './starterrun'
import { ensureRuntimes, locate } from './runtimes'
import * as dbadmin from './dbadmin'
import { cleanAlias, needsHostsEntry, syncHostsFile } from './hosts'
import { cleanRemotePath, deploy } from './deploy'
import * as remoteFiles from './remote/files'
import { cleanPath, formatBytes } from './remote/ops'
import { transfers } from './remote/transfers'
import * as serverLog from './remote/audit'
import { generateKey } from './remote/keys'
import { redact } from './remote/redact'
import { clearErrors, logError, readErrors } from './errorlog'
import { parseSshConfig } from './remote/sshconfig'
import { buildPrompt, buildReport, DIAG_COMMAND } from './remote/claudehelp'
import { posix } from 'path'
import * as api from './apiclient'
import * as github from './github'
import { setDownloadToken } from './distribution'
import { readFileSync } from 'fs'
import { BREW, listPackages, removePackage } from './packages'
import { brew } from './brew'
import * as upd from './updates'
import * as azure from './azure'
import * as apiRoutes from './apiroutes'
import * as tools from './sitetools'
import { checkHookUrl, hookBody, raycastScripts, sendHook, type HookKind } from './webhooks'
import { startWorker, stopAllWorkers, stopWorker, workerLogs, workerRunning } from './workers'
import { cleanSaved, findCommands, isDue, joinCommand, listFolders, splitCommand } from './commands'
import { inputRun, isRunning, lastRuns, onRunEvent, runOutput, siteRuns, startRun, stopAllRuns, stopRun } from './cmdrun'
import { claudeLmConfigFor, claudeLmInstalled, installClaudeLm, removeClaudeFree, storeLmToken } from './claudesetup'
import { ensureLmContext } from './seckit/lmstudio'
import { brewPrefix } from './platform'
import * as snapshots from './snapshots'
import { MCP_PORT, mcpToken, mcpUrl, startMcpServer, type McpTool } from './mcp'
import { findCli } from './aitools'
import { execFile } from 'child_process'
import { readdirSync } from 'fs'
import { dirs } from './paths'
import { homedir } from 'os'
import { checkForUpdate, installUpdate, prepareUpdate, releaseNotes, updateReady } from './updater'
import * as omega from './omega'
import { mayNavigate, settleWithin } from './winrules'
import * as patchdrop from './patchdrop'
import * as trial from './trial'
import { packageRisk } from './pkgrisk'
import { runLanes } from './lanes'
import * as lab from './apilab'
import { CHECKUP_COMMAND, parseCheckup } from './remote/checkup'
import * as netscan from './netscan'
import * as serverscans from './serverscans'
import * as otherdbs from './otherdbs'
import { testRestore } from './restoretest'
import * as dbcheck from './dbcheck'
import { lookUpNpm } from './remote/vulns'
import { serviceDetail } from './svcdetail'
import { isWindows, parseWindows, WHICH_COMMAND, WINDOWS_COMMAND, WINDOWS_SCRIPT } from './remote/windows'
import { compareCommand, compareSums, localSums, parseSums } from './remote/compare'
import { cleanModelChoice, type ModelChoice } from './seckit/modelplan'
import { ensurePython, installRuntime, latestVersions, listRuntimes, refreshRuntimeShims, RUNTIME_IDS } from './runtimes'
import { createFromStarter, prepareWeb, starterReadiness } from './starterrun'
import { backendStatus, setupFirebase, setupSupabase, startBackend, stopAllBackends, stopBackend } from './backends'
import { devFromScript, devLogFile, devLogs, isDevRunning, pickDevPort, startDev, stopAllDev, stopDev } from './devservers'
import * as nodes from './nodeversions'
import { STARTERS, starterById } from '../shared/starters'
import { collectSiteLogs, explainSite } from './sitedoctor'
import * as models from './models'
import * as mailrelay from './mailrelay'
import * as review from './review'
import * as recon from './recon'
import * as hub from './hub'
import { installForClaude, installedForClaude, installPackSkillsForClaude, removeFromClaude, removePackSkillsFromClaude, SKILLS } from './seckit/skills'
import { checkPackUpdates, installPack, packSkillFolders, packState, packUpdates, removePack, SKILL_PACKS } from './seckit/skillpacks'
import { connectClaudeDesktop, desktopAppInstalled, desktopConnected, desktopConfigPath, repairClaudeDesktop } from './desktop'
import * as scan from './scan'
import * as webruns from './webruns'
import { browserTests } from './browsercheck'
import { openBrowser } from './browserwindow'
import { addDeepSeek, checkChoice, defaultThinker, think, thinkerName, thinkers } from './think'
import { addFlows, countSignIns, flowsFor, forgetSignIns, signIn, signInsFor } from './websignin'
import * as audit from './audit'
import * as dumps from './dumps'
import * as profiler from './profiler'
import { owaspChecklist } from './seckit/owasp'
import * as project from './project'
import * as cli from './cli'
import { dbPassword, getSecret, setSecret, setSecretsCrypto } from './secrets'
import { activePostgres, createPgDatabase, installedPostgres } from './svc/postgres'
import { checkDatabases, updateDatabase } from './dbupdates'
import { clearVersionCache, compareVersions, findMysqlBuildFor, findNewerMysqlLine, minorOf } from './versions'
import { buildBoard, headline as boardHeadline } from './healthboard'
import { backupDue, cleanSchedule, ROOM, needsSafetyCopy, NIGHTLY, toPrune } from './backupplan'
import { moveToLine, type LineResult } from './mysqlline'
import { runQuiet } from './starterrun'
import { runtimeEnv, runtimesRoot } from './runtimes'
import { normalize } from 'path'
import { friendlyUpdateError, needsFreshVendor } from './updatehelp'
import { composerRequireGroups, declaredPackages } from './projectpackages'
import { buildTrayMenu, type TrayAction, type TrayItem } from './traymenu'
import { resetLaramac } from './reset'
import { setupRecommended } from './setup'
import { installAiTool, launchAiTool, listAiTools, refreshLoginShellPaths } from './aitools'
import * as ssh from './ssh'
import { customIniPath, ensureCustomIni, ensureXdebug, importPhp, xdebugPath } from './php'
import { safeStorage } from 'electron'
import type { ProjectPackages, CommandsInfo, ProfilerInfo, SiteInfo as SiteInfoT, OverviewPulse, PhpQuick, PhpToolInfo, IntegrationsInfo, HostingConfig, WorkerConfig, SkillPackInfo, ApiEnvironment, AzureAccount, AzureRepo, ClaudeSetupStatus, UpdateItem, UpdatesReport, SwapChoice, PackageInfo, RuntimeId, NodeVersionsInfo, SiteNodeInfo, HealthIssue, ReviewFinding, ReviewInfo, ReconRequest, ReviewerKind, ReviewFocus, ApiRequest, ApiRunResult, ApiStore, GitPushOptions, GitWorking, KV, DatabaseInfo, McpStatus, ResetOptions, ServiceId, AiChoice, AiThinker, RestoreTest, SshServer, ServerCommand, SshClaudeRequest, SshServerInput, TransferInfo, UpdateInfo } from '../shared/types'
import { activeMysql, installedMysqlVersions, installMysqlBuild, mysqlClientPath, createDatabase as createMysqlDb } from './svc/mysql'
import { mariadbClient } from './svc/mariadb'
import { runStreaming } from './creator'
import type { ImportAnswers, HealthBoard, SafetyCopy } from '../shared/types'
import { watch, type FSWatcher } from 'fs'
import type { ChildProcess } from 'child_process'
import { randomUUID } from 'crypto'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'path'
import { pathToFileURL } from 'url'
import type { ChannelName, Channels, ChatMessage, Events, Material, ProjectKind, SiteConfig, SiteInfo } from '../shared/types'
import { ensureDirs } from './paths'
import { ensureWww, getSettings, setSettings } from './settings'
import { scanSites, setSiteConfig } from './sites'
import { services } from './services'
import { jobs } from './jobs'
import { activity } from './activity'
import { defaultMinor, installMinor, installedMinors, listVersions, phpBinary, phpIniPath, removeMinor, stopAllFpm } from './php'
import { DNS_PORT, installResolver, startDnsServer, stopDnsServer } from './dns'
import { ensureSiteCert, trustCa } from './ssl'
import {
  composerPhar,
  installAdminer,
  installCloudflared,
  installComposer,
  installNgrok,
  installPhpMyAdmin,
  cloudflaredBinary,
  refreshShims,
  toolsStatus,
  writePmaConfig
} from './tools'
import { shareSite, shareUrls, stopAllTunnels, unshareSite } from './share'
import { createProject } from './creator'
import { detectLlms, installClaudeCode, openClaudeCode, openInEditor, openTerminal, projectRoots, shellQuote, testLlm } from './integrations'
import { assistantChat } from './ai'
import { processEvents, runningProcesses, tailFile } from './process'
import { phpmyadminInstalled } from './webconf'
import { findOnPath, macMajor } from './platform'
import { assertMinor, isWebUrl, sanitizeSettingsPatch, ValidationError } from './validate'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let watcher: FSWatcher | null = null
let quitting = false
let material: Material = 'none'

const isMac = process.platform === 'darwin'
const RENDERER_URL = process.env['ELECTRON_RENDERER_URL']
const RENDERER_FILE = join(__dirname, '../renderer/index.html')

function send<K extends keyof Events>(event: K, payload: Events[K]): void {
  mainWindow?.webContents.send(event, payload)
}

let versionCache: { at: number; data: Record<string, string> } | null = null

/** Newest version of each starter's setup tool, from npm, Packagist, PyPI, crates.io or GitHub. */
async function starterVersions(): Promise<Record<string, string>> {
  if (versionCache && Date.now() - versionCache.at < 30 * 60 * 1000) return versionCache.data
  const get = async (url: string): Promise<unknown> => {
    const res = await fetch(url, { headers: { 'User-Agent': 'Laramac (+https://github.com/Pino10/laramac)', Accept: 'application/json' }, signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw new Error(String(res.status))
    return res.json()
  }
  const data: Record<string, string> = {}
  await Promise.allSettled(
    STARTERS.map(async (s) => {
      const src = s.source
      if (!src) return
      let v: string | undefined
      if (src.npm) v = ((await get(`https://registry.npmjs.org/${src.npm.replace('/', '%2F')}/latest`)) as { version?: string }).version
      else if (src.packagist) {
        const list = ((await get(`https://repo.packagist.org/p2/${src.packagist}.json`)) as { packages: Record<string, { version: string }[]> }).packages[src.packagist]
        v = list?.find((x) => /^v?\d+\.\d+(\.\d+)?$/.test(x.version))?.version
      } else if (src.pypi) v = ((await get(`https://pypi.org/pypi/${src.pypi}/json`)) as { info: { version: string } }).info.version
      else if (src.crates) v = ((await get(`https://crates.io/api/v1/crates/${src.crates}`)) as { crate: { max_stable_version: string } }).crate.max_stable_version
      else if (src.github) v = (await latestRelease(src.github)).tag
      if (v) data[s.id] = v.replace(/^v/, '')
    })
  )
  versionCache = { at: Date.now(), data }
  return data
}

function listSites(): SiteInfo[] {
  const urls = shareUrls()
  return scanSites().map((s) => ({ ...s, shareUrl: urls[s.name] }))
}

let reloadTimer: NodeJS.Timeout | null = null
/** Tells the UI the site list changed and rebuilds web server configs (debounced). */
/** Tells the node, npm and npx commands in Terminal which version each site uses. */
function syncNodeMap(): void {
  try {
    const cfg = getSettings().siteConfig
    const entries: { path: string; major: string }[] = []
    for (const s of listSites()) {
      const c = nodes.siteNodeChoice(s.path, cfg[s.name]?.node)
      if (c.bin && c.want) entries.push({ path: s.path, major: c.want })
    }
    nodes.writeNodeMap(entries)
  } catch {
    // Terminal falls back to .nvmrc and the main Node.
  }
}

function notifySitesChanged(): void {
  send('sites:changed', listSites())
  setTimeout(syncNodeMap, 0)
  if (reloadTimer) clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => void services.reloadWeb(), 500)
}

function watchWww(): void {
  watcher?.close()
  try {
    watcher = watch(ensureWww(), { persistent: false }, () => notifySitesChanged())
  } catch {
    watcher = null
  }
}

// ------------------------------------------------------------------ Window

/** Loads the Liquid Glass module only on macOS 26+, where NSGlassEffectView exists. */
function liquidGlass(): { addView: (h: Buffer, o?: object) => number } | null {
  if (!isMac || !getSettings().glass || macMajor() < 26) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('electron-liquid-glass')
  } catch {
    return null
  }
}

function createWindow(): void {
  const glass = liquidGlass()
  material = glass ? 'liquid-glass' : isMac && getSettings().glass ? 'vibrancy' : 'none'

  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Laramac',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 20, y: 20 },
    // Liquid Glass needs a transparent window and must not be combined with vibrancy.
    transparent: material === 'liquid-glass',
    vibrancy: material === 'vibrancy' ? 'sidebar' : undefined,
    visualEffectState: 'active',
    backgroundColor: material === 'none' ? '#0f1218' : '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false
    }
  })

  if (glass && mainWindow) {
    const win = mainWindow
    win.setWindowButtonVisibility(true)
    win.webContents.once('did-finish-load', () => {
      try {
        glass.addView(win.getNativeWindowHandle(), {})
      } catch {
        // Native effect unavailable: the CSS fallback still looks right.
      }
    })
  }

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingIdeShow) {
      send('ide:show', pendingIdeShow)
      pendingIdeShow = null
    }
  })

  if (RENDERER_URL) mainWindow.loadURL(RENDERER_URL)
  else mainWindow.loadFile(RENDERER_FILE)
}

/** laramac://code (from the Laramac Code app's setup screen): Laramac opens on its Laramac Code page. */
let pendingIdeShow: { url: string | null } | null = null
function showIde(url: string | null): void {
  const loading = !mainWindow || mainWindow.webContents.isLoading()
  showWindow()
  if (loading) pendingIdeShow = { url }
  else send('ide:show', { url })
}
/** laramac://update (from the banner inside Laramac Code): Laramac comes forward and shows the update. */
function showUpdate(): void {
  showWindow()
  void checkForUpdate()
    .then((info) => {
      ideNoteUpdate(info)
      if (info) send('update:available', info)
    })
    .catch(() => undefined)
}
// Nothing else is accepted.
app.on('open-url', (e, url) => {
  e.preventDefault()
  if (/^laramac:\/\/update\/?$/.test(url)) {
    if (app.isReady()) showUpdate()
    return
  }
  if (!/^laramac:\/\/code\/?$/.test(url)) return
  if (app.isReady()) showIde(null)
  else pendingIdeShow = { url: null }
})

function showWindow(): void {
  if (quitting) return
  if (!mainWindow) createWindow()
  else {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
}

function isAppUrl(url: string): boolean {
  if (RENDERER_URL) return url.startsWith(RENDERER_URL)
  return url === pathToFileURL(RENDERER_FILE).href || url.startsWith(pathToFileURL(RENDERER_FILE).href + '#')
}

/** Locks every web contents down: no navigation away, no popups, no webviews, no permissions. */
function hardenWebContents(): void {
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!mayNavigate(contents, url, isAppUrl(url))) event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
    contents.setWindowOpenHandler(({ url }) => {
      if (isWebUrl(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
  })
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write')
  })
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write')
}

function createTray(): void {
  // The Laramac mark for the menu bar: 36 px for Retina, black on clear so macOS can tint it.
  const icon = nativeImage.createFromBuffer(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACQAAAAkCAYAAADhAJiYAAACu0lEQVR4AeyXy6tNURzHj0deA0QpeZQBQkYm/AOiDAxIIgyUzEgxkDBgQAaMDCRiIJGBEHOPgYHyKBkoKUoeibwSn889Z2k5e+3H2fs6XXVvv89v/fY+6/fb37P3Or+97sjWEPsbFlT2QP6bO7SBb3IXPsCvhljjDjXWQaml7tBWss7DUpgETc0ayyhyATZBoaUE7etk3GBcDCMaYo1b1ND26oroFjSWybNBO4J7BHXML7GKRHnMeBS0ebhRkGvdgqZGM59Gca/hNhKudtjM+ASCTQtBauwWlJpT59zkKCmOo9PpsFvQ22ja/CjuNTxJwvYOpxkXQLB3IUiN3YK+Mek5aHtwC6GO+VNXlMyhwG7QnuG8BkPaugU567AOVoALsmkfekCd5aAd0hWREnSKhPVwDz5CU/tKgZdwBl5B6pqcblvehzYxO6sF2jPr+3GkzoQtcBMewgxIWp4gJ5/AubB95peJDzbEGt+p4bo8xpi0IkGuIZN24NbAgYZYYxc1tJW6FHmCbF52bXNC2zfulbkk3O9g7CPjsDURFzdhDtuWJ2h0++MB/2XA13PekSWkivFn4mBjQhCPeYJ+RJPGR3Gv4TkSXncwnkAczPUU4j9jnqA3zHAxM7RCDzHuldskTO9gHNblJ87FbwUO25YnyE+v6eA4XISmi/oKNcKv6zpx0ooE7STDN77Pei3x/oasJt9avvldTxxmrUjQC6YvAm+zO0i7bXiMnK5tNkXvuI03U6RIkJN/4mbBRrDbhlbAYW0r3NKWCfKqfd3SlgnyjvR1S1smKO6mLnDvWB0qb2nLBHnxwSDexsZxpnaZoLh5+ebPFKh4wp1jpS1tmSB/5n3d0pYJ8gb0dUtbRdBgb2nf8y3dHtv9zxL/ZVUEmeCW1v/PbWr+V9qEKRS01iXGjFUVlEn8VyeGnKDfAAAA//+jG3dEAAAABklEQVQDALBHwkkoCfJJAAAAAElFTkSuQmCC', 'base64'), { scaleFactor: 2 })
  icon.setTemplateImage(true)
  tray = new Tray(icon)
  tray.setToolTip('Laramac')
  const run = (a: TrayAction): void => {
    switch (a.kind) {
      case 'show':
        showWindow()
        if (a.page) send('app:navigate', a.page)
        break
      case 'service':
        void (a.on ? services.start(a.id) : services.stop(a.id)).then(rebuild)
        break
      case 'start-all':
        void services.startAll().then(rebuild)
        break
      case 'stop-all':
        void services.stopAll().then(rebuild)
        break
      case 'dev': {
        const site = scanSites().find((x) => x.name === a.site)
        const cfg = getSettings().siteConfig[a.site]?.dev
        if (!site || !cfg) break
        void (a.on ? startDev(site, cfg) : stopDev(site.name))
          .catch((err) => activity.push('error', `${site.name} dev server did not start`, (err as Error).message.slice(0, 300)))
          .finally(() => {
            notifySitesChanged()
            rebuild()
          })
        break
      }
      case 'open-url':
        if (isWebUrl(a.url)) void shell.openExternal(a.url)
        break
      case 'open-folder':
        void shell.openPath(a.path)
        break
      case 'editor':
        void openInEditor(getSettings().editor, a.path).catch(() => undefined)
        break
      case 'ai':
        void launchAiTool(getSettings().aiTool, a.path).catch(() => openClaudeCode(a.path))
        break
      case 'quit':
        app.quit()
        break
    }
  }
  const toNative = (items: TrayItem[]): Electron.MenuItemConstructorOptions[] =>
    items.map((i) =>
      i.separator
        ? { type: 'separator' }
        : {
            label: i.label,
            enabled: i.enabled ?? true,
            ...(i.checked !== undefined ? { type: 'checkbox' as const, checked: i.checked } : {}),
            ...(i.submenu ? { submenu: toNative(i.submenu) } : {}),
            ...(i.action ? { click: () => run(i.action!) } : {})
          }
    )
  const AI_LABEL: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', gemini: 'Gemini CLI', openclaw: 'OpenClaw' }
  function rebuild(): void {
    const st = getSettings()
    tray?.setContextMenu(
      Menu.buildFromTemplate(
        toNative(
          buildTrayMenu({
            services: services.list(),
            sites: listSites(),
            tld: st.tld,
            phpmyadmin: phpmyadminInstalled(),
            editor: st.editor === 'custom' && st.editorApp ? st.editorApp.split('/').pop()!.replace(/\.app$/, '') : (EDITORS.find((e) => e.id === st.editor)?.name ?? 'Laramac Code'),
            aiName: AI_LABEL[st.aiTool] ?? 'AI tool'
          })
        )
      )
    )
  }
  rebuild()
  tray.on('mouse-enter', rebuild)
  jobs.on('finished', rebuild)
  let timer: ReturnType<typeof setTimeout> | null = null
  services.on('changed', () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(rebuild, 300)
  })
}

// ------------------------------------------------------------------ IPC

/**
 * Registers a typed IPC handler. Requests are refused unless they come from Laramac's own
 * page in the main window, so other content can never drive the app.
 */
function handle<K extends ChannelName>(
  channel: K,
  fn: (...args: Channels[K]['args']) => Promise<Channels[K]['result']> | Channels[K]['result']
): void {
  ipcMain.handle(channel, (e: IpcMainInvokeEvent, ...args) => {
    const frame = e.senderFrame
    if (!mainWindow || !frame || frame !== mainWindow.webContents.mainFrame || !isAppUrl(frame.url)) {
      throw new Error('Request refused.')
    }
    return fn(...(args as Channels[K]['args']))
  })
}

/** A site the renderer refers to must be one of the scanned sites. */
function siteByName(name: unknown): SiteInfo {
  const site = typeof name === 'string' ? scanSites().find((s) => s.name === name) : undefined
  if (!site) throw new ValidationError('That site does not exist.')
  return site
}

/** Paths from the renderer may only be site folders or the www folder itself. */
function sitePath(path: unknown): string {
  if (typeof path === 'string' && path === ensureWww()) return path
  const site = typeof path === 'string' ? scanSites().find((s) => s.path === path) : undefined
  if (!site) throw new ValidationError('That folder is not one of your sites.')
  return site.path
}

function cleanSiteConfig(cfg: unknown): SiteConfig {
  if (!cfg || typeof cfg !== 'object') throw new ValidationError('Site settings are not valid.')
  const c = cfg as Record<string, unknown>
  const out: SiteConfig = {}
  for (const key of Object.keys(c)) {
    if (key === 'php') out.php = assertMinor(c.php)
    else if (key === 'secure') {
      if (typeof c.secure !== 'boolean') throw new ValidationError('HTTPS must be on or off.')
      out.secure = c.secure
    } else if (key === 'deploy') {
      const d = c.deploy as Record<string, unknown> | null
      if (!d || typeof d.serverId !== 'string' || !/^[a-f0-9]{12}$/.test(d.serverId)) throw new ValidationError('Choose a server.')
      const excludes = Array.isArray(d.excludes) ? d.excludes.filter((x): x is string => typeof x === 'string' && /^[\w.*\/ -]{1,80}$/.test(x)).slice(0, 30) : []
      try {
        out.deploy = { serverId: d.serverId, remotePath: cleanRemotePath(d.remotePath), excludes }
      } catch (err) {
        throw new ValidationError((err as Error).message)
      }
    } else if (key === 'aliases') {
      if (!Array.isArray(c.aliases) || c.aliases.length > 20) throw new ValidationError('Up to 20 extra names per site.')
      try {
        out.aliases = [...new Set(c.aliases.map(cleanAlias))]
      } catch (err) {
        throw new ValidationError((err as Error).message)
      }
    } else throw new ValidationError(`Unknown site setting: ${key}`)
  }
  return out
}

function cleanMessages(messages: unknown): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length > 100) throw new ValidationError('Too many messages.')
  return messages.map((m) => {
    const role = (m as ChatMessage)?.role
    const content = (m as ChatMessage)?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || content.length > 20000) {
      throw new ValidationError('A message is not valid.')
    }
    return { role, content }
  })
}

function cleanAnswers(v: unknown): ImportAnswers {
  const a = (v ?? {}) as Record<string, unknown>
  const str = (k: string): string => {
    if (typeof a[k] !== 'string') throw new ValidationError('The import answers are not valid.')
    return a[k] as string
  }
  const flag = (k: string): boolean => a[k] === true
  if (a.engine !== 'mysql' && a.engine !== 'mariadb') throw new ValidationError('Choose MySQL or MariaDB.')
  return {
    name: str('name'),
    sqlFile: a.sqlFile === null ? null : str('sqlFile'),
    engine: a.engine,
    database: str('database'),
    updateConfig: flag('updateConfig'),
    replaceUrl: flag('replaceUrl'),
    setup: Array.isArray(a.setup) ? a.setup.filter((x): x is string => typeof x === 'string').slice(0, 20) : [],
    startDev: flag('startDev')
  }
}

const PROJECT_KINDS: ProjectKind[] = ['blank', 'wordpress', 'laravel']
const TOOLS = ['phpmyadmin', 'adminer', 'cloudflared', 'ngrok', 'composer'] as const

function registerIpc(): void {
  handle('app:info', () => ({ material, platform: process.platform, version: app.getVersion() }))

  handle('settings:get', () => getSettings())
  handle('settings:set', (patch) => {
    const clean = sanitizeSettingsPatch(patch)
    const before = getSettings()
    const next = setSettings(clean)
    if (next.wwwPath !== before.wwwPath) watchWww()
    if (next.accent !== before.accent || next.editorFont !== before.editorFont || next.editorFontSize !== before.editorFontSize || next.uiFont !== before.uiFont || next.codeLook !== before.codeLook || next.codeAppearance !== before.codeAppearance || next.appearance !== before.appearance || next.wwwPath !== before.wwwPath) void ideLookChanged(next.accent !== before.accent || next.codeLook !== before.codeLook).catch(() => undefined)
    if (next.appearance !== before.appearance) nativeTheme.themeSource = next.appearance === 'light' ? 'light' : next.appearance === 'auto' ? 'system' : 'dark'
    // claudelm follows the model chosen in the Assistant.
    if ((next.llm.model !== before.llm.model || next.llm.baseUrl !== before.llm.baseUrl) && claudeLmInstalled().installed) {
      const claude = findCli(['claude'])
      if (claude && next.llm.model) installClaudeLm(claudeLmConfigFor({ claude, baseUrl: next.llm.baseUrl, model: next.llm.model, plugins: review.ensurePlugins() }), process.execPath, true)
    }
    if (
      next.allowLan !== before.allowLan ||
      next.httpPort !== before.httpPort ||
      next.hostLocalhostFolders !== before.hostLocalhostFolders ||
      next.hostDotLocalhost !== before.hostDotLocalhost
    )
      void services.reloadWeb()
    notifySitesChanged()
    return next
  })

  handle('services:list', () => services.list())
  handle('services:toggle', (id) => services.toggle(id))
  handle('services:restart', async (id) => {
    const s = services.list().find((x) => x.id === id)
    if (!s) throw new ValidationError('Unknown service.')
    await services.stop(s.id)
    await services.start(s.id)
    return services.list()
  })
  const serviceLog = (id: unknown): string => {
    const s = services.list().find((x) => x.id === id)
    if (!s) throw new ValidationError('Unknown service.')
    if (s.id !== 'php') return join(dirs.logs(), `${s.id}.log`)
    // One log per PHP version: the one written to last is the one to look at.
    const logs = existsSync(dirs.logs()) ? readdirSync(dirs.logs()).filter((n) => /^php-fpm-[\d.]+\.log$/.test(n)).map((n) => join(dirs.logs(), n)) : []
    return logs.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? join(dirs.logs(), 'php-fpm.log')
  }
  handle('services:detail', async (id) => serviceDetail(services.list().find((x) => x.id === id)?.name ?? '', serviceLog(id)))
  handle('services:log-reveal', (id) => {
    const f = serviceLog(id)
    if (!existsSync(f)) throw new ValidationError('It has not written a log yet.')
    shell.showItemInFolder(f)
  })
  handle('services:install', async (id) => {
    await services.install(id)
    refreshShims()
    notifySitesChanged()
  })
  handle('services:start-all', () => services.startAll())
  handle('services:stop-all', () => services.stopAll())
  handle('jobs:list', () => jobs.list())

  handle('sites:list', () => listSites())
  handle('sites:set-config', async (name, cfg) => {
    const site = siteByName(name)
    const clean = cleanSiteConfig(cfg)
    if (clean.php && !installedMinors().includes(clean.php)) throw new ValidationError(`PHP ${clean.php} is not installed.`)
    if (clean.secure) await ensureSiteCert(site.domain)
    if (clean.aliases) {
      const others = scanSites().filter((x) => x.name !== site.name)
      const taken = clean.aliases.find((a) => others.some((o) => o.domain === a || o.aliases.includes(a)))
      if (taken) throw new ValidationError(`${taken} already belongs to another site.`)
    }
    setSiteConfig(site.name, clean)
    if (clean.aliases) {
      const { tld, siteConfig } = getSettings()
      const all = Object.values(siteConfig).flatMap((cfg) => cfg.aliases ?? [])
      await syncHostsFile(all.filter((n) => needsHostsEntry(n, tld)))
    }
    notifySitesChanged()
    return listSites()
  })
  handle('sites:remove', async (name) => {
    const site = siteByName(name)
    if (dirname(site.path) !== ensureWww()) throw new ValidationError('Only sites inside your www folder can be removed here.')
    // Stop whatever is running for it, then move the folder to the Trash so it can be put back.
    await stopDev(site.name).catch(() => undefined)
    await unshareSite(site.name).catch(() => undefined)
    await shell.trashItem(site.path)
    const { siteConfig } = getSettings()
    const gone = siteConfig[site.name]
    const { [site.name]: _removed, ...rest } = siteConfig
    setSettings({ siteConfig: rest })
    if (gone?.aliases?.length) {
      const { tld } = getSettings()
      await syncHostsFile(Object.values(rest).flatMap((c) => c.aliases ?? []).filter((n) => needsHostsEntry(n, tld))).catch(() => undefined)
    }
    activity.push('success', `${site.name} was moved to the Trash`, 'Open the Trash in Finder to put it back.')
    notifySitesChanged()
    return listSites()
  })
  handle('sites:create', async (kind, name) => {
    if (!PROJECT_KINDS.includes(kind)) throw new ValidationError('Unknown project type.')
    await createProject(kind, name)
    activity.push('success', `Created ${name}`, `New ${kind === 'blank' ? 'PHP' : kind} project in your www folder.`)
    notifySitesChanged()
    return listSites()
  })
  handle('runtimes:list', () => listRuntimes())
  handle('runtimes:latest', () => latestVersions())
  handle('runtimes:install', async (id) => {
    if (!RUNTIME_IDS.includes(id)) throw new ValidationError('Unknown runtime.')
    await installRuntime(id)
    activity.push('success', `Installed ${id === 'python' ? 'Python' : id}`, 'Ready for new projects.')
    return listRuntimes()
  })
  handle('starters:versions', () => starterVersions())
  handle('starters:create', async (req) => {
    if (!req || typeof req !== 'object' || typeof req.starter !== 'string' || typeof req.name !== 'string') throw new ValidationError('That request is not valid.')
    const starter = starterById(req.starter)
    if (!starter) throw new ValidationError('That starter does not exist.')
    const options: Record<string, string> = {}
    for (const [k, v] of Object.entries(req.options ?? {})) if (typeof v === 'string') options[k] = v
    const name = req.name.trim()
    const { devPort, warning } = await createFromStarter({ starter: starter.id, name, options, start: !!req.start, git: !!req.git, web: req.web === 'nginx' ? 'nginx' : req.web === 'apache' ? 'apache' : undefined })
    activity.push('success', `Created ${name}`, `New ${starter.name} project in your www folder.`)
    if (warning) activity.push('error', `${name}: database not ready`, warning)
    notifySitesChanged()
    if (devPort && req.start) {
      const site = siteByName(name)
      const cfg = getSettings().siteConfig[name]?.dev
      const backend = getSettings().siteConfig[name]?.backend
      if (backend) await startBackend(name, site.path, backend).catch((err) => activity.push('error', `${name}: ${backend.kind === 'supabase' ? 'Supabase' : 'Firebase'} did not start`, (err as Error).message.slice(0, 300)))
      if (cfg) await startDev(site, cfg).catch((err) => activity.push('error', `${name} dev server did not start`, (err as Error).message.slice(0, 300)))
      // The web server picks up the new address before you open it.
      await services.reloadWeb()
    }
    return listSites()
  })
  handle('starters:readiness', () => starterReadiness())
  handle('backends:status', () => backendStatus())
  handle('backends:add', async (name, kind) => {
    const site = siteByName(name)
    if (kind !== 'supabase' && kind !== 'firebase') throw new ValidationError('Choose Supabase or Firebase.')
    const starterId = existsSync(join(site.path, 'next.config.ts')) || existsSync(join(site.path, 'next.config.mjs')) || existsSync(join(site.path, 'next.config.js')) ? 'nextjs' : existsSync(join(site.path, 'nuxt.config.ts')) ? 'nuxt' : existsSync(join(site.path, 'svelte.config.js')) ? 'sveltekit' : existsSync(join(site.path, 'astro.config.mjs')) ? 'astro' : existsSync(join(site.path, 'vite.config.ts')) || existsSync(join(site.path, 'vite.config.js')) ? 'vite' : 'node'
    const backend = await jobs.run(`Adding ${kind === 'supabase' ? 'Supabase' : 'Firebase'} to ${site.name}`, (u) => (kind === 'supabase' ? setupSupabase : setupFirebase)(site.path, site.name, starterId, (l) => u(null, l.slice(0, 80))))
    setSiteConfig(site.name, { backend })
    activity.push('success', `${kind === 'supabase' ? 'Supabase' : 'Firebase'} is ready for ${site.name}`, `Its keys are in the project's .env file. ${backend.studioUrl ? `Open ${backend.studioUrl} to manage it.` : ''}`)
    notifySitesChanged()
    return listSites()
  })
  handle('backends:start', async (name) => {
    const site = siteByName(name)
    const b = getSettings().siteConfig[site.name]?.backend
    if (!b) throw new ValidationError('This site has no Supabase or Firebase.')
    await jobs.run(`Starting ${b.kind === 'supabase' ? 'Supabase' : 'Firebase'} for ${site.name}`, (u) => startBackend(site.name, site.path, b, (l) => u(null, l.slice(0, 80))))
    notifySitesChanged()
    return listSites()
  })
  handle('backends:stop', async (name) => {
    const site = siteByName(name)
    const b = getSettings().siteConfig[site.name]?.backend
    if (b) await stopBackend(site.name, site.path, b)
    notifySitesChanged()
    return listSites()
  })
  handle('dev:start', async (name) => {
    const site = siteByName(name)
    const cfg = getSettings().siteConfig[site.name]?.dev
    if (!cfg) throw new ValidationError('This site has no dev server set up.')
    const backend = getSettings().siteConfig[site.name]?.backend
    if (backend) await startBackend(site.name, site.path, backend).catch((err) => activity.push('error', `${site.name}: ${backend.kind === 'supabase' ? 'Supabase' : 'Firebase'} did not start`, (err as Error).message.slice(0, 300)))
    if (!services.anyRunning()) await prepareWeb().catch((err) => activity.push('error', 'The web server is not running', (err as Error).message.slice(0, 300)))
    await startDev(site, cfg)
    notifySitesChanged()
    return listSites()
  })
  handle('dev:stop', async (name) => {
    await stopDev(siteByName(name).name)
    notifySitesChanged()
    return listSites()
  })
  handle('dev:logs', (name) => devLogs(siteByName(name).name))
  handle('dev:setup', async (name, script) => {
    const site = siteByName(name)
    if (script === null) {
      await stopDev(site.name)
      setSiteConfig(site.name, { dev: undefined })
    } else {
      if (typeof script !== 'string' || !/^[\w:.-]{1,40}$/.test(script)) throw new ValidationError('That script name is not valid.')
      setSiteConfig(site.name, { dev: devFromScript(site.path, script, await pickDevPort()) })
    }
    notifySitesChanged()
    return listSites()
  })
  handle('sites:open-folder', async (path) => {
    await shell.openPath(sitePath(path))
  })
  handle('sites:open-url', async (url) => {
    if (!isWebUrl(url)) throw new ValidationError('Only web addresses can be opened.')
    await shell.openExternal(url)
  })
  handle('sites:open-editor', (path) => openInEditor(getSettings().editor, sitePath(path)))
  handle('sites:open-with', (path, editor) => {
    if (typeof editor !== 'string' || !(isEditorChoice(editor) || editor === 'laramac')) throw new ValidationError('Choose an editor from the list.')
    return openInEditor(editor, sitePath(path))
  })
  // ---- Laramac Code
  handle('ide:status', () => ideStatus())
  handle('ide:install', async () => {
    await jobs.run(ideInstalled() ? 'Updating Laramac Code' : 'Installing Laramac Code', (u) => installIde(u, ideKinds()))
    activity.push('success', 'Laramac Code is ready', 'It has the tools for the kinds of project you have. More are added when a new kind turns up.')
    return ideStatus()
  })
  handle('ide:add-extension', async (id) => {
    if (!ideInstalled()) throw new ValidationError('Install Laramac Code first.')
    const ext = IDE_EXTENSIONS.find((e) => e.id === id)
    if (!ext) throw new ValidationError('That extension is not one Laramac offers.')
    await jobs.run(`Adding ${ext.name} to Laramac Code`, (u) => installExtensions(u, [ext.id]))
    return ideStatus()
  })
  handle('ide:remove-extension', async (id) => {
    const ext = IDE_EXTENSIONS.find((e) => e.id === id)
    if (!ideInstalled() || !ext) throw new ValidationError('That extension is not one Laramac offers.')
    await jobs.run(`Taking ${ext.name} out of Laramac Code`, () => removeExtension(ext.id))
    return ideStatus()
  })
  handle('ide:extensions', async () => {
    if (!ideInstalled()) throw new ValidationError('Install Laramac Code first.')
    // Try again what failed, and add what your projects need. Never everything.
    await jobs.run('Adding extensions to Laramac Code', (u) => installExtensions(u, [...new Set([...failedExtensions(), ...missingFor(ideKinds())])]))
    return ideStatus()
  })
  handle('ide:open', async (path) => {
    if (!ideInstalled()) await jobs.run('Installing Laramac Code', (u) => installIde(u, ideKinds()))
    // A new kind of project gets its tools the first time you open it. The editor does not wait for them.
    if (typeof path === 'string' && path) {
      const need = missingFor(packsOf(sitePath(path)))
      if (need.length) void jobs.run('Adding extensions to Laramac Code', (u) => installExtensions(u, need)).catch(() => undefined)
    }
    if (typeof path === 'string' && path) await openInIde(sitePath(path), undefined, projectRoots(), getSettings().wwwPath)
    else await openIdeApp()
  })
  handle('ide:install-app', async () => {
    if (!ideInstalled()) throw new ValidationError('Install Laramac Code first.')
    await jobs.run('Getting the Laramac Code app', (u) => installApp(u))
    return ideStatus()
  })
  handle('editors:choose-app', async () => {
    if (!mainWindow) return null
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Choose the app to open your code with', buttonLabel: 'Use this app', defaultPath: '/Applications', properties: ['openFile'], filters: [{ name: 'Apps', extensions: ['app'] }] })
    const app = r.canceled ? null : r.filePaths[0]
    if (!app || !isAppBundle(app)) return null
    setSettings({ editor: 'custom', editorApp: app.replace(/\/$/, '') })
    return { app, name: app.split('/').pop()!.replace(/\.app$/, '') }
  })
  handle('sites:open-terminal', async (path) => {
    const dir = sitePath(path)
    const site = listSites().find((x) => x.path === dir)
    const minor = site?.php ?? defaultMinor()
    const label = `${site?.name ?? dir.split('/').pop()}: ${minor ? `PHP ${minor}, ` : ''}Composer and Node ready. Try: composer require phpmailer/phpmailer`
    await openTerminal(dir, undefined, {
      label,
      pathLine: site ? siteCmdEnv(site).PATH : undefined,
      phpDir: minor ? dirname(phpBinary(minor)) : undefined,
      composerPhar: composerPhar()
    })
  })
  handle('site:set-notes', (name, text) => {
    const site = siteByName(name)
    if (typeof text !== 'string') throw new ValidationError('Notes must be text.')
    setSiteConfig(site.name, { notes: text.slice(0, 50_000) || undefined })
  })
  handle('sites:open-claude', (path) => launchAiTool(getSettings().aiTool, sitePath(path)).catch(() => openClaudeCode(sitePath(path))))
  handle('sites:share', async (name) => {
    const site = siteByName(name)
    const url = await shareSite(site)
    activity.push('success', `${site.name} is public`, url)
    notifySitesChanged()
    return url
  })
  handle('sites:unshare', async (name) => {
    await unshareSite(siteByName(name).name)
    notifySitesChanged()
  })
  handle('www:reveal', async () => {
    await shell.openPath(ensureWww())
  })

  handle('php:list', () => listVersions())
  handle('php:install', async (minor) => {
    await installMinor(assertMinor(minor))
    refreshShims()
    notifySitesChanged()
    return listVersions()
  })
  handle('php:remove', async (minor) => {
    const m = assertMinor(minor)
    if (!installedMinors().includes(m)) throw new ValidationError(`PHP ${m} is not installed.`)
    await removeMinor(m)
    refreshShims()
    notifySitesChanged()
    return listVersions()
  })
  handle('php:set-default', async (minor) => {
    const m = assertMinor(minor)
    if (!installedMinors().includes(m)) throw new ValidationError(`PHP ${m} is not installed.`)
    setSettings({ defaultPhp: m })
    refreshShims()
    notifySitesChanged()
    return listVersions()
  })

  handle('tools:status', () => toolsStatus())
  handle('tools:setup-dns', async () => {
    await installResolver(getSettings().tld)
    await startDnsServer(() => getSettings().tld)
    activity.push('success', `.${getSettings().tld} domains are on`)
    return toolsStatus()
  })
  handle('tools:trust-ca', async () => {
    await trustCa()
    activity.push('success', 'Local HTTPS is trusted')
    return toolsStatus()
  })
  handle('tools:install', async (tool) => {
    if (!TOOLS.includes(tool)) throw new ValidationError('Unknown tool.')
    if (tool === 'phpmyadmin') await installPhpMyAdmin()
    else if (tool === 'adminer') await installAdminer()
    else if (tool === 'cloudflared') await installCloudflared()
    else if (tool === 'ngrok') await installNgrok()
    else await installComposer()
    notifySitesChanged()
    return toolsStatus()
  })
  handle('tools:install-claude', () => installClaudeCode())
  handle('tools:open-external', async (url) => {
    if (!isWebUrl(url)) throw new ValidationError('Only web addresses can be opened.')
    await shell.openExternal(url)
  })

  handle('ai:detect', () => detectLlms())
  handle('ai:chat', (messages) => assistantChat(cleanMessages(messages)))
  handle('sites:doctor', (name, history) => explainSite(siteByName(name), cleanMessages(history)))
  handle('sites:open-log', async (name, path) => {
    // Only a log Laramac itself listed for this site may be opened.
    const site = siteByName(name)
    if (!collectSiteLogs(site).some((l) => l.path === path) && !(site.dev && path === devLogFile(site.name))) throw new ValidationError('That log is not one of this site’s.')
    await shell.openPath(path)
  })
  handle('ai:test', (baseUrl, model) => {
    if (typeof baseUrl !== 'string' || !/^https?:\/\/[^\s]+$/.test(baseUrl) || typeof model !== 'string' || !model || model.length > 300) throw new ValidationError('Pick a server and a model first.')
    return testLlm(baseUrl, model)
  })

  // The file picker runs in the main process, so the page can never hand us an arbitrary path.
  handle('import:choose', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import a project or database',
      buttonLabel: 'Import',
      properties: ['openFile', 'openDirectory'],
      filters: [{ name: 'Projects and database dumps', extensions: ['zip', 'gz', 'tgz', 'tar', 'sql'] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    const engines = services
      .list()
      .filter((s) => (s.id === 'mysql' || s.id === 'mariadb') && s.status !== 'not-installed')
      .map((s) => s.id as 'mysql' | 'mariadb')
    return inspect(res.filePaths[0], engines)
  })
  handle('import:git', async (url, token) => {
    const engines = services
      .list()
      .filter((s) => (s.id === 'mysql' || s.id === 'mariadb') && s.status !== 'not-installed')
      .map((s) => s.id as 'mysql' | 'mariadb')
    try {
      return await inspectGit(String(url ?? ''), String(token ?? ''), engines)
    } catch (err) {
      throw new ValidationError((err as Error).message)
    }
  })

  handle('import:run', async (id, answers) => {
    const a = cleanAnswers(answers)
    const result = await jobs.run(`Importing ${a.name}`, (update) =>
      runImport(String(id), a, {
        update,
        ensureRunning: async (engine) => {
          await services.start(engine)
          const s = services.list().find((x) => x.id === engine)
          if (s?.status !== 'running') throw new Error(s?.error ?? `${engine} did not start.`)
        },
        clientFor: (engine) => {
          if (engine === 'mariadb') return mariadbClient()
          const v = activeMysql()
          return v ? mysqlClientPath(v) : null
        },
        dbPassword: (engine) => dbPassword(engine),
        createDb: async (name) => {
          if (!services.list().some((x) => x.id === 'mysql' && x.status !== 'not-installed')) return false
          await services.start('mysql')
          return createMysqlDb(name)
        },
        runStep: async (argv, dir, onLine) => {
          // Runtimes the command needs (Node.js, Python, Go...) are installed first, like Starters does.
          const needs = runtimesFor([{ id: 'node', label: '', detail: '', command: argv, runsCode: true }], null).filter((r) => r !== 'php')
          if (needs.length) await ensureRuntimes(needs)
          let php: { bin: string; ini: string; composer: string } | null = null
          if (argv[0] === 'php' || argv[0] === 'composer') {
            const minor = defaultMinor()
            if (!minor) throw new Error('Install PHP on the PHP page first.')
            if (!existsSync(composerPhar())) await installComposer()
            php = { bin: phpBinary(minor), ini: phpIniPath(minor), composer: composerPhar() }
          }
          await runQuiet(expandCommand(argv, php), dir, { ...nodes.siteRuntimeEnv(dir), COMPOSER_HOME: join(app.getPath('home'), '.laramac', 'composer') }, onLine)
        }
      })
    )
    const parts = [result.site ? `Site ${result.site}` : null, result.database ? `database ${result.database}` : null].filter(Boolean)
    activity.push('success', `Imported ${a.name}`, `${parts.join(' and ')} ready.${result.skipped ? ` ${result.skipped} lines that change databases or users were skipped.` : ''}`)
    for (const f of result.failed) activity.push('error', `${a.name}: ${f.label} did not finish`, f.error)
    let url: string | null = result.site ? siteByName(result.site).url : null
    if (result.site && result.dev) {
      const port = await pickDevPort()
      setSiteConfig(result.site, { dev: { ...result.dev, port } })
      const site = siteByName(result.site)
      await startDev(site, { ...result.dev, port }).catch((err) => activity.push('error', `${a.name} dev server did not start`, (err as Error).message.slice(0, 300)))
      url = site.url
    }
    notifySitesChanged()
    const { dev: _dev, ...rest } = result
    return { ...rest, url, sites: listSites() }
  })

  handle('import:cancel', (id) => cancelImport(String(id)))

  // ---- Updates, reset, setup
  handle('app:check-update', async () => {
    // You asked, so ask GitHub now instead of repeating an answer from a few minutes ago.
    resetGitHubCache()
    const info = await checkForUpdate()
    ideNoteUpdate(info)
    if (info) send('update:available', info)
    return info
  })
  handle('app:changelog', () => releaseNotes())
  handle('app:install-update', () => {
    // A review survives a restart. A server scan, a web scan or an install does not.
    const busy = jobs.list().find((j) => j.status === 'running' && !/^(Omega|Checking for updates|Looking)/.test(j.label))
    if (busy) throw new ValidationError(`Laramac is still busy: ${busy.label}. Update when it is done.`)
    return jobs.run('Updating Laramac', async (update) => {
      rememberRunning()
      const reviewing = omega.omegaState()
      if (reviewing?.status === 'running') noteForRestart(reviewing.id)
      try {
        await installUpdate(update)
      } catch (e) {
        dropNote()
        throw e
      }
    })
  })
  handle('app:reset', async (opts) => {
    const o = (opts ?? {}) as ResetOptions
    const clean: ResetOptions = { settings: o.settings === true, software: o.software === true, data: o.data === true, system: o.system === true }
    if (!Object.values(clean).some(Boolean)) throw new ValidationError('Choose at least one thing to clear.')
    quitting = true
    ssh.disconnectAll()
    await Promise.allSettled([stopAllTunnels(), services.stopAll(), stopAllFpm()])
    stopDnsServer()
    await resetLaramac(clean)
    app.relaunch()
    app.exit(0)
  })
  handle('settings:choose-www', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose your projects folder',
      buttonLabel: 'Use this folder',
      defaultPath: getSettings().wwwPath,
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || !res.filePaths[0]) return null
    const next = setSettings(sanitizeSettingsPatch({ wwwPath: res.filePaths[0] }))
    watchWww()
    notifySitesChanged()
    return next
  })
  handle('php:edit-ini', async (minor) => {
    const m = assertMinor(minor)
    const file = ensureCustomIni(m)
    await openInEditor(getSettings().editor, file).catch(() => shell.openPath(customIniPath(m)))
  })
  handle('setup:recommended', async () => {
    const report = await setupRecommended()
    activity.push(
      report.failed.length ? 'error' : 'success',
      report.failed.length ? 'Setup finished with problems' : 'Your stack is ready',
      report.failed.length ? report.failed.map((f) => `${f.step}: ${f.error}`).join('\n') : report.done.join(', ')
    )
    notifySitesChanged()
    return report
  })

  // ---- AI tools
  const toolKind = (k: unknown): 'cli' | 'app' => {
    if (k === 'app' || k === 'cli') return k
    throw new Error('Unknown kind.')
  }
  handle('ai:tools', async () => {
    await refreshLoginShellPaths()
    return listAiTools()
  })
  handle('ai:install-tool', (id, kind) => installAiTool(String(id), toolKind(kind)))
  handle('ai:launch-tool', (id, path, kind) => launchAiTool(String(id), path === null ? null : sitePath(path), kind === null ? undefined : toolKind(kind)))

  // ---- SSH and SFTP. Secrets are encrypted with the macOS Keychain and never sent to the page.
  const keychain: ssh.Crypto = {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: (s) => safeStorage.encryptString(s).toString('base64'),
    decrypt: (s) => safeStorage.decryptString(Buffer.from(s, 'base64'))
  }
  models.setModelCrypto(keychain)
  mailrelay.setMailCrypto(keychain)
  setSecretsCrypto(keychain)
  handle('cli:status', () => ({ installed: existsSync(cli.cliBin()), inPath: cli.cliInPath(), path: cli.cliBin() }))
  handle('cli:install', () => {
    cli.installCli(process.execPath)
    cli.addToPath()
    return { installed: true, inPath: cli.cliInPath(), path: cli.cliBin() }
  })
  // Previews for the gallery: each site rendered in a hidden, sandboxed window, cached for a while.
  const thumbQueue: (() => Promise<void>)[] = []
  let thumbBusy = false
  const runThumbs = async (): Promise<void> => {
    if (thumbBusy) return
    thumbBusy = true
    while (thumbQueue.length) await thumbQueue.shift()!().catch(() => undefined)
    thumbBusy = false
  }
  handle('sites:thumbnail', (name, refresh) => {
    const site = siteByName(name)
    const dir = join(dirs.root(), 'thumbs')
    const file = join(dir, `${site.name.replace(/[^\w.-]/g, '_')}.jpg`)
    if (!refresh && existsSync(file) && Date.now() - statSync(file).mtimeMs < 30 * 60 * 1000) return `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`
    return new Promise<string | null>((resolve) => {
      thumbQueue.push(async () => {
        const win = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { offscreen: true, sandbox: true, partition: 'laramac-thumbs', nodeIntegration: false, contextIsolation: true } })
        win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
        win.webContents.setAudioMuted(true)
        try {
          await Promise.race([win.loadURL(site.secure ? site.httpsUrl : site.url), new Promise((r) => setTimeout(r, 12000))]).catch(() => undefined)
          await new Promise((r) => setTimeout(r, 1200))
          const img = (await win.webContents.capturePage()).resize({ width: 640 })
          const jpg = img.toJPEG(72)
          mkdirSync(dir, { recursive: true })
          writeFileSync(file, jpg)
          resolve(`data:image/jpeg;base64,${jpg.toString('base64')}`)
        } catch {
          resolve(null)
        } finally {
          win.destroy()
        }
      })
      void runThumbs()
    })
  })
  // Local certificates are trusted for previews, as they are in your browser once trusted.
  session.fromPartition('laramac-thumbs').setCertificateVerifyProc((req, cb) => cb(req.hostname.endsWith(`.${getSettings().tld}`) ? 0 : -3))
  handle('sites:logs', (name) => collectSiteLogs(siteByName(name), { lines: 400, redact: false }))
  handle('db:root-password', (engine) => ({ set: !!dbPassword(engine === 'mariadb' ? 'mariadb' : 'mysql') }))
  handle('db:set-root-password', async (engine, password) => {
    const e = engine === 'mariadb' ? 'mariadb' : 'mysql'
    if (typeof password !== 'string' || password.length > 128 || /[\0\n\r]/.test(password)) throw new ValidationError('Use a password up to 128 characters on one line.')
    await dbadmin.setRootPassword(dbTarget(e), password)
    setSecret(`${e}-root`, password)
    writePmaConfig()
    activity.push('success', `${e === 'mysql' ? 'MySQL' : 'MariaDB'} root password ${password ? 'changed' : 'removed'}`, 'phpMyAdmin, Laramac and new projects use it. Update DB_PASSWORD in projects you already made.')
    return { set: !!password }
  })
  handle('mail:relay', () => mailrelay.getRelay())
  handle('mail:save-relay', async (input) => {
    let r
    try {
      r = mailrelay.saveRelay(input)
    } catch (err) {
      throw new ValidationError((err as Error).message)
    }
    // Mailpit reads its relay settings when it starts.
    if (services.list().find((x) => x.id === 'mailpit')?.status === 'running') {
      await services.stop('mailpit')
      await services.start('mailpit')
    }
    return r
  })
  handle('mail:test', (to) => mailrelay.sendTestMail(String(to)))

  // ---- Code review and web scans. Everything stays read-only on your code.
  const pickedZips = new Map<string, { name: string; files: { path: string; name: string }[] }>()
  handle('review:pick-zip', async (dropped) => {
    let list = Array.isArray(dropped) ? dropped.filter((x): x is string => typeof x === 'string') : []
    if (!list.length) {
      const res = await dialog.showOpenDialog(mainWindow!, { title: 'Choose the code to review', message: 'One zip, or several that belong together (an API and its front end, for example).', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Zip', extensions: ['zip'] }] })
      if (res.canceled) return null
      list = res.filePaths
    }
    if (!list.length || list.length > 8) throw new ValidationError('Choose one to eight zip files.')
    const files = list.map((path) => {
      if (!isAbsolute(path) || !/\.zip$/i.test(path) || !existsSync(path) || !statSync(path).isFile()) throw new ValidationError('That is not a zip file. In Finder, right-click the folder and choose Compress to make one.')
      return { path, name: basename(path), bytes: statSync(path).size }
    })
    const id = randomUUID()
    const name = basename(files[0].name).replace(/\.zip$/i, '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().slice(0, 60) || 'project'
    pickedZips.set(id, { name: files.length > 1 ? `${name} and ${files.length - 1} more` : name, files })
    for (const k of [...pickedZips.keys()].slice(0, -20)) pickedZips.delete(k)
    return { id, name: pickedZips.get(id)!.name, files: files.map((f) => f.name), bytes: files.reduce((n, f) => n + f.bytes, 0) }
  })
  const omegaServer = async (c: { baseUrl: string; model: string }): Promise<ReturnType<typeof models.serverFor>> => {
    const t = (await thinkers()).find((x) => x.choice.kind === 'model' && x.choice.baseUrl === c.baseUrl)
    if (!t?.agent) throw new ValidationError('That AI cannot run Omega: its server does not speak the format Claude Code uses. It still works for scans and questions.')
    return models.serverFor(t.agent, c.model)
  }
  handle('review:run', async (req) => {
    if (!req || typeof req !== 'object' || !req.source) throw new ValidationError('That review request is not valid.')
    const om = req.omega
    if (om) {
      if (om.consent !== true) throw new ValidationError('Omega runs a copy of the project’s own code. Tick the box to agree first.')
      if (req.reviewer !== 'claude' && req.reviewer !== 'claude-local') throw new ValidationError('Omega runs on Claude, or on Claude Code with DeepSeek.')
      if (om.retest !== undefined && !(typeof om.retest === 'string' && review.listReviews().some((x) => x.id === om.retest && x.omega))) throw new ValidationError('That earlier Omega review is gone.')
    }
    const reviewer = (['claude', 'claude-local', 'codex', 'gemini', 'coderabbit', 'model'] as const).includes(req.reviewer) ? req.reviewer : 'claude'
    const focus = (['security', 'bugs', 'all'] as const).includes(req.focus) ? req.focus : 'security'
    const st = getSettings()
    // Omega names its AI itself. Its address is worked out again here, never taken from the window.
    const pick = om?.ai && reviewer === 'claude-local' ? checkChoice(om.ai) : null
    const picked = pick?.kind === 'model' ? await omegaServer(pick) : null
    if (!picked && (reviewer === 'model' || reviewer === 'claude-local') && !st.llm.model) throw new ValidationError('Pick a model (LM Studio) in the Assistant first.')
    const server = picked ?? models.chosenLocal()
    const src = req.source
    const zips = src.kind === 'zip' ? pickedZips.get(String(src.id)) : undefined
    if (src.kind === 'zip' && !zips) throw new ValidationError('Choose the zip again.')
    const label = src.kind === 'site' ? src.site : src.kind === 'github' ? src.repo : src.kind === 'zip' ? zips!.name : src.url.replace(/^https:\/\//, '').replace(/\.git$/, '')
    const result = await jobs.run(`${om ? 'Omega review of' : 'Reviewing'} ${label}`, async (update) => {
      let root: string
      let name: string
      if (src.kind === 'site') {
        const site = siteByName(src.site)
        root = site.path
        name = site.name
      } else if (src.kind === 'github') {
        if (typeof src.repo !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(src.repo)) throw new ValidationError('Pick a repository.')
        update(null, `Downloading ${src.repo}`)
        let tok: string | null = null
        try {
          tok = github.account() ? ghTok() : null
        } catch {
          tok = null
        }
        root = await review.cloneForReview(`https://github.com/${src.repo}.git`, tok)
        name = src.repo
      } else if (src.kind === 'zip') {
        update(null, `Unpacking ${zips!.name}`)
        root = await review.unzipForReview(zips!.files)
        name = zips!.name
      } else {
        if (typeof src.url !== 'string') throw new ValidationError('Enter the repository address.')
        update(null, 'Downloading the repository')
        const nameFromUrl = src.url.replace(/\.git$/, '').split('/').filter(Boolean).pop() ?? 'repo'
        const typed = typeof src.token === 'string' && src.token.trim() ? src.token.trim() : null
        const az = azure.account()
        const saved = !typed && az && azure.isOwnRepo(src.url.trim(), az.org) ? azure.token(keychain) : null
        root = await review.cloneForReview(src.url.trim(), typed ?? saved)
        name = nameFromUrl
      }
      const remote = src.kind !== 'site'
      try {
        const skills = Array.isArray(req.skills) ? req.skills.filter((x): x is string => typeof x === 'string' && /^(own|mine|pack):[\w:.-]{1,120}$/.test(x)).slice(0, 200) : undefined
        if (om) return await omega.runOmega({ root, name, reviewer: reviewer as 'claude' | 'claude-local', modelName: picked?.model ?? st.llm.model, models: cleanModelChoice(st.claudeModels), local: reviewer === 'claude' ? undefined : server, remote, scanners: req.scanners !== false, downloads: om.downloads === true, retest: om.retest, decided: om.retest ? review.listReviews().find((x) => x.id === om.retest)?.triage : undefined, deeper: om.deeper !== false, fixes: om.fixes !== false, claudeRechecks: om.claudeRechecks === true && reviewer === 'claude-local' }, update)
        return await review.runReview({ root, name, reviewer, focus, modelName: st.llm.model, local: server, remote, scanners: req.scanners !== false, second: req.second !== false, skills, models: cleanModelChoice(st.claudeModels) }, update)
      } finally {
        // The downloaded code exists only for this review: it vanishes as soon as the review ends.
        if (remote) review.endReviewSession(root)
      }
    })
    activity.push('success', `${om ? 'Omega finished' : 'Reviewed'} ${label}`, result.omega ? `${result.omega.proven} proven, ${result.omega.read} clear in the code, ${result.omega.possible} possible, ${result.omega.ruledOut} ruled out. Open Code review, Past reviews to read it.` : `${Object.values(result.counts).reduce((a, b) => a + b, 0)} findings, ${result.secrets.length} keys in files. Open Code review, Past reviews to read it.`)
    return result
  })
  // ---- Omega: its progress, stopping it, and the reports it leaves
  omega.onOmega((p) => send('omega:changed', p))
  handle('omega:state', () => omega.omegaState())
  handle('omega:paused', () => omega.pausedOmegas())
  handle('omega:drop', (id) => {
    omega.dropOmega(String(id))
    return omega.pausedOmegas()
  })
  const carryOn = async (id: string, how: 'go' | 'report'): Promise<ReviewResult> => {
    const p = omega.pausedOmegas().find((x) => x.id === id)
    if (!p) throw new ValidationError('That review can no longer go on. Start a new one.')
    const m = omega.pausedModel(p.id)
    const result = await jobs.run(`Omega review of ${p.name}`, (update) => omega.continueOmega(p.id, how, m && models.serverFor(m.baseUrl, m.model), update))
    activity.push('success', `Omega finished ${p.name}`, `${result.omega?.proven ?? 0} proven, ${result.omega?.possible ?? 0} possible. Open Code review, Past reviews to read it.`)
    return result
  }
  handle('omega:continue', (id, how) => carryOn(String(id), how === 'report' ? 'report' : 'go'))
  // After an update, the review that was running goes on by itself. Any other paused one only says it waits.
  setTimeout(() => {
    const id = takeNote()
    const waiting = omega.pausedOmegas()
    const mine = waiting.find((x) => x.id === id)
    if (mine) {
      activity.push('info', `Carrying on the review of ${mine.name}`, 'It was running when Laramac updated.')
      void carryOn(mine.id, 'go').catch((e) => activity.push('info', `The review of ${mine.name} is paused`, (e as Error).message))
    } else if (waiting.length) activity.push('info', `A review of ${waiting[0].name} is waiting to go on`, 'Open Code review, Omega, and press Carry on.')
  }, 8000)
  handle('omega:cancel', () => omega.cancelOmega())
  handle('omega:ready', () => {
    const bin = findCli(['claude'])
    if (!bin) return { ok: false, note: 'Omega runs on Claude Code. Install it on the AI tools page first.' }
    const v = omega.claudeVersion(bin)
    if (v && compareVersions(v, omega.OMEGA_MIN_CLAUDE) < 0) return { ok: false, note: `Omega needs Claude Code ${omega.OMEGA_MIN_CLAUDE} or newer. You have ${v}: update it on the Updates page.` }
    return { ok: true, note: v ? `Claude Code ${v}` : '' }
  })
  /** A hidden window with no scripts, only to turn a report page into a PDF. */
  const htmlToPdf = async (html: string, to: string): Promise<void> => {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } })
    try {
      await w.loadFile(html)
      writeFileSync(to, await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.8, bottom: 0.8, left: 0.8, right: 0.8 } }))
    } finally {
      w.destroy()
    }
  }
  handle('omega:export', async (id, what) => {
    const info = review.listReviews().find((r) => r.id === id && r.omega)
    if (!info || !['pdf', 'docx', 'fix-pdf', 'fix-docx', 'pack', 'patch'].includes(String(what))) throw new ValidationError('That Omega review is gone.')
    const fix = what.startsWith('fix')
    const ext = what === 'pack' ? 'zip' : what === 'patch' ? 'patch' : what.endsWith('pdf') ? 'pdf' : 'docx'
    const base = info.title.split(', Omega')[0].replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'project'
    const res = await dialog.showSaveDialog(mainWindow!, { title: 'Save', defaultPath: join(app.getPath('downloads'), `${base} ${what === 'pack' ? 'test pack' : what === 'patch' ? 'fixes' : fix ? 'fix guide' : 'security review'}.${ext}`) })
    if (res.canceled || !res.filePath) return null
    if (what === 'pack') await omega.omegaPack(info.id, res.filePath)
    else if (what === 'patch') omega.omegaPatch(info.id, res.filePath)
    else {
      const html = omega.omegaFile(info.id, fix ? 'fix-guide' : 'report')
      if (ext === 'docx') await omega.htmlToDocx(html, res.filePath)
      else await htmlToPdf(html, res.filePath)
    }
    shell.showItemInFolder(res.filePath)
    return res.filePath
  })
  const skillsStatus = (): { names: string[]; installed: boolean; desktop: boolean } => ({ names: review.skillList(), installed: installedForClaude('laramac'), desktop: desktopAppInstalled() })
  const desktopStatus = (): { app: boolean; connected: boolean; path: string } => ({ app: desktopAppInstalled(), connected: desktopConnected(), path: desktopConfigPath() })
  review.ensurePlugins()
  handle('review:skill-plan', (site) => {
    const root = typeof site === 'string' && site ? siteByName(site).path : null
    const p = review.skillPlan(root)
    return { stack: p.stack, recommended: p.recommended, files: p.files, items: p.items.map(({ id, name, source, about, guides }) => ({ id, name, source, about, guides })) }
  })
  handle('review:reviewers', () => review.reviewerOptions(getSettings().llm.model, models.listServers(), getSettings().llm.baseUrl))
  handle('review:continue', async (id, where) => {
    const info = review.listReviews().find((r) => r.id === id)
    if (!info) throw new ValidationError('That review is gone.')
    if (where === 'desktop') {
      if (!existsSync('/Applications/Claude.app')) throw new ValidationError('The Claude desktop app is not installed. Get it at claude.ai/download.')
      await shell.openPath('/Applications/Claude.app')
      return
    }
    if (!info.folder || !existsSync(info.folder)) throw new ValidationError('The code for this review is no longer on this Mac.')
    const report = join(review.reviewsDir(), `${info.id}.md`)
    const ask = `Read the code review in ${report}. Go through the findings, most severe first, and help me fix them one by one.`
    const line = info.session && /^[0-9a-f-]{36}$/.test(info.session) ? `claude --resume ${info.session} || claude ${shellQuote(ask)}` : `claude ${shellQuote(ask)}`
    await openTerminal(info.folder, line)
  })
  handle('recon:start', (req) => {
    const r = (req ?? {}) as Partial<ReconRequest>
    if (typeof r.target !== 'string') throw new ValidationError('Enter a domain, such as example.com.')
    const depth = (['passive', 'standard', 'deep'] as const).includes(r.depth as never) ? (r.depth as ReconRequest['depth']) : 'standard'
    const reviewer = (['none', 'claude', 'claude-local', 'codex', 'gemini', 'model'] as const).includes(r.reviewer as never) ? (r.reviewer as ReconRequest['reviewer']) : 'none'
    try {
      const info = recon.startRecon({ target: r.target, depth, reviewer, ai: r.ai ? pickThinker(r.ai) : undefined, sites: r.sites !== false, authorized: r.authorized === true }, (i) => send('recon:changed', i), (id, text) => send('recon:line', { id, text: text.slice(0, 300) }))
      activity.push('info', `Recon of ${info.domain} started`, depth === 'passive' ? 'Passive: nothing is sent to the site itself.' : 'Ordinary requests at a gentle rate, nothing is sent or changed.')
      return info
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
  })
  handle('recon:list', () => recon.listRecon())
  handle('recon:get', (id) => {
    try {
      return recon.reconDetail(String(id))
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
  })
  handle('recon:cancel', (id) => recon.cancelRecon(String(id)))
  handle('recon:delete', (id) => {
    recon.deleteRecon(String(id))
    return recon.listRecon()
  })
  handle('recon:tools', () => ({ subfinder: recon.hasSubfinder() }))
  handle('recon:install-subfinder', async () => {
    await jobs.run('Installing subfinder', (u) => recon.installSubfinder(u))
    return { subfinder: recon.hasSubfinder() }
  })
  // ---- Doctor: what is wrong right now, and fixing it
  let nodeMajor: string | null | undefined
  const health = async (): Promise<HealthIssue[]> => {
    const st = getSettings()
    const sites = listSites()
    const svcs = services.list()
    const webUp = svcs.some((s) => (s.id === 'apache' || s.id === 'nginx') && s.status === 'running')
    const probes: Record<string, number | null> = {}
    if (webUp) await Promise.all(sites.slice(0, 40).map(async (s) => (probes[s.name] = await hub.probeSite(st.httpPort, s.domain))))
    if (nodeMajor === undefined) {
      const n = locate('node')
      nodeMajor = n ? await new Promise<string | null>((r) => execFile(n.path, ['--version'], { timeout: 5000 }, (_e, out) => r(/v(\d+)/.exec(String(out))?.[1] ?? null))) : null
    }
    const nodeFor: Record<string, { want: string | null; source: string; installed: boolean }> = {}
    for (const s of sites) if (['node'].includes(s.kind) || existsSync(join(s.path, 'package.json'))) nodeFor[s.name] = nodes.siteNodeChoice(s.path, st.siteConfig[s.name]?.node)
    return hub.healthIssues({ services: svcs, sites, dnsReady: (await toolsStatus()).dnsReady, httpPort: st.httpPort, nodeMajor, probes, nodeFor })
  }
  handle('health:check', () => health())
  handle('health:fix', async (id) => {
    const fix = String(id)
    if (fix === 'start-web') await prepareWeb()
    else if (fix === 'setup-dns') await jobs.run(`Setting up .${getSettings().tld} addresses`, async () => {
      await installResolver(getSettings().tld)
      await startDnsServer(() => getSettings().tld)
    })
    else if (fix.startsWith('restart:')) {
      const svc = fix.slice(8) as ServiceId
      if (!services.list().some((s) => s.id === svc)) throw new ValidationError('Unknown service.')
      await services.start(svc)
    } else if (fix.startsWith('start-dev:')) {
      const site = siteByName(fix.slice(10))
      const cfg = getSettings().siteConfig[site.name]?.dev
      if (cfg) await startDev(site, cfg)
    } else if (fix.startsWith('node-install:')) {
      const major = fix.slice(13)
      if (!/^\d{1,3}$/.test(major)) throw new ValidationError('That is not a Node.js version.')
      await jobs.run(`Installing Node.js ${major}`, (u) => nodes.installNodeMajor(major, u))
      refreshRuntimeShims()
      activity.push('success', `Node.js ${major} is installed`, 'Projects that ask for it use it on their own.')
    } else throw new ValidationError('Laramac cannot fix that by itself.')
    notifySitesChanged()
    return health()
  })

  // ---- The site page
  const siteNodeInfo = (site: SiteInfo): SiteNodeInfo => {
    const chosen = getSettings().siteConfig[site.name]?.node ?? null
    const c = nodes.siteNodeChoice(site.path, chosen ?? undefined)
    return { want: c.want, source: c.source, installed: c.installed, chosen, main: nodes.mainNodeVersion()?.split('.')[0] ?? null }
  }
  const nodeVersions = async (): Promise<NodeVersionsInfo> => ({
    installed: nodes.installedNodes().map(({ major, version, main }) => ({ major, version, main })),
    available: await nodes.availableNodes().catch(() => [])
  })
  handle('node:versions', () => nodeVersions())
  handle('node:install', async (major) => {
    if (typeof major !== 'string' || !/^\d{1,3}$/.test(major)) throw new ValidationError('That is not a Node.js version.')
    await jobs.run(`Installing Node.js ${major}`, (u) => nodes.installNodeMajor(major, u))
    refreshRuntimeShims()
    syncNodeMap()
    activity.push('success', `Node.js ${major} is installed`, 'Choose it on a site\'s page, or projects that ask for it use it on their own.')
    return nodeVersions()
  })
  handle('node:remove', async (major) => {
    if (typeof major !== 'string' || !/^\d{1,3}$/.test(major)) throw new ValidationError('That is not a Node.js version.')
    const using = Object.entries(getSettings().siteConfig).filter(([, c]) => c.node === major).map(([n]) => n)
    if (using.length) throw new ValidationError(`${using.join(', ')} ${using.length === 1 ? 'uses' : 'use'} Node ${major}. Choose another version for ${using.length === 1 ? 'it' : 'them'} first.`)
    nodes.removeNodeMajor(major)
    return nodeVersions()
  })
  handle('site:node', async (name, major) => {
    const site = siteByName(name)
    if (major !== null && (typeof major !== 'string' || !/^\d{1,3}$/.test(major))) throw new ValidationError('That is not a Node.js version.')
    const main = nodes.mainNodeVersion()?.split('.')[0]
    if (major && major !== main && !nodes.nodeBinFor(major)) {
      await jobs.run(`Installing Node.js ${major}`, (u) => nodes.installNodeMajor(major, u))
      refreshRuntimeShims()
    }
    setSiteConfig(site.name, { node: major ?? undefined })
    syncNodeMap()
    const running = isDevRunning(site.name)
    const cfg = getSettings().siteConfig[site.name]?.dev
    if (running && cfg) {
      await stopDev(site.name)
      await startDev(site, cfg)
    }
    activity.push('info', `${site.name} uses Node ${major ?? 'as the project asks'}`, running ? 'Its dev server restarted with it.' : 'Its dev server and Terminal use it from now on.')
    notifySitesChanged()
    return siteNodeInfo(site)
  })
  handle('site:facts', async (name) => {
    const site = siteByName(name)
    const db = snapshots.detectSiteDatabase(site.path)
    const webUp = services.list().some((s) => (s.id === 'apache' || s.id === 'nginx') && s.status === 'running')
    return {
      database: db ? { engine: db.engine, name: db.name } : null,
      node: hub.wantedNode(site.path),
      nodeInfo: siteNodeInfo(site),
      git: existsSync(join(site.path, '.git')),
      envFiles: hub.envFiles(site),
      reviews: review.listReviews().filter((r) => r.folder === site.path),
      answers: webUp ? await hub.probeSite(getSettings().httpPort, site.domain) : null
    }
  })
  handle('site:env-read', (name, file) => hub.readEnv(siteByName(name), String(file)))
  handle('site:env-write', (name, file, text) => {
    if (typeof text !== 'string') throw new ValidationError('Nothing to save.')
    hub.writeEnvFile(siteByName(name), String(file), text)
    activity.push('info', `Saved ${file} for ${name}`)
  })
  handle('site:outdated', async (name) => {
    const site = siteByName(name)
    const minor = defaultMinor()
    const composer = minor && existsSync(composerPhar()) ? [phpBinary(minor), composerPhar()] : findOnPath('composer') ? [findOnPath('composer')!] : null
    return jobs.run(`Checking ${site.name}'s packages`, () => hub.outdated(site, composer))
  })
  // ---- Every project's packages in one place
  handle('projects:packages', () =>
    listSites()
      .map((s) => ({ site: s.name, packages: declaredPackages(s.path), notes: [], checkedAt: null }))
      .filter((p) => p.packages.length)
  )
  handle('projects:check', async (name) => {
    const site = siteByName(name)
    return jobs.run(`Checking ${site.name}'s packages`, () => checkedPackages(site))
  })
  /** The packages of a site, each newer one with what it would mean for this project. */
  const checkedPackages = async (site: SiteInfo): Promise<ProjectPackages> => {
    const r = await hub.checkPackages(site, composerCmd())
    return { ...r, packages: r.packages.map((p) => (p.status === 'update' || p.status === 'major' ? { ...p, risk: packageRisk(site.path, { name: p.name, manager: p.manager, jump: p.status === 'major' ? 'major' : 'minor', dev: p.dev, warned: p.advisories.length > 0 }) } : p)) }
  }
  const sitePhp = (site: SiteInfo): string | null => {
    const minor = getSettings().siteConfig[site.name]?.php ?? defaultMinor()
    return minor && existsSync(phpBinary(minor)) ? phpBinary(minor) : null
  }
  handle('projects:try', async (name, names) => {
    const site = siteByName(name)
    if (!Array.isArray(names) || !names.length || names.length > 50 || names.some((n) => typeof n !== 'string')) throw new ValidationError('Choose packages by name.')
    return jobs.run(`Trying an update on a copy of ${site.name}`, (update) =>
      trial.startTrial(
        site.path,
        names,
        {
          php: sitePhp(site),
          install: (path, line) => installSitePackages({ ...site, path }, { names, latest: true }, (_p, l) => l && line(l)),
          build: (path, line) => runQuiet(['npm', 'run', 'build'], path, nodes.siteRuntimeEnv(path, getSettings().siteConfig[site.name]?.node), (l) => line(l.slice(0, 80)), 15 * 60_000).then(() => undefined)
        },
        (l) => update(null, l)
      )
    )
  })
  handle('projects:try-keep', async (id) => {
    const t = trial.trialFor(String(id))
    const site = siteByName(t.site)
    await jobs.run(`Keeping the update of ${site.name}`, async (u) => {
      u(null, 'Saving a snapshot first')
      await snapshots.createSnapshot(site.path, 'Before keeping a tried update', snapDeps)
      trial.keepTrial(String(id))
    })
    activity.push('success', `${site.name} is updated`, 'These are the exact packages you tried on the copy. A snapshot from before is on its page.')
    return checkedPackages(site)
  })
  handle('projects:try-drop', (id) => trial.dropTrial(String(id)))
  trial.clearTrials()
  // ---- Safe patch drop
  handle('patch:look', async (name, file) => {
    const site = siteByName(name)
    let zip = typeof file === 'string' && file ? file : null
    if (!zip) {
      const res = await dialog.showOpenDialog(mainWindow!, { title: `Choose a patch for ${site.name}`, properties: ['openFile'], filters: [{ name: 'Patch', extensions: ['zip'] }] })
      if (res.canceled || !res.filePaths[0]) return null
      zip = res.filePaths[0]
    }
    if (!isAbsolute(zip)) throw new ValidationError('Drop a .zip file.')
    return jobs.run(`Looking inside ${basename(zip)}`, () => patchdrop.inspectPatch(zip!, site.path, sitePhp(site)))
  })
  handle('patch:diff', (id, file) => patchdrop.patchDiff(String(id), String(file)))
  handle('patch:discard', (id) => patchdrop.discardPatch(String(id)))
  handle('patch:apply', async (id, o) => {
    const plan = patchdrop.planOf(String(id))
    const site = siteByName(plan.site)
    const c = { keepPackages: o?.keepPackages !== false, replaceSettings: o?.replaceSettings === true, skip: Array.isArray(o?.skip) ? o.skip.filter((x): x is string => typeof x === 'string').slice(0, 5000) : [] }
    const webUp = services.list().some((s) => (s.id === 'apache' || s.id === 'nginx') && s.status === 'running')
    const answer = async (): Promise<number | null> => (webUp ? hub.probeSite(getSettings().httpPort, site.domain) : null)
    return jobs.run(`Applying ${plan.name} to ${site.name}`, async (u) => {
      const before = await answer()
      u(null, 'Saving a snapshot first')
      const snap = await snapshots.createSnapshot(site.path, `Before the patch ${plan.name}`, snapDeps)
      u(null, 'Copying the files')
      const r = patchdrop.applyPatch(String(id), site.path, c)
      u(null, 'Checking that the site still answers')
      const after = await answer()
      const broke = after !== null && after >= 500 && (before === null || before < 500)
      activity.push(broke ? 'error' : 'success', broke ? `${site.name} stopped answering after ${plan.name}` : `${plan.name} is applied to ${site.name}`, broke ? 'Press Put it back, or go back under Snapshots on its page.' : `${r.written} files. A snapshot from before is on its page.`)
      notifySitesChanged()
      return { ...r, snapshot: snap.id, before, after, broke }
    })
  })
  // ---- Updates for everything
  const composerCmd = (): string[] | null => {
    const minor = defaultMinor()
    return minor && existsSync(composerPhar()) ? [phpBinary(minor), composerPhar()] : findOnPath('composer') ? [findOnPath('composer')!] : null
  }
  let lastReport: UpdatesReport | null = null
  let lastBrewUpdate = 0
  const collectUpdates = async (deep: boolean): Promise<UpdatesReport> => {
    const items: UpdateItem[] = []
    const notes: string[] = []
    const env = runtimeEnv()
    const tasks: Promise<void>[] = []
    // Laramac itself
    tasks.push(
      checkForUpdate()
        .then((u) => {
          if (u) items.push({ id: 'laramac', group: 'laramac', name: 'Laramac', current: app.getVersion(), latest: u.version, detail: updateReady() === u.version ? 'Already downloaded and checked: it only has to restart.' : 'The app itself. It restarts to finish.', jump: upd.jumpOf(app.getVersion(), u.version) })
        })
        .catch(() => void notes.push('Laramac could not check for its own update.'))
    )
    // PHP
    tasks.push(
      listVersions()
        .then((list) => {
          for (const v of list) if (v.installed && v.updateAvailable) items.push({ id: `php:${v.minor}`, group: 'php', name: `PHP ${v.minor}`, current: v.installed, latest: v.latest, detail: 'Security and bug fixes. Sites on this version restart with it.', jump: 'patch' })
          // php.net can be ahead of the ready-made builds: say so instead of showing nothing.
          for (const v of list) if (v.installed && !v.updateAvailable && v.upstream && compareVersions(v.upstream, v.installed) > 0) notes.push(`PHP ${v.minor}: php.net has ${v.upstream}, but no ready-made build of it is published yet. It shows here as soon as one is.`)
          // A newer PHP line than any you have (for example 8.6 when you have 8.5): offered as an install, your current one stays.
          const have = list.filter((v) => v.installed).map((v) => v.minor)
          const top = have.sort((a, b) => compareVersions(b, a))[0]
          for (const v of list) if (!v.installed && top && compareVersions(v.minor, top) > 0 && /^\d+\.\d+\.\d+$/.test(v.latest)) items.push({ id: `php:${v.minor}`, group: 'php', name: `PHP ${v.minor} (new version)`, current: null, latest: v.latest, detail: `A newer PHP line. It installs next to ${top}, so your sites keep running until you switch.`, jump: 'minor' })
        })
        .catch(() => void notes.push('PHP versions could not be checked.'))
    )
    // Node.js lines
    tasks.push(
      nodes
        .availableNodes()
        .then((avail) => {
          for (const n of nodes.installedNodes()) {
            const a = avail.find((x) => x.major === n.major)
            if (!a || !upd.isNewer(n.version, a.version)) continue
            if (n.main && !nodes.mainNodeManaged()) continue
            items.push({ id: n.main ? 'node:main' : `node:${n.major}`, group: 'node', name: `Node.js ${n.major}${n.main ? ' (main)' : ''}`, current: n.version, latest: a.version, detail: 'Newest release of the same line, so projects keep working.', jump: upd.jumpOf(n.version, a.version) })
          }
        })
        .catch(() => void notes.push('Node.js releases could not be checked.'))
    )
    // Other languages Laramac installed
    tasks.push(
      Promise.all([listRuntimes(), latestVersions()])
        .then(([rts, latest]) => {
          for (const r of rts) {
            if (!r.managed || !r.version || ['php', 'node', 'python', 'swift'].includes(r.id)) continue
            const l = latest[r.id]
            if (upd.isNewer(r.version, l)) items.push({ id: `runtime:${r.id}`, group: 'runtime', name: r.name, current: r.version, latest: l!, detail: 'Laramac\'s own copy. Projects use it the next time they start.', jump: upd.jumpOf(r.version, l!) })
          }
        })
        .catch(() => void notes.push('Languages could not be checked.'))
    )
    // Composer
    const comp = composerCmd()
    if (comp && existsSync(composerPhar())) {
      tasks.push(
        Promise.all([upd.run(comp[0], [...comp.slice(1), '--version', '--no-ansi'], { env }), upd.getJson<{ stable?: { version: string }[] }>('https://getcomposer.org/versions')]).then(([out, v]) => {
          const cur = upd.parseComposerVersion(out)
          const l = v?.stable?.[0]?.version
          if (cur && upd.isNewer(cur, l)) items.push({ id: 'tool:composer', group: 'tool', name: 'Composer', current: cur, latest: l!, detail: 'PHP package manager, checked against its published checksum.', jump: upd.jumpOf(cur, l!) })
        })
      )
    }
    // phpMyAdmin
    if (existsSync(dirs.phpmyadmin())) {
      tasks.push(
        upd.getJson<{ version?: string }>('https://www.phpmyadmin.net/home_page/version.json').then((v) => {
          let cur: string | null = null
          try {
            cur = readdirSync(dirs.phpmyadmin()).map((f) => /^RELEASE-DATE-(\d+\.\d+\.\d+)/.exec(f)?.[1]).find(Boolean) ?? null
          } catch {
            cur = null
          }
          if (cur && upd.isNewer(cur, v?.version)) items.push({ id: 'tool:phpmyadmin', group: 'tool', name: 'phpMyAdmin', current: cur, latest: v!.version!, detail: 'Database manager in your browser.', jump: upd.jumpOf(cur, v!.version!) })
        })
      )
    }
    // Cloudflare Tunnel
    if (existsSync(cloudflaredBinary())) {
      tasks.push(
        Promise.all([upd.run(cloudflaredBinary(), ['--version']), upd.getJson<{ tag_name?: string }>('https://api.github.com/repos/cloudflare/cloudflared/releases/latest')]).then(([out, rel]) => {
          const cur = upd.parseCloudflaredVersion(out)
          const l = rel?.tag_name?.replace(/^v/, '')
          if (cur && upd.isNewer(cur, l)) items.push({ id: 'tool:cloudflared', group: 'tool', name: 'Cloudflare Tunnel', current: cur, latest: l!, detail: 'Public links for your sites.', jump: upd.jumpOf(cur, l!) })
        })
      )
    }
    // Laramac Code
    if (ideInstalled()) {
      tasks.push(
        ideLatest()
          .then((l) => {
            const cur = ideVersion()
            if (cur && upd.isNewer(cur, l.version)) items.push({ id: 'tool:laramac-code', group: 'tool', name: 'Laramac Code', current: cur, latest: l.version, detail: 'The editor inside the Laramac Code app (code-server). Your settings and extensions stay.', jump: upd.jumpOf(cur, l.version) })
          })
          .catch(() => undefined)
      )
    }
    // Claude Code
    const claude = findCli(['claude'])
    if (claude) {
      tasks.push(
        Promise.all([upd.run(claude, ['--version'], { env }), upd.getJson<{ version?: string }>('https://registry.npmjs.org/@anthropic-ai/claude-code/latest')]).then(([out, v]) => {
          const cur = upd.parseClaudeVersion(out)
          if (cur && upd.isNewer(cur, v?.version)) items.push({ id: 'tool:claude', group: 'tool', name: 'Claude Code', current: cur, latest: v!.version!, detail: 'Updated with its own updater (claude update).', jump: upd.jumpOf(cur, v!.version!) })
        })
      )
    }
    // Homebrew services Laramac set up
    const prefix = brewPrefix()
    if (prefix) {
      tasks.push(
        (async () => {
          const bin = join(prefix, 'bin', 'brew')
          const benv = { ...process.env, HOMEBREW_NO_AUTO_UPDATE: deep ? '' : '1', HOMEBREW_NO_ENV_HINTS: '1' }
          // Homebrew only knows about new versions after `brew update`, so a quiet check refreshes it too, at most every six hours.
          if (deep || Date.now() - lastBrewUpdate > 6 * 3600_000) {
            await upd.run(bin, ['update', '--quiet'], { env: { ...benv, HOMEBREW_NO_AUTO_UPDATE: '1' }, timeout: 180000 })
            lastBrewUpdate = Date.now()
          }
          const out = await upd.run(bin, ['outdated', '--json=v2'], { env: { ...benv, HOMEBREW_NO_AUTO_UPDATE: '1' }, timeout: 60000 })
          for (const o of upd.parseBrewOutdated(out.slice(out.indexOf('{')), BREW.map((b) => b.formula))) {
            const b = BREW.find((x) => x.formula === o.formula)!
            items.push({ id: `brew:${o.formula}`, group: 'service', name: b.name, current: o.current, latest: o.latest, detail: 'From Homebrew. Laramac restarts it if it was running.', jump: upd.jumpOf(o.current, o.latest) })
          }
        })().catch(() => void notes.push('Homebrew could not be checked.'))
      )
    }
    // Databases Laramac installed itself
    tasks.push(
      checkDatabases()
        .then((r) => {
          items.push(...r.items)
          notes.push(...r.notes)
        })
        .catch(() => void notes.push('Databases could not be checked.'))
    )
    // Each site's packages
    tasks.push(
      (async () => {
        const sites = listSites().filter((x) => (existsSync(join(x.path, 'package.json')) && existsSync(join(x.path, 'node_modules'))) || (existsSync(join(x.path, 'composer.json')) && existsSync(join(x.path, 'vendor'))))
        const comp2 = composerCmd()
        for (let i = 0; i < sites.length; i += 3) {
          await Promise.all(
            sites.slice(i, i + 3).map(async (site) => {
              const item = upd.siteItem(site.name, await hub.outdated(site, comp2).catch(() => []))
              if (item) items.push(item)
            })
          )
        }
      })()
    )
    await Promise.all(tasks)
    lastReport = { items: upd.sortItems(items), checkedAt: Date.now(), notes }
    send('updates:changed', lastReport)
    return lastReport
  }
  const updateSitePackages = async (site: SiteInfo, o: { names?: string[]; latest?: boolean }, update: (p: number | null, l?: string) => void): Promise<void> => {
    update(null, `Saving a snapshot of ${site.name} first`)
    await snapshots.createSnapshot(site.path, 'Before updating packages', snapDeps)
    await installSitePackages(site, o, update)
  }
  /** Updates the packages in one folder: the site itself, or a copy of it that is being tried. */
  const installSitePackages = async (site: SiteInfo, o: { names?: string[]; latest?: boolean }, update: (p: number | null, l?: string) => void): Promise<void> => {
    const env = nodes.siteRuntimeEnv(site.path, getSettings().siteConfig[site.name]?.node)
    const names = (o.names ?? []).filter((n) => /^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(n) || /^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(n)).slice(0, 200)
    const pkgs = await hub.outdated(site, composerCmd())
    const npmNames = names.length ? names.filter((n) => pkgs.some((p) => p.name === n && p.manager === 'npm')) : []
    const compNames = names.length ? names.filter((n) => pkgs.some((p) => p.name === n && p.manager === 'composer')) : []
    const line = (l: string): void => update(null, `${site.name}: ${l.slice(0, 70)}`)
    if (existsSync(join(site.path, 'package.json')) && (!names.length || npmNames.length)) {
      if (o.latest && npmNames.length) await runQuiet(['npm', 'install', ...npmNames.map((n) => `${n}@latest`)], site.path, env, line, 15 * 60_000)
      else await runQuiet(['npm', 'update', ...npmNames], site.path, env, line, 15 * 60_000)
    }
    const comp = composerCmd()
    if (comp && existsSync(join(site.path, 'composer.json')) && (!names.length || compNames.length)) {
      const groups = o.latest && compNames.length ? composerRequireGroups(site.path, compNames.map((n) => ({ name: n, latest: pkgs.find((p) => p.name === n)?.latest ?? '' }))) : []
      const commands = groups.length ? groups.map((g) => ['require', ...(g.dev ? ['--dev'] : []), ...g.specs, '--update-with-dependencies']) : [['update', ...compNames, '--with-dependencies']]
      const run = async (): Promise<void> => {
        for (const args of commands) await runQuiet([...comp, ...args, '--no-interaction', '--no-progress', '--prefer-dist'], site.path, env, line, 15 * 60_000)
      }
      try {
        await run()
      } catch (e) {
        // A package installed from source whose .git folder is gone cannot be updated in place. The vendor
        // folder is rebuilt from composer.lock, so remove it and try once more.
        if (!needsFreshVendor((e as Error).message) || !existsSync(join(site.path, 'composer.lock'))) throw e
        line('Rebuilding the vendor folder: a package was installed from source and its .git folder is missing.')
        rmSync(join(site.path, 'vendor'), { recursive: true, force: true })
        await run()
      }
    }
  }
  /** Newer versions installed next to the one in use during this apply: the person is asked about each. */
  let swaps: SwapChoice[] = []
  const applyOne = async (id: string, consent: boolean, update: (p: number | null, l?: string) => void): Promise<void> => {
    if (id.startsWith('php:')) {
      const minor = assertMinor(id.slice(4))
      const before = defaultMinor()
      const had = installedMinors().includes(minor)
      await installMinor(minor)
      refreshShims()
      // A new PHP line is added next to your default: ask before it becomes the default.
      if (!had && before && before !== minor) swaps.push({ id: `php:${minor}`, name: 'PHP', from: before, to: minor, sameData: true })
    } else if (id === 'node:main') {
      await nodes.updateMainNode(update)
      refreshRuntimeShims()
    } else if (id.startsWith('node:')) {
      const m = id.slice(5)
      if (!/^\d{1,3}$/.test(m)) throw new ValidationError('That is not a Node.js version.')
      await nodes.installNodeMajor(m, update)
      refreshRuntimeShims()
    } else if (id.startsWith('runtime:')) {
      const r = id.slice(8) as RuntimeId
      if (!RUNTIME_IDS.includes(r)) throw new ValidationError('Unknown language.')
      await installRuntime(r)
    } else if (id === 'tool:composer') await installComposer()
    else if (id === 'tool:phpmyadmin') {
      await installPhpMyAdmin()
      writePmaConfig()
    } else if (id === 'tool:cloudflared') await installCloudflared()
    else if (id === 'tool:laramac-code') await installIde(update, ideKinds())
    else if (id === 'tool:claude') {
      const claude = findCli(['claude'])
      if (!claude) throw new ValidationError('Claude Code is not installed.')
      await runQuiet([claude, 'update'], dirs.root(), runtimeEnv(), (l) => update(null, `Claude Code: ${l.slice(0, 60)}`), 5 * 60_000)
    } else if (id.startsWith('brew:')) {
      const b = BREW.find((x) => x.formula === id.slice(5))
      if (!b) throw new ValidationError('Unknown service.')
      const wasRunning = services.list().find((x) => x.id === b.service)?.status === 'running'
      await brew(['upgrade', b.formula], (l) => update(null, `${b.name}: ${l.slice(0, 60)}`))
      if (wasRunning) {
        await services.stop(b.service)
        await services.start(b.service)
      }
    } else if (id.startsWith('db:')) {
      const swap = await updateDatabase(id, update, { running: (n) => services.list().find((x) => x.id === n)?.status === 'running', stop: (n) => services.stop(n), start: (n) => services.start(n) })
      if (swap) swaps.push(swap)
    } else if (id.startsWith('site:')) {
      if (!consent) throw new ValidationError('Updating a site\'s packages runs its own install scripts. Agree to that first.')
      await updateSitePackages(siteByName(id.slice(5)), {}, update)
    } else throw new ValidationError('Laramac cannot update that by itself.')
  }
  handle('updates:last', () => lastReport)
  // A quiet look once a day, so the Updates page and the sidebar know before you open them.
  const quietCheck = (): void => {
    if (getSettings().autoUpdateCheck) void collectUpdates(false).catch(() => undefined)
  }
  setTimeout(quietCheck, 90_000)
  setInterval(quietCheck, 24 * 3600_000)
  handle('updates:check', (deep) => jobs.run('Checking for updates', () => collectUpdates(deep === true)))
  handle('updates:apply', async (ids, consent) => {
    if (!Array.isArray(ids) || ids.length > 200 || ids.some((i) => typeof i !== 'string')) throw new ValidationError('Choose what to update.')
    const done: string[] = []
    const failed: { id: string; error: string }[] = []
    const list = ids.filter((i) => i !== 'laramac')
    swaps = []
    // A database update gets a safety copy of every site that uses a database first.
    let safety: SafetyCopy[] = []
    if (needsSafetyCopy(list)) {
      await jobs.run('Saving a safety copy first', async (u) => {
        u(null, 'Saving your sites and databases')
        safety = await backupSites('Before updating a database', (s) => !!snapshots.detectSiteDatabase(s.path))
      })
    }
    await jobs.run(`Updating ${list.length} ${list.length === 1 ? 'thing' : 'things'}`, async (update) => {
      // Things that do not depend on each other update side by side.
      const nameOf = (id: string): string => lastReport?.items.find((x) => x.id === id)?.name ?? id
      const working = new Set<string>()
      const show = (detail?: string): void => update(Math.round(((done.length + failed.length) / list.length) * 100), detail && working.size === 1 ? detail : `Updating ${[...working].map(nameOf).join(', ')}`.slice(0, 160))
      await runLanes(list, async (id) => {
        working.add(id)
        show()
        try {
          await applyOne(id, consent === true, (_p, l) => show(l))
          done.push(id)
        } catch (e) {
          failed.push({ id, error: friendlyUpdateError((e as Error).message) })
          logError({ source: 'update', what: `Updating ${nameOf(id)}`, message: (e as Error).message, updateId: id })
        } finally {
          working.delete(id)
          if (working.size) show()
        }
      })
    })
    if (done.length) activity.push('success', `Updated ${done.length} ${done.length === 1 ? 'thing' : 'things'}`, failed.length ? `${failed.length} could not be updated.` : 'Everything you chose is up to date.')
    if (failed.length) activity.push('error', `${failed.length} ${failed.length === 1 ? 'update' : 'updates'} failed`, failed.map((f) => `${f.id}: ${f.error}`).join('\n').slice(0, 3000))
    notifySitesChanged()
    clearVersionCache()
    const report = await collectUpdates(false)
    // An update that is still offered after it ran did not change what is installed: say so instead of looking done.
    for (const id of [...done]) {
      if (id.startsWith('site:') || id.startsWith('db:')) continue
      const left = report.items.find((x) => x.id === id)
      if (left && left.current) {
        done.splice(done.indexOf(id), 1)
        const why = `${left.name} is still ${left.current} after the update: the download source offers ${left.latest} but served the same build. Try again later.`
        failed.push({ id, error: why })
        logError({ source: 'update', what: `Updating ${left.name}`, message: why, updateId: id })
      }
    }
    return { done, failed, report, swaps, safety: safety.length ? safety : undefined }
  })
  // ---- Health page, backups and the MySQL line move
  const DAY_MS = 86_400_000
  const backupsRoot = (): string => join(dirs.root(), 'backups')
  let nextMysqlLine: { at: number; version: string | null } | null = null
  const mysqlNext = async (): Promise<string | null> => {
    if (nextMysqlLine && Date.now() - nextMysqlLine.at < 6 * 3600_000) return nextMysqlLine.version
    const version = await findNewerMysqlLine().catch(() => null)
    nextMysqlLine = { at: Date.now(), version }
    return version
  }
  /** One backup of every site that has files (and its database, when MySQL or MariaDB is running). */
  const backupSites = async (note: string, filter: (s: SiteInfo) => boolean = () => true): Promise<SafetyCopy[]> => {
    const made: SafetyCopy[] = []
    for (const site of listSites().filter(filter).slice(0, 60)) {
      try {
        const snap = await snapshots.createSnapshot(site.path, note, snapDeps)
        made.push({ site: site.name, id: snap.id })
      } catch (e) {
        logError({ source: 'job', what: `Backing up ${site.name}`, message: (e as Error).message })
      }
    }
    return made
  }
  const pruneNightly = (): void => {
    const keep = cleanSchedule(getSettings().backupSchedule).keep
    for (const site of listSites()) for (const old of toPrune(snapshots.listSnapshots(site.path), keep)) {
      try {
        snapshots.deleteSnapshot(site.path, old.id)
      } catch {
        /* already gone */
      }
    }
  }
  /** The next MySQL line without holding up a page: when the answer is slow, it is there next time. */
  const mysqlNextSoon = (): Promise<string | null> => Promise.race([mysqlNext(), new Promise<null>((r) => setTimeout(() => r(null), 1200))])
  const mysqlLine = async (wait = false): Promise<HealthBoard['mysql']> => {
    const current = activeMysql()
    if (!current) return null
    const running = services.list().find((x) => x.id === 'mysql')?.status === 'running'
    const databases = running ? await dbadmin.listDatabases(dbTarget('mysql')).then((d) => d.length).catch(() => 0) : 0
    let previous: string | null = null
    try {
      previous = readdirSync(backupsRoot()).filter((n) => n.startsWith('mysql-')).sort().pop() ?? null
    } catch {
      previous = null
    }
    return { current, next: minorOf(current) === '8.4' ? await (wait ? mysqlNext() : mysqlNextSoon()) : null, databases, previous }
  }
  const boardNow = async (): Promise<HealthBoard> => {
    let free: number | null = null
    let total: number | null = null
    try {
      const st = statfsSync(homedir())
      free = Number(st.bavail) * Number(st.bsize)
      total = Number(st.blocks) * Number(st.bsize)
    } catch {
      /* the disk could not be read */
    }
    const sites = listSites()
    const backups = sites.flatMap((s) => snapshots.listSnapshots(s.path).map((b) => ({ ...b, path: s.path }))).sort((a, b) => b.createdAt - a.createdAt)
    const schedule = cleanSchedule(getSettings().backupSchedule)
    const weekAgo = Date.now() - 7 * DAY_MS
    const rows = buildBoard({
      diskFreeBytes: free,
      diskTotalBytes: total,
      services: services.list().filter((x) => x.status !== 'not-installed').map((x) => ({ id: x.id, name: x.name, status: x.status })),
      updateCount: (lastReport?.items ?? []).filter((i) => i.group !== 'laramac').length,
      phpPatchUpdates: (lastReport?.items ?? []).filter((i) => i.group === 'php').map((i) => i.name.replace(/^PHP\s*/i, '')),
      problemsLastWeek: readErrors(200).filter((e) => e.at > weekAgo).length,
      lastBackupAt: backups[0]?.createdAt ?? null,
      scheduleOn: schedule.on,
      sites: sites.length,
      issues: await health().catch(() => []),
      composerReady: !!composerCmd(),
      nodeVersions: nodes.installedNodes().length
    })
    return {
      rows,
      headline: boardHeadline(rows),
      schedule,
      lastBackupAt: backups[0]?.createdAt ?? null,
      backups: backups.slice(0, 12),
      mysql: await mysqlLine()
    }
  }
  handle('db:versions', async (fresh) => {
    if (fresh === true) nextMysqlLine = null
    const found = await checkDatabases().catch(() => ({ items: [], notes: ['Could not look for newer versions. Check your internet connection.'] }))
    return { mysql: await mysqlLine(true), ...found }
  })
  handle('health:board', () => boardNow())
  handle('backups:now', async () => {
    await jobs.run('Backing up your sites', async (update) => {
      update(null, 'Saving files and databases')
      const made = await backupSites('Backup you started')
      activity.push('success', `Backed up ${made.length} ${made.length === 1 ? 'site' : 'sites'}`, 'Open a site, then Snapshots, to go back to any of them.')
    })
    return boardNow()
  })
  const testsFile = (): string => join(dirs.root(), 'restore-tests.json')
  const pastTests = (): RestoreTest[] => {
    try {
      return JSON.parse(readFileSync(testsFile(), 'utf8')) as RestoreTest[]
    } catch {
      return []
    }
  }
  handle('backups:tests', () => pastTests())
  handle('backups:test', async () => {
    const out: RestoreTest[] = []
    await jobs.run('Trying your backups', async (update) => {
      const list = listSites().flatMap((x) => {
        const s = snapshots.listSnapshots(x.path)[0]
        return s ? [{ path: x.path, s }] : []
      })
      if (!list.length) throw new ValidationError('There is no backup yet. Make one first.')
      for (const [n, { path, s }] of list.entries()) out.push(await testRestore(path, s, snapshots.snapshotPath(path, s.id), snapDeps, (t) => update(Math.round((n / list.length) * 100), `${s.site}: ${t}`)))
    })
    writeFileSync(testsFile(), JSON.stringify(out), { mode: 0o600 })
    const bad = out.filter((x) => !x.ok)
    activity.push(bad.length ? 'error' : 'success', bad.length ? `${bad.length} ${bad.length === 1 ? 'backup does' : 'backups do'} not come back` : 'Every backup comes back', bad.length ? bad.map((x) => `${x.site}: ${x.note}`).join(' ').slice(0, 300) : 'Each newest backup was opened and loaded next to the real one, then removed again.')
    return out
  })
  handle('backups:schedule', async (s) => {
    const clean = cleanSchedule(s)
    setSettings({ backupSchedule: clean })
    if (clean.on) pruneNightly()
    return boardNow()
  })
  handle('updates:undo', async (copies) => {
    if (!Array.isArray(copies) || copies.length > 80) throw new ValidationError('Choose what to go back to.')
    const restored: string[] = []
    for (const c of copies) {
      if (!c || typeof c.site !== 'string' || typeof c.id !== 'string') throw new ValidationError('That safety copy is not valid.')
      const site = siteByName(c.site)
      await snapshots.restoreSnapshot(site.path, c.id, snapDeps)
      restored.push(site.name)
    }
    notifySitesChanged()
    activity.push('success', 'Went back to the safety copy', restored.join(', '))
    return restored
  })
  handle('mysql:move-line', async (consent) => {
    if (consent !== true) throw new ValidationError('Tick the box to say you understand what this does.')
    const from = activeMysql()
    if (!from) throw new ValidationError('MySQL is not installed.')
    const toVersion = await mysqlNext()
    if (!toVersion) throw new ValidationError('No newer MySQL line is available for this Mac.')
    const build = await findMysqlBuildFor(toVersion)
    if (!build) throw new ValidationError(`Oracle has no MySQL ${toVersion} build for this Mac.`)
    if (services.list().find((x) => x.id === 'mysql')?.status !== 'running') throw new ValidationError('Start MySQL first, so its databases can be saved.')
    let result: LineResult | null = null
    await jobs.run(`Moving MySQL to ${minorOf(toVersion)}`, async (update) => {
      result = await moveToLine(from, toVersion, {
        listDatabases: async () => (await dbadmin.listDatabases(dbTarget('mysql'))).map((d) => d.name),
        dump: async (db, dest) => {
          mkdirSync(dirname(dest), { recursive: true, mode: 0o700 })
          await dbadmin.exportDatabase(dbTarget('mysql'), db, dest)
        },
        backupFolder: (name) => {
          const dir = join(backupsRoot(), `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}`)
          mkdirSync(dir, { recursive: true, mode: 0o700 })
          return dir
        },
        installBuild: async () => {
          if (!installedMysqlVersions().includes(build.version)) await installMysqlBuild(build, update)
        },
        switchTo: async (version) => {
          await services.stop('mysql')
          setSettings({ mysqlVersion: version })
          refreshShims()
          await services.start('mysql')
          // A new data folder starts with an empty root password: give it the one Laramac keeps.
          const pw = dbPassword('mysql')
          if (pw) {
            const client = mysqlClientPath(version)
            const t = { engine: 'mysql' as const, client, port: 3306 }
            await dbadmin.listDatabases(t).catch(() => dbadmin.setRootPassword({ ...t, signInBlank: true }, pw))
          }
        },
        load: (file, database) => importSql(file, { client: mysqlClientPath(activeMysql() ?? toVersion), engine: 'mysql', port: 3306, database }).then(() => undefined),
        progress: update
      })
    })
    const r = result as LineResult | null
    if (r) activity.push(r.failed.length ? 'error' : 'success', `MySQL is now ${r.to}`, r.failed.length ? `${r.failed.map((f) => f.name).join(', ')} did not load. They are still in ${r.backup} and in MySQL ${r.from}, which was not changed.` : `${r.loaded.length} ${r.loaded.length === 1 ? 'database' : 'databases'} moved. MySQL ${r.from} is still installed with its data, so you can go back.`)
    notifySitesChanged()
    return boardNow()
  })
  handle('mysql:back-line', async () => {
    const installed = installedMysqlVersions()
    const target = installed.filter((v) => minorOf(v) === '8.4').sort((a, b) => compareVersions(b, a))[0]
    if (!target) throw new ValidationError('MySQL 8.4 is no longer installed.')
    await jobs.run('Going back to MySQL 8.4', async () => {
      await services.stop('mysql')
      setSettings({ mysqlVersion: target })
      refreshShims()
      await services.start('mysql')
    })
    activity.push('success', `MySQL ${target} is in use again`, 'Its data was never changed. Anything you added in the newer line stays there.')
    notifySitesChanged()
    return boardNow()
  })
  handle('errors:list', () => readErrors(100))
  handle('errors:clear', () => {
    clearErrors()
    return []
  })
  handle('site:update-packages', async (name, o) => {
    const site = siteByName(name)
    const opts = (o ?? {}) as { names?: unknown; latest?: unknown }
    if (opts.names !== undefined && (!Array.isArray(opts.names) || opts.names.some((n) => typeof n !== 'string'))) throw new ValidationError('Choose packages by name.')
    await jobs.run(`Updating ${site.name}'s packages`, (u) => updateSitePackages(site, { names: opts.names as string[] | undefined, latest: opts.latest === true }, u))
    activity.push('success', `Updated ${site.name}'s packages`, 'A snapshot was saved first, on its page under Snapshots.')
    return hub.outdated(site, composerCmd())
  })
  handle('db:others', async () => {
    const on = (id: string): boolean => services.list().find((x) => x.id === id)?.status === 'running'
    return [...(on('postgres') ? await otherdbs.pgDatabases().catch(() => []) : []), ...(on('mongodb') ? await otherdbs.mongoDatabases().catch(() => []) : [])]
  })
  handle('db:tables', async (engine, name) => {
    if (engine === 'postgres') return otherdbs.pgTables(String(name))
    const r = await dbadmin.readOnlyQuery(dbTarget(dbEngine(engine)), dbadmin.checkName(String(name)), `SELECT table_name, table_rows FROM information_schema.tables WHERE table_schema = '${dbadmin.checkName(String(name))}' ORDER BY table_name`, 500)
    return r.rows.map((x) => ({ name: x[0], rows: x[1] }))
  })
  handle('db:check-up', async (engine, name) => engine === 'postgres' ? otherdbs.pgCheckup(String(name)) : engine === 'mongodb' ? otherdbs.mongoCheckup(String(name)) : dbcheck.adviseDb(await dbcheck.readShape(dbTarget(dbEngine(engine)), dbadmin.checkName(String(name)))))
  handle('db:question', async (engine, name, question, ai) => {
    if (typeof question !== 'string' || question.trim().length < 3) throw new ValidationError('Write your question first.')
    const e = engine === 'postgres' ? engine : dbEngine(engine)
    const db = e === 'postgres' ? otherdbs.pgName(String(name)) : dbadmin.checkName(String(name))
    const shape = e === 'postgres' ? await otherdbs.pgShape(db) : await dbcheck.readShape(dbTarget(e), db)
    return dbcheck.parseAnswer(await think(dbcheck.questionPrompt(e, db, shape, question), pickThinker(ai), cleanModelChoice(getSettings().claudeModels), undefined, 5))
  })
  handle('db:query', (engine, name, sql) => {
    if (typeof sql !== 'string' || sql.length > 20000) throw new ValidationError('Write one query.')
    if (engine === 'postgres') return otherdbs.pgAsk(String(name), sql).catch((e: Error) => { throw new ValidationError(e.message) })
    return dbadmin.readOnlyQuery(dbTarget(dbEngine(engine)), dbadmin.checkName(String(name)), sql, 500).catch((e) => {
      throw new ValidationError((e as Error).message)
    })
  })

  // ---- Review findings you can act on one by one
  const reviewInfo = (id: string): ReviewInfo => {
    const r = review.listReviews().find((x) => x.id === id)
    if (!r) throw new ValidationError('That review is gone.')
    return r
  }
  const findingsOf = (id: string): ReviewFinding[] => {
    const info = reviewInfo(id)
    return hub.reviewFindings(review.readReview(id)).map((f) => ({ ...f, triage: info.triage?.[f.index] }))
  }
  handle('review:findings', (id) => findingsOf(String(id)))
  handle('review:owasp', (id) => {
    const info = reviewInfo(String(id))
    const md = review.readReview(String(id))
    const found = findingsOf(String(id)).filter((f) => f.triage !== 'not-a-problem')
    const secrets = [...(md.split('## Keys and passwords in files')[1] ?? '').matchAll(/^- (.+?) in `([^`]+)`$/gm)].map((m) => ({ title: `${m[1]} in the code`, severity: 'high', cwe: [798] }))
    return owaspChecklist(
      [...found.map((f) => ({ title: f.title, text: `${f.owasp ?? ''}\n${f.what ?? ''}`, severity: f.severity })), ...secrets],
      info.focus === 'bugs' ? ['secrets'] : ['code-review', 'secrets']
    )
  })
  handle('review:triage', (id, index, t) => {
    const info = reviewInfo(String(id))
    const triage = { ...(info.triage ?? {}) }
    if (t === 'fixed' || t === 'accepted' || t === 'not-a-problem') triage[Number(index)] = t
    else delete triage[Number(index)]
    review.saveReviewInfo({ ...info, triage })
    return findingsOf(String(id))
  })
  handle('review:fix-one', async (id, index) => {
    const info = reviewInfo(String(id))
    const f = hub.reviewFindings(review.readReview(info.id)).find((x) => x.index === Number(index))
    if (!f) throw new ValidationError('That finding is not in the review.')
    if (!info.folder || !existsSync(info.folder)) throw new ValidationError('The code for this review is no longer on this Mac.')
    const ask = `Fix this ${f.severity} finding from a security review, then explain the change: ${f.title}.${f.file ? ` It is in ${f.file}${f.line ? ` around line ${f.line}` : ''}.` : ''} ${f.what ?? ''} Suggested fix: ${f.fix ?? 'your judgement'}.`
    await openTerminal(info.folder, `claude ${shellQuote(ask.replace(/\s+/g, ' ').slice(0, 2000))}`)
  })

  // ---- Recon: compare and export
  handle('recon:diff', (id) => {
    const d = recon.reconDetail(String(id))
    const prev = recon.listRecon().find((r) => r.domain === d.domain && r.id !== d.id && r.createdAt < d.createdAt && r.status === 'done')
    return hub.reconDiff(d, prev ? recon.reconDetail(prev.id) : null, prev?.createdAt)
  })
  handle('recon:export', async (id, kind) => {
    const d = recon.reconDetail(String(id))
    if (kind === 'pdf' || kind === 'docx') {
      const html = recon.reconReportFile(d.id)
      const to = await dialog.showSaveDialog(mainWindow!, { title: 'Save the report', defaultPath: join(app.getPath('downloads'), `${d.domain} external assessment.${kind}`) })
      if (to.canceled || !to.filePath) return null
      if (kind === 'docx') await omega.htmlToDocx(html, to.filePath)
      else await htmlToPdf(html, to.filePath)
      shell.showItemInFolder(to.filePath)
      return to.filePath
    }
    const ext = kind === 'csv' ? 'csv' : kind === 'urls' ? 'txt' : 'md'
    const r = await dialog.showSaveDialog(mainWindow!, { title: 'Export the recon', defaultPath: join(app.getPath('downloads'), `recon-${d.domain}${kind === 'urls' ? '-urls' : ''}.${ext}`) })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, kind === 'csv' ? hub.reconCsv(d) : kind === 'urls' ? hub.reconUrls(d) : (d.report ?? `# Recon of ${d.domain}\n\n${d.findings.map((f) => `- [${f.severity}] ${f.title}${f.url ? ` (${f.url})` : ''}`).join('\n')}\n`))
    shell.showItemInFolder(r.filePath)
    return r.filePath
  })

  const packList = (): SkillPackInfo[] => {
    const items = review.skillPlan(null).items
    return SKILL_PACKS.map((p) => {
      const st = packState(review.packsRoot(), p.id)
      const mine = items.filter((i) => i.id.startsWith(`pack:${p.id}:`))
      return { name: p.name, repo: p.repo, license: p.license, about: p.about, ...st, id: p.id, guides: mine.reduce((n, i) => n + i.guides, 0) }
    })
  }
  handle('packs:list', () => packList())
  handle('packs:asked', () => packsAnswer())
  handle('packs:answer', async (yes) => {
    setSettings({ packsAsk: yes === true ? 'yes' : 'no' })
    if (yes === true) {
      const declined = new Set(getSettings().packsDeclined ?? [])
      for (const p of SKILL_PACKS) {
        if (declined.has(p.id) || packState(review.packsRoot(), p.id).installed) continue
        await jobs.run(`Getting the ${p.name} skills`, () => installPack(review.packsRoot(), p.id)).catch(() => undefined)
      }
    }
    return packList()
  })
  handle('packs:updates', () => packUpdates(review.packsRoot()))
  const checkUpdates = async (announce: boolean): Promise<ReturnType<typeof packUpdates>> => {
    const list = await checkPackUpdates(review.packsRoot())
    const fresh = list.filter((u) => u.available && u.latest && getSettings().packsNotified?.[u.id] !== u.latest)
    if (announce && fresh.length) {
      const names = fresh.map((u) => SKILL_PACKS.find((p) => p.id === u.id)!.name)
      setSettings({ packsNotified: { ...(getSettings().packsNotified ?? {}), ...Object.fromEntries(fresh.map((u) => [u.id, u.latest as string])) } })
      activity.push('info', `Newer security skills are available`, `${names.join(', ')}. Open Code review and press Update on the skill pack to get them.`)
    }
    return list
  }
  handle('packs:check-updates', () => checkUpdates(false))
  // Once a day, quietly: new versions are announced once, never installed without a click.
  setTimeout(() => void checkUpdates(true).catch(() => undefined), 60_000)
  setInterval(() => void checkUpdates(true).catch(() => undefined), 24 * 60 * 60_000)
  // A new Laramac is downloaded and checked quietly, so updating later takes seconds. It installs only when you press Update.
  const fetchAhead = (): void => {
    if (getSettings().autoUpdateCheck) void checkForUpdate().then((u) => (u ? prepareUpdate() : null)).catch(() => undefined)
  }
  setTimeout(fetchAhead, 3 * 60_000)
  setInterval(fetchAhead, 6 * 60 * 60_000)
  // Nightly backups: look every 20 minutes, and run once when today's time has passed (a Mac that slept through it catches up).
  let backingUp = false
  const maybeBackup = async (): Promise<void> => {
    const st = getSettings()
    const sched = cleanSchedule(st.backupSchedule)
    if (backingUp || !backupDue(new Date(), st.lastScheduledBackup ?? null, sched)) return
    backingUp = true
    try {
      const disk = statfsSync(dirs.root())
      if (Number(disk.bavail) * Number(disk.bsize) < ROOM) {
        setSettings({ lastScheduledBackup: Date.now() })
        activity.push('error', 'No room for tonight’s backup', 'Less than 8 GB is free on this Mac. Free some space, or turn nightly backups off on the Health page.')
        return
      }
      const made = await backupSites(NIGHTLY)
      setSettings({ lastScheduledBackup: Date.now() })
      pruneNightly()
      if (made.length) activity.push('success', `Nightly backup done`, `${made.length} ${made.length === 1 ? 'site' : 'sites'} saved. Keeping the last ${sched.keep} of each.`)
    } catch (e) {
      logError({ source: 'job', what: 'Nightly backup', message: (e as Error).message })
    } finally {
      backingUp = false
    }
  }
  setTimeout(() => void maybeBackup(), 90_000)
  setInterval(() => void maybeBackup(), 20 * 60_000)
  handle('packs:install', async (id) => {
    if (!SKILL_PACKS.some((p) => p.id === id)) throw new ValidationError('That skill pack is not on the list.')
    setSettings({ packsDeclined: (getSettings().packsDeclined ?? []).filter((x) => x !== id) })
    const st = await jobs.run(`Getting the ${SKILL_PACKS.find((p) => p.id === id)!.name} skills`, () => installPack(review.packsRoot(), String(id)))
    if (installedForClaude('laramac')) installPackSkillsForClaude('laramac', packSkillFolders(review.packsRoot()))
    activity.push('success', `${st.loaded.length} skills from ${SKILL_PACKS.find((p) => p.id === id)!.name} are ready`, `Every Claude Code review loads them. Commit ${st.commit?.slice(0, 7)}.`)
    return packList()
  })
  handle('packs:remove', (id) => {
    removePack(review.packsRoot(), String(id))
    // Removed on purpose: it is not added back by itself.
    setSettings({ packsDeclined: [...new Set([...(getSettings().packsDeclined ?? []), String(id)])] })
    if (installedForClaude('laramac')) {
      removePackSkillsFromClaude('laramac')
      installPackSkillsForClaude('laramac', packSkillFolders(review.packsRoot()))
    }
    return packList()
  })
  handle('skills:status', () => skillsStatus())
  handle('skills:install', (on) => {
    if (on === true) {
      installForClaude('laramac')
      installPackSkillsForClaude('laramac', packSkillFolders(review.packsRoot()))
    } else {
      removeFromClaude('laramac')
      removePackSkillsFromClaude('laramac')
    }
    activity.push('success', on === true ? 'Security skills installed for Claude' : 'Security skills removed from Claude', on === true ? 'Claude Code in Terminal and in the Claude desktop app can use them now.' : '')
    return skillsStatus()
  })
  handle('desktop:status', () => desktopStatus())
  handle('desktop:connect', () => {
    setSettings({ mcpEnabled: true })
    void startMcp()
    const r = connectClaudeDesktop(mcpUrl(), join(dirs.root(), 'mcp-token'))
    activity.push('success', 'Claude desktop is connected to Laramac', 'Restart the Claude app, then ask it to review a site or run recon.')
    return r
  })
  // Review sessions never outlive the app: anything left from a crash is removed at start.
  review.cleanReviewSessions()
  dumps.dumpEvents.on('dump', (d) => send('dumps:new', d))
  const restartPhp = async (): Promise<void> => {
    // PHP-FPM reads its environment when it starts.
    await stopAllFpm()
    if (services.list().find((x) => x.id === 'php')?.status !== 'not-installed') await services.start('php').catch(() => undefined)
  }
  handle('project:plan', (name) => {
    const site = siteByName(name)
    const read = project.readProjectFile(site)
    if (!read) throw new ValidationError('This site has no laramac.yml.')
    const svc = services.list().map((x) => ({ id: x.id, installed: x.status !== 'not-installed' }))
    return { file: read.file, plan: project.planProject(site, read.file, installedMinors(), svc) }
  })
  handle('project:export', (name) => {
    const site = siteByName(name)
    const existing = project.readProjectFile(site)
    const text = project.writeProjectFile(site, existing ? existing.file : project.inferProject(site))
    setSiteConfig(site.name, { projectHash: project.projectFileHash(text) })
    notifySitesChanged()
    return join(site.path, project.PROJECT_FILE)
  })
  handle('project:apply', async (name, runSetup) => {
    const site = siteByName(name)
    const read = project.readProjectFile(site)
    if (!read) throw new ValidationError('This site has no laramac.yml.')
    const f = read.file
    await jobs.run(`Setting up ${site.name} from laramac.yml`, async (update) => {
      if (f.php) {
        if (!installedMinors().includes(f.php)) {
          update(null, `Installing PHP ${f.php}`)
          await installMinor(f.php)
        }
        setSiteConfig(site.name, { php: f.php })
      }
      if (f.https !== undefined) {
        if (f.https) await ensureSiteCert(site.domain)
        setSiteConfig(site.name, { secure: f.https })
      }
      if (f.aliases?.length) {
        const others = scanSites().filter((x) => x.name !== site.name)
        const free = f.aliases.filter((a) => !others.some((o) => o.domain === a || o.aliases.includes(a)))
        const cur = getSettings().siteConfig[site.name]?.aliases ?? []
        setSiteConfig(site.name, { aliases: [...new Set([...cur, ...free])] })
        const { tld, siteConfig } = getSettings()
        await syncHostsFile(Object.values(siteConfig).flatMap((c) => c.aliases ?? []).filter((n) => needsHostsEntry(n, tld)))
      }
      for (const id of f.services ?? []) {
        update(null, `Starting ${id}`)
        if (services.list().find((x) => x.id === id)?.status === 'not-installed') await services.install(id)
        await services.start(id)
      }
      if (f.database) {
        update(null, `Creating the database ${f.database.name}`)
        if (f.database.engine === 'postgres') await createPgDatabase(f.database.name)
        else await dbadmin.createDatabase(dbTarget(f.database.engine), f.database.name).catch(() => undefined)
      }
      if (f.dev) {
        const port = getSettings().siteConfig[site.name]?.dev?.port ?? (await pickDevPort())
        const npmScript = /^npm run ([\w:.-]+)$/.exec(f.dev.command)?.[1]
        const dev = npmScript ? devFromScript(site.path, npmScript, port) : { command: f.dev.command.split(/\s+/), port, proxy: f.dev.proxy, env: { PORT: '{port}' } }
        setSiteConfig(site.name, { dev: { ...dev, proxy: f.dev.proxy } })
      }
      if (runSetup) {
        for (const [i, cmd] of (f.setup ?? []).entries()) {
          update(Math.round((i / (f.setup!.length || 1)) * 100), cmd)
          await runQuiet(['/bin/sh', '-c', cmd], site.path, nodes.siteRuntimeEnv(site.path, getSettings().siteConfig[site.name]?.node), (l) => update(null, `${cmd}: ${l.slice(0, 60)}`))
        }
      }
      setSiteConfig(site.name, { projectHash: read.hash })
    })
    activity.push('success', `${site.name} is set up`, 'Applied its laramac.yml.')
    // A project with a dev command is started right away, so the site opens without another click.
    const devCfg = getSettings().siteConfig[site.name]?.dev
    if (read.file.dev && devCfg) await startDev(site, devCfg).catch((err) => activity.push('error', `${site.name} did not start`, (err as Error).message.slice(0, 300)))
    notifySitesChanged()
    return listSites()
  })
  handle('dumps:list', () => dumps.listDumps())
  handle('dumps:clear', () => dumps.clearDumps())
  handle('dumps:status', () => ({ enabled: getSettings().dumps, running: dumps.dumpServerRunning() }))
  handle('dumps:enable', async (on) => {
    if (on) {
      await jobs.run('Setting up the Dumps window', async (update) => {
        if (!dumps.dumperInstalled()) await dumps.installDumper((l) => update(null, `Dumps: ${l.slice(0, 60)}`))
        await dumps.startDumpServer()
      })
    } else dumps.stopDumpServer()
    setSettings({ dumps: !!on })
    await restartPhp()
    return { enabled: !!on, running: dumps.dumpServerRunning() }
  })
  handle('php:import', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Add a PHP version',
      message: 'Choose the PHP download for macOS: the cli and fpm files together, or a folder with both.',
      buttonLabel: 'Add',
      properties: ['openFile', 'openDirectory', 'multiSelections'],
      filters: [{ name: 'PHP builds', extensions: ['gz', 'tgz', 'xz', 'tar', 'zip'] }]
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const version = await jobs.run('Adding PHP', () => importPhp(res.filePaths.slice(0, 4))).catch((err) => {
      throw new ValidationError((err as Error).message)
    })
    activity.push('success', `PHP ${version} added`, 'Pick it for a site on the Sites page.')
    return listVersions()
  })
  handle('php:xdebug', async (on) => {
    if (on) {
      // Versions installed before Xdebug was available get it by updating to the newest build.
      const missing = installedMinors().filter((m) => !existsSync(xdebugPath(m)))
      for (const m of missing) await ensureXdebug(m).catch((err) => activity.push('error', `Xdebug for PHP ${m}`, (err as Error).message.slice(0, 200)))
      if (!installedMinors().some((m) => existsSync(xdebugPath(m)))) {
        throw new ValidationError('Xdebug is not ready for your PHP versions yet. Laramac’s PHP builds add it within a day; try again tomorrow.')
      }
    }
    setSettings({ xdebug: !!on })
    await restartPhp()
    activity.push('info', on ? 'Xdebug is on' : 'Xdebug is off', on ? 'PHP pauses at your breakpoints when your editor listens on port 9003.' : 'PHP runs at full speed again.')
    return listVersions()
  })
  handle('dumps:open-file', async (file, line) => {
    // Only files inside a site may be opened from a dump.
    const site = scanSites().find((s) => typeof file === 'string' && normalize(file).startsWith(s.path + '/'))
    if (!site) throw new ValidationError('That file is not inside one of your sites.')
    await openInEditor(getSettings().editor, file, typeof line === 'number' ? line : undefined).catch(() => shell.openPath(file))
  })
  handle('review:list', () => review.listReviews())
  handle('review:read', (id) => review.readReview(String(id)))
  handle('review:delete', (id) => {
    review.deleteReview(String(id))
    return review.listReviews()
  })
  handle('review:open', async (id, what) => {
    const info = review.listReviews().find((r) => r.id === id)
    if (!info) throw new ValidationError('That review is gone.')
    if (info.remote && what !== 'report') throw new ValidationError('The downloaded copy was deleted when the review finished. Import the project (Sites › Import) to work on it.')
    // Only folders Laramac itself reviewed: a site, or a copy in the reviews folder.
    const folder = normalize(info.folder)
    const allowed = folder.startsWith(normalize(review.reviewSourcesDir()) + '/') || scanSites().some((s) => s.path === folder)
    if (what === 'report') await shell.openPath(join(review.reviewsDir(), `${info.id}.md`))
    else if (!allowed || !existsSync(folder)) throw new ValidationError('The reviewed folder is no longer there.')
    else if (what === 'folder') await shell.openPath(folder)
    else {
      const prompt = `Read the code review in ${join(review.reviewsDir(), `${info.id}.md`)} and fix the findings, most severe first. Explain each change.`
      await launchAiTool(getSettings().aiTool, folder).catch(() => openClaudeCode(folder))
      clipboard.writeText(prompt)
      activity.push('info', 'Fix request copied', 'Paste it into your AI tool to start fixing the findings.')
    }
  })
  handle('audit:run', (name) => audit.auditProject(siteByName(name).path))
  handle('review:repos', async (provider, token, org) => {
    try {
      return await review.listRemoteRepos(provider === 'azure' ? 'azure' : 'github', String(token ?? ''), String(org ?? ''))
    } catch (err) {
      throw new ValidationError((err as Error).message)
    }
  })
  handle('sites:secret-check', async (name) => {
    const site = siteByName(name)
    return review.scanSecrets(site.path, await review.pushableFiles(site.path))
  })
  // ---- Web scan: as a stranger and as the people who signed in
  const webTarget = (t: unknown): { name: string; target: { url: string; local?: { port: number } }; mine: boolean } => {
    const x = (t ?? {}) as { kind?: string; site?: string; url?: string }
    const { httpPort, tld } = getSettings()
    if (x.kind === 'site') {
      const site = siteByName(x.site)
      return { name: site.name, target: { url: `http://${site.domain}${httpPort === 80 ? '' : `:${httpPort}`}/`, local: { port: httpPort } }, mine: true }
    }
    if (typeof x.url !== 'string' || x.url.length > 500 || !/^https?:\/\/[^\s]+$/.test(x.url)) throw new ValidationError('Enter a full address, like https://staging.example.com.')
    let u: URL
    try {
      u = new URL(x.url)
    } catch {
      throw new ValidationError('Enter a full address, like https://staging.example.com.')
    }
    if (u.username || u.password) throw new ValidationError('Leave the user name and password out of the address.')
    u.hash = ''
    return { name: u.hostname, target: { url: u.href }, mine: /^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname) || u.hostname.endsWith(`.${tld}`) }
  }
  const webId = (id: unknown): string => {
    if (typeof id !== 'string' || !/^[a-z0-9-]{8,80}$/.test(id)) throw new ValidationError('That web scan is gone.')
    return id
  }
  handle('web:people', (t) => countSignIns(new URL(webTarget(t).target.url).origin))
  handle('web:signin', async (t, who, ok) => {
    const w = webTarget(t)
    if (who !== 'a' && who !== 'b' && who !== 'out') throw new ValidationError('Choose person A, person B or a visitor.')
    if (!w.mine && ok !== true) throw new ValidationError('Tick the box first: only sites you own or may test.')
    await signIn(w.target.url, who, mainWindow)
    return countSignIns(new URL(w.target.url).origin)
  })
  handle('web:forget', () => forgetSignIns())
  // Addresses brought in from Burp Suite, kept in memory for the site they belong to.
  const imported = new Map<string, string[]>()
  handle('web:import', async (t) => {
    const origin = new URL(webTarget(t).target.url).origin
    const pick = await dialog.showOpenDialog(mainWindow!, { title: 'Choose a file from Burp Suite (Save items), a HAR file or a list of addresses', properties: ['openFile'] })
    const file = pick.filePaths[0]
    if (pick.canceled || !file) return null
    if (statSync(file).size > 80_000_000) throw new ValidationError('That file is too large. Save only the items for this site.')
    const r = importedAddresses(readFileSync(file, 'utf8'), origin)
    if (!r.urls.length && !r.flows.length) throw new ValidationError(`No page on ${origin} was found in that file. Check that the site address matches.`)
    imported.set(origin, r.urls)
    addFlows(origin, r.flows)
    return { count: r.urls.length, total: r.total, file: basename(file) }
  })
  handle('web:start', async (req) => {
    const w = webTarget(req?.target)
    if (!w.mine && req.authorized !== true) throw new ValidationError('Tick the box first: only sites you own or may test.')
    const people = signInsFor(new URL(w.target.url).origin)
    const { info, done } = webruns.startWebCheck(
      {
        name: w.name,
        target: w.target,
        depth: req.depth === 'omega' && req.ai ? 'omega' : req.depth === 'quick' ? 'quick' : 'full',
        flows: flowsFor(new URL(w.target.url).origin),
        people,
        seeds: req.imported === true ? imported.get(new URL(w.target.url).origin) : undefined,
        marker: typeof req.marker === 'string' ? req.marker.slice(0, 200) : undefined,
        models: cleanModelChoice(getSettings().claudeModels),
        ai: !!req.ai,
        look: (l) => lookUpNpm(l),
        browser: async (found, o) => {
          const b = openBrowser(w.target, people, { cancelled: o.cancelled })
          try {
            return await browserTests(found, b.visit, { line: o.line, cancelled: o.cancelled, known: found.findings })
          } finally {
            b.close()
          }
        },
        ask: ((c) => (prompt: string, m: ModelChoice, onChild?: (x: ChildProcess) => void) => think(prompt, c, m, onChild, c.kind === 'claude' ? 6 : 15))(req.ai ? pickThinker(req.ai) : { kind: 'claude' as const }),
        known: req.known
          ? async (line) => {
              const tell = (_p: number | null, l?: string): void => void (l && line(l))
              if (!existsSync(scan.nucleiBinary())) await scan.installNuclei(tell)
              return (await scan.runNuclei(w.target.local ? { url: `http://127.0.0.1:${w.target.local.port}`, host: new URL(w.target.url).host } : { url: w.target.url }, tell)).findings
            }
          : undefined
      },
      (i) => send('web:changed', i),
      (id, text) => send('web:line', { id, text: text.slice(0, 300) })
    )
    void done.then((d) => {
      const c = d.counts.critical + d.counts.high + d.counts.medium + d.counts.low
      activity.push(d.status === 'done' ? 'success' : 'info', d.status === 'done' ? `Web scan of ${w.name} finished` : `Web scan of ${w.name} ${d.status === 'failed' ? 'did not finish' : 'stopped'}`, d.error ?? `${c} ${c === 1 ? 'finding' : 'findings'} to look at. Open Code review, Web scan to read them.`)
    })
    return info
  })
  handle('web:list', () => webruns.listWebChecks())
  handle('web:get', (id) => {
    const d = webruns.webCheck(webId(id))
    return { ...d, owasp: owaspChecklist(d.findings.map((f) => ({ title: f.title, text: f.description ?? '', severity: f.severity })), ['web-scan', 'headers']) }
  })
  handle('web:cancel', (id) => webruns.cancelWebCheck(webId(id)))
  handle('web:pause', (id, on) => webruns.pauseWebCheck(webId(id), on === true))
  handle('web:delete', (id) => {
    webruns.deleteWebCheck(webId(id))
    return webruns.listWebChecks()
  })
  handle('web:export', async (id, kind) => {
    const d = webruns.webCheck(webId(id))
    const ext = kind === 'docx' ? 'docx' : 'pdf'
    const html = webruns.webReportFile(d.id)
    const to = await dialog.showSaveDialog(mainWindow!, { title: 'Save the report', defaultPath: join(app.getPath('downloads'), `${new URL(d.target).hostname} web security check.${ext}`) })
    if (to.canceled || !to.filePath) return null
    if (ext === 'docx') await omega.htmlToDocx(html, to.filePath)
    else await htmlToPdf(html, to.filePath)
    shell.showItemInFolder(to.filePath)
    return to.filePath
  })
  handle('scan:status', async () => ({ installed: existsSync(scan.nucleiBinary()), version: await scan.nucleiVersion() }))
  const thinkerState = async (): Promise<{ list: AiThinker[]; current: AiChoice }> => ({ list: await thinkers(), current: defaultThinker() })
  handle('ai:thinkers', thinkerState)
  handle('ai:add-deepseek', async (key) => {
    if (typeof key !== 'string') throw new ValidationError('Paste your DeepSeek key.')
    try {
      addDeepSeek(key)
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
    return thinkerState()
  })
  /** The AI a page asked for, checked, and remembered for next time. */
  const pickThinker = (v: unknown): AiChoice => {
    try {
      const c = checkChoice(v)
      setSettings({ thinker: c })
      return c
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
  }
  handle('llm:servers', () => models.listServers())
  handle('llm:save', (input) => {
    if (!input || typeof input !== 'object') throw new ValidationError('That server is not valid.')
    try {
      return models.saveServer(input)
    } catch (err) {
      throw new ValidationError((err as Error).message)
    }
  })
  handle('llm:delete', (id) => models.deleteServer(String(id)))
  handle('ssh:list', () => ssh.listServers())
  handle('ssh:save', (input) => ssh.saveServer(input as SshServerInput, keychain))
  handle('ssh:delete', (id) => {
    serverscans.forgetServer(ssh.serverById(String(id)).id)
    for (const x of ['md', 'advice.json']) rmSync(join(dirs.root(), 'server-reports', `${ssh.serverById(String(id)).id}.${x}`), { force: true })
    return ssh.deleteServer(String(id))
  })
  handle('ssh:terminal', (id) => ssh.openSshTerminal(String(id)))
  handle('ssh:trust', (id, fp) => ssh.trustHostKey(String(id), String(fp)))
  handle('health:open', (id, passphrase) => ssh.openHealth(String(id), typeof passphrase === 'string' ? passphrase : null, keychain))
  handle('health:sample', (sid) => ssh.sampleHealth(String(sid)))
  handle('health:close', (sid) => ssh.closeHealth(String(sid)))
  handle('sftp:connect', (id, passphrase) => ssh.connectSftp(String(id), typeof passphrase === 'string' ? passphrase : null, keychain))
  handle('sftp:list', (sid, path) => ssh.listDir(String(sid), String(path)))
  // Copies run in the background through one queue. Its progress bar is at the bottom of the window.
  const applyTransferSettings = (): void => {
    const st = getSettings()
    transfers.parallel = Math.min(6, Math.max(1, Math.round(st.transferParallel ?? 3)))
    transfers.limitBps = Math.max(0, Math.round((st.transferLimitMb ?? 0) * 1_000_000))
  }
  transfers.on('changed', (list) => send('transfers:changed', list))
  transfers.on('finished', (t: TransferInfo) => {
    if (t.status === 'done') {
      const detail = t.direction === 'archive' ? `On ${t.server}.` : `${t.files} ${t.files === 1 ? 'file' : 'files'}${t.total ? `, ${formatBytes(t.total)}` : ''} on ${t.server}.`
      activity.push('success', t.doneLabel ?? t.label, detail, t.reveal ? { label: 'Show in Finder', reveal: t.reveal } : { label: 'Open Remote servers', page: 'servers' })
    } else if (t.status === 'error') activity.push('error', `${t.label} stopped`, t.error ?? 'The copy did not finish.', { label: 'Open Remote servers', page: 'servers' })
  })
  handle('activity:act', (id) => {
    const a = activity.list().find((x) => x.id === String(id))?.action
    if (a?.reveal && existsSync(a.reveal)) shell.showItemInFolder(a.reveal)
  })
  handle('transfers:list', () => transfers.list())
  handle('transfers:pause', (id) => transfers.pause(String(id)))
  handle('transfers:resume', (id) => transfers.resume(String(id)))
  handle('transfers:cancel', (id) => transfers.cancel(String(id)))
  handle('transfers:clear', () => transfers.clear())
  handle('transfers:reveal', (id) => {
    const t = transfers.list().find((x) => x.id === String(id))
    if (t?.reveal && existsSync(t.reveal)) shell.showItemInFolder(t.reveal)
  })
  const remoteDir = (v: unknown): string => {
    try {
      return cleanPath(v)
    } catch (err) {
      throw new ValidationError((err as Error).message)
    }
  }
  handle('sftp:download', async (sid, items) => {
    if (!mainWindow || !Array.isArray(items) || items.length === 0 || items.length > 5000) return null
    const res = await dialog.showOpenDialog(mainWindow, { title: 'Download to…', buttonLabel: 'Download here', properties: ['openDirectory', 'createDirectory'] })
    if (res.canceled || !res.filePaths[0]) return null
    applyTransferSettings()
    const kinds = new Map<string, 'file' | 'dir'>()
    for (const it of items) kinds.set(remoteDir(it?.path), it?.dir === true ? 'dir' : 'file')
    return remoteFiles.startDownload(String(sid), [...kinds.keys()], res.filePaths[0], kinds)
  })
  handle('sftp:upload', async (sid, dir) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, { title: 'Upload files', buttonLabel: 'Upload', defaultPath: ensureWww(), properties: ['openFile', 'multiSelections'] })
    if (res.canceled || res.filePaths.length === 0) return null
    applyTransferSettings()
    return remoteFiles.startUpload(String(sid), remoteDir(dir), res.filePaths)
  })
  handle('sftp:upload-folder', async (sid, dir) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Upload a folder',
      message: 'Choose a project or any folder. It is uploaded with everything inside, leaving out node_modules, .git and .env.',
      buttonLabel: 'Upload folder',
      defaultPath: ensureWww(),
      properties: ['openDirectory']
    })
    if (res.canceled || !res.filePaths[0]) return null
    applyTransferSettings()
    return remoteFiles.startUpload(String(sid), remoteDir(dir), [res.filePaths[0]])
  })
  // Files dropped on the window: the page hands over the paths, and anything private on this Mac is refused.
  handle('sftp:upload-paths', (sid, dir, paths) => {
    if (!Array.isArray(paths) || paths.length === 0 || paths.length > 500) throw new ValidationError('Drop some files or folders to upload them.')
    applyTransferSettings()
    return remoteFiles.startUpload(String(sid), remoteDir(dir), paths.map(String))
  })
  handle('sftp:zip', (sid, dir, items, name) => {
    if (!Array.isArray(items)) throw new ValidationError('Choose something to zip.')
    return remoteFiles.zip(String(sid), remoteDir(dir), items.map(String), String(name))
  })
  handle('sftp:unzip', (sid, file, into) => remoteFiles.unzip(String(sid), remoteDir(file), remoteDir(into)))
  handle('sftp:chmod', (sid, path, mode, recursive) => remoteFiles.chmod(String(sid), remoteDir(path), String(mode), recursive === true))
  handle('sftp:stat', (sid, path) => remoteFiles.stat(String(sid), remoteDir(path)))
  handle('sftp:search', (sid, dir, term) => remoteFiles.search(String(sid), remoteDir(dir), String(term)))
  handle('sftp:read', (sid, path) => remoteFiles.readText(String(sid), remoteDir(path)))
  handle('sftp:write', (sid, path, text) => {
    if (typeof text !== 'string') throw new ValidationError('Nothing to save.')
    return remoteFiles.writeText(String(sid), remoteDir(path), text)
  })
  handle('sftp:trash', (sid, path) => remoteFiles.trash(String(sid), remoteDir(path)))
  handle('sftp:copy-path', (path) => clipboard.writeText(String(path).slice(0, 2000)))
  handle('sftp:bookmarks', (id, list) => ssh.setBookmarks(String(id), Array.isArray(list) ? list.map(String) : []))
  handle('sftp:install-key', async (sid, keyPath) => {
    if (typeof keyPath !== 'string') throw new ValidationError('Choose a key.')
    return remoteFiles.installKey(String(sid), keyPath.startsWith('~/') ? join(homedir(), keyPath.slice(2)) : keyPath)
  })
  handle('sftp:read-only-guard', (sid) => ssh.sessionInfo(String(sid)).readOnly)
  handle('sftp:mkdir', (sid, dir, name) => {
    const r = ssh.mkdir(String(sid), String(dir), String(name))
    remoteFiles.audited(String(sid), 'new folder', `${name} in ${dir}`)
    return r
  })
  handle('sftp:rename', (sid, from, to) => {
    const r = ssh.rename(String(sid), String(from), String(to))
    remoteFiles.audited(String(sid), 'rename', `${from} to ${to}`)
    return r
  })
  handle('sftp:delete', (sid, path, isDir) => {
    const r = ssh.remove(String(sid), String(path), isDir === true)
    remoteFiles.audited(String(sid), 'delete', String(path))
    return r
  })
  handle('sftp:disconnect', (sid) => ssh.disconnect(String(sid)))
  handle('ssh:keygen', (name, passphrase) => generateKey(String(name), typeof passphrase === 'string' && passphrase ? passphrase : null))
  handle('ssh:config-import', () => {
    const file = join(homedir(), '.ssh', 'config')
    if (!existsSync(file)) return []
    const saved = ssh.listServers()
    return parseSshConfig(readFileSync(file, 'utf8')).hosts.filter((h) => !saved.some((s) => s.host === h.host && s.port === h.port && s.user === h.user))
  })
  handle('ssh:audit', (id) => serverLog.read(ssh.serverById(String(id)).name))
  /** Reads a server with the script for its system: Linux or Windows. */
  const readServer = async (id: string, pass: string | null): Promise<{ status: 'ok'; out: string; windows: boolean } | { status: 'unknown-host'; fingerprint: string }> => {
    const which = await ssh.runScript(id, pass, keychain, WHICH_COMMAND, 20_000)
    if (which.status !== 'ok') return which
    const windows = isWindows(which.out)
    const r = windows ? await ssh.runScript(id, pass, keychain, WINDOWS_COMMAND, 150_000, WINDOWS_SCRIPT) : await ssh.runScript(id, pass, keychain, CHECKUP_COMMAND, 90_000)
    return r.status === 'ok' ? { ...r, windows } : r
  }
  handle('ssh:checkup', async (id, pass) => {
    const srv = ssh.serverById(String(id))
    const r = await jobs.run(`Checking ${srv.name}`, () => readServer(srv.id, typeof pass === 'string' ? pass : null))
    if (r.status !== 'ok') return r
    serverLog.record(srv.name, 'Check-up', 'Read only')
    return { status: 'ok' as const, ...(r.windows ? parseWindows(r.out) : parseCheckup(r.out, srv.port)) }
  })
  const scanServer = (id: unknown): SshServer => ssh.serverById(String(id))
  handle('server:scan', async (id, pass, ai) => {
    const srv = scanServer(id)
    const phrase = typeof pass === 'string' ? pass : null
    const choice = ai ? pickThinker(ai) : null
    const first = await jobs.run(`Connecting to ${srv.name}`, () => readServer(srv.id, phrase))
    if (first.status !== 'ok') return first
    serverLog.record(srv.name, 'Security scan', `Read only${choice ? `, read by ${thinkerName(choice)}` : ''}`)
    const { info, done } = serverscans.startScan(srv, first, {
      run: async (command, ms) => {
        const x = await ssh.runScript(srv.id, phrase, keychain, command, ms)
        if (x.status !== 'ok') throw new Error('The server’s identity changed during the scan, so it stopped.')
        return x.out
      },
      ask: choice ? (p) => think(p, choice, cleanModelChoice(getSettings().claudeModels), undefined, choice.kind === 'claude' ? 12 : 25) : null,
      aiName: choice ? thinkerName(choice) : undefined,
      emit: (i) => send('server:scan-changed', i)
    })
    void done.then((x) => {
      const n = x.counts.critical + x.counts.high
      activity.push(x.status === 'done' ? 'success' : 'error', x.status === 'done' ? `${srv.name} is scanned` : `The scan of ${srv.name} did not finish`, x.error ?? `${x.findings.filter((f) => f.source !== 'system packages').length} to look at, ${x.findings.filter((f) => f.source === 'system packages').length} programs to update, ${n} of them serious${x.fixed ? `, ${x.fixed} fixed since last time` : ''}. Open Servers and network, ${srv.name}, Security.`)
    })
    return { status: 'started' as const, info }
  })
  handle('net:mine', () => netscan.myNetworks())
  handle('net:list', () => netscan.listNetScans())
  handle('net:get', (id) => netscan.getNetScan(String(id)))
  handle('net:cancel', () => netscan.cancelNetScan())
  handle('net:delete', (id) => {
    netscan.deleteNetScan(String(id))
    return netscan.listNetScans()
  })
  handle('net:start', async (o) => {
    if (!o || typeof o.target !== 'string') throw new ValidationError('Choose what to scan.')
    if (o.owned !== true) throw new ValidationError('Confirm that this network is yours, or that you may test it.')
    const ips = await netscan.targetsOf(o.target, true).catch((e: Error) => {
      throw new ValidationError(e.message)
    })
    if (o.every === true && ips.length > 32) throw new ValidationError('Every port on that many machines takes most of a day. Choose at most 32 addresses, or the usual ports.')
    const choice = o.ai ? pickThinker(o.ai) : null
    const { info, done } = netscan.startNetScan({ input: o.target, ips, every: o.every === true }, { ask: choice ? (p) => think(p, choice, cleanModelChoice(getSettings().claudeModels), undefined, 10) : null, aiName: choice ? thinkerName(choice) : undefined, emit: (i) => send('net:changed', i) })
    void done.then((x) => {
      if (x.status !== 'cancelled') activity.push(x.status === 'done' ? 'success' : 'error', x.status === 'done' ? 'The network scan is done' : 'The network scan did not finish', x.error ?? `${x.hosts.length} ${x.hosts.length === 1 ? 'machine' : 'machines'}, ${x.counts.critical + x.counts.high} serious findings. Open Servers and network, Network scan.`)
    })
    return info
  })
  handle('net:export', async (id, kind) => {
    const html = netscan.netReportFile(String(id))
    const ext = kind === 'docx' ? 'docx' : 'pdf'
    const to = await dialog.showSaveDialog(mainWindow!, { title: 'Save the report', defaultPath: join(app.getPath('downloads'), `Network security scan.${ext}`) })
    if (to.canceled || !to.filePath) return null
    if (ext === 'docx') await omega.htmlToDocx(html, to.filePath)
    else await htmlToPdf(html, to.filePath)
    shell.showItemInFolder(to.filePath)
    return to.filePath
  })
  handle('server:watch', (id, on) => {
    const s = scanServer(id)
    setSettings({ watchServers: [...new Set([...(getSettings().watchServers ?? []).filter((x) => x !== s.id), ...(on === true ? [s.id] : [])])] })
    return on === true
  })
  /** Once a week, quietly and without an AI. It speaks up only when something serious is new. */
  const triedToday = new Map<string, number>()
  const watch = async (): Promise<void> => {
    for (const id of getSettings().watchServers ?? []) {
      if (Date.now() - (triedToday.get(id) ?? 0) < DAY_MS) continue
      const last = serverscans.listScans(id)[0]
      if (last && Date.now() - Date.parse(last.createdAt) < 7 * DAY_MS) continue
      triedToday.set(id, Date.now())
      try {
        const srv = ssh.serverById(id)
        const first = await readServer(srv.id, null)
        if (first.status !== 'ok') continue
        serverLog.record(srv.name, 'Security scan', 'Weekly, read only')
        const x = await serverscans.startScan(srv, first, { run: async (c, ms) => { const o = await ssh.runScript(srv.id, null, keychain, c, ms); if (o.status !== 'ok') throw new Error('The server’s identity changed.'); return o.out }, ask: null, emit: (i) => send('server:scan-changed', i) }).done
        const fresh = x.findings.filter((f) => (f.state === 'new' || f.state === 'back') && (f.severity === 'critical' || f.severity === 'high'))
        if (x.status === 'done' && x.previous && fresh.length) activity.push('error', `${fresh.length} new serious ${fresh.length === 1 ? 'problem' : 'problems'} on ${srv.name}`, `${fresh.slice(0, 3).map((f) => f.title).join('. ')}. Open Servers and network, ${srv.name}, Security.`)
      } catch (e) {
        logError({ source: 'job', what: 'Weekly server scan', message: (e as Error).message })
      }
    }
  }
  setTimeout(() => void watch(), 5 * 60_000)
  setInterval(() => void watch(), 3 * 3600_000)
  /** The command of a fix comes from the saved scan: the window only says which finding. */
  const planFix = (id: unknown, scanId: unknown, pick: unknown) => {
    const srv = scanServer(id)
    const scan = serverscans.getScan(srv.id, String(scanId))
    const p = (pick ?? {}) as { finding?: unknown; program?: unknown }
    const program = typeof p.program === 'string' ? scan.packages.find((x) => !x.app && x.name === p.program) : undefined
    const finding = program ? scan.findings.find((x) => x.source === 'system packages' && x.title.startsWith(`${program.name} has `)) : scan.findings.find((x) => x.id === p.finding)
    if (!finding) throw new ValidationError('That finding is not in this scan.')
    return { srv, scan, finding, plan: fixPlan(finding.command, { source: finding.source, packageName: program?.name }) }
  }
  handle('server:fix-plan', (id, scanId, pick) => planFix(id, scanId, pick).plan)
  handle('server:fix', async (id, scanId, pick, pass, sudo) => {
    const { srv, scan, finding, plan } = planFix(id, scanId, pick)
    if ('refused' in plan) throw new ValidationError(plan.refused)
    if (srv.readOnly) throw new ValidationError('This server is set to read only, so nothing is changed on it. Change that under its settings first.')
    const phrase = typeof pass === 'string' ? pass : null
    const sudoPass = typeof sudo === 'string' && sudo && sudo.length < 200 && !/[\r\n]/.test(sudo) ? sudo : null
    return jobs.run(`Fixing on ${srv.name}: ${finding.title}`, async () => {
      const windows = /windows/i.test(scan.os)
      let root = false
      if (!windows) {
        const who = await ssh.runScript(srv.id, phrase, keychain, 'id -u', 20_000)
        if (who.status !== 'ok') throw new Error('The server’s identity changed, so nothing was run.')
        root = who.out.trim().startsWith('0')
      }
      const s = windows ? { script: WINDOWS_COMMAND, input: plan.command } : fixScript(plan.command, root, sudoPass)
      const r = await ssh.runScript(srv.id, phrase, keychain, s.script, 600_000, s.input)
      if (r.status !== 'ok') throw new Error('The server’s identity changed, so nothing was run.')
      const res = windows ? { ok: !/#stderr/.test(r.out), needsSudo: false, out: r.out.slice(-6000) } : fixResult(r.out, sudoPass)
      if (!res.needsSudo) serverLog.record(srv.name, res.ok ? 'Fix run' : 'Fix did not finish', plan.command.slice(0, 300))
      return res
    })
  })
  handle('net:signin', async (scanId, ips, accounts, owned) => {
    if (owned !== true) throw new ValidationError('Confirm that these machines are yours, or that you may test them.')
    const scan = netscan.getNetScan(String(scanId))
    const wanted = new Set(Array.isArray(ips) ? ips.map(String) : [])
    // Only machines that scan found with SSH open.
    const machines = scan.hosts.flatMap((h) => {
      const p = wanted.has(h.ip) ? h.ports.find((x) => x.service.toLowerCase() === 'ssh') : undefined
      return p ? [{ ip: h.ip, port: p.port, name: h.name }] : []
    })
    if (!machines.length) throw new ValidationError('Choose a machine that has SSH open.')
    let list: signin.Account[]
    try {
      list = signin.cleanAccounts(accounts)
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
    const results = await jobs.run('Signing in to your machines', () =>
      signin.signIn(machines, list, {
        list: ssh.listServers,
        save: (x) => ssh.saveServer(x, keychain),
        remove: (id) => void ssh.deleteServer(id),
        trust: (id, fp) => void ssh.trustHostKey(id, fp),
        knock: async (id) => {
          const r = await ssh.runScript(id, null, keychain, 'echo ok', 20_000)
          return r.status === 'ok' ? { status: 'ok' } : r
        }
      })
    )
    const open = results.flatMap((r) => (r.server ? [r.server] : []))
    for (const r of results) if (r.status === 'in') serverLog.record(ssh.serverById(r.server!).name, 'Signed in from the network scan', `As ${r.user}`)
    // Looked at one after another, without an AI. Each result is under that server’s Security tab.
    void (async () => {
      for (const id of open) {
        try {
          const srv = ssh.serverById(id)
          const first = await readServer(srv.id, null)
          if (first.status !== 'ok') continue
          const x = await serverscans.startScan(srv, first, { run: async (c, ms) => { const o = await ssh.runScript(srv.id, null, keychain, c, ms); if (o.status !== 'ok') throw new Error('The server’s identity changed during the scan, so it stopped.'); return o.out }, ask: null, emit: (e) => send('server:scan-changed', e) }).done
          activity.push(x.status === 'done' ? 'success' : 'error', x.status === 'done' ? `${srv.name} is scanned` : `The scan of ${srv.name} did not finish`, x.error ?? `${x.findings.length} to look at.`)
        } catch (e) {
          logError({ source: 'job', what: 'Scan after network sign-in', message: (e as Error).message })
        }
      }
    })()
    return results
  })
  handle('server:scans', (id) => serverscans.listScans(scanServer(id).id))
  handle('server:scan-get', (id, scanId) => serverscans.getScan(scanServer(id).id, String(scanId)))
  handle('server:scan-delete', (id, scanId) => {
    serverscans.deleteScan(scanServer(id).id, String(scanId))
    return serverscans.listScans(scanServer(id).id)
  })
  handle('server:scan-export', async (id, scanId, kind) => {
    const srv = scanServer(id)
    const html = serverscans.scanReportFile(srv.id, String(scanId))
    const ext = kind === 'docx' ? 'docx' : 'pdf'
    const to = await dialog.showSaveDialog(mainWindow!, { title: 'Save the report', defaultPath: join(app.getPath('downloads'), `${srv.name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'server'} security scan.${ext}`) })
    if (to.canceled || !to.filePath) return null
    if (ext === 'docx') await omega.htmlToDocx(html, to.filePath)
    else await htmlToPdf(html, to.filePath)
    shell.showItemInFolder(to.filePath)
    return to.filePath
  })
  handle('ssh:tunnels', () => ssh.listTunnels())
  handle('ssh:tunnel-open', async (id, pass, port) => {
    const srv = ssh.serverById(String(id))
    const r = await ssh.openTunnel(srv.id, typeof pass === 'string' ? pass : null, keychain, Number(port), () => send('tunnels:changed', ssh.listTunnels()))
    if (r.status === 'open') {
      serverLog.record(srv.name, 'Tunnel opened', `Port ${r.tunnel.remotePort} on 127.0.0.1:${r.tunnel.localPort}`)
      send('tunnels:changed', ssh.listTunnels())
    }
    return r
  })
  handle('ssh:tunnel-close', (tid) => {
    ssh.closeTunnel(String(tid))
    send('tunnels:changed', ssh.listTunnels())
    return ssh.listTunnels()
  })
  handle('ssh:compare', async (id, pass, name, folder) => {
    const srv = ssh.serverById(String(id))
    const site = siteByName(name)
    const command = compareCommand(String(folder))
    const r = await jobs.run(`Comparing ${site.name} with ${srv.name}`, () => ssh.runScript(srv.id, typeof pass === 'string' ? pass : null, keychain, command, 180_000))
    if (r.status !== 'ok') return r
    serverLog.record(srv.name, 'Compared', `${site.name} with ${String(folder)}`)
    return { status: 'ok' as const, result: compareSums(localSums(site.path), parseSums(r.out)) }
  })
  handle('ssh:commands', (id, list) => ssh.setCommands(String(id), Array.isArray(list) ? (list as ServerCommand[]) : []))
  handle('ssh:save-log', async (name, text) => {
    if (!mainWindow || typeof text !== 'string') return false
    const res = await dialog.showSaveDialog(mainWindow, { title: 'Save the terminal log', defaultPath: join(homedir(), 'Documents', `${String(name).replace(/[^\w.-]+/g, '-').slice(0, 40) || 'server'}-terminal.txt`) })
    if (res.canceled || !res.filePath) return false
    // Keys, passwords and tokens that showed up on the screen are taken out before the log is written.
    writeFileSync(res.filePath, redact(text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')).slice(-2_000_000), { mode: 0o600 })
    return true
  })
  handle('remote:touchid-available', () => systemPreferences.canPromptTouchID())
  handle('remote:touchid', async () => {
    if (!systemPreferences.canPromptTouchID()) return 'unavailable'
    try {
      await systemPreferences.promptTouchID('unlock your remote servers in Laramac')
      return 'ok'
    } catch {
      return 'denied'
    }
  })
  handle('ssh:claude-ready', () => ({ ready: findCli(['claude']) !== null }))
  handle('ssh:claude-help', async (req) => {
    if (!getSettings().serversClaude) throw new ValidationError('Switch on "Help from Claude on servers" in Settings first.')
    const r = (req ?? {}) as Partial<SshClaudeRequest>
    if (typeof r.id !== 'string' || !['ask', 'troubleshoot'].includes(r.kind as string) || !['terminal', 'desktop'].includes(r.where as string)) throw new ValidationError('Choose a server and what you need.')
    if (r.where === 'desktop' && !existsSync('/Applications/Claude.app') && !existsSync(join(homedir(), 'Applications', 'Claude.app'))) throw new ValidationError('The Claude desktop app is not installed. Get it at claude.ai/download, or use Claude Code in Terminal.')
    if (r.where === 'terminal' && !findCli(['claude'])) throw new ValidationError('Claude Code is not installed. Set it up under AI tools first.')
    const srv = ssh.serverById(r.id)
    const out = await jobs.run(`Reading ${srv.name}`, async () => {
      const phrase = typeof r.passphrase === 'string' ? r.passphrase : null
      const seen = await readServer(srv.id, phrase)
      return seen.status !== 'ok' || seen.windows ? seen : ssh.runScript(srv.id, phrase, keychain, DIAG_COMMAND)
    })
    if (out.status === 'unknown-host') return out
    const folder = join(dirs.root(), 'server-reports')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const report = join(folder, `${srv.id}.md`)
    writeFileSync(report, buildReport(srv, out.out), { mode: 0o600 })
    chmodSync(report, 0o600)
    const prompt = buildPrompt(r.kind as 'ask' | 'troubleshoot', typeof r.question === 'string' ? r.question : null, report, srv)
    serverLog.record(srv.name, 'claude', r.kind === 'ask' ? 'Asked Claude about this server (read only report)' : 'Troubleshoot with Claude (read only report)')
    if (r.where === 'desktop') {
      clipboard.writeText(prompt)
      await shell.openPath(existsSync('/Applications/Claude.app') ? '/Applications/Claude.app' : join(homedir(), 'Applications', 'Claude.app'))
      activity.push('info', 'Request copied for Claude', `In the Claude app, open the Code tab on the folder ${folder}, then paste.`)
    } else await openTerminal(folder, `claude ${shellQuote(prompt.slice(0, 2500))}`)
    return { status: 'opened', where: r.where as 'terminal' | 'desktop', report }
  })
  handle('shell:open', (id, passphrase, cols, rows) =>
    ssh.openShell(
      String(id),
      typeof passphrase === 'string' ? passphrase : null,
      keychain,
      { cols: Number(cols), rows: Number(rows) },
      (session, data) => send('shell:data', { session, data }),
      (session) => send('shell:exit', { session })
    )
  )
  handle('shell:write', (sid, data) => {
    if (typeof data !== 'string' || data.length > 1_000_000) throw new Error('Invalid input.')
    ssh.writeShell(String(sid), data)
  })
  handle('shell:resize', (sid, cols, rows) => ssh.resizeShell(String(sid), Number(cols), Number(rows)))
  handle('shell:close', (sid) => ssh.closeShell(String(sid)))
  // The page has no clipboard permission of its own; the terminal reads and writes through here.
  // ---- GitHub
  const ghTok = (): string => github.token(keychain)
  // While the project is private, updates and PHP builds are read with this sign-in.
  setDownloadToken(() => {
    try {
      return github.account() ? github.token(keychain) : null
    } catch {
      return null
    }
  })
  handle('git:working', async () => {
    const list = await Promise.all(listSites().filter((x) => existsSync(join(x.path, '.git'))).slice(0, 40).map((x) => github.working(x.name, x.path).catch(() => null)))
    return list.filter((x): x is GitWorking => !!x).sort((a, b) => b.at - a.at)
  })
  handle('github:account', () => ({ account: github.account(), cli: findCli(['gh']) !== null }))
  handle('github:sign-in', (tok) => github.signIn(String(tok), keychain))
  handle('github:sign-in-cli', async () => {
    const cli = findCli(['gh'])
    if (!cli) throw new Error('The GitHub CLI is not installed. Paste a token instead.')
    const tok = await new Promise<string>((resolve, reject) =>
      execFile(cli, ['auth', 'token'], { timeout: 10000 }, (err, out) => (err ? reject(new Error('Sign in to the GitHub CLI first with "gh auth login".')) : resolve(String(out).trim())))
    )
    return github.signIn(tok, keychain)
  })
  handle('github:sign-out', () => github.signOut())
  handle('github:repos', () => github.listRepos(ghTok()))
  handle('github:edit', (full, patch) => {
    const p = (patch ?? {}) as Record<string, unknown>
    const clean: { description?: string; private?: boolean; homepage?: string } = {}
    if (typeof p.description === 'string') clean.description = p.description.slice(0, 350)
    if (typeof p.private === 'boolean') clean.private = p.private
    if (typeof p.homepage === 'string') clean.homepage = p.homepage.slice(0, 255)
    return github.editRepo(ghTok(), String(full), clean)
  })
  handle('github:clone', async (full) => {
    const name = String(full)
    if (!github.REPO.test(name)) throw new ValidationError('Unknown repository.')
    const acc = github.storedAccount()!
    const tok = ghTok()
    const folder = name.split('/')[1]
    await jobs.run(`Cloning ${name}`, async (update) => {
      update(null, `Cloning ${name}`)
      await github.cloneRepo(`https://github.com/${name}.git`, join(ensureWww(), folder), github.authFor(tok, acc))
    })
    activity.push('success', `Cloned ${name}`, `It is in your projects folder as ${folder}.`)
    notifySitesChanged()
    return listSites()
  })
  handle('github:create', async (input) => {
    const i = (input ?? {}) as Record<string, unknown>
    const tok = ghTok()
    const repo = await github.createRepo(tok, String(i.name ?? '').trim(), i.private !== false, typeof i.description === 'string' ? i.description.slice(0, 350) : '', i.readme === true)
    activity.push('success', `Created ${repo.fullName} on GitHub`)
    if (i.clone !== true) return { repo, sites: null }
    const acc = github.storedAccount()!
    await jobs.run(`Cloning ${repo.fullName}`, async (update) => {
      update(null, `Cloning ${repo.fullName}`)
      await github.cloneRepo(`https://github.com/${repo.fullName}.git`, join(ensureWww(), repo.name), github.authFor(tok, acc))
    })
    notifySitesChanged()
    return { repo, sites: listSites() }
  })
  handle('github:delete', async (full) => {
    await github.deleteRepo(ghTok(), String(full))
    activity.push('info', `Deleted ${full} on GitHub`)
  })
  handle('github:details', (full) => github.repoDetails(ghTok(), String(full)))
  handle('github:download-zip', async (full) => {
    const name = String(full)
    if (!github.REPO.test(name)) throw new ValidationError('Unknown repository.')
    const res = await dialog.showSaveDialog(mainWindow!, { title: `Download ${name}`, defaultPath: join(homedir(), 'Downloads', `${name.split('/')[1]}.zip`), filters: [{ name: 'Zip', extensions: ['zip'] }] })
    if (res.canceled || !res.filePath) return null
    await jobs.run(`Downloading ${name}`, async (update) => {
      update(null, `Downloading ${name}`)
      await github.downloadZip(ghTok(), name, res.filePath!)
    })
    return res.filePath
  })
  handle('github:pull', async (path) => {
    const p = sitePath(path)
    const msg = await github.pull(p, github.authFor(ghTok(), github.storedAccount()!))
    notifySitesChanged()
    return msg
  })
  handle('github:site-status', async (path) => {
    const st = await github.siteStatus(sitePath(path))
    return { ...st, next: github.nextVersion(st.lastTag) }
  })
  // ---- Azure DevOps
  const azTok = (): string => azure.token(keychain)
  const azAcc = (): AzureAccount => {
    const a = azure.account()
    if (!a) throw new ValidationError('Connect Azure DevOps first.')
    return a
  }
  const azRepoById = async (id: string): Promise<AzureRepo> => {
    if (!azure.GUID.test(String(id))) throw new ValidationError('Unknown repository.')
    const r = (await azure.listRepos(azAcc().org, azTok())).find((x) => x.id === id)
    if (!r) throw new ValidationError('That repository is gone.')
    return r
  }
  const azFolder = (name: string): string => {
    const f = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
    if (!f) throw new ValidationError('That repository name cannot be a folder name.')
    return f
  }
  handle('azure:account', () => azure.account())
  handle('azure:sign-in', async (org, pat) => {
    if (typeof org !== 'string' || typeof pat !== 'string') throw new ValidationError('Enter your organization and a token.')
    try {
      const a = await azure.signIn(org, pat, keychain)
      activity.push('success', `Connected to Azure DevOps as ${a.name}`, a.org)
      return a
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
  })
  handle('azure:sign-out', () => azure.signOut())
  handle('azure:projects', () => azure.listProjects(azAcc().org, azTok()))
  handle('azure:repos', () => azure.listRepos(azAcc().org, azTok()))
  handle('azure:details', async (projectId, repoId) => azure.repoDetails(azAcc().org, azTok(), String(projectId), String(repoId)))
  handle('azure:clone', async (id) => {
    const r = await azRepoById(String(id))
    if (r.empty) throw new ValidationError('This repository is empty. Push a site to it first.')
    const folder = azFolder(r.name)
    await jobs.run(`Cloning ${r.name}`, async (update) => {
      update(null, `Cloning ${r.project}/${r.name}`)
      await github.cloneRepo(r.cloneUrl, join(ensureWww(), folder), azure.authFor(azTok(), azAcc()))
    })
    activity.push('success', `Cloned ${r.name} from Azure DevOps`, `It is in your projects folder as ${folder}.`)
    notifySitesChanged()
    return listSites()
  })
  handle('azure:create', async (input) => {
    const i = (input ?? {}) as Record<string, unknown>
    const acc = azAcc()
    const repo = await azure.createRepo(acc.org, azTok(), String(i.projectId ?? ''), String(i.name ?? '')).catch((e) => {
      throw new ValidationError((e as Error).message)
    })
    activity.push('success', `Created ${repo.name} in ${repo.project} on Azure DevOps`)
    return { repo, sites: null }
  })
  handle('azure:pull-request', async (id, o) => {
    const r = await azRepoById(String(id))
    const x = (o ?? {}) as { from?: unknown; to?: unknown; title?: unknown; description?: unknown }
    const pr = await azure.createPullRequest(azAcc().org, azTok(), r.projectId, r.id, { from: String(x.from ?? ''), to: String(x.to ?? r.defaultBranch), title: String(x.title ?? ''), description: String(x.description ?? '') }).catch((e) => {
      throw new ValidationError((e as Error).message)
    })
    activity.push('success', `Opened pull request ${pr.id} in ${r.name}`)
    return pr
  })
  handle('azure:push', async (path, opts) => {
    const p = sitePath(path)
    const o = opts as GitPushOptions & { azureRepo?: string; azureCreate?: { projectId: string; name: string } }
    if (!['main', 'branch', 'tag'].includes(o?.mode)) throw new ValidationError('Choose how to push: main, a branch or a version tag.')
    const acc = azAcc()
    const tok = azTok()
    let repo: AzureRepo | null = null
    if (o.azureRepo) repo = await azRepoById(o.azureRepo)
    else if (o.azureCreate) repo = await azure.createRepo(acc.org, tok, o.azureCreate.projectId, o.azureCreate.name)
    else {
      const st = await github.siteStatus(p)
      if (st.remote && azure.isAzureRemote(st.remote)) repo = (await azure.listRepos(acc.org, tok)).find((r) => r.cloneUrl === st.remote) ?? null
    }
    if (!repo) throw new ValidationError('Choose a repository or create a new one.')
    const name = p.split('/').pop()
    const r = await jobs.run(`Pushing ${name} to Azure DevOps`, async (update) => {
      update(null, `Pushing ${name} to ${repo!.project}/${repo!.name}`)
      return github.publish(p, repo!.cloneUrl, { ...o, base: o.base || repo!.empty ? o.base || 'main' : repo!.defaultBranch }, azure.authFor(tok, acc), 'Azure DevOps')
    })
    r.url = o.mode === 'branch' ? `${repo.url}?version=GB${encodeURIComponent(r.ref)}` : o.mode === 'tag' ? `${repo.url}?version=GT${encodeURIComponent(r.ref)}` : `${repo.url}?version=GB${encodeURIComponent(r.ref)}`
    activity.push('success', `${name} pushed to Azure DevOps`, `${repo.project}/${repo.name} ${r.ref}`)
    return r
  })
  handle('github:push', async (path, opts) => {
    const p = sitePath(path)
    const o = opts as GitPushOptions
    if (!['main', 'branch', 'tag', 'release'].includes(o?.mode)) throw new ValidationError('Choose how to push.')
    const tok = ghTok()
    const acc = github.storedAccount()!
    const st = await github.siteStatus(p)
    // A repository chosen in the dialog wins over the one the site is linked to.
    let repo: string | null = o.repo && github.REPO.test(o.repo) ? o.repo : null
    if (!repo && o.create) repo = (await github.createRepo(tok, o.create.name, o.create.private !== false)).fullName
    if (!repo && st.remote && github.REPO.test(st.remote)) repo = st.remote
    if (!repo) throw new ValidationError('Choose a repository or create a new one.')
    const name = p.split('/').pop()
    const result = await jobs.run(`Pushing ${name} to GitHub`, async (update) => {
      update(null, `Pushing ${name} to ${repo}`)
      const r = await github.publish(p, `https://github.com/${repo}.git`, o, github.authFor(tok, acc))
      if (o.mode === 'release') r.url = await github.createRelease(tok, repo!, r.ref, r.ref, o.notes ?? '')
      else if (o.mode === 'tag') r.url = `https://github.com/${repo}/releases/tag/${encodeURIComponent(r.ref)}`
      else if (o.mode === 'branch') r.url = `https://github.com/${repo}/compare/${encodeURIComponent(r.ref)}?expand=1`
      else r.url = `https://github.com/${repo}/tree/${encodeURIComponent(r.ref)}`
      return r
    })
    activity.push('success', `${name} pushed to GitHub`, `${repo} ${result.mode === 'main' ? result.ref : result.mode} ${result.mode === 'main' ? '' : result.ref}`.trim())
    return result
  })

  // ---- API client
  handle('api:load', () => api.loadStore())
  handle('api:save', (store) => api.saveStore(store as ApiStore))
  /** Each site is an environment of its own, made from its address and .env, named site:<name>. */
  const siteEnv = (site: SiteInfo, store: ApiStore): ApiEnvironment => {
    const base = hub.siteApiVars(site, hub.readEnv(site, '.env'))
    const own = store.siteVars?.[site.name] ?? []
    return { id: `site:${site.name}`, name: site.name, vars: [...base.filter((b) => !own.some((o) => o.key === b.key)), ...own] }
  }
  const envFor = (store: ApiStore, envId: unknown): ApiEnvironment | undefined => {
    if (typeof envId === 'string' && envId.startsWith('site:')) {
      const site = listSites().find((x) => x.name === envId.slice(5))
      return site ? siteEnv(site, store) : undefined
    }
    return store.environments.find((e) => e.id === envId)
  }
  const apiVars = (store: ApiStore, envId: unknown, colId: unknown): KV[] => api.mergeVars(store.collections.find((c) => c.id === colId)?.variables, envFor(store, envId)?.vars)
  /** Saved values from a response go into the active environment. */
  const keepSaved = (store: ApiStore, envId: unknown, saved: { key: string; value: string }[]): void => {
    if (!saved.length) return
    if (typeof envId === 'string' && envId.startsWith('site:')) {
      const name = envId.slice(5)
      const cur = { id: envId, name, vars: store.siteVars?.[name] ?? [] }
      store.siteVars = { ...(store.siteVars ?? {}), [name]: api.applySaved(cur, saved).vars }
      return
    }
    const env = store.environments.find((e) => e.id === envId)
    if (env) store.environments = store.environments.map((e) => (e.id === env.id ? api.applySaved(e, saved) : e))
  }
  handle('api:send', async (req, envId, colId) => {
    const store = api.loadStore()
    const res = await api.sendRequest(req as ApiRequest, apiVars(store, envId, colId), { cookies: store.cookies !== false })
    keepSaved(store, envId, res.saved)
    store.history = [{ at: Date.now(), method: (req as ApiRequest).method, url: res.url, status: res.status, ms: res.ms, request: req as ApiRequest }, ...store.history].slice(0, 50)
    api.saveStore(store)
    return res
  })
  handle('api:speed', async (req, envId, colId, n) => {
    const vars = apiVars(api.loadStore(), envId, colId)
    return jobs.run(`Timing ${(req as ApiRequest).name}`, (u) => lab.speedRun(api.sendRequest, req as ApiRequest, vars, api.buildUrl(req as ApiRequest, vars), Number(n), (d, of) => u(Math.round((d / of) * 100), `${d} of ${of} sent`)))
  })
  handle('api:safety', async (req, envId, colId) => {
    const r = req as ApiRequest
    if (!lab.readsOnly(r)) throw new ValidationError('The safety look repeats the request a few times, so it only works on GET requests.')
    return jobs.run(`Looking at ${r.name}`, () => lab.safetyCheck(api.sendRequest, r, apiVars(api.loadStore(), envId, colId)))
  })
  const scanSetup = (colId: unknown, envId: unknown) => {
    const store = api.loadStore()
    const collection = store.collections.find((c) => c.id === colId)
    if (!collection) throw new ValidationError('That collection is no longer there.')
    return { store, collection, vars: apiVars(store, envId, colId) }
  }
  handle('api:scan-hosts', (colId, envId) => {
    const s = scanSetup(colId, envId)
    return apiscan.outsideHosts(s.collection, s.vars)
  })
  handle('api:scan', async (o) => {
    const s = scanSetup(o?.collection, o?.env)
    if (apiscan.outsideHosts(s.collection, s.vars).length && o.authorized !== true) throw new ValidationError('Tick the box first: only APIs you own or may test.')
    return jobs.run(`Testing ${s.collection.name}`, async (update) => {
      const r = await apiscan.runApiScan({
        collection: s.collection,
        vars: s.vars,
        varsB: o.envB ? apiVars(s.store, o.envB, o.collection) : undefined,
        from: o.from === 'inside' ? 'inside' : 'outside',
        envName: s.store.environments.find((e) => e.id === o.env)?.name,
        send: api.sendRequest,
        say: (t) => update(null, t)
      })
      apiscan.saveApiScan(r)
      activity.push(r.findings.length ? 'info' : 'success', `Tested the API ${r.name}`, `${r.findings.length} ${r.findings.length === 1 ? 'thing' : 'things'} to look at.`)
      return r
    })
  })
  handle('api:scans', () => apiscan.listApiScans())
  handle('api:scan-delete', (id) => {
    apiscan.deleteApiScan(String(id))
    return apiscan.listApiScans()
  })
  handle('api:scan-export', async (id, kind) => {
    const html = apiscan.apiReportFile(String(id))
    const ext = kind === 'docx' ? 'docx' : 'pdf'
    const to = await dialog.showSaveDialog(mainWindow!, { title: 'Save the report', defaultPath: join(app.getPath('downloads'), `API security test.${ext}`) })
    if (to.canceled || !to.filePath) return null
    if (ext === 'docx') await omega.htmlToDocx(html, to.filePath)
    else await htmlToPdf(html, to.filePath)
    shell.showItemInFolder(to.filePath)
    return to.filePath
  })
  handle('api:suggest', (res) => lab.suggestTests(res))
  handle('api:changes', (before, after) => {
    const parse = (t: unknown): unknown => {
      try {
        return JSON.parse(String(t))
      } catch {
        return String(t).slice(0, 200_000)
      }
    }
    return lab.diffJson(parse(before), parse(after))
  })
  handle('api:docs', async (colId) => {
    const col = api.loadStore().collections.find((c) => c.id === colId)
    if (!col) throw new ValidationError('That collection is no longer there.')
    const res = await dialog.showSaveDialog(mainWindow!, { title: `Documentation for ${col.name}`, defaultPath: join(app.getPath('downloads'), `${col.name.replace(/[^\w .-]/g, '')}.md`), filters: [{ name: 'Markdown', extensions: ['md'] }] })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, lab.docsMarkdown(col))
    return res.filePath
  })
  handle('api:run', async (colId, envId, folder) => {
    const store = api.loadStore()
    const col = store.collections.find((c) => c.id === colId)
    if (!col) throw new ValidationError('That collection is no longer there.')
    const list = col.requests.filter((r) => !folder || r.folder === folder || (r.folder ?? '').startsWith(`${folder}/`))
    const results: ApiRunResult[] = []
    await jobs.run(`Running ${col.name}`, async (update) => {
      for (const [i, r] of list.entries()) {
        update(Math.round((i / Math.max(1, list.length)) * 100), `${i + 1} of ${list.length}: ${r.name}`)
        try {
          const res = await api.sendRequest(r, apiVars(store, envId, colId))
          keepSaved(store, envId, res.saved)
          results.push({ id: r.id, name: r.name, status: res.status, ms: res.ms, tests: res.tests, error: null })
        } catch (err) {
          results.push({ id: r.id, name: r.name, status: null, ms: 0, tests: [], error: (err as Error).message })
        }
      }
    })
    api.saveStore(store)
    return results
  })
  handle('api:export', async (colId) => {
    const col = api.loadStore().collections.find((c) => c.id === colId)
    if (!col) throw new ValidationError('That collection is no longer there.')
    const res = await dialog.showSaveDialog(mainWindow!, {
      title: `Export ${col.name}`,
      defaultPath: join(homedir(), 'Downloads', `${col.name.replace(/[^\w .-]/g, '')}.postman_collection.json`),
      filters: [{ name: 'Postman collection', extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, JSON.stringify(api.toPostman(col), null, 2))
    return res.filePath
  })
  handle('api:site-envs', () => {
    const store = api.loadStore()
    return listSites().map((x) => siteEnv(x, store))
  })
  handle('api:from-site', (name) => {
    const site = siteByName(name)
    const routes = apiRoutes.findRoutes(site.path)
    const fromSpec = apiRoutes.openApiInProject(site.path)
    if (!routes.length && !fromSpec) throw new ValidationError(`No routes were found in ${site.name}'s code. Laramac reads Laravel, Next.js, Express, Fastify, Hono, NestJS, FastAPI and Flask routes, and OpenAPI files.`)
    const col = fromSpec && fromSpec.requests.length >= routes.length ? { ...fromSpec, name: `${site.name} (OpenAPI)` } : apiRoutes.collectionFromRoutes(`${site.name} routes`, routes)
    const store = api.loadStore()
    store.collections = [...store.collections, col]
    store.activeEnv = `site:${site.name}`
    api.saveStore(store)
    activity.push('success', `Made ${col.name}`, `${col.requests.length} requests from the code. Its environment is ${site.name}.`)
    return col
  })
  handle('api:cookies', () => api.cookieList())
  handle('api:clear-cookies', () => api.clearCookies())
  handle('api:code', (req, envId, colId, lang) => {
    if (!['curl', 'fetch', 'axios', 'php', 'laravel', 'python', 'go', 'httpie'].includes(String(lang))) throw new ValidationError('Unknown language.')
    return api.toCode(req as ApiRequest, apiVars(api.loadStore(), envId, colId), lang as 'curl')
  })
  handle('api:import', (text) => {
    if (typeof text !== 'string' || text.length > 20_000_000) throw new ValidationError('That is too large to import.')
    return api.importText(text)
  })
  handle('api:import-file', async () => {
    const res = await dialog.showOpenDialog(mainWindow!, { title: 'Import requests', properties: ['openFile'], filters: [{ name: 'Postman, Insomnia or OpenAPI', extensions: ['json'] }] })
    if (res.canceled || !res.filePaths[0]) return null
    return api.importText(readFileSync(res.filePaths[0], 'utf8'))
  })
  handle('deploy:run', async (path, target, force, passphrase) => {
    const p = sitePath(path)
    const site = scanSites().find((x) => x.path === p)!
    const clean = cleanSiteConfig({ deploy: target }).deploy!
    const srv = ssh.listServers().find((x) => x.id === clean.serverId)
    if (!srv) throw new ValidationError('That server is no longer saved.')
    setSiteConfig(site.name, { deploy: clean })
    const result = await jobs.run(`Deploying ${site.name} to ${srv.name}`, async (update) => {
      update(null, `Connecting to ${srv.name}`)
      const fs = await ssh.openFs(srv.id, typeof passphrase === 'string' ? passphrase : null, keychain)
      try {
        return await deploy(fs, p, clean.remotePath, { force: force === true, excludes: clean.excludes }, update)
      } finally {
        fs.close()
      }
    })
    activity.push('success', `${site.name} deployed to ${srv.name}`, `${result.uploaded} files sent, ${result.skipped} already up to date`)
    return result
  })
  handle('clipboard:read', async () => String(await clipboard.readText()).slice(0, 1_000_000))
  handle('clipboard:write', (text) => {
    if (typeof text !== 'string' || text.length > 1_000_000) throw new ValidationError('Invalid text.')
    clipboard.writeText(text)
  })

  // ---- MCP: Claude Code and other agents
  const serviceIds = services.list().map((x) => x.id)
  const str = (v: unknown, what: string): string => {
    if (typeof v !== 'string' || !v.trim()) throw new Error(`${what} is required.`)
    return v.trim()
  }
  const siteNamed = (name: unknown): SiteInfo => {
    const n = str(name, 'site')
    const site = scanSites().find((x) => x.name === n || x.domain === n)
    if (!site) throw new Error(`No site called ${n}. Use list_sites to see them.`)
    return site
  }
  const svcId = (v: unknown): ServiceId => {
    const id = str(v, 'service') as ServiceId
    if (!serviceIds.includes(id)) throw new Error(`Unknown service. Use one of: ${serviceIds.join(', ')}.`)
    return id
  }
  const engineArg = (v: unknown): 'mysql' | 'mariadb' => (v === 'mariadb' ? 'mariadb' : 'mysql')
  const mcpTools: McpTool[] = [
    {
      name: 'start_code_review',
      description: 'Starts a read-only security code review of a local site with Laramac (Claude Code, Claude Code on the local model, Codex, Gemini CLI, CodeRabbit or the local model), with Laramac’s own scanners first. Returns when the report is ready; read it with read_code_review.',
      inputSchema: { type: 'object', properties: { site: { type: 'string' }, reviewer: { type: 'string', enum: ['claude', 'claude-local', 'codex', 'gemini', 'coderabbit', 'model'] }, focus: { type: 'string', enum: ['security', 'bugs', 'all'] } }, required: ['site'] },
      writes: true,
      run: async (a) => {
        const site = siteByName(String(a.site))
        const st = getSettings()
        const reviewer = (['claude', 'claude-local', 'codex', 'gemini', 'coderabbit', 'model'] as const).includes(a.reviewer as never) ? (a.reviewer as ReviewerKind) : 'claude-local'
        const focus = (['security', 'bugs', 'all'] as const).includes(a.focus as never) ? (a.focus as ReviewFocus) : 'security'
        const server = models.chosenLocal()
        const r = await jobs.run(`Reviewing ${site.name}`, (u) => review.runReview({ root: site.path, name: site.name, reviewer, focus, modelName: st.llm.model, local: server, scanners: true }, u))
        return { id: r.id, counts: r.counts, keysInFiles: r.secrets.length, report: r.markdown.slice(0, 60000) }
      }
    },
    {
      name: 'list_code_reviews',
      description: 'Lists the code reviews Laramac has kept, newest first, with their findings by severity.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => review.listReviews()
    },
    {
      name: 'read_code_review',
      description: 'Reads one code review report (Markdown) by its id.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: async (a) => review.readReview(String(a.id)).slice(0, 80000)
    },
    {
      name: 'start_recon',
      description: 'Starts read-only recon of a domain the user owns or may assess: subdomains (certificate logs, subfinder, Wayback), DNS and takeover hints, live hosts and technologies, JavaScript source maps, endpoints and keys, and exposed files. Nothing is attacked. The user must have confirmed permission for domains that are not local. Returns the recon id; read it with read_recon.',
      inputSchema: { type: 'object', properties: { domain: { type: 'string' }, depth: { type: 'string', enum: ['passive', 'standard', 'deep'] }, authorized: { type: 'boolean', description: 'The user confirmed they own the domain or have written permission.' } }, required: ['domain', 'authorized'] },
      writes: true,
      run: async (a) => recon.startRecon({ target: String(a.domain), depth: (['passive', 'standard', 'deep'] as const).includes(a.depth as never) ? (a.depth as ReconRequest['depth']) : 'standard', reviewer: 'none', authorized: a.authorized === true }, (i) => send('recon:changed', i), (id, text) => send('recon:line', { id, text })).id
    },
    {
      name: 'list_recon',
      description: 'Lists the recon sessions Laramac has kept, with their status and findings by severity.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => recon.listRecon()
    },
    {
      name: 'read_recon',
      description: 'Reads one recon session: steps, hosts, JavaScript (source maps, endpoints, masked keys), parameters and findings.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: async (a) => {
        const d = recon.reconDetail(String(a.id))
        return { ...d, hosts: d.hosts.slice(0, 300), js: d.js.slice(0, 200), endpoints: d.endpoints.slice(0, 500) }
      }
    },
    {
      name: 'list_sites',
      description: 'Lists the local sites: name, URL, folder, project type, PHP version and the database each one uses.',
      inputSchema: { type: 'object', properties: {} },
      run: async () =>
        scanSites().map((x) => ({
          name: x.name,
          url: x.secure ? x.httpsUrl : x.url,
          path: x.path,
          kind: x.kind,
          php: x.php,
          database: snapshots.detectSiteDatabase(x.path),
          publicUrl: x.shareUrl ?? null
        }))
    },
    {
      name: 'list_services',
      description: 'Lists Apache, Nginx, PHP, MySQL, MariaDB, PostgreSQL, Redis and the other services with their status, port and version.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => services.list().map(({ id, name, status, port, version, error, connection }) => ({ id, name, status, port, version, connection, error }))
    },
    {
      name: 'start_service',
      description: 'Starts a service, for example mysql or apache.',
      inputSchema: { type: 'object', properties: { service: { type: 'string', description: 'Service id from list_services' } }, required: ['service'] },
      writes: true,
      run: async (a) => {
        const id = svcId(a.service)
        await services.start(id)
        send('services:changed', services.list())
        return services.list().find((x) => x.id === id)
      }
    },
    {
      name: 'stop_service',
      description: 'Stops a service.',
      inputSchema: { type: 'object', properties: { service: { type: 'string' } }, required: ['service'] },
      writes: true,
      run: async (a) => {
        const id = svcId(a.service)
        await services.stop(id)
        send('services:changed', services.list())
        return services.list().find((x) => x.id === id)
      }
    },
    {
      name: 'set_site_php',
      description: 'Sets the PHP version a site runs on. Use list_php_versions to see what is installed.',
      inputSchema: { type: 'object', properties: { site: { type: 'string' }, version: { type: 'string', description: 'Minor version such as 8.4' } }, required: ['site', 'version'] },
      writes: true,
      run: async (a) => {
        const site = siteNamed(a.site)
        const php = assertMinor(str(a.version, 'version'))
        if (!installedMinors().includes(php)) throw new Error(`PHP ${php} is not installed. Installed: ${installedMinors().join(', ')}.`)
        setSiteConfig(site.name, { php })
        notifySitesChanged()
        return `${site.name} now runs on PHP ${php}.`
      }
    },
    {
      name: 'list_php_versions',
      description: 'Lists installed PHP versions and the default.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => ({ installed: installedMinors(), default: defaultMinor() })
    },
    {
      name: 'list_databases',
      description: 'Lists MySQL and MariaDB databases with their tables, rows and size.',
      inputSchema: { type: 'object', properties: {} },
      run: () => listAllDbs()
    },
    {
      name: 'create_database',
      description: 'Creates an empty database (utf8mb4).',
      inputSchema: { type: 'object', properties: { name: { type: 'string' }, engine: { type: 'string', enum: ['mysql', 'mariadb'] } }, required: ['name'] },
      writes: true,
      run: async (a) => {
        await dbadmin.createDatabase(dbTarget(engineArg(a.engine)), dbadmin.checkName(str(a.name, 'name')))
        return `Created ${a.name}. Connect as root with no password on 127.0.0.1:${engineArg(a.engine) === 'mysql' ? 3306 : 3307}.`
      }
    },
    {
      name: 'query_database',
      description: 'Runs one read-only SQL statement (SELECT, SHOW, DESCRIBE or EXPLAIN) and returns up to 200 rows.',
      inputSchema: {
        type: 'object',
        properties: { database: { type: 'string' }, sql: { type: 'string' }, engine: { type: 'string', enum: ['mysql', 'mariadb'] } },
        required: ['database', 'sql']
      },
      run: (a) => dbadmin.readOnlyQuery(dbTarget(engineArg(a.engine)), str(a.database, 'database'), str(a.sql, 'sql'))
    },
    {
      name: 'snapshot_site',
      description: "Saves a snapshot of a site's files and database, to come back to later.",
      inputSchema: { type: 'object', properties: { site: { type: 'string' }, note: { type: 'string' } }, required: ['site'] },
      writes: true,
      run: async (a) => {
        const site = siteNamed(a.site)
        const snap = await snapshots.createSnapshot(site.path, typeof a.note === 'string' ? a.note : 'Saved by an AI tool', snapDeps)
        activity.push('success', `Snapshot of ${site.name} saved`, snap.note)
        return snap
      }
    },
    {
      name: 'list_snapshots',
      description: 'Lists the snapshots of a site.',
      inputSchema: { type: 'object', properties: { site: { type: 'string' } }, required: ['site'] },
      run: async (a) => snapshots.listSnapshots(siteNamed(a.site).path)
    },
    {
      name: 'start_dev_server',
      description: "Starts a site's own dev server (Vite, Next.js, Django, dotnet watch...) so it answers at its .test address.",
      inputSchema: { type: 'object', properties: { site: { type: 'string' } }, required: ['site'] },
      run: async (a) => {
        const site = siteByName(str(a.site, 'site'))
        const cfg = getSettings().siteConfig[site.name]?.dev
        if (!cfg) throw new Error(`${site.name} has no dev server set up.`)
        await startDev(site, cfg)
        notifySitesChanged()
        return `${site.name} dev server is running at ${site.url} (port ${cfg.port}).`
      }
    },
    {
      name: 'stop_dev_server',
      description: "Stops a site's dev server.",
      inputSchema: { type: 'object', properties: { site: { type: 'string' } }, required: ['site'] },
      run: async (a) => {
        const site = siteByName(str(a.site, 'site'))
        await stopDev(site.name)
        notifySitesChanged()
        return `${site.name} dev server stopped.`
      }
    },
    {
      name: 'read_log',
      description: 'Returns the last lines of a log, such as apache-error.log, php-8.4-error.log or mysql-error.log. Call with no name to list the logs.',
      inputSchema: { type: 'object', properties: { name: { type: 'string' }, lines: { type: 'number' } } },
      run: async (a) => {
        const logs = readdirSync(dirs.logs()).filter((n) => /^[A-Za-z0-9._-]+\.log$/.test(n))
        if (!a.name) return { logs }
        const name = str(a.name, 'name')
        if (!logs.includes(name)) throw new Error(`No log called ${name}. Available: ${logs.join(', ')}.`)
        const n = Math.min(500, Math.max(1, Number(a.lines) || 100))
        return tailFile(join(dirs.logs(), name), n)
      }
    }
  ]

  let mcpServer: import('http').Server | null = null
  let mcpError: string | null = null
  const startMcp = async (): Promise<void> => {
    if (mcpServer) return
    try {
      mcpServer = await startMcpServer({ tools: mcpTools, version: app.getVersion(), onCall: (name) => activity.push('info', `AI tool used ${name.replace(/_/g, ' ')}`) })
      mcpError = null
    } catch (err) {
      mcpError = `Could not listen on port ${MCP_PORT}: ${(err as Error).message}`
    }
  }
  const stopMcp = (): void => {
    mcpServer?.close()
    mcpServer = null
  }
  const claudeMcp = async (): Promise<McpStatus['claude']> => {
    const claude = findCli(['claude'])
    if (!claude) return 'not-installed'
    return new Promise((resolve) =>
      execFile(claude, ['mcp', 'get', 'laramac'], { timeout: 10000 }, (err, out) => resolve(!err && /127\.0\.0\.1:\d+\/mcp/.test(String(out)) ? 'connected' : 'not-connected'))
    )
  }
  const mcpStatus = async (): Promise<McpStatus> => ({
    enabled: getSettings().mcpEnabled,
    running: !!mcpServer,
    url: mcpUrl(),
    command: `claude mcp add --transport http --scope user laramac ${mcpUrl()} --header "Authorization: Bearer ${mcpToken()}"`,
    claude: await claudeMcp(),
    error: mcpError
  })
  if (getSettings().mcpEnabled) void startMcp()
  handle('mcp:status', () => mcpStatus())
  handle('mcp:enable', async (on) => {
    setSettings({ mcpEnabled: on === true })
    if (on === true) await startMcp()
    else stopMcp()
    return mcpStatus()
  })
  handle('mcp:connect', async () => {
    const claude = findCli(['claude'])
    if (!claude) throw new Error('Install Claude Code first. It is under AI tools.')
    setSettings({ mcpEnabled: true })
    await startMcp()
    const run = (args: string[]): Promise<void> =>
      new Promise((resolve, reject) => execFile(claude, args, { timeout: 20000 }, (err, _o, stderr) => (err ? reject(new Error(String(stderr || err.message).trim())) : resolve())))
    await run(['mcp', 'remove', 'laramac', '--scope', 'user']).catch(() => undefined)
    await run(['mcp', 'add', '--transport', 'http', '--scope', 'user', 'laramac', mcpUrl(), '--header', `Authorization: Bearer ${mcpToken()}`])
    activity.push('success', 'Claude Code is connected to Laramac', 'Ask it to start services, create databases or take snapshots.')
    return mcpStatus()
  })

  // ---- Claude everywhere: Claude Code, claudelm, the Claude app, skills
  let lastContext: ClaudeSetupStatus['context'] = null
  const claudeStatus = async (notes: string[] = []): Promise<ClaudeSetupStatus> => ({
    claudeCode: !!findCli(['claude']),
    mcpClaudeCode: await claudeMcp(),
    desktopApp: desktopAppInstalled(),
    desktopConnected: desktopConnected(),
    skills: installedForClaude('laramac'),
    claudeLm: claudeLmInstalled(),
    model: getSettings().llm.model || null,
    inPath: cli.cliInPath(),
    context: lastContext,
    notes
  })
  const writeClaudeLm = (): boolean => {
    const st = getSettings()
    const claude = findCli(['claude'])
    if (!claude || !st.llm.model || !st.llm.baseUrl) return false
    installClaudeLm(claudeLmConfigFor({ claude, baseUrl: st.llm.baseUrl, model: st.llm.model, plugins: review.ensurePlugins() }), process.execPath, true)
    return true
  }
  const checkContext = async (): Promise<void> => {
    const st = getSettings()
    if (!st.llm.model || !st.llm.baseUrl) return
    const r = await ensureLmContext(st.llm.baseUrl, st.llm.model)
    lastContext = { ok: r.ok, after: r.after, max: r.max, note: r.note }
  }
  // 0.21 wrote claude-lm; move people to claudelm on their own.
  if (existsSync(join(dirs.bin(), 'claude-lm'))) {
    try {
      writeClaudeLm()
    } catch {
      // Set up Claude everywhere again fixes it.
    }
  }
  handle('claude:status', () => claudeStatus())
  handle('claude:lm-context', async () => {
    await jobs.run('Checking the model in LM Studio', () => checkContext())
    return claudeStatus()
  })
  handle('claude:setup', async (o) => {
    const notes: string[] = []
    const opts = (o ?? {}) as { lmToken?: unknown }
    await jobs.run('Setting up Claude everywhere', async (update) => {
      if (!findCli(['claude'])) {
        update(5, 'Installing Claude Code')
        await installClaudeCode()
        await refreshLoginShellPaths(true)
      }
      const claude = findCli(['claude'])
      if (!claude) throw new Error('Claude Code could not be installed. Install it from claude.com/claude-code, then try again.')
      update(20, 'Letting Claude use Laramac')
      setSettings({ mcpEnabled: true })
      await startMcp()
      const run = (args: string[]): Promise<void> =>
        new Promise((resolve, reject) => execFile(claude, args, { timeout: 20000, env: { ...process.env, ...runtimeEnv() } }, (err, _o, stderr) => (err ? reject(new Error(String(stderr || err.message).trim())) : resolve())))
      await run(['mcp', 'remove', 'laramac', '--scope', 'user']).catch(() => undefined)
      await run(['mcp', 'add', '--transport', 'http', '--scope', 'user', 'laramac', mcpUrl(), '--header', `Authorization: Bearer ${mcpToken()}`]).catch((e) => void notes.push(`Claude Code: ${(e as Error).message}`))
      update(40, 'Installing the security skills')
      installForClaude('laramac')
      if (desktopAppInstalled()) {
        update(55, 'Connecting the Claude app')
        connectClaudeDesktop(mcpUrl(), join(dirs.root(), 'mcp-token'))
      } else notes.push('The Claude desktop app is not installed, so it was skipped. Get it at claude.ai/download.')
      update(70, 'Adding the commands to Terminal')
      cli.installCli(process.execPath)
      cli.addToPath()
      if (typeof opts.lmToken === 'string') await storeLmToken(opts.lmToken.trim())
      if (writeClaudeLm()) {
        update(85, 'Checking the model in LM Studio')
        await checkContext().catch(() => undefined)
      } else notes.push('claudelm needs a model: choose one from LM Studio in the Assistant, then run this again.')
    })
    activity.push('success', 'Claude is set up everywhere', 'claude, claudelm and the Claude app can use Laramac and its skills. Restart the Claude app to see it.')
    return claudeStatus(notes)
  })
  handle('claude:open-lm', async (name) => {
    if (!claudeLmInstalled().installed) throw new ValidationError('Set up Claude everywhere first, in AI tools.')
    const dir = typeof name === 'string' && name ? siteByName(name).path : getSettings().wwwPath
    await openTerminal(dir, 'claudelm')
  })
  // Free LLM API was removed in 1.9.0: clear what older versions set up, and stop pointing at it.
  if (removeClaudeFree() || models.listServers().some((x) => x.name === 'Free LLM API')) {
    const old = models.listServers().find((x) => x.name === 'Free LLM API')
    if (old) {
      if (getSettings().llm.baseUrl === old.baseUrl) setSettings({ llm: { ...getSettings().llm, model: '' } })
      models.deleteServer(old.id)
    }
  }
  // ---- Site tools: requests, workers, tests, Compose, debugging, other devices, hosting
  const siteCmdEnv = (site: SiteInfo): NodeJS.ProcessEnv => {
    const minor = site.php ?? defaultMinor()
    const env = nodes.siteRuntimeEnv(site.path, getSettings().siteConfig[site.name]?.node)
    // php and composer in commands resolve to the site's own PHP.
    if (minor) env.PATH = `${dirname(phpBinary(minor))}:${env.PATH ?? ''}`
    return env
  }
  handle('site:requests', (name) => {
    const site = siteByName(name)
    const logs = [join(dirs.logs(), 'nginx-access.log'), join(dirs.logs(), 'apache-access.log')]
    const text = logs.filter((f) => existsSync(f)).map((f) => tailFile(f, 20000)).join('\n')
    return tools.siteRequests(text, [site.domain, ...site.aliases])
  })
  handle('site:cors', async (name, on) => {
    const site = siteByName(name)
    setSiteConfig(site.name, { cors: on === true ? true : undefined })
    await services.reloadWeb()
    activity.push('info', on === true ? `${site.name} answers cross-origin requests` : `${site.name} no longer answers cross-origin requests`, on === true ? `Pages on localhost and .${getSettings().tld} addresses may call it, with cookies. Nothing on the internet can.` : '')
    notifySitesChanged()
    return on === true
  })
  handle('site:lan', (name) => {
    const site = siteByName(name)
    const st = getSettings()
    const folder = site.path.split('/').pop()!
    const port = st.httpPort === 80 ? '' : `:${st.httpPort}`
    const urls = st.allowLan && st.hostLocalhostFolders ? tools.lanAddresses().map((ip) => `http://${ip}${port}/${encodeURIComponent(folder)}/`) : []
    return { urls, allowLan: st.allowLan, folders: st.hostLocalhostFolders, share: site.shareUrl ?? null }
  })
  // Workers
  const workerList = (site: SiteInfo): { suggested: WorkerConfig[]; configured: WorkerConfig[]; running: string[] } => {
    const configured = getSettings().siteConfig[site.name]?.workers ?? []
    const suggested = tools.suggestWorkers(site).filter((w) => !configured.some((c) => c.id === w.id))
    return { suggested, configured, running: configured.filter((w) => workerRunning(site.name, w.id)).map((w) => w.id) }
  }
  handle('workers:list', (name) => workerList(siteByName(name)))
  handle('workers:save', (name, list) => {
    const site = siteByName(name)
    if (!Array.isArray(list) || list.length > 20) throw new ValidationError('Up to 20 workers per site.')
    const clean: WorkerConfig[] = list.map((w) => {
      const x = w as Partial<WorkerConfig>
      if (typeof x.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(x.id) || typeof x.name !== 'string') throw new ValidationError('Each worker needs a name.')
      try {
        return { id: x.id, name: x.name.slice(0, 60), command: tools.checkCommand(x.command), auto: x.auto === true }
      } catch (e) {
        throw new ValidationError((e as Error).message)
      }
    })
    setSiteConfig(site.name, { workers: clean })
    return workerList(site)
  })
  // ---- Commands: scripts in the project, the project's own scripts, and your saved commands.
  const uvBin = (): string | null => {
    const p = join(runtimesRoot(), 'uv', 'bin', 'uv')
    return existsSync(p) ? p : null
  }
  const commandsInfo = (site: SiteInfo): CommandsInfo => {
    const saved = getSettings().siteConfig[site.name]?.commands ?? []
    const all = lastRuns()
    const last = Object.fromEntries(saved.filter((c) => all[`${site.name}:${c.id}`]).map((c) => [c.id, all[`${site.name}:${c.id}`]]))
    return { saved, found: findCommands(site.path), folders: listFolders(site.path), runs: siteRuns(site.name), last }
  }
  const folderIn = (site: SiteInfo, cwd: unknown): string => {
    if (typeof cwd !== 'string' || !cwd.trim()) return site.path
    const p = resolve(site.path, cwd.replace(/^\/+/, ''))
    if (!(p === site.path || p.startsWith(site.path + sep)) || !existsSync(p)) throw new ValidationError('That folder is not inside the site.')
    return p
  }
  onRunEvent((e) => (e.kind === 'data' ? send('cmd:data', { id: e.id, data: e.data }) : send('cmd:exit', { id: e.id, code: e.code })))
  // The free profiler (Xdebug's), off unless switched on.
  const profileHosts = (site: SiteInfoT): string[] => [site.domain, ...site.aliases]
  const profilerInfo = (site: SiteInfoT): ProfilerInfo => ({
    on: !!getSettings().profiler,
    php: !!site.php,
    ready: !!site.php && existsSync(xdebugPath(site.php)),
    items: profiler.listProfiles(profileHosts(site))
  })
  handle('profiler:info', (name) => profilerInfo(siteByName(name)))
  handle('profiler:set', async (on, name) => {
    if (on) {
      for (const m of installedMinors().filter((m) => !existsSync(xdebugPath(m)))) {
        await jobs.run(`Adding Xdebug to PHP ${m}`, () => ensureXdebug(m)).catch((err) => activity.push('error', `Xdebug for PHP ${m}`, (err as Error).message.slice(0, 200)))
      }
      if (!installedMinors().some((m) => existsSync(xdebugPath(m)))) throw new ValidationError('The profiler needs Xdebug, which is not ready for your PHP versions yet. Laramac’s PHP builds add it within a day; try again tomorrow.')
      mkdirSync(profiler.profilesDir(), { recursive: true })
    }
    setSettings({ profiler: !!on })
    await restartPhp()
    activity.push('info', on ? 'The profiler is on' : 'The profiler is off', on ? 'Pages are profiled only when you ask, so the rest stay fast.' : 'PHP runs at full speed again.')
    return typeof name === 'string' && name ? profilerInfo(siteByName(name)) : null
  })
  handle('profiler:run', async (name, path) => {
    const site = siteByName(name)
    if (!getSettings().profiler) throw new ValidationError('Switch the profiler on first.')
    if (!site.php) throw new ValidationError('This site does not run on PHP, so there is nothing to profile.')
    const p = typeof path === 'string' ? path.trim() : '/'
    if (p.length > 2000 || !/^\/[^\s]*$/.test(p || '/')) throw new ValidationError('Enter a path on this site, like / or /dashboard.')
    const r = await jobs.run(`Profiling ${site.domain}${p || '/'}`, () => profiler.profilePage(site.secure ? site.httpsUrl : site.url, p || '/', profileHosts(site))).catch((err) => {
      throw new ValidationError(`The page did not load: ${(err as Error).message}`)
    })
    if (!r?.file) return { file: '', status: r?.status ?? 0, report: null }
    return { file: r.file, status: r.status, report: await profiler.readProfile(profiler.profileFile(r.file)!) }
  })
  handle('profiler:read', async (name, file) => {
    const site = siteByName(name)
    const ok = profiler.listProfiles(profileHosts(site)).some((x) => x.file === file)
    const p = ok ? profiler.profileFile(String(file)) : null
    if (!p) throw new ValidationError('That profile is gone.')
    return profiler.readProfile(p)
  })
  handle('profiler:clear', (name) => {
    const site = siteByName(name)
    for (const x of profiler.listProfiles(profileHosts(site))) {
      const p = profiler.profileFile(x.file)
      if (p) rmSync(p, { force: true })
    }
    return profilerInfo(site)
  })
  handle('cmd:list', (name) => commandsInfo(siteByName(name)))
  handle('cmd:save', (name, list) => {
    const site = siteByName(name)
    let clean
    try {
      clean = cleanSaved(list)
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
    setSiteConfig(site.name, { commands: clean })
    return commandsInfo(site)
  })
  handle('cmd:run', (name, req) => {
    const site = siteByName(name)
    const r = (req ?? {}) as { text?: unknown; argv?: unknown; savedId?: unknown; cwd?: unknown; cols?: unknown; rows?: unknown }
    let argv: string[]
    let label: string
    let savedId: string | undefined
    let cwd = r.cwd
    if (typeof r.savedId === 'string') {
      const c = (getSettings().siteConfig[site.name]?.commands ?? []).find((x) => x.id === r.savedId)
      if (!c) throw new ValidationError('That command is not saved any more.')
      argv = c.argv
      label = c.name
      savedId = c.id
      cwd = c.cwd
    } else if (typeof r.text === 'string') {
      try {
        argv = splitCommand(r.text)
      } catch (e) {
        throw new ValidationError((e as Error).message)
      }
      label = joinCommand(argv)
    } else if (Array.isArray(r.argv) && r.argv.length && r.argv.every((w) => typeof w === 'string')) {
      argv = r.argv as string[]
      label = joinCommand(argv)
    } else throw new ValidationError('Choose a command to run.')
    const n = (v: unknown, d: number, max: number): number => (typeof v === 'number' && v >= 10 && v <= max ? Math.floor(v) : d)
    const id = startRun({ site: site.name, name: label, argv, cwd: folderIn(site, cwd), env: siteCmdEnv(site), cols: n(r.cols, 120, 500), rows: n(r.rows, 32, 200), savedId, uv: uvBin() })
    return { id, name: label }
  })
  handle('cmd:input', (id, text) => {
    if (typeof id === 'string' && typeof text === 'string' && text.length < 100_000) inputRun(id, text)
  })
  handle('cmd:stop', (id) => {
    if (typeof id === 'string') stopRun(id)
  })
  handle('cmd:output', (id) => (typeof id === 'string' ? runOutput(id) : ''))
  handle('cmd:terminal', async (name, text) => {
    const site = siteByName(name)
    // Your Terminal, in the site's folder; the command is copied for you to paste, so nothing runs by itself.
    if (typeof text === 'string' && text.trim()) clipboard.writeText(text.trim().slice(0, 4000))
    await openTerminal(site.path)
  })
  // Scheduled commands, checked every half minute while Laramac is open.
  setInterval(() => {
    const now = Date.now()
    const all = lastRuns()
    for (const site of listSites()) {
      for (const c of getSettings().siteConfig[site.name]?.commands ?? []) {
        if (!c.schedule || isRunning(site.name, c.name)) continue
        if (!isDue(c.schedule, all[`${site.name}:${c.id}`]?.at ?? 0, now)) continue
        try {
          startRun({ site: site.name, name: c.name, argv: c.argv, cwd: folderIn(site, c.cwd), env: siteCmdEnv(site), savedId: c.id, scheduled: true, uv: uvBin() })
        } catch {
          // A folder that is gone: the next check tries again.
        }
      }
    }
  }, 30_000)

  handle('workers:start', async (name, id) => {
    const site = siteByName(name)
    const w = (getSettings().siteConfig[site.name]?.workers ?? []).find((x) => x.id === id)
    if (!w) throw new ValidationError('Add the worker first.')
    await startWorker(site, w, siteCmdEnv(site)).catch((e) => {
      throw new ValidationError(`${w.name} stopped: ${(e as Error).message}. Its log says more.`)
    })
    activity.push('success', `${w.name} is running for ${site.name}`)
    return workerList(site)
  })
  handle('workers:stop', async (name, id) => {
    const site = siteByName(name)
    await stopWorker(site.name, String(id))
    return workerList(site)
  })
  handle('workers:logs', (name, id) => workerLogs(siteByName(name).name, String(id)))
  // Tests
  handle('tests:runners', (name) => tools.findTestRunners(siteByName(name)))
  handle('tests:run', async (name, id) => {
    const site = siteByName(name)
    const runner = tools.findTestRunners(site).find((r) => r.id === id)
    if (!runner) throw new ValidationError('That test runner was not found in this project.')
    const started = Date.now()
    let out = ''
    await jobs.run(`Running ${runner.name} for ${site.name}`, (update) =>
      runQuiet(runner.command, site.path, { ...siteCmdEnv(site), CI: '1', NO_COLOR: '1' }, (l) => {
        out += `${l}\n`
        if (out.length > 400_000) out = out.slice(-300_000)
        update(null, `${runner.name}: ${l.slice(0, 70)}`)
      }, 30 * 60_000).catch(() => undefined)
    )
    const summary = tools.summariseTests(out)
    activity.push(summary.failed ? 'error' : 'success', `${runner.name} for ${site.name}: ${summary.passed} passed${summary.failed ? `, ${summary.failed} failed` : ''}`)
    return { summary, output: out.slice(-60_000), ms: Date.now() - started }
  })
  // Docker Compose
  const dockerBin = (): string | null => findOnPath('docker', ['/usr/local/bin', '/opt/homebrew/bin', join(app.getPath('home'), '.orbstack', 'bin'), '/Applications/Docker.app/Contents/Resources/bin'])
  const compose = (site: SiteInfo, args: string[], timeout = 20 * 60_000): Promise<string> => {
    const docker = dockerBin()
    if (!docker) throw new ValidationError('Docker is not installed. Install OrbStack, Docker Desktop or Colima first.')
    return new Promise((resolve, reject) => execFile(docker, ['compose', ...args], { cwd: site.path, timeout, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...runtimeEnv() } }, (err, out, errOut) => (err ? reject(new ValidationError(String(errOut || err.message).trim().split('\n').slice(-2).join(' '))) : resolve(String(out)))))
  }
  handle('compose:status', async (name) => {
    const site = siteByName(name)
    const file = tools.composeFile(site.path)
    if (!file) return { file: null, docker: !!dockerBin(), services: [] }
    const services = dockerBin() ? tools.parseComposePs(await compose(site, ['ps', '--all', '--format', 'json'], 30000).catch(() => '')) : []
    return { file: file.split('/').pop()!, docker: !!dockerBin(), services }
  })
  handle('compose:up', async (name) => {
    const site = siteByName(name)
    await jobs.run(`Starting ${site.name}'s containers`, () => compose(site, ['up', '-d', '--remove-orphans']))
    activity.push('success', `${site.name}'s containers are up`)
  })
  handle('compose:down', async (name) => {
    const site = siteByName(name)
    await jobs.run(`Stopping ${site.name}'s containers`, () => compose(site, ['down']))
  })
  handle('compose:logs', (name) => compose(siteByName(name), ['logs', '--no-color', '--tail', '300'], 30000))
  // Debugging in the editor
  handle('site:debug-setup', async (name) => {
    const site = siteByName(name)
    if (!getSettings().xdebug) {
      for (const m of installedMinors()) await ensureXdebug(m).catch(() => false)
      if (!installedMinors().some((m) => existsSync(xdebugPath(m)))) throw new ValidationError('Xdebug is not ready for your PHP versions yet. Try again tomorrow, when Laramac’s PHP builds include it.')
      setSettings({ xdebug: true })
      await restartPhp()
    }
    const dir = join(site.path, '.vscode')
    const file = join(dir, 'launch.json')
    mkdirSync(dir, { recursive: true })
    try {
      writeFileSync(file, tools.mergeLaunchJson(existsSync(file) ? readFileSync(file, 'utf8') : null))
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
    activity.push('success', `Debugging is ready for ${site.name}`, 'Xdebug is on, and .vscode/launch.json has "Listen for Xdebug (Laramac)". In VS Code or Cursor, press F5, then load the page.')
  })
  // Hosting
  handle('hosting:set', (name, cfg, hook) => {
    const site = siteByName(name)
    const c = (cfg ?? {}) as HostingConfig
    if (!['forge', 'ploi', 'vercel', 'netlify', 'azure'].includes(c.kind)) throw new ValidationError('Choose where it is hosted.')
    if (c.kind === 'forge' || c.kind === 'ploi') {
      if (typeof hook === 'string' && hook.trim()) {
        try {
          setSecret(`deploy-hook-${site.name}`, tools.checkDeployHook(c.kind, hook))
        } catch (e) {
          throw new ValidationError((e as Error).message)
        }
      }
      if (!getSecret(`deploy-hook-${site.name}`)) throw new ValidationError('Paste the deploy hook address.')
    }
    const hosting: HostingConfig = { kind: c.kind, hookSaved: c.kind === 'forge' || c.kind === 'ploi', ...(c.kind === 'azure' ? { app: String(c.app ?? '').slice(0, 60), group: String(c.group ?? '').slice(0, 90) } : {}) }
    setSiteConfig(site.name, { hosting })
    return hosting
  })
  handle('hosting:deploy', async (name, prod) => {
    const site = siteByName(name)
    const h = getSettings().siteConfig[site.name]?.hosting
    if (!h) throw new ValidationError('Choose where it is hosted first.')
    if (h.kind === 'forge' || h.kind === 'ploi') {
      const hook = getSecret(`deploy-hook-${site.name}`)
      if (!hook) throw new ValidationError('Paste the deploy hook address again.')
      const res = await fetch(tools.checkDeployHook(h.kind, hook), { method: 'POST', signal: AbortSignal.timeout(30000) }).catch(() => null)
      if (!res || !res.ok) throw new ValidationError(`${h.kind === 'forge' ? 'Forge' : 'Ploi'} did not accept the deploy (${res?.status ?? 'no answer'}).`)
      activity.push('success', `${h.kind === 'forge' ? 'Forge' : 'Ploi'} is deploying ${site.name}`, 'Follow it on their site.')
      return 'started'
    }
    let cmd: string
    try {
      cmd = tools.hostingCommand(h.kind, { app: h.app, group: h.group, prod: prod === true })
    } catch (e) {
      throw new ValidationError((e as Error).message)
    }
    await openTerminal(site.path, cmd)
    return 'terminal'
  })
  // Database extras
  handle('db:scramble-plan', async (engine, name) => {
    const t = dbTarget(dbEngine(engine))
    const db = dbadmin.checkName(String(name))
    const cols = await dbadmin.readOnlyQuery(t, db, `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = '${db}'`, 20000)
    const ids = await dbadmin.readOnlyQuery(t, db, `SELECT table_name FROM information_schema.columns WHERE table_schema = '${db}' AND column_name = 'id'`, 5000)
    return tools.scramblePlan(cols.rows.map((r) => ({ table: r[0], column: r[1] })), new Set(ids.rows.map((r) => r[0])))
  })
  handle('db:scramble', async (engine, name, typed) => {
    const eng = dbEngine(engine)
    const db = dbadmin.checkName(String(name))
    if (typed !== db) throw new ValidationError(`Type ${db} to confirm.`)
    const t = dbTarget(eng)
    const cols = await dbadmin.readOnlyQuery(t, db, `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = '${db}'`, 20000)
    const ids = await dbadmin.readOnlyQuery(t, db, `SELECT table_name FROM information_schema.columns WHERE table_schema = '${db}' AND column_name = 'id'`, 5000)
    const plan = tools.scramblePlan(cols.rows.map((r) => ({ table: r[0], column: r[1] })), new Set(ids.rows.map((r) => r[0])))
    if (!plan.length) return 0
    await jobs.run(`Scrambling personal data in ${db}`, async (update) => {
      update(null, `Saving a backup of ${db} first`)
      await backupDatabase(eng, db)
      await dbadmin.execSql(t, db, plan.map((p) => p.sql).join('\n'))
    })
    activity.push('success', `Scrambled ${plan.length} columns in ${db}`, 'A backup was saved first, under Databases, Backups.')
    return plan.length
  })
  handle('db:schema-diff', async (engine, a, b) => {
    const t = dbTarget(dbEngine(engine))
    const read = async (db: string): Promise<Map<string, Map<string, string>>> => {
      const r = await dbadmin.readOnlyQuery(t, dbadmin.checkName(db), `SELECT table_name, column_name, column_type, is_nullable FROM information_schema.columns WHERE table_schema = '${dbadmin.checkName(db)}' ORDER BY table_name, ordinal_position`, 50000)
      const m = new Map<string, Map<string, string>>()
      for (const [tb, c, ty, n] of r.rows) {
        if (!m.has(tb)) m.set(tb, new Map())
        m.get(tb)!.set(c, `${ty}${n === 'YES' ? ' null' : ''}`)
      }
      return m
    }
    return tools.schemaDiff(await read(String(a)), await read(String(b)))
  })
  const backupsDir = (): string => join(dirs.root(), 'backups')
  const backupDatabase = async (engine: 'mysql' | 'mariadb', db: string): Promise<string> => {
    const dir = join(backupsDir(), `${engine}-${db}`)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.sql.gz`)
    await dbadmin.exportDatabase(dbTarget(engine), db, file)
    // Keep the newest few.
    const keep = getSettings().dbBackupKeep ?? 7
    const all = readdirSync(dir).filter((f) => f.endsWith('.sql.gz')).sort()
    for (const old of all.slice(0, Math.max(0, all.length - keep))) rmSync(join(dir, old), { force: true })
    return file
  }
  // ---- For PHP developers: quick php.ini settings, global tools and Artisan
  const quickNow = (): PhpQuick => {
    const m = defaultMinor()
    const text = m && existsSync(customIniPath(m)) ? readFileSync(customIniPath(m), 'utf8') : ''
    const v = phpdev.readQuick(text)
    return { settings: phpdev.QUICK_SETTINGS.map((q) => ({ key: q.key, label: q.label, hint: q.hint, options: q.options, fallback: q.fallback, value: v[q.key] })) }
  }
  handle('php:quick', () => quickNow())
  handle('php:quick-set', async (key, value) => {
    const q = phpdev.QUICK_SETTINGS.find((x) => x.key === key)
    if (!q || typeof value !== 'string' || !q.options.some((o) => o.value === value)) throw new ValidationError('Choose one of the values on the list.')
    // The same quick settings for every PHP version, so switching versions keeps them.
    for (const m of installedMinors()) {
      const file = ensureCustomIni(m)
      const current = phpdev.readQuick(readFileSync(file, 'utf8'))
      writeFileSync(file, phpdev.writeQuick(readFileSync(file, 'utf8'), { ...current, [key]: value }))
    }
    await restartPhp()
    activity.push('info', `${q.label}: ${q.options.find((o) => o.value === value)!.label}`, 'PHP restarted with the new setting.')
    return quickNow()
  })
  const composerHome = (): string => join(dirs.root(), 'composer')
  const toolList = (): PhpToolInfo[] => {
    const inst = phpdev.installedGlobals(composerHome())
    return phpdev.PHP_TOOLS.map((t) => ({ id: t.id, name: t.name, command: t.command, about: t.about, version: inst[t.pkg] ?? null }))
  }
  const composerGlobal = async (args: string[], label: string): Promise<void> => {
    const m = defaultMinor()
    if (!m) throw new ValidationError('Install PHP first.')
    if (!existsSync(composerPhar())) await installComposer()
    await jobs.run(label, (u) => runQuiet([phpBinary(m), composerPhar(), 'global', ...args, '--no-interaction', '--no-progress'], dirs.root(), runtimeEnv(), (l) => u(null, `${label}: ${l.slice(0, 70)}`), 10 * 60_000))
  }
  handle('phptools:list', () => toolList())
  handle('phptools:install', async (id) => {
    const t = phpdev.PHP_TOOLS.find((x) => x.id === id)
    if (!t) throw new ValidationError('That tool is not on the list.')
    await composerGlobal(['require', t.pkg, '-W'], `Installing ${t.name}`)
    activity.push('success', `${t.name} is ready`, `Type ${t.command} in Laramac Code’s terminal or a Terminal window Laramac opens.`)
    return toolList()
  })
  handle('phptools:remove', async (id) => {
    const t = phpdev.PHP_TOOLS.find((x) => x.id === id)
    if (!t) throw new ValidationError('That tool is not on the list.')
    await composerGlobal(['remove', t.pkg], `Removing ${t.name}`)
    return toolList()
  })
  handle('site:boost-state', (name) => phpdev.boostState(siteByName(name).path))
  handle('site:boost', async (name, action) => {
    const site = siteByName(name)
    if (!existsSync(join(site.path, 'artisan'))) throw new ValidationError('Laravel Boost is for Laravel projects.')
    if (action !== 'install' && action !== 'update') throw new ValidationError('Choose install or update.')
    // Runs Composer and the project's own Artisan: the person agreed in the window first.
    await openTerminal(site.path, phpdev.BOOST_COMMANDS[action])
    activity.push('info', action === 'install' ? `Installing Laravel Boost in ${site.name}` : `Updating Laravel Boost in ${site.name}`, 'Answer its questions in Terminal: pick the AI tools you use (Claude Code, Cursor and others).')
  })
  handle('site:artisan', async (name, action) => {
    const site = siteByName(name)
    if (!existsSync(join(site.path, 'artisan'))) throw new ValidationError('This site is not a Laravel project.')
    const a = phpdev.ARTISAN.find((x) => x.id === action)
    if (!a) throw new ValidationError('That command is not on the list.')
    // Runs the project's own code: you pressed the button for exactly this command.
    await openTerminal(site.path, ['php', 'artisan', ...a.args].map((x) => (/^[\w:.-]+$/.test(x) ? x : shellQuote(x))).join(' '))
  })
  handle('overview:pulse', async () => {
    const logs = [join(dirs.logs(), 'nginx-access.log'), join(dirs.logs(), 'apache-access.log')]
    const text = logs.filter((f) => existsSync(f)).map((f) => tailFile(f, 20000)).join('\n')
    const now = Date.now()
    const p = tools.pulseFrom(text, now)
    const bySite = tools.pulseBySite(text, now)
    // What each running service and dev server uses right now, like Activity Monitor.
    const roots = runningProcesses()
    let processes: OverviewPulse['processes'] = []
    if (roots.length) {
      const ps = await new Promise<string>((resolve) => execFile('/bin/ps', ['-axo', 'pid=,ppid=,pcpu=,rss='], { timeout: 4000, maxBuffer: 8 * 1024 * 1024 }, (_e, out) => resolve(String(out ?? ''))))
      processes = tools.processUsage(ps, roots, now)
    }
    let mail: number | null = null
    try {
      const r = await fetch('http://127.0.0.1:8025/api/v1/messages?limit=1', { signal: AbortSignal.timeout(1200) })
      if (r.ok) mail = Number(((await r.json()) as { total?: number }).total ?? 0)
    } catch {
      mail = null
    }
    let lastBackup: string | null = null
    if (existsSync(backupsDir())) {
      for (const d of readdirSync(backupsDir())) {
        if (!/^(mysql|mariadb)-[A-Za-z0-9_]+$/.test(d)) continue
        for (const f of readdirSync(join(backupsDir(), d))) {
          if (!f.endsWith('.sql.gz')) continue
          const at = statSync(join(backupsDir(), d, f)).mtime.toISOString()
          if (!lastBackup || at > lastBackup) lastBackup = at
        }
      }
    }
    const r = review.listReviews()[0]
    const c = (r?.counts ?? {}) as Record<string, number>
    return { ...p, bySite, processes, mail, lastBackup, review: r ? { title: r.title, at: r.at, critical: c.critical ?? 0, high: c.high ?? 0, medium: c.medium ?? 0, low: c.low ?? 0 } : null }
  })
  handle('db:backups', () => {
    const out: { engine: string; name: string; files: { file: string; bytes: number; at: string }[] }[] = []
    if (!existsSync(backupsDir())) return { list: out, scheduled: getSettings().dbBackups ?? [] }
    for (const d of readdirSync(backupsDir())) {
      const m = /^(mysql|mariadb)-([A-Za-z0-9_]+)$/.exec(d)
      if (!m) continue
      const files = readdirSync(join(backupsDir(), d)).filter((f) => f.endsWith('.sql.gz')).sort().reverse().map((f) => ({ file: f, bytes: statSync(join(backupsDir(), d, f)).size, at: f.replace('.sql.gz', '') }))
      out.push({ engine: m[1], name: m[2], files })
    }
    return { list: out, scheduled: getSettings().dbBackups ?? [] }
  })
  handle('db:backup-now', async (engine, name) => {
    const eng = dbEngine(engine)
    const db = dbadmin.checkName(String(name))
    const file = await jobs.run(`Backing up ${db}`, () => backupDatabase(eng, db))
    activity.push('success', `Backed up ${db}`, file.replace(app.getPath('home'), '~'))
  })
  handle('db:backup-schedule', (engine, name, on) => {
    const eng = dbEngine(engine)
    const db = dbadmin.checkName(String(name))
    const list = (getSettings().dbBackups ?? []).filter((x) => !(x.engine === eng && x.name === db))
    if (on === true) list.push({ engine: eng, name: db })
    setSettings({ dbBackups: list })
    return list
  })
  handle('db:backup-reveal', () => {
    mkdirSync(backupsDir(), { recursive: true })
    void shell.openPath(backupsDir())
  })
  // Daily backups, at most once a day each, checked every hour.
  setInterval(() => {
    for (const b of getSettings().dbBackups ?? []) {
      const dir = join(backupsDir(), `${b.engine}-${b.name}`)
      const last = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sql.gz')).sort().pop() : undefined
      const lastAt = last ? Date.parse(last.replace('.sql.gz', '').replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, 'T$1:$2:$3.$4Z')) : 0
      if (Date.now() - lastAt < 23 * 3600_000) continue
      if (services.list().find((x) => x.id === b.engine)?.status !== 'running') continue
      void backupDatabase(b.engine, b.name).catch((e) => activity.push('error', `Daily backup of ${b.name} failed`, (e as Error).message.slice(0, 200)))
    }
  }, 3600_000)

  // ---- Integrations: webhooks, Raycast, Apple Shortcuts
  const raycastDir = (): string => join(dirs.root(), 'raycast')
  const integrations = (): IntegrationsInfo => {
    const w = getSettings().webhook
    return {
      webhook: w ? { ...w, saved: !!getSecret('webhook-url') } : null,
      raycastDir: raycastDir(),
      raycastInstalled: existsSync(join(raycastDir(), 'laramac-status.sh')),
      cli: cli.cliBin(),
      shortcuts: [
        { title: 'Start everything', command: `"${cli.cliBin()}" start apache; "${cli.cliBin()}" start mysql` },
        { title: 'Your sites as JSON', command: `"${cli.cliBin()}" sites --json` },
        { title: 'Open a site', command: `"${cli.cliBin()}" open shop` },
        { title: 'Start a dev server', command: `"${cli.cliBin()}" dev shop` }
      ]
    }
  }
  handle('integrations:get', () => integrations())
  handle('webhook:set', (cfg, url) => {
    if (cfg === null) {
      setSettings({ webhook: undefined })
      setSecret('webhook-url', '')
      return integrations()
    }
    const c = cfg as { kind: HookKind; events: 'errors' | 'all' }
    if (!['slack', 'teams', 'discord', 'generic'].includes(c.kind)) throw new ValidationError('Choose Slack, Teams, Discord or another address.')
    if (typeof url === 'string' && url.trim()) {
      try {
        setSecret('webhook-url', checkHookUrl(c.kind, url))
      } catch (e) {
        throw new ValidationError((e as Error).message)
      }
    }
    if (!getSecret('webhook-url')) throw new ValidationError('Paste the webhook address.')
    setSettings({ webhook: { kind: c.kind, events: c.events === 'all' ? 'all' : 'errors' } })
    return integrations()
  })
  handle('webhook:test', async () => {
    const w = getSettings().webhook
    const url = getSecret('webhook-url')
    if (!w || !url) throw new ValidationError('Save a webhook first.')
    await sendHook(w.kind, url, hookBody(w.kind, 'Laramac', 'info', 'Test message', 'Laramac can post here.')).catch((e) => {
      throw new ValidationError((e as Error).message)
    })
  })
  handle('raycast:install', () => {
    cli.installCli(process.execPath)
    mkdirSync(raycastDir(), { recursive: true })
    for (const f of raycastScripts(cli.cliBin(), 'Laramac')) {
      writeFileSync(join(raycastDir(), f.file), f.text)
      chmodSync(join(raycastDir(), f.file), 0o755)
    }
    void shell.openPath(raycastDir())
    return integrations()
  })
  let hookSentAt = 0
  let lastHookId = ''
  activity.on('changed', (items: { id: string; kind: 'error' | 'success' | 'info'; title: string; body?: string }[]) => {
    const w = getSettings().webhook
    const it = items[0]
    if (!w || !it || it.id === lastHookId) return
    lastHookId = it.id
    if (it.kind !== 'error' && !(w.events === 'all' && it.kind === 'success')) return
    if (Date.now() - hookSentAt < 3000) return
    hookSentAt = Date.now()
    const url = getSecret('webhook-url')
    if (url) void sendHook(w.kind, url, hookBody(w.kind, 'Laramac', it.kind, it.title, it.body?.slice(0, 500))).catch(() => undefined)
  })

  // ---- Snapshots
  const snapDeps: snapshots.SnapshotDeps = {
    target: (engine) => {
      try {
        return dbTarget(engine)
      } catch {
        return null
      }
    }
  }
  const snapId = (id: unknown): string => {
    if (typeof id !== 'string' || !/^\d{8}-\d{6}-[a-z0-9]{4}$/.test(id)) throw new ValidationError('Unknown snapshot.')
    return id
  }
  handle('snapshots:list', (path) => snapshots.listSnapshots(sitePath(path)))
  handle('snapshots:create', async (path, note) => {
    const p = sitePath(path)
    const name = p.split('/').pop()
    const snap = await jobs.run(`Saving a snapshot of ${name}`, async (update) => {
      update(null, `Saving ${name}`)
      return snapshots.createSnapshot(p, typeof note === 'string' ? note : '', snapDeps)
    })
    activity.push('success', `Snapshot of ${name} saved`, snap.databaseSkipped ?? (snap.database ? `Files and the ${snap.database.name} database` : 'Files'))
    return snapshots.listSnapshots(p)
  })
  handle('snapshots:restore', async (path, id) => {
    const p = sitePath(path)
    const name = p.split('/').pop()
    await jobs.run(`Restoring ${name}`, async (update) => {
      update(null, `Restoring ${name}`)
      await snapshots.restoreSnapshot(p, snapId(id), snapDeps)
    })
    activity.push('success', `${name} restored`, 'A snapshot of how it was just before is in the list, in case you want it back.')
    return snapshots.listSnapshots(p)
  })
  handle('snapshots:export', async (path, id) => {
    const p = sitePath(path)
    const sid = snapId(id)
    const res = await dialog.showSaveDialog(mainWindow!, {
      title: 'Export snapshot',
      defaultPath: join(homedir(), 'Downloads', snapshots.snapshotFileName(p, sid)),
      filters: [{ name: 'Laramac snapshot', extensions: ['gz'] }]
    })
    if (res.canceled || !res.filePath) return null
    snapshots.exportSnapshot(p, sid, res.filePath)
    return res.filePath
  })
  handle('snapshots:delete', (path, id) => {
    const p = sitePath(path)
    snapshots.deleteSnapshot(p, snapId(id))
    return snapshots.listSnapshots(p)
  })

  // ---- Packages
  const packagesNow = async (): Promise<PackageInfo[]> => {
    const my = activeMysql()
    const pg = activePostgres()
    const php = defaultMinor()
    return (await listPackages()).map((p) => (p.id.startsWith('mysql:') ? { ...p, active: p.detail === my } : p.id.startsWith('postgres:') ? { ...p, active: p.detail === pg } : p.id.startsWith('php:') ? { ...p, active: p.id.slice(4) === php } : p))
  }
  handle('packages:list', () => packagesNow())
  // Switching which installed version runs. Nothing is deleted: both versions and all data stay where they are.
  handle('packages:use', async (id) => {
    const m = /^(mysql|postgres|php):([\d.]+)$/.exec(String(id))
    if (!m) throw new ValidationError('Choose an installed version.')
    const [, kind, version] = m
    if (kind === 'php') {
      const minor = assertMinor(version)
      if (!installedMinors().includes(minor)) throw new ValidationError(`PHP ${minor} is not installed.`)
      setSettings({ defaultPhp: minor })
      refreshShims()
      notifySitesChanged()
      activity.push('success', `PHP ${minor} is now the default`, 'Sites that pick their own PHP version keep it.')
      return packagesNow()
    }
    const svc = kind === 'mysql' ? 'mysql' : 'postgres'
    if (!(kind === 'mysql' ? installedMysqlVersions() : installedPostgres()).includes(version)) throw new ValidationError(`${kind === 'mysql' ? 'MySQL' : 'PostgreSQL'} ${version} is not installed.`)
    const was = services.list().find((x) => x.id === svc)?.status === 'running'
    if (was) await services.stop(svc)
    try {
      setSettings(kind === 'mysql' ? { mysqlVersion: version } : { postgresMajor: version })
      refreshShims()
    } finally {
      if (was) await services.start(svc)
    }
    activity.push('success', `${kind === 'mysql' ? 'MySQL' : 'PostgreSQL'} ${version} is in use`, 'Nothing was deleted. The other version is still installed and your databases are untouched.')
    return packagesNow()
  })
  handle('packages:remove', async (id) => {
    const pid = String(id)
    if (!/^(php|mysql|postgres|dir|bin|brew|cache):[A-Za-z0-9._-]{1,40}$/.test(pid)) throw new ValidationError('Unknown package.')
    await jobs.run('Removing a package', async (update) => {
      update(null, 'Removing')
      await removePackage(pid, {
        stopService: async (sid) => {
          await services.stop(sid)
        },
        removePhp: (minor) => removeMinor(assertMinor(minor))
      })
    })
    activity.push('info', 'Removed a package', pid.replace(':', ' '))
    send('services:changed', services.list())
    return packagesNow()
  })

  // ---- Databases (MySQL and MariaDB)
  const dbEngine = (e: unknown): 'mysql' | 'mariadb' => {
    if (e === 'mysql' || e === 'mariadb') return e
    throw new ValidationError('Unknown database engine.')
  }
  const dbTarget = (engine: 'mysql' | 'mariadb'): dbadmin.DbTarget => {
    const client = engine === 'mariadb' ? mariadbClient() : activeMysql() ? mysqlClientPath(activeMysql()!) : null
    if (!client) throw new Error(`${engine === 'mysql' ? 'MySQL' : 'MariaDB'} is not installed.`)
    const s = services.list().find((x) => x.id === engine)
    if (s?.status !== 'running') throw new Error(`Start ${s?.name ?? engine} first.`)
    return { engine, client, port: engine === 'mysql' ? 3306 : 3307 }
  }
  const listAllDbs = async (): Promise<DatabaseInfo[]> => {
    const out: DatabaseInfo[] = []
    for (const engine of ['mysql', 'mariadb'] as const) {
      const s = services.list().find((x) => x.id === engine)
      if (s?.status !== 'running') continue
      try {
        out.push(...(await dbadmin.listDatabases(dbTarget(engine))))
      } catch {
        /* server still starting */
      }
    }
    return out
  }
  handle('db:list', () => listAllDbs())
  handle('db:create', async (engine, name) => {
    await dbadmin.createDatabase(dbTarget(dbEngine(engine)), dbadmin.checkName(String(name)))
    activity.push('success', `Created database ${name}`)
    return listAllDbs()
  })
  handle('db:drop', async (engine, name) => {
    await dbadmin.dropDatabase(dbTarget(dbEngine(engine)), dbadmin.checkName(String(name)))
    activity.push('info', `Deleted database ${name}`)
    return listAllDbs()
  })
  handle('db:export', async (engine, name) => {
    const t = dbTarget(dbEngine(engine))
    const db = dbadmin.checkName(String(name))
    const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')
    const res = await dialog.showSaveDialog(mainWindow!, {
      title: `Back up ${db}`,
      defaultPath: join(homedir(), 'Downloads', `${db}-${stamp}.sql.gz`),
      filters: [
        { name: 'Compressed SQL', extensions: ['gz'] },
        { name: 'SQL', extensions: ['sql'] }
      ]
    })
    if (res.canceled || !res.filePath) return null
    await jobs.run(`Backing up ${db}`, async (update) => {
      update(null, `Backing up ${db}`)
      await dbadmin.exportDatabase(t, db, res.filePath!)
    })
    activity.push('success', `Backed up ${db}`, res.filePath)
    return res.filePath
  })
  handle('db:import', async (engine, name) => {
    const t = dbTarget(dbEngine(engine))
    const db = dbadmin.checkName(String(name))
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: `Import into ${db}`,
      buttonLabel: 'Import',
      properties: ['openFile'],
      filters: [{ name: 'SQL dump', extensions: ['sql', 'gz'] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    const file = res.filePaths[0]
    await jobs.run(`Importing into ${db}`, (update) =>
      importSql(file, { client: t.client, engine: t.engine, port: t.port, database: db }, (p) => update(p, `Importing ${file.split('/').pop()}`))
    )
    activity.push('success', `Imported into ${db}`)
    return listAllDbs()
  })
  handle('db:open', async (engine, name) => {
    const db = dbadmin.checkName(String(name))
    const server = dbEngine(engine) === 'mysql' ? 1 : 2
    await shell.openExternal(`http://phpmyadmin.${getSettings().tld}/index.php?route=/database/structure&server=${server}&db=${encodeURIComponent(db)}`)
  })

  handle('activity:list', () => activity.list())
  handle('activity:clear', () => activity.clear())
  // Messages from the window itself (a failed action, a copied link) use the same toasts and history.
  handle('activity:push', (kind, title, body) => {
    if (kind !== 'info' && kind !== 'error' && kind !== 'success') throw new ValidationError('That notice is not valid.')
    if (typeof title !== 'string' || !title.trim()) throw new ValidationError('That notice is not valid.')
    activity.push(kind, title.trim().slice(0, 160), typeof body === 'string' && body.trim() ? body.trim().slice(0, 4000) : undefined)
  })

  services.on('changed', (list) => send('services:changed', list))
  services.on('failed', (name: string, message: string) => activity.push('error', `${name} could not start`, message))
  jobs.on('changed', (list) => send('jobs:changed', list))
  jobs.on('finished', (job: { status: string; label: string; error?: string }) => {
    if (job.status === 'done') activity.push('success', job.label.replace(/^Installing/, 'Installed'))
    else activity.push('error', `${job.label} failed`, job.error)
  })
  activity.on('changed', (items) => send('activity:changed', items))
  processEvents.on('crashed', (name: string, code: number | null, logFile: string) => {
    activity.push('error', `${name} stopped unexpectedly`, tailFile(logFile, 3) || `Exit code ${code}`)
    services.refresh()
  })
}

// ------------------------------------------------------------------ Lifecycle

app.whenReady().then(() => {
  ensureDirs()
  // The security teams' skill packs are part of every review by default: fetched quietly once, kept up to date with each app version.
  // Laramac Code: the app follows Laramac's version, new extensions (Claude Code, Cline) are added once.
  setTimeout(() => void ideOnStart(() => undefined, ideKinds()).catch(() => undefined), 40_000)
  setTimeout(() => {
    void (async () => {
      // Nothing is downloaded until the person has said yes. People who already had the packs keep them up to date.
      if (packsAnswer() !== 'yes') return
      const declined = new Set(getSettings().packsDeclined ?? [])
      for (const p of SKILL_PACKS) {
        if (declined.has(p.id) || packState(review.packsRoot(), p.id).installed) continue
        await jobs.run(`Getting the ${p.name} skills`, () => installPack(review.packsRoot(), p.id)).catch(() => undefined)
      }
    })()
  }, 25_000)
  // 1.3.1 puts the Studio look back as the default (the Graphite and Spectrum looks stay in Settings, Look).
  if ((getSettings().lookVersion ?? 0) < 27) {
    // 1.4: only Hound, Spectrum and Ion remain. Keep Spectrum or Ion if chosen, otherwise Hound.
    const cur = getSettings().glassStyle as string
    setSettings({ glassStyle: cur === 'spectrum' || cur === 'ion' ? cur : 'hound', lookVersion: 27 })
  }
  // Light, dark or the Mac's own: for the window, its glass and Laramac Code.
  nativeTheme.themeSource = getSettings().appearance === 'light' ? 'light' : getSettings().appearance === 'auto' ? 'system' : 'dark'
  ensureWww()
  refreshShims()
  refreshRuntimeShims()
  // Older installs get Laramac's own python and python3 once, so a project's setup does not use the old macOS Python.
  void ensurePython()
    .then(() => refreshRuntimeShims())
    .catch((e: Error) => activity.push('error', 'Could not set up Laramac\'s Python', `${String(e.message).slice(0, 200)} Try again from the Languages page.`))
  if (existsSync(cli.cliBin())) cli.installCli(process.execPath)
  try {
    if (desktopConnected()) {
      mcpToken()
      repairClaudeDesktop(mcpUrl(), join(dirs.root(), 'mcp-token'))
    }
  } catch {
    // Connecting again from the Claude page fixes it.
  }
  hardenWebContents()
  registerIpc()
  watchWww()
  createWindow()
  createTray()

  activity.isFocused = () => BrowserWindow.getFocusedWindow() !== null
  activity.onNotificationClick = showWindow

  // The built-in DNS server resolves *.test to this Mac. It listens on 127.0.0.1 only.
  startDnsServer(() => getSettings().tld).catch((err) =>
    activity.push('error', 'Domain lookups could not start', `Port ${DNS_PORT} is busy: ${err instanceof Error ? err.message : err}`)
  )

  if (getSettings().dumps) dumps.startDumpServer().catch((err) => activity.push('error', 'The Dumps window could not start', (err as Error).message))
  app.on('activate', showWindow)
  void refreshLoginShellPaths()
  void bringBack().catch(() => undefined)
  setTimeout(() => void backgroundChecks(), 8000)
  setInterval(() => void backgroundChecks(), 6 * 60 * 60 * 1000)
})

const runningFile = (): string => join(dirs.root(), 'was-running.json')
/** What runs now, so it can come back after an update (or after every start, when you chose that). */
function rememberRunning(): void {
  try {
    const dev = listSites().filter((s) => s.dev?.running).map((s) => s.name)
    writeFileSync(runningFile(), JSON.stringify({ services: services.list().filter((s) => s.status === 'running').map((s) => s.id), dev }), { mode: 0o600 })
  } catch {
    /* it is only a convenience */
  }
}
async function bringBack(): Promise<void> {
  if (!existsSync(runningFile())) return
  let was: { services?: unknown; dev?: unknown } = {}
  try {
    was = JSON.parse(readFileSync(runningFile(), 'utf8')) as typeof was
  } catch {
    /* unreadable: start nothing */
  }
  rmSync(runningFile(), { force: true })
  const ids = Array.isArray(was.services) ? was.services : []
  for (const s of services.list()) if (ids.includes(s.id) && s.status === 'stopped') await services.start(s.id)
  const dev = Array.isArray(was.dev) ? was.dev : []
  for (const site of listSites()) {
    const cfg = getSettings().siteConfig[site.name]?.dev
    if (cfg && !site.dev?.running && dev.includes(site.name)) await startDev(site, cfg).catch((e: Error) => activity.push('error', `${site.name} did not start again`, e.message.slice(0, 200)))
  }
  notifySitesChanged()
}

const announced = new Set<string>()
/** Looks for a newer Laramac and newer PHP builds, and says so once per version. */
async function backgroundChecks(): Promise<void> {
  if (!getSettings().autoUpdateCheck) return
  try {
    const info: UpdateInfo | null = await checkForUpdate()
    ideNoteUpdate(info)
    if (info && !announced.has(`app-${info.version}`)) {
      announced.add(`app-${info.version}`)
      activity.push('info', `Laramac ${info.version} is available`, 'Update from the banner on the Overview or in Settings.')
      send('update:available', info)
    }
  } catch {
    // Offline: try again later.
  }
  try {
    for (const v of await listVersions()) {
      if (v.updateAvailable && !announced.has(`php-${v.latest}`)) {
        announced.add(`php-${v.latest}`)
        activity.push('info', `PHP ${v.latest} is available`, `You have ${v.installed}. Update it on the PHP page.`)
      }
    }
  } catch {
    // Offline.
  }
}

app.on('window-all-closed', () => {
  // Keep running in the menu bar on macOS, like Laragon stays in the tray.
  if (!isMac) app.quit()
})

app.on('before-quit', (event) => {
  if (quitting) return
  event.preventDefault()
  quitting = true
  // The window goes at once. Stopping services takes a while, and after an update this copy of the
  // app has already been replaced on disk, so an open window would sit there blank.
  for (const w of BrowserWindow.getAllWindows()) w.hide()
  ssh.disconnectAll()
  dumps.stopDumpServer()
  if (getSettings().resumeServices) rememberRunning()
  void settleWithin([omega.leaveOmega(), stopAllTunnels(), services.stopAll(), stopAllFpm(), stopAllDev(), stopAllWorkers(), stopAllBackends(), Promise.resolve(stopAllRuns())], 20_000).then(() => {
    stopDnsServer()
    app.exit(0)
  })
})

/** Whether the person agreed to download the security teams' skill packs: yes, no, or null when not asked yet. */
function packsAnswer(): 'yes' | 'no' | null {
  const a = getSettings().packsAsk
  if (a === 'yes' || a === 'no') return a
  // Before 1.0 the packs came on their own. Anyone who has one keeps that behaviour.
  return SKILL_PACKS.some((p) => packState(review.packsRoot(), p.id).installed) ? 'yes' : null
}


/** The languages of the projects on this Mac, so Laramac Code only gets the extensions they need. */
function ideKinds(): string[] {
  try {
    return [...new Set(listSites().slice(0, 80).flatMap((x) => packsOf(x.path)))]
  } catch {
    return []
  }
}
