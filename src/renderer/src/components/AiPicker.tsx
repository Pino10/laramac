import { useCallback, useEffect, useState } from 'react'
import { Bot, KeyRound, Laptop, Sparkles } from 'lucide-react'
import type { AiChoice, AiThinker } from '@shared/types'
import { useApp } from '../store'

const same = (a: AiChoice, b: AiChoice): boolean => a.kind === b.kind && (a.kind === 'claude' || b.kind === 'opencode' || (a.kind === 'model' && b.kind === 'model' && a.baseUrl === b.baseUrl))

/** Which AI does this job. Every AI you have is here, and DeepSeek can be added on the spot. */
export default function AiPicker({ value, onChange, label = 'Which AI', off, note, agents, prefer }: { value: AiChoice | null; onChange: (c: AiChoice | null) => void; label?: string; off?: string; note?: string; /** Only an AI that Claude Code can work on. */ agents?: boolean; /** Start with your usual AI, even when None is a choice. */ prefer?: boolean }): React.JSX.Element {
  const { setPage } = useApp()
  const api = window.laramac
  const [list, setList] = useState<AiThinker[] | null>(null)
  const [adding, setAdding] = useState(false)
  const usable = (t: AiThinker): boolean => t.ready && (!agents || t.choice.kind === 'claude' || !!t.agent)
  const load = useCallback(async (): Promise<void> => {
    const r = await api.invoke('ai:thinkers').catch(() => null)
    if (!r) return
    setList(r.list)
    if (value === null && (!off || prefer)) onChange(r.list.some((t) => t.ready && same(t.choice, r.current)) ? r.current : (r.list.find((t) => t.ready)?.choice ?? null))
    // Loads once; the parent keeps the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])
  useEffect(() => void load(), [load])
  const now = list?.find((t) => value && same(t.choice, value))
  const hasDeepSeek = list?.some((t) => t.name === 'DeepSeek')
  return (
    <div className="field">
      <label>{label}</label>
      <div className="reviewer-grid" role="radiogroup" aria-label={label}>
        {off && (
          <button className="reviewer-card" role="radio" aria-checked={value === null} onClick={() => onChange(null)}>
            <span className="reviewer-text">
              <strong>None</strong>
              <small>{off}</small>
            </span>
          </button>
        )}
        {(list ?? []).map((t) => (
          <button key={t.name + (t.choice.kind === 'model' ? t.choice.baseUrl : '')} className="reviewer-card" role="radio" aria-checked={!!value && same(t.choice, value)} disabled={!usable(t)} onClick={() => onChange(value && same(t.choice, value) ? value : t.choice)}>
            <span className="reviewer-ic">{t.choice.kind === 'claude' ? <Sparkles size={16} /> : t.remote ? <Bot size={16} /> : <Laptop size={16} />}</span>
            <span className="reviewer-text">
              <strong>{t.name}</strong>
              <small>{t.ready && !usable(t) ? t.choice.kind === 'opencode' ? 'Omega runs inside Claude Code. OpenCode works for scans and questions.' : 'Its server does not speak the format this needs. It works for scans and questions.' : t.ready ? t.about : t.choice.kind === 'claude' ? 'Install Claude Code on the AI tools page.' : 'Not answering right now.'}</small>
            </span>
          </button>
        ))}
        {list && !hasDeepSeek && (
          <button className="reviewer-card" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            <span className="reviewer-ic">
              <KeyRound size={16} />
            </span>
            <span className="reviewer-text">
              <strong>Add DeepSeek</strong>
              <small>Paste a key once. It then works everywhere, Omega too.</small>
            </span>
          </button>
        )}
      </div>
      {adding && !hasDeepSeek && (
        <DeepSeekKey
          onAdded={(l) => {
            setList(l)
            setAdding(false)
            const ds = l.find((t) => t.name === 'DeepSeek')
            if (ds) onChange(ds.choice)
          }}
        />
      )}
      {now && now.choice.kind === 'model' && value?.kind === 'model' && now.models.length > 1 && (
        <select className="input mono" style={{ maxWidth: 420, marginTop: 8 }} aria-label="Model" value={value.model} onChange={(e) => onChange({ ...value, model: e.target.value })}>
          {now.models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      )}
      <span className="hint">
        {note ? `${note} ` : ''}
        <button className="link" onClick={() => setPage('tools')}>
          Add another AI
        </button>
      </span>
    </div>
  )
}

/** One key, saved in the Keychain, and DeepSeek works in every place that uses an AI. */
export function DeepSeekKey({ onAdded }: { onAdded: (list: AiThinker[]) => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const [key, setKey] = useState('')
  return (
    <form
      style={{ display: 'flex', gap: 8, marginTop: 8, maxWidth: 560 }}
      onSubmit={async (e) => {
        e.preventDefault()
        const r = await act('add-ds', () => window.laramac.invoke('ai:add-deepseek', key))
        if (!r) return
        setKey('')
        onAdded(r.list)
      }}
    >
      <input className="input mono" type="password" autoComplete="off" placeholder="sk-…" aria-label="DeepSeek key" value={key} onChange={(e) => setKey(e.target.value)} />
      <button className="btn btn-primary" disabled={!key.trim() || busy.has('add-ds')}>
        Save in the Keychain
      </button>
    </form>
  )
}
