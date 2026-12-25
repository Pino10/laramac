import { useEffect, useState } from 'react'
import { Play, Sparkles, Table2 } from 'lucide-react'
import type { AiChoice } from '@shared/types'
import { useApp } from '../store'
import AiPicker from './AiPicker'

type Result = { columns: string[]; rows: string[][]; truncated: boolean }

/** Tables of a MySQL or MariaDB database, and a read-only query box: no phpMyAdmin needed to look. */
export default function DbBrowser({ engine, name }: { engine: 'mysql' | 'mariadb' | 'postgres'; name: string }): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [tables, setTables] = useState<{ name: string; rows: string }[] | null>(null)
  const [sql, setSql] = useState('')
  const [res, setRes] = useState<Result | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [says, setSays] = useState<string | null>(null)
  const [ai, setAi] = useState<AiChoice | null>(null)
  const [choosing, setChoosing] = useState(false)
  const askIt = async (): Promise<void> => {
    if (!ai) return setChoosing(true)
    setErr(null)
    const r = await act('dbq-ai', () => api.invoke('db:question', engine, name, question, ai))
    if (!r) return
    setSays(r.says || null)
    setRes(null)
    // It lands in the query box, so you see what runs. It can only read.
    if (r.sql) {
      setSql(r.sql)
      await run(r.sql)
    }
  }
  useEffect(() => {
    setSays(null)
    setTables(null)
    setRes(null)
    void api
      .invoke('db:tables', engine, name)
      .then(setTables)
      .catch((e: Error) => setErr(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')))
  }, [api, engine, name])
  const run = async (q = sql): Promise<void> => {
    setErr(null)
    try {
      setRes(await api.invoke('db:query', engine, name, q))
    } catch (e) {
      setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  }
  const open = (t: string): void => {
    const q = engine === 'postgres' ? `SELECT * FROM ${t.split('.').map((x) => `"${x}"`).join('.')} LIMIT 100` : `SELECT * FROM \`${t}\` LIMIT 100`
    setSql(q)
    void run(q)
  }
  return (
    <div className="dbb">
      <div className="dbb-tables">
        <div className="hint" style={{ padding: '4px 8px 8px' }}>
          {tables ? `${tables.length} tables` : 'Loading…'}
        </div>
        {tables?.map((t) => (
          <button key={t.name} className="dbb-table" onClick={() => open(t.name)}>
            <Table2 size={13} /> <span>{t.name}</span> <span className="hint">{t.rows === 'NULL' ? '' : t.rows}</span>
          </button>
        ))}
      </div>
      <div className="dbb-main">
        <form style={{ display: 'flex', gap: 8, marginBottom: 6 }} onSubmit={(e) => { e.preventDefault(); void askIt() }}>
          <input className="input" style={{ flex: 1, width: 'auto', maxWidth: 'none' }} placeholder="Ask in plain words: which customers ordered nothing this year?" value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Ask this database" />
          <button className="btn" disabled={question.trim().length < 3 || busy.has('dbq-ai')}>
            <Sparkles size={13} /> {busy.has('dbq-ai') ? 'Thinking…' : 'Ask'}
          </button>
        </form>
        <div className="hint" style={{ margin: '0 2px 10px' }}>
          The AI sees the names of tables and columns, never your rows. It writes the query, and Laramac runs it read-only.{' '}
          <button className="link" onClick={() => setChoosing(!choosing)}>
            {choosing ? 'Done' : 'Choose the AI'}
          </button>
        </div>
        <div hidden={!choosing}>
          <AiPicker value={ai} onChange={setAi} label="Who writes the query" />
        </div>
        {says && <p style={{ margin: '0 2px 10px' }}>{says}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input mono" style={{ flex: 1, width: 'auto', maxWidth: 'none' }} placeholder={`SELECT * FROM users LIMIT 20`} value={sql} onChange={(e) => setSql(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void act('dbq', () => run())} aria-label="Query" />
          <button className="btn btn-primary" disabled={!sql.trim() || busy.has('dbq')} onClick={() => void act('dbq', () => run())}>
            <Play size={13} /> Run
          </button>
        </div>
        <div className="hint" style={{ margin: '6px 2px 10px' }}>
          Read-only: SELECT, SHOW, DESCRIBE and EXPLAIN. To change data, use {engine === 'postgres' ? 'Adminer' : 'phpMyAdmin'} or your app.
        </div>
        {err && <div className="notice bad">{err}</div>}
        {res && (
          <div className="dbb-grid">
            <table>
              <thead>
                <tr>
                  {res.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {res.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j} title={v}>
                        {v === 'NULL' ? <span className="hint">NULL</span> : v.length > 120 ? `${v.slice(0, 120)}…` : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {res.truncated && <div className="hint" style={{ padding: 8 }}>Showing the first 500 rows.</div>}
            {res.rows.length === 0 && <div className="hint" style={{ padding: 8 }}>No rows.</div>}
          </div>
        )}
      </div>
    </div>
  )
}
