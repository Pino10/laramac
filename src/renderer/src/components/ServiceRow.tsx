import { useEffect, useState } from 'react'
import { ChevronDown, FileText, RotateCw } from 'lucide-react'
import type { ServiceDetail, ServiceInfo } from '@shared/types'
import { useApp } from '../store'
import { CopyField, formatBytes, ServiceIcon, Switch, statusText } from '../ui'

const lasted = (since: number): string => {
  const m = Math.floor((Date.now() - since) / 60000)
  return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`
}

/** One service close up: what it uses, how long it runs, and what it last wrote in its log. */
function Detail({ service: s }: { service: ServiceInfo }): React.JSX.Element {
  const { act, busy, setServices } = useApp()
  const api = window.laramac
  const [d, setD] = useState<ServiceDetail | null>(null)
  useEffect(() => {
    let on = true
    const load = (): void => void api.invoke('services:detail', s.id).then((x) => on && setD(x)).catch(() => undefined)
    load()
    const t = setInterval(load, 3000)
    return () => {
      on = false
      clearInterval(t)
    }
  }, [api, s.id, s.status])
  return (
    <div className="svc-detail">
      <dl>
        <div><dt>Running for</dt><dd>{d?.since ? lasted(d.since) : 'Not running'}</dd></div>
        <div><dt>Memory</dt><dd>{d?.memory != null ? formatBytes(d.memory) : '0'}</dd></div>
        <div><dt>Processor</dt><dd>{d?.cpu != null ? `${d.cpu}% of one core` : '0%'}</dd></div>
        {d?.pid && <div><dt>Process</dt><dd>{d.pid}</dd></div>}
        {s.connection && <div><dt>Address</dt><dd className="mono">{s.connection}</dd></div>}
      </dl>
      <div className="svc-acts">
        <button className="btn btn-sm" disabled={s.status !== 'running' || busy.has(`toggle-${s.id}`)} onClick={() => void act(`toggle-${s.id}`, () => api.invoke('services:restart', s.id).then(setServices))}>
          <RotateCw size={13} /> {busy.has(`toggle-${s.id}`) ? 'Restarting…' : 'Restart'}
        </button>
        <button className="btn btn-sm" disabled={!d?.log} onClick={() => void act('svc-log', () => api.invoke('services:log-reveal', s.id))}>
          <FileText size={13} /> Show the log file
        </button>
      </div>
      {d?.log ? <pre tabIndex={0} aria-label={`The end of the ${s.name} log`}>{d.log}</pre> : <span className="hint">Its log is empty.</span>}
    </div>
  )
}

/** One service: status lamp, name, port, state, and a switch or install button. */
export default function ServiceRow({
  service: s,
  withConnection
}: {
  service: ServiceInfo
  withConnection?: boolean
}): React.JSX.Element {
  const { busy, act, setServices } = useApp()
  const api = window.laramac
  const installing = busy.has(`install-${s.id}`)
  const [open, setOpen] = useState(false)
  const more = s.status !== 'not-installed' && (
    <button className="icon-btn svc-more" aria-expanded={open} aria-label={`Details of ${s.name}`} data-tip="Memory, uptime and log" onClick={() => setOpen(!open)}>
      <ChevronDown />
    </button>
  )

  const control =
    s.status === 'not-installed' ? (
      <button
        className="btn no-drag"
        disabled={installing}
        onClick={() =>
          act(`install-${s.id}`, async () => {
            await api.invoke('services:install', s.id)
            setServices(await api.invoke('services:list'))
          })
        }
      >
        {installing ? 'Installing' : 'Install'}
      </button>
    ) : (
      <Switch
        on={s.status === 'running' || s.status === 'starting'}
        disabled={s.status === 'starting' || busy.has(`toggle-${s.id}`)}
        label={`${s.name} ${s.status === 'running' ? 'on' : 'off'}`}
        onChange={() => act(`toggle-${s.id}`, () => api.invoke('services:toggle', s.id).then(setServices))}
      />
    )

  if (withConnection) {
    return (
      <div className="row row-db">
        <ServiceIcon id={s.id} status={s.status} />
        <div className="row-main">
          <div className="row-title">
            {s.name}
            {s.version && <span className="tag">{s.version}</span>}
          </div>
          <div className="row-sub">{statusText[s.status]}</div>
        </div>
        {s.connection && s.status !== 'not-installed' ? <CopyField value={s.connection} /> : <span className="hint">{s.status === 'not-installed' ? 'The address appears once it is installed' : ''}</span>}
        <div className="end">{more}{control}</div>
        {s.status === 'error' && s.error && <div className="errbox">{s.error}</div>}
        {open && more && <Detail service={s} />}
      </div>
    )
  }

  return (
    <div className="row row-svc">
      <ServiceIcon id={s.id} status={s.status} />
      <div className="row-main">
        <div className="row-title">
          {s.name}
          {s.version && <span className="tag">{s.version}</span>}
        </div>
        <div className="row-sub">{s.description}</div>
      </div>
      <span className="num">{s.port ? `Port ${s.port}` : ''}</span>
      <span className="status" data-s={s.status}>
        {statusText[s.status]}
      </span>
      <div className="end">{more}{control}</div>
      {s.status === 'error' && s.error && <div className="errbox">{s.error}</div>}
      {open && more && <Detail service={s} />}
    </div>
  )
}
