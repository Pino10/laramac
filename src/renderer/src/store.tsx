import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ActivityItem,
  AppInfo,
  AppSettings,
  JobInfo,
  LocalLlm,
  PhpVersionInfo,
  ServiceInfo,
  SiteInfo,
  ToolsStatus,
  UpdateInfo, UpdatesReport
} from '@shared/types'

export interface Toast {
  kind: 'error' | 'info'
  text: string
}

export type Page = 'dashboard' | 'sites' | 'starters' | 'code' | 'languages' | 'recon' | 'security' | 'webscan' | 'domain' | 'php' | 'databases' | 'servers' | 'tools' | 'packages' | 'projects' | 'api' | 'github' | 'assistant' | 'settings' | 'updates' | 'services' | 'health'

interface AppCtx {
  page: Page
  setPage: (p: Page) => void
  newProject: boolean
  setNewProject: (open: boolean) => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  importOpen: boolean
  setImportOpen: (open: boolean) => void
  activity: ActivityItem[]
  clearActivity: () => void
  appInfo: AppInfo | null
  update: UpdateInfo | null
  updates: UpdatesReport | null
  setUpdates: (u: UpdatesReport | null) => void
  setUpdate: (u: UpdateInfo | null) => void
  services: ServiceInfo[]
  sites: SiteInfo[]
  jobs: JobInfo[]
  settings: AppSettings | null
  php: PhpVersionInfo[]
  tools: ToolsStatus | null
  llms: LocalLlm[]
  toast: Toast | null
  busy: Set<string>
  setServices: (s: ServiceInfo[]) => void
  setSites: (s: SiteInfo[]) => void
  setPhp: (p: PhpVersionInfo[]) => void
  setTools: (t: ToolsStatus) => void
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  refreshAll: () => void
  refreshLlms: () => void
  /** Runs an action, tracking a busy key and showing any error as a toast. */
  act: <T>(key: string, fn: () => Promise<T>) => Promise<T | undefined>
  notify: (toast: Toast) => void
  tourOpen: boolean
  setTourOpen: (open: boolean) => void
  /** A starter picked from the command bar, opened by the Starters page. */
  pendingStarter: string | null
  setPendingStarter: (id: string | null) => void
  /** What Laramac Code should show next (from "Open in editor"); null: what was open. */
  codeUrl: { url: string | null; at: number } | null
  /** The site page that is open, and on which tab. */
  openSite: { name: string; tab?: string } | null
  /** A site to review: set by "Review its code", read once by Code review. */
  reviewSite: string | null
  setReviewSite: (name: string | null) => void
  showSite: (name: string | null, tab?: string) => void
}

const Ctx = createContext<AppCtx | null>(null)

export function useApp(): AppCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

const api = (): Window['laramac'] => window.laramac

/** Turns Electron's wrapped IPC error into a readable message. */
export function readable(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

export function AppProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [page, setPage] = useState<Page>('dashboard')
  const [newProject, setNewProject] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [updates, setUpdates] = useState<UpdatesReport | null>(null)
  const [services, setServices] = useState<ServiceInfo[]>([])
  const [sites, setSites] = useState<SiteInfo[]>([])
  const [jobs, setJobs] = useState<JobInfo[]>([])
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [php, setPhp] = useState<PhpVersionInfo[]>([])
  const [tools, setTools] = useState<ToolsStatus | null>(null)
  const [llms, setLlms] = useState<LocalLlm[]>([])
  const [toast, setToast] = useState<Toast | null>(null)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [tourOpen, setTourOpen] = useState(false)
  const [pendingStarter, setPendingStarter] = useState<string | null>(null)
  const [codeUrl, setCodeUrl] = useState<{ url: string | null; at: number } | null>(null)
  const [openSite, setOpenSite] = useState<{ name: string; tab?: string } | null>(null)
  const [reviewSite, setReviewSite] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const notify = useCallback((t: Toast) => {
    // The same toasts and history as the app's own events: in front, click for the whole text.
    const first = t.text.split(/(?<=[.!?])\s/)[0]
    const title = first.length > 90 ? `${first.slice(0, 87)}…` : first
    const body = t.text.length > title.length ? t.text : undefined
    api()
      .invoke('activity:push', t.kind, title, body)
      .catch(() => {
        setToast(t)
        window.clearTimeout(toastTimer.current)
        toastTimer.current = window.setTimeout(() => setToast(null), t.kind === 'error' ? 9000 : 4000)
      })
  }, [])

  const act = useCallback(
    async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
      setBusy((b) => new Set(b).add(key))
      try {
        return await fn()
      } catch (err) {
        notify({ kind: 'error', text: readable(err) })
        return undefined
      } finally {
        setBusy((b) => {
          const next = new Set(b)
          next.delete(key)
          return next
        })
      }
    },
    [notify]
  )

  const refreshAll = useCallback(() => {
    api().invoke('services:list').then(setServices)
    api().invoke('sites:list').then(setSites)
    api().invoke('php:list').then(setPhp).catch(() => undefined)
    api().invoke('tools:status').then(setTools)
  }, [])

  const refreshLlms = useCallback(() => {
    api().invoke('ai:detect').then(setLlms)
  }, [])

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<void> => {
      const next = await api().invoke('settings:set', patch)
      setSettings(next)
      api().invoke('sites:list').then(setSites)
    },
    []
  )

  const clearActivity = useCallback(() => {
    api().invoke('activity:clear').then(setActivity)
  }, [])

  useEffect(() => {
    api().invoke('app:info').then(setAppInfo)
    api().invoke('settings:get').then(setSettings)
    api().invoke('jobs:list').then(setJobs)
    api().invoke('activity:list').then(setActivity)
    api().invoke('app:check-update').then(setUpdate).catch(() => undefined)
    api().invoke('updates:last').then(setUpdates).catch(() => undefined)
    refreshAll()
    const offs = [
      api().on('services:changed', setServices),
      api().on('jobs:changed', setJobs),
      api().on('sites:changed', setSites),
      api().on('activity:changed', setActivity),
      api().on('update:available', setUpdate),
      api().on('updates:changed', setUpdates),
      api().on('app:navigate', (p) => setPage(p as Page)),
      api().on('ide:show', ({ url }) => {
        setCodeUrl({ url, at: Date.now() })
        setPage('code')
      })
    ]
    window.addEventListener('focus', refreshAll)
    return () => {
      offs.forEach((off) => off())
      window.removeEventListener('focus', refreshAll)
    }
  }, [refreshAll])

  // When a download finishes, the PHP list and tool status change.
  const finished = jobs.filter((j) => j.status === 'done').length
  useEffect(() => {
    if (finished > 0) {
      api().invoke('php:list').then(setPhp).catch(() => undefined)
      api().invoke('tools:status').then(setTools)
    }
  }, [finished])

  const value = useMemo<AppCtx>(
    () => ({
      page,
      setPage,
      newProject,
      setNewProject,
      paletteOpen,
      setPaletteOpen,
      importOpen,
      setImportOpen,
      activity,
      clearActivity,
      appInfo,
      update,
      setUpdate,
      updates,
      setUpdates,
      services,
      sites,
      jobs,
      settings,
      php,
      tools,
      llms,
      toast,
      busy,
      setServices,
      setSites,
      setPhp,
      setTools,
      updateSettings,
      refreshAll,
      refreshLlms,
      act,
      notify,
      tourOpen,
      setTourOpen,
      pendingStarter,
      codeUrl,
      setPendingStarter,
      openSite,
      reviewSite,
      setReviewSite,
      showSite: (name: string | null, tab?: string) => {
        setOpenSite(name ? { name, tab } : null)
        if (name) setPage('sites')
      }
    }),
    [tourOpen, pendingStarter, codeUrl, openSite, reviewSite, page, newProject, paletteOpen, importOpen, activity, clearActivity, appInfo, update, updates, services, sites, jobs, settings, php, tools, llms, toast, busy, updateSettings, refreshAll, refreshLlms, act, notify]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
