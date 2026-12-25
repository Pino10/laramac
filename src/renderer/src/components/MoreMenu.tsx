import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

export interface MoreItem {
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void
}

/** The things you need now and then, behind one button. Esc or a click beside it closes it. */
export default function MoreMenu({ items, label = 'More' }: { items: MoreItem[]; label?: string }): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    const out = (e: MouseEvent): void => void (!box.current?.contains(e.target as Node) && setOpen(false))
    document.addEventListener('mousedown', out)
    return () => document.removeEventListener('mousedown', out)
  }, [open])
  if (!items.length) return null
  const move = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      setOpen(false)
      box.current?.querySelector('button')?.focus()
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const l = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    l[(l.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus()
  }
  return (
    <div className="more" ref={box} onKeyDown={move}>
      <button className="btn btn-quiet" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={15} /> {label}
      </button>
      {open && (
        <div className="more-list" role="menu">
          {items.map((i) => (
            <button
              key={i.label}
              role="menuitem"
              onClick={() => {
                setOpen(false)
                i.run()
              }}
            >
              {i.icon}
              <span>
                <strong>{i.label}</strong>
                {i.hint && <small>{i.hint}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
