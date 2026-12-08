import { useEffect, useRef, useState } from 'react'
import type { SiteInfo } from '@shared/types'
import { useApp } from '../store'

/** Free notes for one site: what it is, where it is hosted, what to do next. Saved as you type. */
export default function SiteNotes({ site }: { site: SiteInfo }): React.JSX.Element {
  const { settings } = useApp()
  const saved = settings?.siteConfig?.[site.name]?.notes ?? ''
  const [text, setText] = useState(saved)
  const [state, setState] = useState<'saved' | 'saving'>('saved')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const last = useRef(saved)
  useEffect(() => {
    setText(saved)
    last.current = saved
  }, [site.name]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = (value: string): void => {
    if (timer.current) clearTimeout(timer.current)
    setState('saving')
    timer.current = setTimeout(() => {
      void window.laramac.invoke('site:set-notes', site.name, value).then(() => {
        last.current = value
        setState('saved')
      })
    }, 600)
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  return (
    <div className="panel" style={{ padding: 16 }}>
      <label htmlFor="site-notes" className="row-title" style={{ display: 'block', marginBottom: 6 }}>
        Notes for {site.name}
      </label>
      <textarea
        id="site-notes"
        value={text}
        rows={14}
        maxLength={50000}
        placeholder="What this site is, where it is hosted, what to do next."
        style={{ width: '100%', resize: 'vertical', font: 'inherit', padding: 10, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink)' }}
        onChange={(e) => {
          setText(e.target.value)
          save(e.target.value)
        }}
      />
      <div className="hint" style={{ marginTop: 6 }}>
        {state === 'saving' ? 'Saving…' : 'Saved.'} Notes stay on this Mac in Laramac's settings file. Do not keep passwords here.
      </div>
    </div>
  )
}
