import { useApp } from '../store'

/** One beat of a running service, repeated twice so it can scroll without a seam. */
const BEAT = 'M0 22 H22 L28 22 L33 8 L40 36 L46 16 L50 22 H80'
const trace = `${BEAT} ${BEAT.replace('M0 22', 'M80 22').replace(/H22|L28|L33|L40|L46|L50|H80/g, (m) => `${m[0]}${Number(m.slice(1)) + 80}`)}`

/** A monitor for each service: a heartbeat while it runs, a flat line while it rests. */
export default function ServiceRack(): React.JSX.Element {
  const { services, act, setServices, busy } = useApp()
  const api = window.laramac
  return (
    <div className="rack" aria-label="Your services, live">
      {services
        .filter((s) => s.status !== 'not-installed')
        .map((s, i) => {
          const on = s.status === 'running'
          return (
            <button key={s.id} type="button" className="rack-unit" data-s={s.status} disabled={busy.has(`toggle-${s.id}`)} title={on ? `Stop ${s.name}` : `Start ${s.name}`} onClick={() => void act(`toggle-${s.id}`, () => api.invoke('services:toggle', s.id).then(setServices))}>
              <span className="rack-top">
                <span className="lamp" data-s={s.status} />
                <strong>{s.name}</strong>
                <em>{s.port}</em>
              </span>
              <svg viewBox="0 0 80 44" preserveAspectRatio="none" aria-hidden>
                {on ? <path className="rack-beat" style={{ animationDelay: `${-i * 0.55}s` }} d={trace} /> : <path className="rack-flat" d="M0 22 H80" />}
              </svg>
              <span className="rack-foot">{on ? 'Running' : s.status === 'error' ? 'Failed to start' : busy.has(`toggle-${s.id}`) ? 'Starting…' : 'Resting. Click to start'}</span>
            </button>
          )
        })}
    </div>
  )
}
