import { useEffect, useState } from 'react'
import { ArrowUpRight, Bug, Download, ShieldCheck, Sparkles, Terminal, Wand2 } from 'lucide-react'
import type { IdeStatus } from '@shared/types'
import { useApp } from '../store'
import { Monogram } from '../ui'
import LaramacCode from '../components/LaramacCode'
import CodeLooks from '../components/CodeLooks'
import codeIcon from '../assets/code-icon.png'

const FEATURES: { icon: React.ReactNode; title: string; text: string }[] = [
  { icon: <Sparkles size={16} />, title: 'AI in the side panel', text: 'Claude Code with your Claude account. Cline and Continue, for your own model, are one click away under the tools below.' },
  { icon: <Wand2 size={16} />, title: 'The right tools for each project', text: 'PHP and Laravel, JavaScript, Vue, Python, Go, Rust, Java, C# and Docker. They come in when you open a project that needs them, so the editor stays quick.' },
  { icon: <ShieldCheck size={16} />, title: 'Checks, and Omega on the line', text: 'What Omega found stands at the line it is about, and says when that code has changed. PHP’s own check, PHPStan and Psalm, with Laravel’s skills for AI reviews. “Check the project” adds Opengrep, for risky patterns across files.' },
  { icon: <Bug size={16} />, title: 'Breakpoints', text: 'Stop on a line and step through it: PHP with Xdebug, Python, Go, Java and C#.' },
  { icon: <Terminal size={16} />, title: 'A terminal that knows Laramac', text: 'php, composer, node, artisan and claude just work, with each site’s own versions.' }
]

/** Laramac Code's home in Laramac: install it, open it, or open a site in it. The editor is its own app. */
export default function Code(): React.JSX.Element {
  const { act, busy, jobs, sites } = useApp()
  const api = window.laramac
  const [s, setS] = useState<IdeStatus | null>(null)
  // What the last review of each site left open, so you know where to start.
  const [open1, setOpen1] = useState<Record<string, { n: number; serious: number }>>({})
  useEffect(() => {
    void api.invoke('review:list').then((l) => {
      const by: typeof open1 = {}
      for (const r of l) if (r.folder && !by[r.folder]) by[r.folder] = { n: r.counts.critical + r.counts.high + r.counts.medium + r.counts.low, serious: r.counts.critical + r.counts.high }
      setOpen1(by)
    }).catch(() => undefined)
  }, [api])
  useEffect(() => {
    void api.invoke('ide:status').then(setS)
  }, [api, jobs.length])
  if (!s) return <></>
  const job = jobs.find((j) => j.status === 'running' && /Laramac Code/.test(j.label))
  const open = (path: string | null): Promise<unknown> => act(`ide-open-${path ?? 'app'}`, () => api.invoke('ide:open', path))

  return (
    <div className="code-home">
      <section className="code-hero">
        <img className="code-hero-icon" src={codeIcon} alt="" width={112} height={112} />
        <div className="code-hero-text">
          <h1>Laramac Code</h1>
          <p>A code editor of its own, with its own icon in the Dock, with the tools for whatever you build. Built on the open-source VS Code.</p>
          <div className="code-hero-actions">
            {s.installed ? (
              <button className="btn btn-primary btn-lg" disabled={busy.has('ide-open-app') || !!job} onClick={() => open(null)}>
                <ArrowUpRight size={16} /> {busy.has('ide-open-app') ? 'Opening…' : 'Open Laramac Code'}
              </button>
            ) : (
              <button className="btn btn-primary btn-lg" disabled={!!job || busy.has('ide-install')} onClick={async () => setS((await act('ide-install', () => api.invoke('ide:install'))) ?? s)}>
                <Download size={16} /> {job ? 'Installing…' : 'Install Laramac Code'}
              </button>
            )}
            <span className="hint">
              {s.installed
                ? s.appVersion
                  ? `Version ${s.appVersion}, in your Applications.`
                  : 'The app is added to your Applications the first time you open it.'
                : 'About 300 MB with the extensions. Every download is checked against its published checksum.'}
            </span>
          </div>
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
        </div>
        <div className="code-mock" aria-hidden>
          {[['34%', '#c084fc', 0], ['62%', '#60a5fa', 1], ['48%', '#94a3b8', 1], ['70%', '#34d399', 2], ['40%', '#fbbf24', 2], ['56%', '#60a5fa', 1], ['22%', '#c084fc', 0]].map(([w, c, depth], n) => (
            <i key={n} style={{ ['--w' as string]: w, ['--c' as string]: c, ['--in' as string]: `${Number(depth) * 16}px`, animationDelay: `${n * 0.45}s` }} />
          ))}
        </div>
      </section>

      {s.installed && sites.length > 0 && (
        <section>
          <h2 className="section-title">Open a site</h2>
          <div className="code-sites">
            {sites.map((x) => (
              <button key={x.name} className="code-site" disabled={busy.has(`ide-open-${x.path}`)} onClick={() => open(x.path)}>
                <Monogram id={x.kind} />
                <span>
                  <strong>{x.name}</strong>
                  <small>{x.path.replace(/^\/Users\/[^/]+/, '~')}</small>
                </span>
                {!!open1[x.path]?.n && (
                  <span className="sev" data-sev={open1[x.path].serious ? 'high' : 'medium'} title="Found by its last review. They show on the lines they are about.">
                    {open1[x.path].n} open
                  </span>
                )}
                <ArrowUpRight size={15} className="code-site-go" />
              </button>
            ))}
          </div>
        </section>
      )}

      {s.installed ? (
        <>
      <section>
        <h2 className="section-title">Choose a look</h2>
        <p className="hint" style={{ margin: '0 0 12px' }}>Three looks: each one arranges the editor differently, with its own buttons, tabs and colours. If Laramac Code is open, it changes within a minute. You can switch any time.</p>
        <CodeLooks />
      </section>

      <section>
        <h2 className="section-title">Inside</h2>
        <div className="code-features">
          {FEATURES.map((f) => (
            <div key={f.title} className="code-feature">
              <span className="code-feature-icon">{f.icon}</span>
              <strong>{f.title}</strong>
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      </section>

        </>
      ) : (
        <>
      <section>
        <h2 className="section-title">Inside</h2>
        <div className="code-features">
          {FEATURES.map((f) => (
            <div key={f.title} className="code-feature">
              <span className="code-feature-icon">{f.icon}</span>
              <strong>{f.title}</strong>
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      </section>

          <details className="fold">
            <summary>
              <strong>Choose a look</strong>
              <span className="hint">Three looks. You can pick one now or any time after installing.</span>
            </summary>
            <CodeLooks />
          </details>
        </>
      )}

      {s.installed && (
        <section>
          <h2 className="section-title">Fonts and extensions</h2>
          <LaramacCode />
        </section>
      )}
    </div>
  )
}
