import { useEffect, useState } from 'react'
import type { OtherDb } from '@shared/types'
import { useApp } from '../store'
import { formatBytes } from '../ui'
import DbBrowser from './DbBrowser'
import DbCheckup from './DbCheckup'

const NAME = { postgres: 'PostgreSQL', mongodb: 'MongoDB' } as const

/** The databases of PostgreSQL and MongoDB, when they run. */
export default function OtherDatabases(): React.JSX.Element | null {
  const { services } = useApp()
  const [list, setList] = useState<OtherDb[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const on = services.filter((s) => (s.id === 'postgres' || s.id === 'mongodb') && s.status === 'running').map((s) => s.id).join()
  useEffect(() => void window.laramac.invoke('db:others').then(setList).catch(() => setList([])), [on])
  if (!on) return null
  return (
    <>
      {(['postgres', 'mongodb'] as const).filter((e) => on.split(',').includes(e)).map((e) => {
        const mine = list.filter((d) => d.engine === e)
        return (
          <section key={e}>
            <div className="section-head">
              <h2 className="section-title">{NAME[e]} databases</h2>
            </div>
            <div className="group">
              {!mine.length && <div className="db-row dim">No databases yet.</div>}
              {mine.map((d) => {
                const k = `${e}/${d.name}`
                return (
                  <div key={k}>
                    <div className="db-row">
                      <button className="db-name link-title" title="Look inside" aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
                        {d.name}
                      </button>
                      <span className="num">{d.tables}</span>
                      <span className="num">{d.rows.toLocaleString()}</span>
                      <span className="num">{formatBytes(d.bytes)}</span>
                      <span />
                    </div>
                    {open === k && (
                      <div className="db-browse">
                        {d.engine === 'postgres' && <DbBrowser engine="postgres" name={d.name} />}
                        <DbCheckup engine={d.engine} name={d.name} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </>
  )
}
