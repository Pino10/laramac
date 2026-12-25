import { useEffect, useState } from 'react'
import { ArrowUp, Check, GitBranch, Rocket } from 'lucide-react'
import type { GitWorking } from '@shared/types'
import { useApp } from '../store'

const ago = (at: number): string => {
  const m = Math.round((Date.now() - at) / 60000)
  return !at ? 'no changes yet' : m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'day' : 'days'} ago`
}
const HOST = { github: 'GitHub', azure: 'Azure DevOps', other: 'another Git host' }

/** The projects you touched last, and what is not pushed yet. The first one is what you are working on. */
export default function GitNow({ list }: { list: GitWorking[] }): React.JSX.Element | null {
  const { showSite } = useApp()
  const [all, setAll] = useState(false)
  if (!list.length) return null
  return (
    <section style={{ marginBottom: 18 }}>
      <h2 className="section-title">What you are working on</h2>
      <div className="panel">
        {list.slice(0, all ? 40 : 3).map((g) => {
          const todo = [g.changed ? `${g.changed} ${g.changed === 1 ? 'file' : 'files'} not saved to Git` : '', g.ahead ? `${g.ahead} ${g.ahead === 1 ? 'commit' : 'commits'} not pushed` : ''].filter(Boolean)
          return (
            <div key={g.site} className="ms-row">
              {todo.length ? <GitBranch size={16} style={{ color: 'var(--warn)' }} /> : <Check size={16} style={{ color: 'var(--ok)' }} />}
              <div className="row-main">
                <div className="row-title">{g.site}</div>
                <div className="row-sub">
                  {todo.join(', ') || 'Everything is pushed'} · {g.branch ?? 'no branch'} · {ago(g.at)} · {g.host ? HOST[g.host] : 'only on this Mac'}
                </div>
              </div>
              <button className={todo.length ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => showSite(g.site, 'deploy')}>
                {todo.length ? <ArrowUp size={13} /> : <Rocket size={13} />} {todo.length ? (g.host ? 'Push it' : 'Put it online') : 'Open'}
              </button>
            </div>
          )
        })}
      </div>
      {list.length > 3 && (
        <button className="link" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${list.length} projects with Git`}
        </button>
      )}
    </section>
  )
}

/** Loads the list once per visit. */
export function useGitWorking(): GitWorking[] | null {
  const [list, setList] = useState<GitWorking[] | null>(null)
  useEffect(() => {
    void window.laramac.invoke('git:working').then(setList).catch(() => setList([]))
  }, [])
  return list
}
