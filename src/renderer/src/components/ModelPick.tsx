import { useApp } from '../store'

const PICKS = [
  ['auto', 'Opus where it counts', 'Digs deepest. Sonnet does the reading, Opus does the attacking. Best for a first review or before going live.'],
  ['sonnet', 'Sonnet', 'Quicker and lighter on your limit. Good for retests and everyday checks.'],
  ['opus', 'Opus for everything', 'The strongest at every step, and it uses the most of your limit.']
] as const

/** Which Claude does the next review. The choice is remembered. */
export default function ModelPick(): React.JSX.Element {
  const { settings, updateSettings } = useApp()
  const now = settings?.claudeModels ?? 'auto'
  return (
    <div className="field model-pick">
      <label>Which Claude?</label>
      <div className="model-cards" role="radiogroup" aria-label="Which Claude">
        {PICKS.map(([id, name, text]) => (
          <button key={id} type="button" role="radio" aria-checked={now === id} onClick={() => void updateSettings({ claudeModels: id })}>
            <strong>{name}</strong>
            <small>{text}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
