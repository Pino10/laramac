import { useEffect, useState } from 'react'
import { Code2, Download, RefreshCw } from 'lucide-react'
import type { IdeStatus } from '@shared/types'
import { useApp } from '../store'

const FONTS: [string, string][] = [
  ['system', 'SF Mono'],
  ['jetbrains', 'JetBrains Mono'],
  ['fira', 'Fira Code'],
  ['cascadia', 'Cascadia Code'],
  ['menlo', 'Menlo']
]

const GROUPS: [string, string][] = [
  ['core', 'For every project'],
  ['php', 'PHP'],
  ['laravel', 'Laravel'],
  ['js', 'JavaScript and TypeScript'],
  ['vue', 'Vue'],
  ['python', 'Python'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['java', 'Java'],
  ['csharp', 'C# and .NET'],
  ['docker', 'Docker'],
  ['extra', 'Extras, only when you want them']
]

/** Laramac Code: the built-in editor (code-server, the open-source VS Code) with the tools each project needs. */
export default function LaramacCode(): React.JSX.Element {
  const { act, busy, settings, updateSettings, jobs } = useApp()
  const api = window.laramac
  const [s, setS] = useState<IdeStatus | null>(null)
  useEffect(() => {
    void api.invoke('ide:status').then(setS)
  }, [api, jobs.length])
  if (!s || !settings) return <></>
  const job = jobs.find((j) => j.status === 'running' && /Laramac Code/.test(j.label))
  const failed = s.extensions.filter((e) => e.state === 'failed')
  return (
    <div className="mcp-card glass ide-card">
      <span className="mcp-mark" aria-hidden>
        <Code2 size={20} />
      </span>
      <div className="mcp-body">
        <strong>{s.installed ? `Laramac Code ${s.appVersion ?? ''}`.trim() : 'Laramac Code'}</strong>
        <span>
          Its own app, with its own icon in the Dock. It looks at each project and brings the right tools: PHP and Laravel, JavaScript, Vue, Python, Go, Rust, Java, C# or Docker. Claude Code sits in the side panel, and Omega’s findings appear on the lines they are about. It opens from every site’s code button; “Open with…” picks another editor.
        </span>
        {job && (
          <div className="ide-progress">
            <span>
              {job.label}
              {job.percent !== null ? `, ${job.percent}%` : '…'}
            </span>
            <div className="upd-bar">
              <span style={{ width: `${job.percent ?? 8}%` }} />
            </div>
          </div>
        )}
        {s.installed && (
          <details className="hint">
            <summary>
              {s.extensions.filter((e) => e.state === 'installed').length} tools in, {s.extensions.filter((e) => e.state !== 'installed').length} more on offer. Each language’s tools come in when you open a project that uses it.
            </summary>
            {GROUPS.filter(([g]) => s.extensions.some((e) => e.group === g)).map(([g, title]) => (
              <div key={g} className="ide-more">
                <h4 style={{ margin: '14px 0 2px' }}>{title}</h4>
                {s.extensions
                  .filter((e) => e.group === g)
                  .map((e) => (
                    <div key={e.id} className="ide-more-row">
                      <span>
                        <strong>{e.name}</strong> {e.why}
                        {e.state === 'failed' ? ' (could not be added last time)' : ''}
                      </span>
                      {e.state === 'installed' ? (
                        <button className="btn btn-sm btn-quiet" disabled={!!job || busy.has(`ide-rm-${e.id}`)} onClick={async () => setS((await act(`ide-rm-${e.id}`, () => api.invoke('ide:remove-extension', e.id))) ?? s)}>
                          Take out
                        </button>
                      ) : (
                        <button className="btn btn-sm" disabled={!!job || busy.has(`ide-add-${e.id}`)} onClick={async () => setS((await act(`ide-add-${e.id}`, () => api.invoke('ide:add-extension', e.id))) ?? s)}>
                          Add
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            ))}
          </details>
        )}
        <div className="ide-prefs">
          <label className="field">
            <span>Font</span>
            <select className="input" value={settings.editorFont ?? 'system'} onChange={(e) => void updateSettings({ editorFont: e.target.value as never })}>
              {FONTS.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Size</span>
            <select className="input" value={settings.editorFontSize ?? 14} onChange={(e) => void updateSettings({ editorFontSize: Number(e.target.value) })}>
              {[12, 13, 14, 15, 16, 18, 20].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="hint">The colours follow your Mac’s light and dark mode and Laramac’s accent. JetBrains Mono, Fira Code and Cascadia Code need to be installed on your Mac.</span>
        </div>
        <div className="mcp-actions">
          {s.installed ? (
            <>
              <button className="btn btn-primary" onClick={() => act('ide-open', () => api.invoke('ide:open', null))}>
                <Code2 size={14} /> {s.appInstalled ? 'Open Laramac Code' : 'Get the app and open'}
              </button>
              {failed.length > 0 && (
                <button className="btn" disabled={!!job || busy.has('ide-ext')} onClick={async () => setS((await act('ide-ext', () => api.invoke('ide:extensions'))) ?? s)}>
                  <RefreshCw size={14} /> Retry {failed.length} {failed.length === 1 ? 'extension' : 'extensions'}
                </button>
              )}
            </>
          ) : (
            <button className="btn btn-primary" disabled={!!job || busy.has('ide-install')} onClick={async () => setS((await act('ide-install', () => api.invoke('ide:install'))) ?? s)}>
              <Download size={14} /> {job ? 'Installing…' : 'Install Laramac Code'}
            </button>
          )}
          <span className="hint">{s.installed ? 'Updates appear on the Updates page. Extensions update themselves.' : 'About 300 MB with the extensions, checked against its published checksum.'}</span>
        </div>
      </div>
    </div>
  )
}
