import { useEffect } from 'react'
import { Search } from 'lucide-react'
import { AppProvider, useApp } from './store'
import Sidebar, { PAGE_ORDER } from './components/Sidebar'
import Tour from './components/Tour'
import Dumps from './components/Dumps'
import TransferDock from './components/TransferDock'
import JobsBar from './components/JobsBar'
import CommandPalette from './components/CommandPalette'
import Activity from './components/Activity'
import NewProject from './components/NewProject'
import ImportWizard from './components/ImportWizard'
import Dashboard from './pages/Dashboard'
import Sites from './pages/Sites'
import Php from './pages/Php'
import Databases from './pages/Databases'
import Tools from './pages/Tools'
import Services from './pages/Services'
import Settings from './pages/Settings'
import Servers from './pages/Servers'
import Packages from './pages/Packages'
import ApiClient from './pages/ApiClient'
import Code from './pages/Code'
import Starters from './pages/Starters'
import Languages from './pages/Languages'
import Security from './pages/Security'
import GitHub from './pages/GitHub'
import Updates from './pages/Updates'
import Health from './pages/Health'
import Projects from './pages/Projects'
import UpdateBanner from './components/UpdateBanner'

function Shell(): React.JSX.Element {
  const { page, setPage, toast, appInfo, paletteOpen, setPaletteOpen, newProject, setNewProject, setImportOpen, settings } = useApp()

  useEffect(() => {
    document.documentElement.dataset.material = appInfo?.material ?? 'none'
  }, [appInfo])
  // Every look has a light and a dark side. Laramac sets the window's appearance (Auto follows the
  // Mac, or always light or dark), so the media query below already says which one to show.
  useEffect(() => {
    const root = document.documentElement
    const style = settings?.glassStyle ?? 'hound'
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      root.dataset.glass = style
      // Spectrum and Ion are dark looks only; Hound follows the Mac or your appearance choice.
      root.dataset.tone = style !== 'hound' || mq.matches ? 'dark' : 'light'
      root.dataset.accent = settings?.accent ?? 'blue'
      root.dataset.font = settings?.uiFont ?? 'poppins'
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings?.glassStyle, settings?.accent, settings?.uiFont])

  // ⌘K command bar, ⌘1 to ⌘7 pages, ⌘N new project.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (key === 'k') {
        e.preventDefault()
        setPaletteOpen(!paletteOpen)
      } else if (key === 'n') {
        e.preventDefault()
        setNewProject(true)
      } else if (key === 'i') {
        e.preventDefault()
        setImportOpen(true)
      } else if (/^[1-9]$/.test(key)) {
        e.preventDefault()
        setPage(PAGE_ORDER[Number(key) - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paletteOpen, setPaletteOpen, setNewProject, setPage, setImportOpen])

  return (
    <>
      <div className="canvas" aria-hidden />
      <div className="shell">
        <Sidebar />
        <Tour />
        <main className="main">
          <header className="topbar drag">
            <button className="search-pill glass" onClick={() => setPaletteOpen(true)}>
              <Search size={14} />
              Search or run a command
              <span className="kbd">⌘K</span>
            </button>
            <Dumps />
            <Activity />
          </header>
          {/* A new page starts at its top, not where the last one was scrolled to. */}
          <div className="scroll" key={page}>
            <div className="main-inner" data-page={page}>
              {page !== 'updates' && page !== 'code' && <UpdateBanner />}
              {page === 'dashboard' && <Dashboard />}
              {page === 'sites' && <Sites />}
              {page === 'starters' && <Starters />}
              {page === 'code' && <Code />}
              {page === 'languages' && <Languages />}
              {(page === 'security' || page === 'webscan' || page === 'domain') && <Security key={page} />}
              {page === 'php' && <Php />}
              {page === 'databases' && <Databases />}
              {page === 'servers' && <Servers />}
              {page === 'services' && <Services />}
              {page === 'tools' && <Tools />}
              {page === 'packages' && <Packages />}
              {page === 'api' && <ApiClient />}
              {page === 'github' && <GitHub />}
              {page === 'updates' && <Updates />}
              {page === 'health' && <Health />}
              {page === 'projects' && <Projects />}
              {page === 'assistant' && <Tools initialTab="assistant" />}
              {page === 'settings' && <Settings />}
            </div>
          </div>
        </main>
      </div>
      <TransferDock />
      <JobsBar />
      <CommandPalette />
      {newProject && <NewProject onClose={() => setNewProject(false)} />}
      <ImportWizard />
      {toast && (
        <div className="toast" data-kind={toast.kind} role="status">
          {toast.text}
        </div>
      )}
    </>
  )
}

export default function App(): React.JSX.Element {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
