export type ServiceId =
  | 'nginx'
  | 'apache'
  | 'php'
  | 'mysql'
  | 'mariadb'
  | 'postgres'
  | 'redis'
  | 'mongodb'
  | 'meilisearch'
  | 'memcached'
  | 'mailpit'
  | 's3'
  | 'rabbitmq'
  | 'ollama'

export type ServiceGroup = 'web' | 'runtime' | 'database' | 'mail'

export type ServiceStatus = 'not-installed' | 'stopped' | 'starting' | 'running' | 'error'

export interface ServiceInfo {
  id: ServiceId
  name: string
  description: string
  status: ServiceStatus
  group: ServiceGroup
  port?: number
  version?: string
  /** How apps connect, for example "127.0.0.1:5432, user postgres". */
  connection?: string
  error?: string
}

export type SiteKind = 'laravel' | 'wordpress' | 'symfony' | 'php' | 'static' | 'node' | 'python' | 'dotnet' | 'go' | 'rust' | 'swift'

export type RuntimeId = 'node' | 'bun' | 'python' | 'dotnet' | 'go' | 'rust' | 'swift' | 'php'

export interface RuntimeInfo {
  id: RuntimeId
  name: string
  description: string
  installed: boolean
  version: string | null
  /** Installed by Laramac (true) or found on this Mac (false). */
  managed: boolean
  path: string | null
  /** Laramac can download and install it. Swift comes from Apple instead. */
  canInstall: boolean
  note?: string
}

/** How a project's own development server runs. */
export interface DevConfig {
  command: string[]
  port: number
  /** name.test is passed through to the dev server. */
  proxy: boolean
  env?: Record<string, string>
}

export interface StarterRequest {
  starter: string
  name: string
  options: Record<string, string>
  /** Start the dev server when done. */
  start: boolean
  git: boolean
  /** The web server to install when there is none yet. */
  web?: 'apache' | 'nginx'
}

export type BackendKind = 'supabase' | 'firebase'

/** Supabase or Firebase, running on this Mac for one project. */
export interface BackendConfig {
  kind: BackendKind
  /** Which block of ports this project uses, so several can run at once. */
  slot?: number
  /** Supabase Studio, or the Firebase Emulator UI. */
  studioUrl?: string
  apiUrl?: string
  /** Firebase: the demo- project id. */
  projectId?: string
}

export interface BackendStatus {
  supabaseCli: boolean
  /** A container runtime is answering. */
  docker: boolean
  /** Docker Desktop, OrbStack or Colima, when one is installed. */
  dockerApp: string | null
  java: boolean
  homebrew: boolean
}

/** What a new project needs that this Mac does not have yet. */
export interface StarterReadiness {
  /** Apache or Nginx installed, and which is running. */
  web: { installed: ('apache' | 'nginx')[]; running: boolean }
  /** name.test addresses work. */
  dns: boolean
  mysql: boolean
  postgres: boolean
  backends: BackendStatus
}

export interface SiteConfig {
  /** Free notes about the site, saved in Laramac's settings file (not secret: no passwords). */
  notes?: string
  /** PHP minor version like "8.3", or undefined to use the default. */
  php?: string
  secure?: boolean
  /** Extra names for this site, such as shop.local or api.shop.test. */
  aliases?: string[]
  /** Where Deploy sends this site. */
  deploy?: DeployTarget
  dev?: DevConfig
  /** Supabase or Firebase for this project. */
  backend?: BackendConfig
  /** Fingerprint of the laramac.yml last applied. */
  projectHash?: string
  /** Node.js major version for this site, like "20". Unset: what the project asks for, else the main one. */
  node?: string
  /** Answer cross-origin requests from this Mac's own pages (localhost and .test). */
  cors?: boolean
  /** Background commands such as queue workers and schedulers. */
  workers?: WorkerConfig[]
  /** Commands you saved for this site (Commands tab), some on a schedule. */
  commands?: SavedCommand[]
  /** Forge or Ploi deploy hook, Vercel, Netlify or Azure App Service. */
  hosting?: HostingConfig
}

export interface IntegrationsInfo {
  webhook: { kind: 'slack' | 'teams' | 'discord' | 'generic'; events: 'errors' | 'all'; saved: boolean } | null
  raycastDir: string
  raycastInstalled: boolean
  cli: string
  /** Lines to paste into an Apple Shortcuts "Run Shell Script" action. */
  shortcuts: { title: string; command: string }[]
}

export interface WorkersInfo {
  suggested: WorkerConfig[]
  configured: WorkerConfig[]
  running: string[]
}

export interface RequestSummary {
  lines: { at: string; host: string; method: string; path: string; status: number; ms: number; bytes: number }[]
  count: number
  errors: number
  p50: number
  p95: number
  slowest: { path: string; method: string; ms: number; count: number }[]
}

export interface TestSummary {
  passed: number
  failed: number
  skipped: number
  failures: string[]
}

export interface CommandSchedule {
  every: 'minutes' | 'daily'
  minutes?: number
  at?: string
}

export interface SavedCommand {
  id: string
  name: string
  argv: string[]
  /** A folder inside the site, relative; empty for the site's own folder. */
  cwd?: string
  schedule?: CommandSchedule | null
}

export interface FoundCommand {
  name: string
  argv: string[]
  kind: 'script' | 'npm' | 'composer' | 'make'
  file?: string
}

export interface CommandRunInfo {
  id: string
  site: string
  name: string
  startedAt: number
  endedAt: number | null
  code: number | null
}

export interface CommandsInfo {
  saved: SavedCommand[]
  found: FoundCommand[]
  /** Folders of the site to run in, relative. */
  folders: string[]
  runs: CommandRunInfo[]
  /** The last run of each saved command: when, how it ended, how long it took. */
  last: Record<string, { at: number; code: number | null; ms: number }>
}

export interface WorkerConfig {
  id: string
  name: string
  command: string[]
  /** Start with the site's services. */
  auto?: boolean
}

export interface HostingConfig {
  kind: 'forge' | 'ploi' | 'vercel' | 'netlify' | 'azure'
  /** Forge and Ploi: the deploy hook address is kept in the Keychain; this says one is saved. */
  hookSaved?: boolean
  /** Azure App Service: the app name and resource group. */
  app?: string
  group?: string
}

export interface SiteInfo {
  name: string
  path: string
  docRoot: string
  domain: string
  url: string
  httpsUrl: string
  kind: SiteKind
  secure: boolean
  /** PHP minor version actually used, or null when none is installed. */
  php: string | null
  shareUrl?: string
  /** Other addresses that open this site. */
  aliases: string[]
  dev?: { port: number; proxy: boolean; running: boolean; command: string }
  backend?: BackendConfig & { running?: boolean }
  /** A dev command found in package.json that can be set up with one click. */
  devSuggestion?: string
  /** The project has a laramac.yml that has not been applied, or has changed since. */
  projectFile?: 'new' | 'applied'
}

export interface ProfileFunction {
  name: string
  internal: boolean
  file: string
  line: number
  calls: number
  selfMs: number
  inclMs: number
  memoryKb: number
}

export interface ProfileReport {
  cmd: string
  creator: string
  totalMs: number
  /** The slowest functions by their own time, at most 80. */
  functions: ProfileFunction[]
  /** How many functions ran in all. */
  count: number
}

export interface ProfileListItem {
  file: string
  at: number
  path: string
  size: number
}

export interface ProfilerInfo {
  /** The profiler is switched on. */
  on: boolean
  /** Xdebug is installed for this site's PHP, so profiling can work. */
  ready: boolean
  /** The site runs on PHP at all. */
  php: boolean
  items: ProfileListItem[]
}

export interface PhpVersionInfo {
  minor: string
  /** Newest build Laramac can install right now. */
  latest: string
  /** Newest release on php.net, which may still be building. */
  upstream: string | null
  installed: string | null
  isDefault: boolean
  updateAvailable: boolean
  /** Compiled-in extensions of the installed build. */
  extensions: string[]
  /** xdebug.so is installed beside this version. */
  xdebug: boolean
  /** A build with Xdebug can be downloaded for this version. */
  xdebugAvailable: boolean
}

export interface JobInfo {
  id: string
  label: string
  /** 0-100, or null when the size is unknown. */
  percent: number | null
  status: 'running' | 'done' | 'error'
  error?: string
}

export interface ActivityAction {
  label: string
  /** A page of the app to open. */
  page?: string
  /** A file or folder to show in Finder. */
  reveal?: string
}

export interface ActivityItem {
  id: string
  at: number
  kind: 'info' | 'success' | 'error'
  title: string
  body?: string
  /** One button under the notice, like "Show in Finder". */
  action?: ActivityAction
  /** Seen in the notification centre. */
  read?: boolean
}

/** How the window is drawn: native Liquid Glass (macOS 26), classic vibrancy, or plain. */
export type Material = 'liquid-glass' | 'vibrancy' | 'none'

export interface AppInfo {
  material: Material
  platform: string
  version: string
}

export interface UpdateInfo {
  version: string
  current: string
  notes: string
  publishedAt: string
  url: string
}

export interface ReleaseNote {
  version: string
  notes: string
  publishedAt: string
  url: string
}

export interface ResetOptions {
  /** Preferences and per-site settings. */
  settings: boolean
  /** Downloaded PHP, servers and tools. */
  software: boolean
  /** All database contents. */
  data: boolean
  /** The .test resolver and the trusted local certificate. Needs your password. */
  system: boolean
}

export interface SetupReport {
  done: string[]
  failed: { step: string; error: string }[]
}

export interface AiTool {
  id: string
  name: string
  description: string
  /** null when the tool has no command-line version. */
  cli: { installed: boolean } | null
  /** null when the tool has no Mac app. */
  app: { installed: boolean } | null
  installed: boolean
  /** Apple Silicon only, needs Node.js, and so on. */
  note?: string
  available: boolean
}

export interface SshServer {
  id: string
  name: string
  host: string
  port: number
  user: string
  /** How Laramac talks to it. FTP and FTPS have files only, no terminal. */
  protocol: 'sftp' | 'ftp' | 'ftps'
  auth: 'agent' | 'key' | 'password'
  keyPath?: string
  hasPassword: boolean
  /** Pinned SHA-256 host key fingerprint, set the first time you trust the server. */
  hostKey?: string
  /** What the server is for. Production gets a red bar and extra questions before anything is changed. */
  tag?: ServerTag
  /** A name to sort servers under, like a client. */
  group?: string
  /** Browsing and downloads only. Enforced in the app itself, not only in the buttons. */
  readOnly?: boolean
  notes?: string
  /** The folder the file browser opens first. */
  startDir?: string
  /** One-click terminal commands. */
  commands?: ServerCommand[]
  /** Folders you pinned in the file browser. */
  bookmarks?: string[]
}

export type ServerTag = 'production' | 'staging' | 'development'

export interface ServerCommand {
  label: string
  command: string
}

export interface SshServerInput {
  id?: string
  name: string
  host: string
  port: number
  user: string
  protocol?: 'sftp' | 'ftp' | 'ftps'
  auth: 'agent' | 'key' | 'password'
  keyPath?: string
  /** Only sent when changed; stored encrypted with the macOS Keychain. */
  password?: string
  tag?: ServerTag
  group?: string
  readOnly?: boolean
  notes?: string
  startDir?: string
  commands?: ServerCommand[]
  bookmarks?: string[]
}

/** One copy job in the transfer bar: a file, a folder, a zip. */
export interface TransferInfo {
  id: string
  label: string
  server: string
  direction: 'upload' | 'download' | 'archive'
  status: 'queued' | 'running' | 'paused' | 'done' | 'error' | 'cancelled'
  /** Bytes finished and bytes in all. total is 0 while still counting. */
  done: number
  total: number
  files: number
  filesDone: number
  /** Bytes per second, smoothed. */
  speed: number
  /** Seconds left, or null when not known yet. */
  eta: number | null
  current?: string
  error?: string
  /** Folder or file to show when done. */
  reveal?: string
  /** What the finished notice says, like "Uploaded site.zip". */
  doneLabel?: string
}

export interface RemoteSearchHit {
  path: string
  type: 'file' | 'dir'
}

export interface RemoteFileText {
  text: string
  /** The file is bigger than the editor reads, so only the start is shown and saving is off. */
  truncated: boolean
  size: number
}

export interface ServerAuditEntry {
  at: number
  server: string
  action: string
  detail: string
}

export interface SshConfigHost {
  alias: string
  host: string
  port: number
  user: string
  keyPath?: string
}

export interface GeneratedKey {
  /** The private key file, in ~/.ssh. Never shown. */
  keyPath: string
  /** The public half, safe to paste into a server's authorized_keys. */
  publicKey: string
}

export interface SshClaudeRequest {
  id: string
  kind: 'ask' | 'troubleshoot'
  question: string | null
  where: 'terminal' | 'desktop'
  passphrase: string | null
}

export type SshClaudeResult = { status: 'opened'; where: 'terminal' | 'desktop'; report: string } | { status: 'unknown-host'; fingerprint: string }

export interface ClaudeHelpInfo {
  /** Claude Code is installed, so the button can open it. */
  ready: boolean
}

/** A server's health, read over SSH. */
export interface ServerHealth {
  at: number
  os: string
  uptimeSec: number
  cores: number
  /** 1, 5 and 15 minute load averages. */
  load: [number, number, number]
  memTotalKb: number
  memUsedKb: number
  swapTotalKb: number
  swapUsedKb: number
  diskTotalKb: number
  diskUsedKb: number
  services: { name: string; unit: string }[]
}

export type HealthOpenResult = { status: 'connected'; session: string } | { status: 'unknown-host'; fingerprint: string }

export interface SftpEntry {
  name: string
  type: 'file' | 'dir' | 'link' | 'other'
  size: number
  modified: number
}

export interface SftpListing {
  path: string
  entries: SftpEntry[]
}

export interface GitHubAccount {
  login: string
  name: string | null
  /** Permissions of a classic token; null for fine-grained tokens. */
  scopes?: string[] | null
}

export interface AzureAccount {
  org: string
  name: string
  email: string | null
}

export interface AzureProject {
  id: string
  name: string
  description: string | null
}

export interface AzureRepo {
  id: string
  name: string
  project: string
  projectId: string
  defaultBranch: string
  cloneUrl: string
  url: string
  size: number
  disabled: boolean
  /** No commits yet. */
  empty: boolean
}

export interface AzureRepoDetails {
  branches: string[]
  commits: { sha: string; message: string; author: string; date: string; url: string }[]
  pulls: { id: number; title: string; author: string; from: string; to: string; draft: boolean }[]
  builds: { id: number; name: string; number: string; status: string; result: string | null; branch: string; finished: string | null; url: string | null }[]
}

export interface GitHubRepoDetails {
  branches: { name: string; protected: boolean }[]
  releases: { tag: string; name: string; date: string; url: string; prerelease: boolean }[]
  commits: { sha: string; message: string; author: string; date: string; url: string }[]
  pulls: { number: number; title: string; url: string; author: string }[]
  issues: { number: number; title: string; url: string }[]
  /** GitHub Actions runs, newest first. */
  runs?: { id: number; name: string; status: string; conclusion: string | null; branch: string; url: string; date: string }[]
}

export interface GitHubRepo {
  fullName: string
  name: string
  private: boolean
  description: string | null
  language: string | null
  updatedAt: string
  defaultBranch: string
  url: string
  cloneUrl: string
  stars: number
  fork: boolean
  archived: boolean
  homepage: string | null
}

export interface GitSiteStatus {
  isRepo: boolean
  branch: string | null
  /** owner/name when the remote is on GitHub. */
  remote: string | null
  changed: number
  lastTag: string | null
}

/** A project with Git, for "what you are working on". */
export interface GitWorking {
  site: string
  branch: string | null
  remote: string | null
  host: 'github' | 'azure' | 'other' | null
  /** Files changed since the last commit. */
  changed: number
  /** Commits that are not on the server yet. */
  ahead: number
  /** The last time anything happened: a commit, or a change. */
  at: number
}

export interface GitPushOptions {
  /** main: update the main branch. branch: a new branch. tag: main plus a version tag. release: tag plus a GitHub release. */
  mode: 'main' | 'branch' | 'tag' | 'release'
  message: string
  branch?: string
  base?: string
  tag?: string
  notes?: string
  /** Overwrite what is on GitHub when it has commits this Mac does not. */
  replace?: boolean
  /** Push to this existing repository (owner/name). */
  repo?: string
  /** Or create a new one. */
  create?: { name: string; private: boolean }
}

export interface GitPushResult {
  mode: GitPushOptions['mode']
  commit: string
  ref: string
  url?: string
}

export interface KV {
  key: string
  value: string
  enabled: boolean
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'

export interface ApiAssertion {
  enabled: boolean
  /** What to check in the response. */
  source: 'status' | 'time' | 'header' | 'body' | 'json'
  /** Header name or JSON path (like data.items[0].id), when the source needs one. */
  path: string
  op: 'eq' | 'neq' | 'contains' | 'exists' | 'lt' | 'gt'
  value: string
}

export interface ApiExtract {
  enabled: boolean
  /** Variable to set, such as token. */
  name: string
  /** JSON path in the response body, or header:Name for a header. */
  path: string
}

export interface ApiTestResult {
  name: string
  pass: boolean
  detail: string
}

export interface ApiRequest {
  id: string
  name: string
  /** Folder inside the collection, like "Orders/Admin". */
  folder?: string
  tests?: ApiAssertion[]
  extract?: ApiExtract[]
  method: HttpMethod
  url: string
  query: KV[]
  headers: KV[]
  body: { type: 'none' | 'json' | 'text' | 'form' | 'urlencoded' | 'graphql'; text: string; form: KV[]; /** GraphQL variables, as JSON. */ variables?: string }
  auth: {
    type: 'none' | 'bearer' | 'basic' | 'apikey' | 'oauth2'
    token: string
    user: string
    pass: string
    /** API key: the header or query name, such as X-API-Key. */
    keyName?: string
    keyIn?: 'header' | 'query'
    /** OAuth 2 client credentials. */
    tokenUrl?: string
    clientId?: string
    clientSecret?: string
    scope?: string
  }
}

export interface ApiCollection {
  id: string
  name: string
  requests: ApiRequest[]
  /** Collection variables, used when the environment does not set the same name. */
  variables?: KV[]
}

export interface ApiEnvironment {
  id: string
  name: string
  vars: KV[]
}

export interface ApiHistoryItem {
  at: number
  method: HttpMethod
  url: string
  status: number
  ms: number
  /** The request as it was sent, so it can be opened again. */
  request?: ApiRequest
}

export interface ApiScanFinding {
  severity: ReconSeverity
  title: string
  request: string
  url: string
  detail: string
  fix: string
  status: 'confirmed' | 'possible'
}
export interface ApiScanRow {
  name: string
  method: HttpMethod
  url: string
  status: number | null
  signedOut: number | null
  note: string
}
/** A security test of one collection, from one side of the network. */
export interface ApiScan {
  id: string
  collection: string
  name: string
  createdAt: string
  from: 'outside' | 'inside'
  env?: string
  rows: ApiScanRow[]
  findings: ApiScanFinding[]
  counts: Record<ReconSeverity, number>
  notes: string[]
  sent: number
}

export interface ApiStore {
  collections: ApiCollection[]
  environments: ApiEnvironment[]
  activeEnv: string | null
  history: ApiHistoryItem[]
  /** Keep cookies between requests, like a browser (on unless turned off). */
  cookies?: boolean
  /** Values saved from responses into a site's environment. */
  siteVars?: Record<string, KV[]>
}

export interface ApiResponse {
  status: number
  statusText: string
  ms: number
  bytes: number
  headers: [string, string][]
  body: string
  contentType: string
  truncated: boolean
  /** The address actually requested, after variables were filled in. */
  url: string
  tests: ApiTestResult[]
  /** Variables saved from this response into the active environment. */
  saved: { key: string; value: string }[]
}

export type ApiCodeLang = 'curl' | 'fetch' | 'axios' | 'php' | 'laravel' | 'python' | 'go' | 'httpie'

export interface ApiImportResult {
  collection?: ApiCollection
  environment?: ApiEnvironment
}

export interface ApiRunResult {
  id: string
  name: string
  status: number | null
  ms: number
  tests: ApiTestResult[]
  error: string | null
}

export interface DeployResult {
  uploaded: number
  skipped: number
  bytes: number
  seconds: number
}

export interface DeployTarget {
  serverId: string
  remotePath: string
  /** Extra names or paths to leave out, like uploads or *.sql. */
  excludes?: string[]
}

export interface SkillPackInfo {
  id: string
  name: string
  repo: string
  license: string
  about: string
  installed: boolean
  commit: string | null
  at: string | null
  loaded: string[]
  /** Reference guides that come with its skills (Cloudflare's audit has 14). */
  guides?: number
}

export interface PhpQuick {
  settings: { key: string; label: string; hint: string; options: { value: string; label: string }[]; value: string; fallback: string }[]
}

export interface PhpToolInfo {
  id: string
  name: string
  command: string
  about: string
  version: string | null
}

export interface OverviewPulse {
  /** The busiest sites today, each with its own last half hour. */
  bySite: { host: string; perMinute: number[]; today: number; errors: number; medianMs: number }[]
  /** Each running service or dev server, with what it uses now. */
  processes: { name: string; cpu: number; memMb: number; uptimeSec: number; count: number }[]
  perMinute: number[]
  today: number
  errorsToday: number
  medianMs: number
  /** Emails Mailpit caught, when it is running. */
  mail: number | null
  /** The newest database backup. */
  lastBackup: string | null
  /** The latest code review: its site and findings by severity. */
  review: { title: string; at: string; critical: number; high: number; medium: number; low: number } | null
}

export interface ViewRect {
  x: number
  y: number
  width: number
  height: number
}

export interface IdeStatus {
  /** The editor (code-server) is installed. */
  installed: boolean
  version: string | null
  /** The Laramac Code app is in ~/Applications, and its version. */
  appInstalled: boolean
  appVersion: string | null
  extensions: { id: string; name: string; why: string; group: string; state: 'installed' | 'failed' | 'missing' }[]
}

export interface ClaudeSetupStatus {
  claudeCode: boolean
  /** Laramac's tools in Claude Code (claude and claudelm). */
  mcpClaudeCode: McpStatus['claude']
  desktopApp: boolean
  desktopConnected: boolean
  skills: boolean
  claudeLm: { installed: boolean; model: string | null }
  /** The model chosen in the Assistant, used by claudelm and local reviews. */
  model: string | null
  inPath: boolean
  /** The model's context in LM Studio, when it was checked. */
  context: { ok: boolean; after: number | null; max: number | null; note: string } | null
  notes: string[]
}

export interface McpStatus {
  enabled: boolean
  running: boolean
  url: string
  /** The command other tools can use to connect, with the token. */
  command: string
  claude: 'connected' | 'not-connected' | 'not-installed'
  error: string | null
}

export interface SnapshotInfo {
  id: string
  site: string
  note: string
  createdAt: number
  bytes: number
  database: { engine: 'mysql' | 'mariadb'; name: string } | null
  /** Why the database was left out, when the site has one. */
  databaseSkipped: string | null
}

export interface PackageInfo {
  id: string
  group: 'php' | 'database' | 'language' | 'tool' | 'brew' | 'cache'
  /** The service that runs from it. */
  service?: ServiceId
  name: string
  detail: string
  bytes: number
  /** The version Laramac runs (databases) or uses by default (PHP). Only set where several can be installed. */
  active?: boolean
}

export interface DatabaseInfo {
  engine: 'mysql' | 'mariadb'
  name: string
  tables: number
  bytes: number
  rows: number
}

export type SshShellResult = { status: 'connected'; session: string } | { status: 'unknown-host'; fingerprint: string }

export type SftpConnectResult =
  | { status: 'connected'; session: string; home: string }
  | { status: 'unknown-host'; fingerprint: string }

export interface LlmConfig {
  baseUrl: string
  model: string
}

export interface AppSettings {
  /** Which Claude model reviews run on: auto picks the right one for each job. */
  claudeModels?: 'auto' | 'default' | 'haiku' | 'sonnet' | 'opus'
  wwwPath: string
  tld: string
  glass: boolean
  /** smoke: dark smoked glass everywhere. frost: light frosted glass that follows light and dark mode. */
  glassStyle: 'hound' | 'spectrum' | 'ion'
  /** Light or dark: follow the Mac, or always one. Every look has both. */
  appearance?: 'auto' | 'light' | 'dark'
  /** Set once the move to the dark default has been made, so it never repeats. */
  darkDefault?: boolean
  /** The first-run tour has been seen. */
  tourDone: boolean
  /** Send dump() and dd() to the Dumps window instead of the page. */
  dumps: boolean
  /** Xdebug loaded into PHP (step debugging). Off by default: it slows PHP down. */
  xdebug: boolean
  /** Xdebug's profiler, for pages that ask for it. Off by default. */
  profiler?: boolean
  defaultPhp: string | null
  phpFlavor: 'full' | 'light'
  mysqlVersion: string
  /** Nightly backups of every site. Off until you turn it on. */
  backupSchedule?: BackupSchedule
  /** When the last scheduled backup ran, so a sleeping Mac catches up once. */
  lastScheduledBackup?: number | null
  postgresMajor: string
  /** The web server on the standard ports. Apache by default. */
  primaryServer: 'apache' | 'nginx'
  /** Ports of the primary web server. */
  httpPort: number
  httpsPort: number
  /** Ports of the other web server, so both can run together. */
  secondaryHttpPort: number
  secondaryHttpsPort: number
  shareProvider: 'cloudflare' | 'ngrok' | 'localhostrun' | 'pinggy'
  ngrokToken: string
  /** 'auto' (the first editor found), an editor id from seckit/editors.ts, or 'custom' (editorApp). */
  editor: string
  /** The .app chosen with "Choose another app". */
  editorApp?: string | null
  /** Skill packs you removed, so they are not fetched again by themselves. */
  packsDeclined?: string[]
  /** Whether the person agreed to download the skill packs. Unset until they are asked. */
  packsAsk?: 'yes' | 'no'
  /** Show the Ask Claude and Troubleshoot buttons on remote servers. Off until you switch it on. */
  serversClaude?: boolean
  /** Servers whose security scan runs again every week, without an AI. */
  watchServers?: string[]
  /** Start what was running when Laramac opens. After an update it always does. */
  resumeServices?: boolean
  /** Close idle Remote pages behind Touch ID or your Mac password after this many minutes. 0 is never. */
  remoteLockMinutes?: number
  /** How many files copy at once to a server. */
  transferParallel?: number
  /** Top speed for transfers in MB per second. 0 is no limit. */
  transferLimitMb?: number
  /** The newest skill pack version already announced, so each update is announced once. */
  packsNotified?: Record<string, string>
  /** The accent colour of the Studio look and of Laramac Code's theme. */
  accent?: 'blue' | 'violet' | 'teal' | 'amber' | 'rose'
  /** The app's font: Apple's own (SF Pro) or Poppins. */
  uiFont?: 'system' | 'poppins'
  /** How Laramac Code looks: three different layouts. */
  codeLook?: 'hound' | 'spectrum' | 'ion'
  /** Dark or light in Laramac Code: follow Laramac (default), or choose. */
  codeAppearance?: 'follow' | 'dark' | 'light' | 'auto'
  /** Laramac Code's font and size. */
  editorFont?: 'system' | 'jetbrains' | 'fira' | 'cascadia' | 'menlo'
  editorFontSize?: number
  /** Let phones and other computers on the network open your sites. Off by default. */
  allowLan: boolean
  notifications: boolean
  autoUpdateCheck: boolean
  /** Lets Claude Code and other AI tools work with Laramac over MCP. */
  mcpEnabled: boolean
  /** Serve every project at http://localhost/<folder> and http://127.0.0.1/<folder>. */
  hostLocalhostFolders: boolean
  /** Slack, Teams, Discord or other webhook for errors (and, if chosen, finished work). The address is in the Keychain. */
  webhook?: { kind: 'slack' | 'teams' | 'discord' | 'generic'; events: 'errors' | 'all' }
  /** The release whose look was last applied, so a new default look reaches everyone once. */
  lookVersion?: number
  /** Databases backed up once a day. */
  dbBackups?: { engine: 'mysql' | 'mariadb'; name: string }[]
  /** How many daily backups to keep per database. */
  dbBackupKeep?: number
  /** Also answer <name>.localhost for every site. */
  hostDotLocalhost: boolean
  /** Which AI coding tool the per-site button opens. */
  aiTool: string
  siteConfig: Record<string, SiteConfig>
  llm: LlmConfig
  /** The AI picked last for scans and advice. */
  thinker?: AiChoice
}

export interface ToolsStatus {
  dnsReady: boolean
  caTrusted: boolean
  phpmyadmin: boolean
  adminer: boolean
  cloudflared: boolean
  ngrok: boolean
  composer: boolean
  homebrew: boolean
  /** The editors and IDEs found on this Mac, and the one Laramac opens. */
  editors: { id: string; name: string }[]
  editor: string | null
  claude: boolean
  platform: string
}

/** Whether Mailpit only catches mail, or also sends it on through a real provider. */
export interface MailRelay {
  /** catch: keep everything in Mailpit. release: send only what you release. all: send everything. */
  mode: 'catch' | 'release' | 'all'
  preset: string
  host: string
  port: number
  security: 'starttls' | 'tls' | 'none'
  username: string
  /** Sender to use for every message, or empty to keep each app's own. */
  from: string
  hasPassword: boolean
}

export interface MailRelayInput extends Omit<MailRelay, 'hasPassword'> {
  /** A new password, null to remove it, or left out to keep it. */
  password?: string | null
}

/** The settings in a project's laramac.yml. */
export interface ProjectFile {
  php?: string
  https?: boolean
  aliases?: string[]
  services?: ServiceId[]
  database?: { engine: 'mysql' | 'mariadb' | 'postgres'; name: string }
  dev?: { command: string; proxy: boolean }
  setup?: string[]
}

export interface ProjectPlan {
  steps: string[]
  /** Commands from the file, shown word for word before they run. */
  commands: string[]
}

export interface DumpItem {
  id: string
  /** Symfony's HTML rendering, shown in a sandboxed frame. */
  html: string
  text: string
  file: string | null
  line: number | null
  name: string | null
  uri: string | null
  method: string | null
  command: string | null
  at: number
}

/** An Omega review as it runs: which step, what it is doing, and how it ended. */
export interface OmegaProgress {
  id: string
  name: string
  reviewer: string
  status: 'running' | 'done' | 'failed' | 'stopped' | 'paused'
  phase: 'copy' | 'hunt' | 'prove' | 'recheck' | 'fix' | 'report'
  startedAt: number
  lines: { at: number; text: string }[]
  /** The model that did each step, as Claude Code reports it. */
  models: Partial<Record<'hunt' | 'prove' | 'recheck' | 'fix', string>>
  retest: boolean
  error?: string
}

/** An Omega review that stopped before the end and can go on. */
export interface OmegaPaused {
  id: string
  name: string
  phase: 'hunt' | 'prove' | 'recheck' | 'fix'
  at: number
  why: string
  /** The model, when it is not Claude. */
  ai?: string
  /** The testing step is done, so a report can be written without the rest. */
  canReport: boolean
}

export interface OmegaCounts {
  proven: number
  read: number
  possible: number
  ruledOut: number
  fixed: number
  /** Findings with a fix that was tested on the copy. */
  solved?: number
  tests: number
  /** The review this one tested again. */
  retestOf?: string
}

/** What a package update means for the project's own code. */
export interface PackageRisk {
  level: 'safe' | 'care' | 'risk'
  title: string
  text: string
  files: string[]
}

export interface TrialCheck {
  /** Null: it could not be decided. */
  ok: boolean | null
  title: string
  text: string
}
export interface TrialResult {
  /** Null when the update did not even install, so there is nothing to keep. */
  id: string | null
  site: string
  names: string[]
  ok: boolean
  checks: TrialCheck[]
}

export interface PatchFile {
  path: string
  /** blocked: a folder or link is in the way, so it is never written. */
  state: 'new' | 'changed' | 'same' | 'blocked'
  size: number
  protected: boolean
}
export interface PatchWarning {
  level: 'stop' | 'care' | 'info'
  kind: 'packages' | 'settings' | 'yours' | 'broken' | 'odd' | 'database'
  title: string
  text: string
  files: string[]
}
export interface PatchPlan {
  id: string
  site: string
  name: string
  /** Read-me files next to the project folder in the zip: not copied. */
  notes: string[]
  files: PatchFile[]
  counts: { new: number; changed: number; same: number }
  warnings: PatchWarning[]
  /** Laramac suggests leaving the packages as they are. */
  keepPackages: boolean
}
export interface PatchApplied {
  written: number
  left: number
  snapshot: string
  /** How the site answered before and after, when the web server is on. */
  before: number | null
  after: number | null
  broke: boolean
}

export interface TunnelInfo {
  id: string
  serverId: string
  server: string
  remotePort: number
  localPort: number
  since: number
}
export interface CheckupItem {
  level: 'bad' | 'care' | 'info' | 'good'
  title: string
  text: string
  /** A command to run yourself. Laramac never runs it. */
  fix?: string
}
/** A PostgreSQL or MongoDB database. */
export interface OtherDb {
  engine: 'postgres' | 'mongodb'
  name: string
  bytes: number
  /** Tables, or collections. */
  tables: number
  rows: number
}
/** What happened when a backup was tried. */
export interface RestoreTest {
  site: string
  id: string
  at: number
  backupAt: number
  ok: boolean
  files: number
  filesNow: number
  tables?: number
  tablesNow?: number
  note: string
}
/** Something to improve in a database. The SQL is shown, never run by itself. */
export interface DbAdvice {
  level: 'bad' | 'care' | 'info'
  title: string
  text: string
  sql?: string
  careful?: string
}
/** One running service, close up. */
export interface ServiceDetail {
  pid: number | null
  /** When it started, in ms. */
  since: number | null
  /** Percent of one core, and bytes. */
  cpu: number | null
  memory: number | null
  log: string
  folder: string
}
/** One problem on a server. The same id in the next scan means the same problem. */
export interface ServerFinding {
  id: string
  /** Which part of the scan found it. */
  source: 'settings' | 'accounts and files' | 'system packages' | 'app packages' | 'reached from outside' | 'AI'
  severity: ReconSeverity
  /** Confirmed: a fact read on the server shows it. Possible: the facts point to it. */
  status: 'confirmed' | 'possible'
  title: string
  what: string
  /** The fact it rests on. */
  seen: string
  /** Why it matters, when the AI wrote it. Fixed checks are explained by explain.ts. */
  why?: string
  command?: string
  check?: string
  undo?: string
  careful?: string
  /** After a rescan. */
  state?: 'new' | 'still' | 'back' | 'not looked at'
}
export interface ServerPackage {
  name: string
  version: string
  /** The app it belongs to, for packages of a site. */
  app?: string
  ids: string[]
  worst: ReconSeverity
  fixedIn: string | null
  /** On CISA's list of problems that are used in real attacks. */
  exploited?: boolean
  summary?: string
}
export interface ServerScanInfo {
  id: string
  server: string
  name: string
  createdAt: string
  finishedAt?: string
  status: 'running' | 'done' | 'failed'
  error?: string
  steps: ReconStep[]
  counts: Record<ReconSeverity, number>
  ai?: string
  /** The scan this one is compared with. */
  previous?: string
  fixed?: number
}
export interface ServerScan extends ServerScanInfo {
  os: string
  overall: string
  findings: ServerFinding[]
  fixedNow: ServerFinding[]
  /** Suspicions the second look proved wrong, with the reason. */
  ruledOut: { title: string; reason: string }[]
  packages: ServerPackage[]
  /** Packages with problems nobody has fixed yet: nothing to do but wait. */
  waiting: number
  good: string[]
  limits: string[]
}
/** One open port of a machine on the network, and what was learned about it. */
export interface NetPort {
  port: number
  service: string
  product?: string
  version?: string
  php?: string
  /** What the greeting adds, such as the Linux it runs on. */
  note?: string
  app?: string
  web?: string
  title?: string
  status?: number
  certificate?: string
}
export interface NetHost {
  ip: string
  name?: string
  mac?: string
  guess: string
  /** What the AI makes of it. */
  ai?: string
  ports: NetPort[]
  /** Was not there last time. */
  fresh?: boolean
}
export interface NetFinding {
  id: string
  host: string
  port?: number
  severity: ReconSeverity
  /** Confirmed: the machine showed it. Possible: it rests on a version number. */
  status: 'confirmed' | 'possible'
  title: string
  what: string
  seen: string
  fix: string
  fresh?: boolean
}
export interface NetScanInfo {
  id: string
  target: string
  createdAt: string
  finishedAt?: string
  status: 'running' | 'done' | 'failed' | 'cancelled'
  error?: string
  steps: ReconStep[]
  counts: Record<ReconSeverity, number>
  machines: number
  ai?: string
  previous?: string
}
export interface NetScan extends NetScanInfo {
  hosts: NetHost[]
  findings: NetFinding[]
  overall?: string
  next?: string[]
  gone: string[]
  limits: string[]
}
export interface CompareResult {
  same: number
  different: string[]
  onlyHere: string[]
  onlyThere: string[]
  /** Settings and keys, which are meant to differ. */
  settings: string[]
}

export interface ApiSpeed {
  sent: number
  failed: number
  /** Answers of 500 and up, or "too many requests". */
  errors: number
  fastest: number
  typical: number
  slow: number
  slowest: number
  times: number[]
  stopped?: boolean
}
export interface ApiChange {
  path: string
  kind: 'added' | 'removed' | 'changed' | 'type'
  before: string
  after: string
}
export interface ApiSafetyItem {
  level: 'bad' | 'care' | 'good'
  title: string
  text: string
}

export type ReviewFocus = 'security' | 'bugs' | 'all'

export type ReviewSource = { kind: 'site'; site: string } | { kind: 'github'; repo: string } | { kind: 'git'; url: string; token?: string } | { kind: 'zip'; id: string }

/** Zips of code you picked for a review. The main process keeps where they are. */
export interface PickedZip {
  id: string
  name: string
  files: string[]
  bytes: number
}

/** Who reviews: Claude Code (your sign-in or your own model), Codex, Gemini CLI, CodeRabbit, or a model directly. */
export type ReviewerKind = 'claude' | 'claude-local' | 'codex' | 'gemini' | 'coderabbit' | 'model'

export interface PackUpdateInfo {
  id: string
  current: string | null
  latest: string | null
  available: boolean
  checkedAt: string | null
  changes: string | null
  error?: string
}

export interface ReviewRequest {
  source: ReviewSource
  reviewer: ReviewerKind
  /** Omega: tests a private copy of the project. Retest names an earlier Omega review. */
  omega?: { consent: boolean; downloads: boolean; retest?: string; claudeRechecks?: boolean; ai?: AiChoice; deeper?: boolean; fixes?: boolean }
  focus: ReviewFocus
  /** Run Laramac's own scanners first (Opengrep, Betterleaks, OSV-Scanner). */
  scanners?: boolean
  /** A second reviewer checks the findings of a quick review. On unless false. */
  second?: boolean
  /** The skills to load (ids from review:skill-plan). Left out: the recommended ones. */
  skills?: string[]
}

export interface SkillChoice {
  id: string
  name: string
  source: string
  about: string
  guides: number
}

export interface SkillPlan {
  /** What the project is made of, as short tags (php, laravel, react...). */
  stack: string[]
  items: SkillChoice[]
  recommended: string[]
  files: number
}

export interface ReviewerOption {
  id: ReviewerKind
  name: string
  installed: boolean
  /** Why it cannot run yet, in words. */
  note?: string
  /** Choosing this also picks this model server and model (for example DeepSeek), so no other setting is needed first. */
  llm?: { baseUrl: string; model: string }
}

export interface SecretHit {
  file: string
  line: number
  kind: string
}

export interface ReviewInfo {
  id: string
  title: string
  folder: string
  reviewer: ReviewerKind
  /** The Claude Code session that did the review, to carry on with it. */
  session?: string
  /** Skills the reviewer had. */
  skills?: string[]
  /** What you decided about each finding, by its number in the report. */
  triage?: Record<number, 'fixed' | 'accepted' | 'not-a-problem'>
  focus: ReviewFocus
  at: string
  counts: Record<'critical' | 'high' | 'medium' | 'low', number>
  secrets: number
  omega?: OmegaCounts
  /** Downloaded for this review only; the copy was deleted when it finished. */
  remote?: boolean
}

export interface ReviewResult {
  id: string
  title: string
  folder: string
  reviewer: ReviewerKind
  session?: string
  skills?: string[]
  markdown: string
  secrets: SecretHit[]
  files: number
  ms: number
  reportPath: string
  counts: Record<'critical' | 'high' | 'medium' | 'low', number>
  remote?: boolean
  omega?: OmegaCounts
}

export interface AuditFinding {
  tool: 'composer' | 'npm'
  package: string
  severity: 'critical' | 'high' | 'medium' | 'low' | 'unknown'
  title: string
  id?: string
  link?: string
  affected?: string
  fix?: string
}

export interface AuditResult {
  /** Which package managers were checked. */
  checked: string[]
  problems: string[]
  findings: AuditFinding[]
}

export interface ScanFinding {
  template: string
  name: string
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical' | 'unknown'
  matched: string
  description?: string
  remediation?: string
  reference?: string[]
  /** CWE ids from the template, like "cwe-79". */
  cwe?: string[]
  tags?: string[]
}

export interface ScanResult {
  target: string
  findings: ScanFinding[]
  ms: number
  /** The findings under the OWASP Top 10, and what this scan could see. */
  owasp?: OwaspChecklistInfo
}

export interface OwaspItemInfo {
  id: string
  name: string
  about: string
  howToCheck: string
  status: 'issues' | 'checked' | 'not-checked'
  count: number
  worst: 'critical' | 'high' | 'medium' | 'low' | 'info' | null
  examples: string[]
  checkedBy: string[]
}

export interface OwaspChecklistInfo {
  items: OwaspItemInfo[]
  other: number
  covered: number
}

export type ModelApi = 'openai' | 'anthropic'

/** A model server you added yourself. The key stays in the main process. */
export interface ModelServer {
  id: string
  name: string
  baseUrl: string
  api: ModelApi
  hasKey: boolean
}

export interface ModelServerInput {
  id?: string
  name: string
  baseUrl: string
  api: ModelApi
  /** A new key, null to remove the key, or left out to keep the current one. */
  key?: string | null
}

/** Which AI does a job: Claude Code, or a model on a server you added or that runs on this Mac. */
export type AiChoice = { kind: 'claude' } | { kind: 'model'; baseUrl: string; model: string } | { kind: 'opencode'; model: string }
export interface AiThinker {
  choice: AiChoice
  name: string
  about: string
  ready: boolean
  /** What it needs to answer leaves this Mac. */
  remote: boolean
  models: string[]
  /** Its address when Claude Code can work on it, which Omega needs. */
  agent?: string
}

export interface LocalLlm {
  /** Set for servers you saved. */
  id?: string
  /** LM Studio, Ollama, vMLX (:8000), or the name you gave it. */
  provider: string
  /** The AI tool card this server belongs to, when known. */
  toolId?: 'ollama' | 'lmstudio' | 'vmlx' | 'omlx'
  baseUrl: string
  api: ModelApi
  /** Chat models only (embedding models cannot chat), loaded ones first. */
  models: string[]
  /** Models already in memory, which answer straight away. */
  loaded: string[]
  /** Not on this Mac: prompts leave it. */
  remote: boolean
  saved: boolean
  /** For saved servers: whether it answered just now. */
  online?: boolean
}

export interface LlmTest {
  ok: boolean
  ms: number
  reply?: string
  error?: string
}

export interface SiteLogSource {
  name: string
  path: string
  /** Empty when sent back to the window; only the model sees the text. */
  text: string
}


export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type ProjectKind = 'blank' | 'wordpress' | 'laravel'

/** What Laramac found inside a file or folder chosen for import. */
export interface ImportSetupStep {
  id: 'env' | 'composer' | 'node' | 'build' | 'python' | 'go' | 'dotnet' | 'migrate'
  label: string
  /** The command, as shown to the person. */
  detail: string
  command: string[]
  /** A second command run right after the first. */
  then?: string[]
  /** Runs code from the project (install scripts, migrations). */
  runsCode: boolean
}

export interface ImportPlan {
  id: string
  sourceName: string
  hasProject: boolean
  suggestedName: string
  kind: SiteKind | null
  sqlFiles: { path: string; size: number }[]
  suggestedDb: string
  /** Installed engines that can take a MySQL dump. */
  engines: ('mysql' | 'mariadb')[]
  oldUrl: string | null
  configFile: 'wp-config.php' | '.env' | null
  hasVendor: boolean
  warnings: string[]
  /** What it takes to get the project running, for the person to agree to. */
  setup: ImportSetupStep[]
  /** The dev server command, for projects that run their own server. */
  dev: string | null
  /** Framework, when it can be told: Next.js, Vue, Django... */
  framework: string | null
  /** Where it came from: a file or folder on this Mac, or a Git address. */
  from: 'file' | 'git'
}

export interface ImportAnswers {
  name: string
  sqlFile: string | null
  engine: 'mysql' | 'mariadb'
  database: string
  updateConfig: boolean
  replaceUrl: boolean
  /** Ids of the setup steps to run. */
  setup: string[]
  /** Set up the dev server and start it. */
  startDev: boolean
}

export interface ImportResult {
  site: string | null
  database: string | null
  skipped: number
  sites: SiteInfo[]
  /** Setup steps that did not finish, with the reason. */
  failed: { label: string; error: string }[]
  /** The address to open: the dev server when there is one. */
  url: string | null
}

/** Every request the renderer can make to the main process. */
export interface Channels {
  'settings:get': { args: []; result: AppSettings }
  'settings:set': { args: [Partial<AppSettings>]; result: AppSettings }
  'services:list': { args: []; result: ServiceInfo[] }
  'services:toggle': { args: [ServiceId]; result: ServiceInfo[] }
  'services:restart': { args: [ServiceId]; result: ServiceInfo[] }
  'services:detail': { args: [ServiceId]; result: ServiceDetail }
  'services:log-reveal': { args: [ServiceId]; result: void }
  'services:install': { args: [ServiceId]; result: void }
  'services:start-all': { args: []; result: ServiceInfo[] }
  'services:stop-all': { args: []; result: ServiceInfo[] }
  'jobs:list': { args: []; result: JobInfo[] }
  'sites:list': { args: []; result: SiteInfo[] }
  'sites:set-config': { args: [string, SiteConfig]; result: SiteInfo[] }
  'sites:remove': { args: [string]; result: SiteInfo[] }
  'sites:create': { args: [ProjectKind, string]; result: SiteInfo[] }
  'runtimes:list': { args: []; result: RuntimeInfo[] }
  'runtimes:latest': { args: []; result: Partial<Record<RuntimeId, string>> }
  'runtimes:install': { args: [RuntimeId]; result: RuntimeInfo[] }
  'starters:versions': { args: []; result: Record<string, string> }
  'starters:create': { args: [StarterRequest]; result: SiteInfo[] }
  'starters:readiness': { args: []; result: StarterReadiness }
  'backends:status': { args: []; result: BackendStatus }
  'backends:add': { args: [string, BackendKind]; result: SiteInfo[] }
  'backends:start': { args: [string]; result: SiteInfo[] }
  'backends:stop': { args: [string]; result: SiteInfo[] }
  'dev:start': { args: [string]; result: SiteInfo[] }
  'dev:stop': { args: [string]; result: SiteInfo[] }
  'dev:logs': { args: [string]; result: string }
  'dev:setup': { args: [string, string | null]; result: SiteInfo[] }
  'sites:open-folder': { args: [string]; result: void }
  'sites:open-url': { args: [string]; result: void }
  'sites:open-editor': { args: [string]; result: void }
  'editors:choose-app': { args: []; result: { app: string; name: string } | null }
  'sites:open-with': { args: [string, string]; result: void }
  'overview:pulse': { args: []; result: OverviewPulse }
  'php:quick': { args: []; result: PhpQuick }
  'php:quick-set': { args: [string, string]; result: PhpQuick }
  'phptools:list': { args: []; result: PhpToolInfo[] }
  'phptools:install': { args: [string]; result: PhpToolInfo[] }
  'phptools:remove': { args: [string]; result: PhpToolInfo[] }
  'site:artisan': { args: [string, string]; result: void }
  'ide:status': { args: []; result: IdeStatus }
  'ide:install': { args: []; result: IdeStatus }
  'ide:extensions': { args: []; result: IdeStatus }
  'ide:add-extension': { args: [string]; result: IdeStatus }
  'ide:remove-extension': { args: [string]; result: IdeStatus }
  'ide:open': { args: [string | null]; result: void }
  /** Installs or updates the Laramac Code app from this version's release. */
  'ide:install-app': { args: []; result: IdeStatus }
  'sites:open-claude': { args: [string]; result: void }
  'site:set-notes': { args: [string, string]; result: void }
  /** Terminal in the site's folder, with that site's PHP, Composer and Node first on the PATH. */
  'sites:open-terminal': { args: [string]; result: void }
  'sites:share': { args: [string]; result: string }
  'sites:unshare': { args: [string]; result: void }
  'www:reveal': { args: []; result: void }
  'php:list': { args: []; result: PhpVersionInfo[] }
  'php:install': { args: [string]; result: PhpVersionInfo[] }
  'php:remove': { args: [string]; result: PhpVersionInfo[] }
  'php:set-default': { args: [string]; result: PhpVersionInfo[] }
  'tools:status': { args: []; result: ToolsStatus }
  'tools:setup-dns': { args: []; result: ToolsStatus }
  'tools:trust-ca': { args: []; result: ToolsStatus }
  'tools:install': { args: ['phpmyadmin' | 'adminer' | 'cloudflared' | 'ngrok' | 'composer']; result: ToolsStatus }
  'tools:install-claude': { args: []; result: void }
  'tools:open-external': { args: [string]; result: void }
  'ai:detect': { args: []; result: LocalLlm[] }
  'ai:chat': { args: [ChatMessage[]]; result: string }
  'ai:test': { args: [string, string]; result: LlmTest }
  'ai:thinkers': { args: []; result: { list: AiThinker[]; current: AiChoice } }
  'ai:add-deepseek': { args: [string]; result: { list: AiThinker[]; current: AiChoice } }
  'llm:servers': { args: []; result: ModelServer[] }
  'mail:relay': { args: []; result: MailRelay }
  'review:run': { args: [ReviewRequest]; result: ReviewResult }
  'omega:state': { args: []; result: OmegaProgress | null }
  'omega:paused': { args: []; result: OmegaPaused[] }
  'omega:continue': { args: [string, 'go' | 'report']; result: ReviewResult }
  'omega:drop': { args: [string]; result: OmegaPaused[] }
  'omega:cancel': { args: []; result: boolean }
  'omega:ready': { args: []; result: { ok: boolean; note: string } }
  'omega:export': { args: [string, 'pdf' | 'docx' | 'fix-pdf' | 'fix-docx' | 'pack' | 'patch']; result: string | null }
  'review:pick-zip': { args: [string[] | null]; result: PickedZip | null }
  'packs:updates': { args: []; result: PackUpdateInfo[] }
  'packs:check-updates': { args: []; result: PackUpdateInfo[] }
  'review:skill-plan': { args: [string | null]; result: SkillPlan }
  'dumps:list': { args: []; result: DumpItem[] }
  'db:root-password': { args: ['mysql' | 'mariadb']; result: { set: boolean } }
  'db:set-root-password': { args: ['mysql' | 'mariadb', string]; result: { set: boolean } }
  'sites:logs': { args: [string]; result: SiteLogSource[] }
  'sites:thumbnail': { args: [string, boolean]; result: string | null }
  'cli:status': { args: []; result: { installed: boolean; inPath: boolean; path: string } }
  'cli:install': { args: []; result: { installed: boolean; inPath: boolean; path: string } }
  'project:plan': { args: [string]; result: { file: ProjectFile; plan: ProjectPlan } }
  'project:apply': { args: [string, boolean]; result: SiteInfo[] }
  'project:export': { args: [string]; result: string }
  'dumps:clear': { args: []; result: void }
  'dumps:enable': { args: [boolean]; result: { enabled: boolean; running: boolean } }
  'dumps:status': { args: []; result: { enabled: boolean; running: boolean } }
  'dumps:open-file': { args: [string, number | null]; result: void }
  'review:list': { args: []; result: ReviewInfo[] }
  'review:reviewers': { args: []; result: ReviewerOption[] }
  'recon:start': { args: [ReconRequest]; result: ReconInfo }
  'recon:diff': { args: [string]; result: ReconDiff }
  'recon:export': { args: [string, 'csv' | 'urls' | 'markdown' | 'pdf' | 'docx']; result: string | null }
  'health:check': { args: []; result: HealthIssue[] }
  'health:fix': { args: [string]; result: HealthIssue[] }
  'site:facts': { args: [string]; result: SiteFacts }
  'site:node': { args: [string, string | null]; result: SiteNodeInfo }
  'node:versions': { args: []; result: NodeVersionsInfo }
  'site:requests': { args: [string]; result: RequestSummary }
  'integrations:get': { args: []; result: IntegrationsInfo }
  'webhook:set': { args: [{ kind: 'slack' | 'teams' | 'discord' | 'generic'; events: 'errors' | 'all' } | null, string | null]; result: IntegrationsInfo }
  'webhook:test': { args: []; result: void }
  'raycast:install': { args: []; result: IntegrationsInfo }
  'site:cors': { args: [string, boolean]; result: boolean }
  'site:lan': { args: [string]; result: { urls: string[]; allowLan: boolean; folders: boolean; share: string | null } }
  'site:debug-setup': { args: [string]; result: void }
  'workers:list': { args: [string]; result: WorkersInfo }
  'cmd:list': { args: [string]; result: CommandsInfo }
  'cmd:save': { args: [string, SavedCommand[]]; result: CommandsInfo }
  /** Runs typed words (text), a saved command (savedId) or a found one (argv), in a folder of the site. */
  'cmd:run': { args: [string, { text?: string; argv?: string[]; savedId?: string; cwd?: string; cols?: number; rows?: number }]; result: { id: string; name: string } }
  'cmd:input': { args: [string, string]; result: void }
  'cmd:stop': { args: [string]; result: void }
  'cmd:output': { args: [string]; result: string }
  /** Opens Terminal in the site's folder (for pipes and the like) with the command copied. */
  'cmd:terminal': { args: [string, string]; result: void }
  'workers:save': { args: [string, WorkerConfig[]]; result: WorkersInfo }
  'workers:start': { args: [string, string]; result: WorkersInfo }
  'workers:stop': { args: [string, string]; result: WorkersInfo }
  'workers:logs': { args: [string, string]; result: string }
  'tests:runners': { args: [string]; result: { id: string; name: string; command: string[] }[] }
  'tests:run': { args: [string, string]; result: { summary: TestSummary; output: string; ms: number } }
  'compose:status': { args: [string]; result: { file: string | null; docker: boolean; services: { name: string; state: string; status: string; ports: string }[] } }
  'compose:up': { args: [string]; result: void }
  'compose:down': { args: [string]; result: void }
  'compose:logs': { args: [string]; result: string }
  'hosting:set': { args: [string, HostingConfig, string | null]; result: HostingConfig }
  'hosting:deploy': { args: [string, boolean]; result: 'started' | 'terminal' }
  'db:scramble-plan': { args: [string, string]; result: { table: string; column: string; sql: string }[] }
  'db:scramble': { args: [string, string, string]; result: number }
  'db:schema-diff': { args: [string, string, string]; result: { onlyA: string[]; onlyB: string[]; changed: { table: string; column: string; a: string; b: string }[]; missingColumns: { table: string; column: string; side: 'a' | 'b' }[] } }
  'db:backups': { args: []; result: { list: { engine: string; name: string; files: { file: string; bytes: number; at: string }[] }[]; scheduled: { engine: 'mysql' | 'mariadb'; name: string }[] } }
  'db:backup-now': { args: [string, string]; result: void }
  'db:backup-schedule': { args: [string, string, boolean]; result: { engine: 'mysql' | 'mariadb'; name: string }[] }
  'db:backup-reveal': { args: []; result: void }
  'claude:status': { args: []; result: ClaudeSetupStatus }
  'packs:list': { args: []; result: SkillPackInfo[] }
  'packs:asked': { args: []; result: 'yes' | 'no' | null }
  'packs:answer': { args: [boolean]; result: SkillPackInfo[] }
  'packs:install': { args: [string]; result: SkillPackInfo[] }
  'packs:remove': { args: [string]; result: SkillPackInfo[] }
  'claude:setup': { args: [{ lmToken?: string }]; result: ClaudeSetupStatus }
  'claude:lm-context': { args: []; result: ClaudeSetupStatus }
  'claude:open-lm': { args: [string | null]; result: void }
  'updates:check': { args: [boolean]; result: UpdatesReport }
  'updates:last': { args: []; result: UpdatesReport | null }
  'updates:apply': { args: [string[], boolean]; result: UpdatesApplied }
  'health:board': { args: []; result: HealthBoard }
  'backups:now': { args: []; result: HealthBoard }
  'backups:schedule': { args: [BackupSchedule]; result: HealthBoard }
  'updates:undo': { args: [SafetyCopy[]]; result: string[] }
  'mysql:move-line': { args: [boolean]; result: HealthBoard }
  'mysql:back-line': { args: []; result: HealthBoard }
  'errors:list': { args: []; result: ErrorEntry[] }
  'errors:clear': { args: []; result: ErrorEntry[] }
  'site:update-packages': { args: [string, { names?: string[]; latest?: boolean }]; result: OutdatedPackage[] }
  'node:install': { args: [string]; result: NodeVersionsInfo }
  'node:remove': { args: [string]; result: NodeVersionsInfo }
  'site:env-read': { args: [string, string]; result: string }
  'site:env-write': { args: [string, string, string]; result: void }
  'site:outdated': { args: [string]; result: OutdatedPackage[] }
  'projects:packages': { args: []; result: ProjectPackages[] }
  'projects:try': { args: [string, string[]]; result: TrialResult }
  'projects:try-keep': { args: [string]; result: ProjectPackages }
  'projects:try-drop': { args: [string]; result: void }
  'patch:look': { args: [string, string | null]; result: PatchPlan | null }
  'patch:diff': { args: [string, string]; result: string }
  'patch:apply': { args: [string, { keepPackages: boolean; replaceSettings: boolean; skip: string[] }]; result: PatchApplied }
  'patch:discard': { args: [string]; result: void }
  'projects:check': { args: [string]; result: ProjectPackages }
  /** Newer builds and the next MySQL line, for the Databases page. */
  'db:versions': { args: [boolean]; result: { mysql: MysqlLineInfo | null; items: UpdateItem[]; notes: string[] } }
  'db:others': { args: []; result: OtherDb[] }
  'backups:test': { args: []; result: RestoreTest[] }
  'backups:tests': { args: []; result: RestoreTest[] }
  'db:check-up': { args: ['mysql' | 'mariadb' | 'postgres' | 'mongodb', string]; result: DbAdvice[] }
  'db:question': { args: ['mysql' | 'mariadb' | 'postgres', string, string, AiChoice]; result: { sql: string; says: string } }
  'db:tables': { args: ['mysql' | 'mariadb' | 'postgres', string]; result: { name: string; rows: string }[] }
  'db:query': { args: ['mysql' | 'mariadb' | 'postgres', string, string]; result: { columns: string[]; rows: string[][]; truncated: boolean } }
  'review:findings': { args: [string]; result: ReviewFinding[] }
  'review:owasp': { args: [string]; result: OwaspChecklistInfo }
  'review:triage': { args: [string, number, 'fixed' | 'accepted' | 'not-a-problem' | null]; result: ReviewFinding[] }
  'review:fix-one': { args: [string, number]; result: void }
  'recon:list': { args: []; result: ReconInfo[] }
  'recon:get': { args: [string]; result: ReconDetail }
  'recon:cancel': { args: [string]; result: void }
  'recon:delete': { args: [string]; result: ReconInfo[] }
  'recon:tools': { args: []; result: { subfinder: boolean } }
  'recon:install-subfinder': { args: []; result: { subfinder: boolean } }
  'review:continue': { args: [string, 'terminal' | 'desktop']; result: void }
  'skills:status': { args: []; result: { names: string[]; installed: boolean; desktop: boolean } }
  'skills:install': { args: [boolean]; result: { names: string[]; installed: boolean; desktop: boolean } }
  'desktop:connect': { args: []; result: { connected: boolean; path: string } }
  'desktop:status': { args: []; result: { app: boolean; connected: boolean; path: string } }
  'review:read': { args: [string]; result: string }
  'review:delete': { args: [string]; result: ReviewInfo[] }
  'review:open': { args: [string, 'report' | 'folder' | 'agent']; result: void }
  'web:people': { args: [WebCheckRequest['target']]; result: WebSignIns }
  'web:signin': { args: [WebCheckRequest['target'], 'a' | 'b' | 'out', boolean]; result: WebSignIns }
  'web:forget': { args: []; result: void }
  'web:start': { args: [WebCheckRequest]; result: WebCheckInfo }
  'web:list': { args: []; result: WebCheckInfo[] }
  'web:get': { args: [string]; result: WebCheckDetail }
  'web:cancel': { args: [string]; result: void }
  'web:pause': { args: [string, boolean]; result: void }
  'web:import': { args: [WebCheckRequest['target']]; result: { count: number; total: number; file: string } | null }
  'web:delete': { args: [string]; result: WebCheckInfo[] }
  'web:export': { args: [string, 'pdf' | 'docx']; result: string | null }
  'audit:run': { args: [string]; result: AuditResult }
  'review:repos': { args: ['github' | 'azure', string, string]; result: { name: string; url: string; private: boolean; project?: string }[] }
  'sites:secret-check': { args: [string]; result: SecretHit[] }
  'scan:status': { args: []; result: { installed: boolean; version: string | null } }
  'mail:save-relay': { args: [MailRelayInput]; result: MailRelay }
  'mail:test': { args: [string]; result: void }
  'llm:save': { args: [ModelServerInput]; result: ModelServer[] }
  'llm:delete': { args: [string]; result: ModelServer[] }
  'sites:doctor': { args: [string, ChatMessage[]]; result: { reply: string; sources: SiteLogSource[] } }
  'sites:open-log': { args: [string, string]; result: void }
  'import:choose': { args: []; result: ImportPlan | null }
  'php:xdebug': { args: [boolean]; result: PhpVersionInfo[] }
  'site:boost-state': { args: [site: string]; result: { laravel: boolean; installed: boolean; version: string | null } }
  'site:boost': { args: [site: string, action: 'install' | 'update']; result: void }
  'profiler:info': { args: [site: string]; result: ProfilerInfo }
  'profiler:set': { args: [on: boolean, site?: string]; result: ProfilerInfo | null }
  'profiler:run': { args: [site: string, path: string]; result: { file: string; status: number; report: ProfileReport | null } }
  'profiler:read': { args: [site: string, file: string]; result: ProfileReport }
  'profiler:clear': { args: [site: string]; result: ProfilerInfo }
  'php:import': { args: []; result: PhpVersionInfo[] | null }
  'import:git': { args: [string, string]; result: ImportPlan }
  'import:run': { args: [string, ImportAnswers]; result: ImportResult }
  'import:cancel': { args: [string]; result: void }
  'activity:list': { args: []; result: ActivityItem[] }
  'activity:clear': { args: []; result: ActivityItem[] }
  /** Runs the button under a notice, like showing a file in Finder. */
  'activity:act': { args: [string]; result: void }
  'activity:push': { args: ['info' | 'success' | 'error', string, string | undefined]; result: void }
  'app:info': { args: []; result: AppInfo }
  'app:check-update': { args: []; result: UpdateInfo | null }
  'app:install-update': { args: []; result: void }
  'app:changelog': { args: []; result: ReleaseNote[] }
  'app:reset': { args: [ResetOptions]; result: void }
  'settings:choose-www': { args: []; result: AppSettings | null }
  'php:edit-ini': { args: [string]; result: void }
  'setup:recommended': { args: []; result: SetupReport }
  'ai:tools': { args: []; result: AiTool[] }
  'ai:install-tool': { args: [string, 'cli' | 'app']; result: void }
  'ai:launch-tool': { args: [string, string | null, 'cli' | 'app' | null]; result: void }
  'ssh:list': { args: []; result: SshServer[] }
  'ssh:save': { args: [SshServerInput]; result: SshServer[] }
  'ssh:delete': { args: [string]; result: SshServer[] }
  'ssh:terminal': { args: [string]; result: void }
  'ssh:trust': { args: [string, string]; result: SshServer[] }
  'health:open': { args: [string, string | null]; result: HealthOpenResult }
  'health:sample': { args: [string]; result: ServerHealth }
  'health:close': { args: [string]; result: void }
  'sftp:connect': { args: [string, string | null]; result: SftpConnectResult }
  'sftp:list': { args: [string, string]; result: SftpListing }
  'sftp:download': { args: [string, { path: string; dir: boolean }[]]; result: string | null }
  'sftp:upload': { args: [string, string]; result: string | null }
  'sftp:upload-folder': { args: [string, string]; result: string | null }
  'sftp:mkdir': { args: [string, string, string]; result: void }
  'sftp:rename': { args: [string, string, string]; result: void }
  'sftp:delete': { args: [string, string, boolean]; result: void }
  'sftp:disconnect': { args: [string]; result: void }
  'sftp:upload-paths': { args: [string, string, string[]]; result: string }
  'sftp:zip': { args: [string, string, string[], string]; result: string }
  'sftp:unzip': { args: [string, string, string]; result: string }
  'sftp:chmod': { args: [string, string, string, boolean]; result: void }
  'sftp:stat': { args: [string, string]; result: { mode: string; owner: string; group: string; size: number } }
  'sftp:search': { args: [string, string, string]; result: RemoteSearchHit[] }
  'sftp:read': { args: [string, string]; result: RemoteFileText }
  'sftp:write': { args: [string, string, string]; result: void }
  'sftp:trash': { args: [string, string]; result: string }
  'sftp:copy-path': { args: [string]; result: void }
  'sftp:bookmarks': { args: [string, string[]]; result: SshServer[] }
  'sftp:read-only-guard': { args: [string]; result: boolean }
  'transfers:list': { args: []; result: TransferInfo[] }
  'transfers:pause': { args: [string]; result: void }
  'transfers:resume': { args: [string]; result: void }
  'transfers:cancel': { args: [string]; result: void }
  'transfers:clear': { args: []; result: void }
  'transfers:reveal': { args: [string]; result: void }
  'ssh:keygen': { args: [string, string | null]; result: GeneratedKey }
  'sftp:install-key': { args: [string, string]; result: string }
  'ssh:config-import': { args: []; result: SshConfigHost[] }
  'ssh:audit': { args: [string]; result: ServerAuditEntry[] }
  'ssh:checkup': { args: [string, string | null]; result: { status: 'ok'; os: string; items: CheckupItem[] } | { status: 'unknown-host'; fingerprint: string } }
  'net:mine': { args: []; result: { range: string; name: string; me: string }[] }
  'net:start': { args: [{ target: string; owned: boolean; every: boolean; ai: AiChoice | null }]; result: NetScanInfo }
  'net:cancel': { args: []; result: void }
  'net:list': { args: []; result: NetScanInfo[] }
  'net:get': { args: [string]; result: NetScan }
  'net:delete': { args: [string]; result: NetScanInfo[] }
  'net:export': { args: [string, 'pdf' | 'docx']; result: string | null }
  'server:scan': { args: [string, string | null, AiChoice | null]; result: { status: 'started'; info: ServerScanInfo } | { status: 'unknown-host'; fingerprint: string } }
  'server:watch': { args: [string, boolean]; result: boolean }
  'server:fix-plan': { args: [string, string, { finding?: string; program?: string }]; result: { command: string; lockout: boolean } | { refused: string } }
  'server:fix': { args: [string, string, { finding?: string; program?: string }, string | null, string | null]; result: { ok: boolean; needsSudo: boolean; out: string } }
  'net:signin': { args: [string, string[], { user: string; password: string }[], boolean]; result: { ip: string; status: 'in' | 'refused' | 'no-answer' | 'saved-before'; user?: string; server?: string; note: string }[] }
  'server:scans': { args: [string]; result: ServerScanInfo[] }
  'server:scan-get': { args: [string, string]; result: ServerScan }
  'server:scan-delete': { args: [string, string]; result: ServerScanInfo[] }
  'server:scan-export': { args: [string, string, 'pdf' | 'docx']; result: string | null }
  'ssh:tunnels': { args: []; result: TunnelInfo[] }
  'ssh:tunnel-open': { args: [string, string | null, number]; result: { status: 'open'; tunnel: TunnelInfo } | { status: 'unknown-host'; fingerprint: string } }
  'ssh:tunnel-close': { args: [string]; result: TunnelInfo[] }
  'ssh:compare': { args: [string, string | null, string, string]; result: { status: 'ok'; result: CompareResult } | { status: 'unknown-host'; fingerprint: string } }
  'ssh:commands': { args: [string, ServerCommand[]]; result: SshServer[] }
  'ssh:save-log': { args: [string, string]; result: boolean }
  'remote:touchid': { args: []; result: 'unavailable' | 'ok' | 'denied' }
  'remote:touchid-available': { args: []; result: boolean }
  'ssh:claude-help': { args: [SshClaudeRequest]; result: SshClaudeResult }
  'ssh:claude-ready': { args: []; result: ClaudeHelpInfo }
  'shell:open': { args: [string, string | null, number, number]; result: SshShellResult }
  'shell:write': { args: [string, string]; result: void }
  'shell:resize': { args: [string, number, number]; result: void }
  'shell:close': { args: [string]; result: void }
  'api:load': { args: []; result: ApiStore }
  'api:save': { args: [ApiStore]; result: void }
  'api:send': { args: [ApiRequest, string | null, string | null]; result: ApiResponse }
  'api:speed': { args: [ApiRequest, string | null, string | null, number]; result: ApiSpeed }
  'api:safety': { args: [ApiRequest, string | null, string | null]; result: ApiSafetyItem[] }
  'api:suggest': { args: [ApiResponse]; result: ApiAssertion[] }
  'api:changes': { args: [string, string]; result: ApiChange[] }
  'api:docs': { args: [string]; result: string | null }
  'api:scan': { args: [{ collection: string; env: string | null; envB: string | null; from: 'outside' | 'inside'; authorized: boolean }]; result: ApiScan }
  'api:scan-hosts': { args: [string, string | null]; result: string[] }
  'api:scans': { args: []; result: ApiScan[] }
  'api:scan-delete': { args: [string]; result: ApiScan[] }
  'api:scan-export': { args: [string, 'pdf' | 'docx']; result: string | null }
  'api:run': { args: [string, string | null, string | null]; result: ApiRunResult[] }
  'api:import': { args: [string]; result: ApiImportResult }
  'api:import-file': { args: []; result: ApiImportResult | null }
  'api:export': { args: [string]; result: string | null }
  'api:code': { args: [ApiRequest, string | null, string | null, ApiCodeLang]; result: string }
  'api:site-envs': { args: []; result: ApiEnvironment[] }
  'api:from-site': { args: [string]; result: ApiCollection }
  'api:cookies': { args: []; result: { host: string; names: string[] }[] }
  'api:clear-cookies': { args: []; result: void }
  'git:working': { args: []; result: GitWorking[] }
  'github:account': { args: []; result: { account: GitHubAccount | null; cli: boolean } }
  'azure:account': { args: []; result: AzureAccount | null }
  'azure:sign-in': { args: [string, string]; result: AzureAccount }
  'azure:sign-out': { args: []; result: void }
  'azure:projects': { args: []; result: AzureProject[] }
  'azure:repos': { args: []; result: AzureRepo[] }
  'azure:details': { args: [string, string]; result: AzureRepoDetails }
  'azure:create': { args: [{ projectId: string; name: string; clone: boolean }]; result: { repo: AzureRepo; sites: SiteInfo[] | null } }
  'azure:clone': { args: [string]; result: SiteInfo[] }
  'azure:pull-request': { args: [string, { from: string; to: string; title: string; description: string }]; result: { id: number; url: string } }
  'azure:push': { args: [string, GitPushOptions & { azureRepo?: string; azureCreate?: { projectId: string; name: string } }]; result: GitPushResult }
  'github:sign-in': { args: [string]; result: GitHubAccount }
  'github:sign-in-cli': { args: []; result: GitHubAccount }
  'github:sign-out': { args: []; result: void }
  'github:repos': { args: []; result: GitHubRepo[] }
  'github:edit': { args: [string, { description?: string; private?: boolean; homepage?: string }]; result: GitHubRepo }
  'github:clone': { args: [string]; result: SiteInfo[] }
  'github:site-status': { args: [string]; result: GitSiteStatus & { next: string } }
  'github:push': { args: [string, GitPushOptions]; result: GitPushResult }
  'github:create': { args: [{ name: string; description: string; private: boolean; readme: boolean; clone: boolean }]; result: { repo: GitHubRepo; sites: SiteInfo[] | null } }
  'github:delete': { args: [string]; result: void }
  'github:details': { args: [string]; result: GitHubRepoDetails }
  'github:download-zip': { args: [string]; result: string | null }
  'github:pull': { args: [string]; result: string }
  'deploy:run': { args: [string, DeployTarget, boolean, string | null]; result: DeployResult }
  'clipboard:read': { args: []; result: string }
  'clipboard:write': { args: [string]; result: void }
  'snapshots:list': { args: [string]; result: SnapshotInfo[] }
  'snapshots:create': { args: [string, string]; result: SnapshotInfo[] }
  'snapshots:restore': { args: [string, string]; result: SnapshotInfo[] }
  'snapshots:export': { args: [string, string]; result: string | null }
  'snapshots:delete': { args: [string, string]; result: SnapshotInfo[] }
  'mcp:status': { args: []; result: McpStatus }
  'mcp:enable': { args: [boolean]; result: McpStatus }
  'mcp:connect': { args: []; result: McpStatus }
  'packages:list': { args: []; result: PackageInfo[] }
  'packages:remove': { args: [string]; result: PackageInfo[] }
  'packages:use': { args: [string]; result: PackageInfo[] }
  'db:list': { args: []; result: DatabaseInfo[] }
  'db:create': { args: ['mysql' | 'mariadb', string]; result: DatabaseInfo[] }
  'db:drop': { args: ['mysql' | 'mariadb', string]; result: DatabaseInfo[] }
  'db:export': { args: ['mysql' | 'mariadb', string]; result: string | null }
  'db:import': { args: ['mysql' | 'mariadb', string]; result: DatabaseInfo[] | null }
  'db:open': { args: ['mysql' | 'mariadb', string]; result: void }
}

export type ChannelName = keyof Channels

export interface Events {
  'cmd:data': { id: string; data: string }
  'cmd:exit': { id: string; code: number | null }
  /** Open the Laramac Code page with this address (from "Open in editor" or the Laramac Code app). */
  'ide:show': { url: string | null }
  'services:changed': ServiceInfo[]
  'jobs:changed': JobInfo[]
  'sites:changed': SiteInfo[]
  'updates:changed': UpdatesReport
  'omega:changed': OmegaProgress | null
  'tunnels:changed': TunnelInfo[]
  'activity:changed': ActivityItem[]
  'transfers:changed': TransferInfo[]
  'update:available': UpdateInfo
  'shell:data': { session: string; data: string }
  'shell:exit': { session: string }
  /** The menu bar asks the window to show a page. */
  'app:navigate': string
  'dumps:new': DumpItem
  'recon:changed': ReconInfo
  'web:changed': WebCheckInfo
  'server:scan-changed': ServerScanInfo
  'net:changed': NetScanInfo
  'web:line': { id: string; text: string }
  'recon:line': { id: string; text: string }
}

// ---------------------------------------------------------------- Site page and Doctor

export interface HealthIssue {
  id: string
  level: 'error' | 'warn' | 'info'
  title: string
  detail: string
  site?: string
  /** What Laramac can do about it: start-web, setup-dns, restart:<service>, start-dev:<site>, logs:<site>. */
  fix?: string
  fixLabel?: string
}

export interface PackageAdvisory {
  id: string
  title: string
  link: string | null
  severity: 'critical' | 'high' | 'medium' | 'low' | 'unknown'
}

export interface ProjectPackage {
  name: string
  manager: 'npm' | 'composer'
  /** Null when the project's packages are not installed yet. */
  installed: string | null
  latest: string | null
  /** A newer version the project's own rules already allow. */
  safe: string | null
  /** "major" is a bigger jump than the project allows. */
  status: 'current' | 'update' | 'major' | 'unknown'
  dev: boolean
  abandoned: boolean
  advisories: PackageAdvisory[]
  /** Set when there is something newer. */
  risk?: PackageRisk
}

export interface ProjectPackages {
  site: string
  packages: ProjectPackage[]
  /** What could not be checked, in plain words. */
  notes: string[]
  checkedAt: number | null
}

export interface OutdatedPackage {
  name: string
  manager: 'npm' | 'composer'
  current: string
  wanted: string
  latest: string
  /** A new major version: read its changes before updating. */
  major: boolean
  dev: boolean
  abandoned?: boolean
}

export interface ReviewFinding {
  index: number
  severity: 'critical' | 'high' | 'medium' | 'low'
  title: string
  file?: string
  line?: number
  what?: string
  fix?: string
  /** The OWASP Top 10 category and CWE the reviewer gave, like "A05 Injection, CWE-89". */
  owasp?: string
  triage?: 'fixed' | 'accepted' | 'not-a-problem'
}

export interface ReconDiff {
  first: boolean
  since?: string
  newHosts: string[]
  goneHosts: string[]
  newSourceMaps: string[]
  newFindings: { severity: string; title: string }[]
  fixedFindings: { severity: string; title: string }[]
  newEndpoints: string[]
}

export interface UpdateItem {
  /** laramac, php:8.4, node:main, node:20, runtime:go, tool:composer, brew:httpd, db:mysql or site:shop. */
  id: string
  group: 'laramac' | 'php' | 'node' | 'runtime' | 'service' | 'database' | 'tool' | 'site'
  name: string
  current: string | null
  latest: string
  detail: string
  jump?: 'major' | 'minor' | 'patch'
  /** Updating runs the project's own install scripts, so it needs the person's consent. */
  runsProjectCode?: boolean
  site?: string
}

export interface UpdatesReport {
  items: UpdateItem[]
  checkedAt: number
  /** Things that could not be checked, in words. */
  notes: string[]
}

/** A newer version was installed next to the one in use: ask whether to switch. */
export interface SwapChoice {
  /** The package to switch to, as `packages:use` takes it: mysql:8.4.8, postgres:17.5.0 or php:8.5. */
  id: string
  name: string
  from: string | null
  to: string
  /** Both versions keep their databases in the same data folder, so switching back and forth is safe. */
  sameData: boolean
}

/** One row on the Health page. */
export interface BoardRow {
  id: string
  area: string
  status: 'ok' | 'warn' | 'bad'
  title: string
  detail: string
  action?: { kind: 'page' | 'backup-now'; page?: string; label: string }
}

export interface BackupSchedule {
  on: boolean
  /** Hour of the day, 0 to 23, local time. */
  hour: number
  /** How many nightly backups to keep for each site. */
  keep: number
}

export interface HealthBoard {
  rows: BoardRow[]
  headline: { status: BoardRow['status']; text: string }
  schedule: BackupSchedule
  lastBackupAt: number | null
  /** The newest backups across sites, for the restore list. */
  backups: (SnapshotInfo & { path: string })[]
  mysql: MysqlLineInfo | null
}

export interface MysqlLineInfo {
  current: string
  /** The next long-term line, when its build exists for this Mac. */
  next: string | null
  databases: number
  /** A backup folder from an earlier move, so the page can offer going back. */
  previous: string | null
}

export interface SafetyCopy {
  site: string
  id: string
}

/** One failed update or install, kept in the error log. */
export interface ErrorEntry {
  id: string
  at: number
  source: 'update' | 'job'
  /** What was being done, like "Updating Composer". */
  what: string
  /** A sentence you can act on. */
  plain: string
  /** The raw words of the failure, secrets blanked. */
  message: string
  /** Set for failed updates, so Retry knows what to run again. */
  updateId?: string
}

export interface UpdatesApplied {
  /** Safety copies saved before a database update, so it can be undone. */
  safety?: SafetyCopy[]
  done: string[]
  failed: { id: string; error: string }[]
  report: UpdatesReport
  swaps?: SwapChoice[]
}

export interface SiteNodeInfo {
  /** The major version this site wants, or null when any works. */
  want: string | null
  /** Where that came from: .nvmrc, engines in package.json, chosen on its page... */
  source: string
  installed: boolean
  /** The site's own choice, when there is one. */
  chosen: string | null
  /** Major of the main Node. */
  main: string | null
}

export interface NodeVersionsInfo {
  installed: { major: string; version: string; main: boolean }[]
  /** Newest release of each major line, from nodejs.org; empty when offline. */
  available: { major: string; version: string; lts: string | false }[]
}

export interface SiteFacts {
  database: { engine: string; name: string } | null
  node: string | null
  nodeInfo: SiteNodeInfo
  git: boolean
  envFiles: { file: string; exists: boolean }[]
  reviews: ReviewInfo[]
  answers: number | null
}

// ---------------------------------------------------------------- Recon

export type ReconDepth = 'passive' | 'standard' | 'deep'
export type ReconSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info'

export interface ReconStep {
  id: string
  label: string
  status: 'waiting' | 'running' | 'done' | 'skipped' | 'failed'
  detail?: string
  startedAt?: string
  ms?: number
}

export interface ReconFindingInfo {
  id: string
  severity: ReconSeverity
  title: string
  url?: string
  description?: string
  fix?: string
  kind: string
  /** Confirmed: the problem itself was seen. Possible: the evidence points at it but does not prove it. */
  confidence?: 'confirmed' | 'possible'
  /** The request, the size and fingerprint of the answer, and what in it proves the finding. */
  proof?: { request: string; reproduce: string; status: number; contentType?: string; bytes: number; sha256: string; at: string; shows: string[]; fields?: string[]; /** Seen in the hidden browser: the proof is a link to open. */ browser?: boolean }
  verdict?: 'confirmed' | 'false-positive'
  aiNote?: string
}

export interface ReconInfo {
  id: string
  target: string
  domain: string
  depth: ReconDepth
  reviewer: ReviewerKind | 'none'
  createdAt: string
  finishedAt?: string
  status: 'running' | 'done' | 'failed' | 'cancelled'
  steps: ReconStep[]
  counts: Record<ReconSeverity, number>
  hosts?: number
  live?: number
  scripts?: number
  sourceMaps?: number
  endpoints?: number
  error?: string
}

export interface ReconDetail extends Omit<ReconInfo, 'hosts' | 'endpoints'> {
  findings: ReconFindingInfo[]
  hostCount?: number
  hosts: { host: string; ips: string[]; cname?: string; live?: { url: string; status: number; title?: string; tech: string[] }; sources: string[] }[]
  /** Each site, looked into one by one. */
  sites?: SiteDetail[]
  js: { url: string; bytes: number; sourceMap?: { url: string; files: number; sample: string[] }; endpoints: string[]; secrets: { kind: string; masked: string }[] }[]
  endpoints: string[]
  params: string[]
  urls: number
  report?: string
}

/** A page or file that exists on a site, found by trying names or by asking its API. */
export interface SitePath {
  path: string
  status: number
  kind: 'opens' | 'sign-in' | 'refused' | 'moves on'
  bytes: number
  title?: string
}
/** Everything a stranger can learn about one site of a domain. */
export interface SiteDetail {
  host: string
  url: string
  status: number
  title?: string
  tech: string[]
  ip?: string
  /** Who runs the network it is in. */
  network?: string
  certificate?: { issuer: string; ends: string; days: number; protocol: string; valid: boolean; problem?: string }
  paths: SitePath[]
  /** Parameters the page uses without showing them. */
  params: string[]
  forms: { to: string; fields: string[]; signIn: boolean }[]
  api?: { asked: number; open: number }
  pages: number
  requests: number
  findings?: number
  notes: string[]
}

/** One address of a web scan, and what each visitor got there. */
export interface WebHunt {
  scenarios: { title: string; why: string; tries: string[]; found: number }[]
  /** Ideas that would change something: written down, never sent. */
  byHand: { title: string; why: string; request: string }[]
  /** Findings that together go further. A possible path, not a proven one. */
  chains: { title: string; steps: string[]; how: string; fix: string }[]
  writes: string[]
  /** How many different calls were learned from real use. */
  flows: number
}

export interface WebPageRow {
  url: string
  title?: string
  out?: string
  a?: string
  b?: string
}

export interface WebCheckRequest {
  /** Also look at the addresses imported for this site. */
  imported?: boolean
  target: { kind: 'site'; site: string } | { kind: 'url'; url: string }
  /** 'omega' is a thorough scan followed by AI-planned scenarios. It needs an AI. */
  depth: 'quick' | 'full' | 'omega'
  /** Text only person A should see. Used during the check, never saved. */
  marker?: string
  /** Also run Nuclei's library of known problems. */
  known: boolean
  /** The AI that suggests more pages to open, or null for none. It sees addresses and results, never page text or sign-ins. */
  ai: AiChoice | null
  authorized: boolean
}

export interface WebCheckInfo {
  /** Held where it is until you continue. */
  paused?: boolean
  id: string
  target: string
  depth: 'quick' | 'full' | 'omega'
  createdAt: string
  finishedAt?: string
  status: 'running' | 'done' | 'failed' | 'cancelled'
  steps: ReconStep[]
  people: ('a' | 'b')[]
  counts: Record<ReconSeverity, number>
  requests?: number
  error?: string
}

export interface WebCheckDetail extends WebCheckInfo {
  findings: ReconFindingInfo[]
  pages: WebPageRow[]
  notes: string[]
  /** What Claude's suggestions turned up, one line each. */
  tries?: string[]
  owasp?: OwaspChecklistInfo
  hunt?: WebHunt
}

/** Who has signed in for the next check of a site. */
export interface WebSignIns {
  a: { cookies: number; seen: number } | null
  b: { cookies: number; seen: number } | null
  /** Calls learned from the windows and imports, for this site. */
  flows?: number
}

export interface ReconRequest {
  target: string
  depth: ReconDepth
  reviewer: ReviewerKind | 'none'
  /** The AI for the write-up. Wins over reviewer when given. */
  ai?: AiChoice | null
  /** Go into each site: try common names, ask its API, test it as a stranger. On unless false. */
  sites?: boolean
  /** You own the domain or have written permission to assess it. */
  authorized: boolean
}

export interface LaramacApi {
  invoke: <K extends ChannelName>(
    channel: K,
    ...args: Channels[K]['args']
  ) => Promise<Channels[K]['result']>
  on: <K extends keyof Events>(event: K, cb: (payload: Events[K]) => void) => () => void
  platform: string
  /** Where files dropped on the window live on this Mac. */
  pathsOf: (files: File[]) => string[]
}
