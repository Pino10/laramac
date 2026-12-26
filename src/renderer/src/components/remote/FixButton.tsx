import { useState } from 'react'
import { Loader2, Wrench } from 'lucide-react'
import { useApp } from '../../store'

type Pick = { finding?: string; program?: string }
type Stage = null | { command: string; lockout: boolean; sudo?: boolean } | { refused: string } | { ok: boolean; out: string }

/** Shows the exact command, waits for a yes, runs it on the server and shows what came back. */
export default function FixButton({ server, scan, pick, passphrase, careful, onAgain }: { server: string; scan: string; pick: Pick; passphrase: string | null; careful?: string; onAgain?: () => void }): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [stage, setStage] = useState<Stage>(null)
  const [sudo, setSudo] = useState('')
  const key = `fix-${pick.finding ?? pick.program}`
  const running = busy.has(key)
  const plan = async (): Promise<void> => {
    const p = await act(key, () => api.invoke('server:fix-plan', server, scan, pick))
    if (p) setStage(p)
  }
  const run = async (command: string, lockout: boolean): Promise<void> => {
    const r = await act(key, () => api.invoke('server:fix', server, scan, pick, passphrase, sudo || null))
    setSudo('')
    if (!r) return
    setStage(r.needsSudo ? { command, lockout, sudo: true } : { ok: r.ok, out: r.out })
  }
  if (!stage)
    return (
      <button className="btn btn-sm btn-primary fix-go" disabled={running} onClick={() => void plan()}>
        {running ? <Loader2 size={13} className="spin" /> : <Wrench size={13} />} Fix it
      </button>
    )
  if ('refused' in stage)
    return (
      <div className="fix-box">
        <span className="hint">{stage.refused}</span>
      </div>
    )
  if ('ok' in stage)
    return (
      <div className="fix-box" data-ok={stage.ok}>
        <strong>{stage.ok ? 'The command finished. Scan again to confirm the problem is gone.' : 'The command did not finish. Read what the server said.'}</strong>
        {stage.out && <pre>{stage.out}</pre>}
        <div className="fix-acts">
          {onAgain && (
            <button className="btn btn-sm btn-primary" onClick={onAgain}>
              Scan again to confirm
            </button>
          )}
          <button className="btn btn-sm btn-quiet" onClick={() => setStage(null)}>
            Close
          </button>
        </div>
      </div>
    )
  return (
    <div className="fix-box">
      <strong>This will run on your server:</strong>
      <pre>{stage.command}</pre>
      {careful && (
        <p>
          <b>Careful:</b> {careful}
        </p>
      )}
      {stage.lockout && <p className="fix-warn">This changes how people get in. Keep a second way in (your host’s console) before you say yes.</p>}
      {stage.sudo && (
        <label>
          <span>Your sudo password. It is used once and not saved.</span>
          <input className="input" type="password" value={sudo} onChange={(e) => setSudo(e.target.value)} autoFocus />
        </label>
      )}
      <div className="fix-acts">
        <button className="btn btn-sm btn-primary" disabled={running || (stage.sudo && !sudo)} onClick={() => void run(stage.command, stage.lockout)}>
          {running ? <Loader2 size={13} className="spin" /> : <Wrench size={13} />} {running ? 'Running…' : 'Yes, run it'}
        </button>
        <button className="btn btn-sm btn-quiet" disabled={running} onClick={() => setStage(null)}>
          No
        </button>
      </div>
    </div>
  )
}
