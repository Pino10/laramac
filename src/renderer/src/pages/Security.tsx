import { useEffect, useState } from 'react'
import SkillPicker from '../components/SkillPicker'
import Omega, { OmegaFiles } from '../components/Omega'
import { Bot, Download, FileText, FolderOpen, GitBranch, Globe2, KeyRound, Laptop, ListChecks, Package, FileArchive, Radar, RotateCcw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import type { PickedZip, ReviewFinding, ReviewerKind, ReviewerOption, AuditResult, GitHubRepo, ReviewFocus, ReviewInfo, ReviewResult } from '@shared/types'
import { ReviewOwasp } from '../components/OwaspList'
import SkillPacks, { PacksAsk } from '../components/SkillPacks'
import { useApp } from '../store'
import { PageHead } from '../ui'
import { Answer } from '../components/Answer'
import Recon from './Recon'
import { DeepSeekKey } from '../components/AiPicker'
import WebCheck from '../components/WebCheck'

type SourceKind = 'site' | 'github' | 'git' | 'zip'
type Picked = { name: string; url: string; private: boolean }

const SEV = ['critical', 'high', 'medium', 'low'] as const

function Counts({ counts, secrets, omega }: { counts: ReviewInfo['counts']; secrets: number; omega?: boolean }): React.JSX.Element {
  const total = SEV.reduce((a, k) => a + counts[k], 0)
  return (
    <span className="sev-counts">
      {total === 0 && secrets === 0 ? (
        <span className="sev" data-sev={omega ? 'ok' : 'info'} data-tip={omega ? undefined : 'A read alone can miss things. Omega runs the code and tests it.'}>
          {omega ? 'Nothing found' : 'Nothing found in a quick read'}
        </span>
      ) : (
        <>
          {SEV.filter((k) => counts[k] > 0).map((k) => (
            <span key={k} className="sev" data-sev={k}>
              {counts[k]} {k}
            </span>
          ))}
          {secrets > 0 && (
            <span className="sev" data-sev="high">
              <KeyRound size={11} /> {secrets} {secrets === 1 ? 'key' : 'keys'}
            </span>
          )}
        </>
      )}
    </span>
  )
}

const REVIEWER_ABOUT: Record<string, string> = {
  claude: 'Your Claude account. The strongest choice.',
  'claude-local': 'Claude Code on your own model: on this Mac (private, slower) or an online one such as DeepSeek (the code is sent to it).',
  codex: 'OpenAI’s agent, in read-only mode.',
  gemini: 'Google’s agent, in read-only mode.',
  coderabbit: 'A second opinion on your changes only.',
  model: 'Your model reads the riskiest files in parts.'
}

export default function Security(): React.JSX.Element {
  const { sites, settings, act, busy, llms, setPage, notify, reviewSite, setReviewSite, updateSettings } = useApp()
  const api = window.laramac
  const [tab, setTab] = useState<'review' | 'scan' | 'domain' | 'deps'>(() => (sessionStorage.getItem('laramac.webTarget') ? 'scan' : 'review'))
  const [kind, setKind] = useState<SourceKind>('site')
  const [site, setSite] = useState('')
  const [repos, setRepos] = useState<GitHubRepo[] | null>(null)
  const [repo, setRepo] = useState('')
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [org, setOrg] = useState('')
  const [listed, setListed] = useState<Picked[] | null>(null)
  const [reviewer, setReviewer] = useState<ReviewerKind>('claude')
  const [reviewers, setReviewers] = useState<ReviewerOption[]>([])
  const [scanners, setScanners] = useState(true)
  const [focus, setFocus] = useState<ReviewFocus>('security')
  const [skills, setSkills] = useState<string[] | undefined>(undefined)
  const [result, setResult] = useState<ReviewResult | null>(null)
  const [mode, setMode] = useState<'standard' | 'omega'>('standard')
  const [zip, setZip] = useState<PickedZip | null>(null)
  const [over, setOver] = useState(false)
  const [adding, setAdding] = useState(false)
  const [again, setAgain] = useState<string | null>(null)
  const [second, setSecond] = useState(true)
  const pickZip = async (dropped: string[] | null): Promise<void> => {
    const r = await act('pick-zip', () => api.invoke('review:pick-zip', dropped))
    if (r) setZip(r)
  }
  // Arriving from "Review its code" on a repository you just cloned.
  useEffect(() => {
    if (!reviewSite) return
    setKind('site')
    setSite(reviewSite)
    setReviewSite(null)
  }, [reviewSite, setReviewSite])
  const [history, setHistory] = useState<ReviewInfo[]>([])
  const [opened, setOpened] = useState<{ info: ReviewInfo; md: string } | null>(null)

  useEffect(() => {
    void api.invoke('review:list').then(setHistory)
    // Come back to an Omega review that is still running.
    void api.invoke('omega:state').then((o) => o?.status === 'running' && setMode('omega'))
    void api.invoke('review:reviewers').then(setReviewers)
    void api
      .invoke('github:repos')
      .then(setRepos)
      .catch(() => setRepos([]))
  }, [api])
  useEffect(() => {
    if (!site && sites[0]) setSite(sites[0].name)
  }, [sites, site])

  const model = settings?.llm.model
  const current = llms.find((l) => l.baseUrl === settings?.llm.baseUrl)
  const connected = !!repos && repos.length > 0
  const canRun = kind === 'site' ? !!site : kind === 'zip' ? !!zip : kind === 'github' && connected ? !!repo : /^https:\/\/\S+$/.test(url.trim())
  /** Why Start is greyed out, in words, or null when it can run. */
  const whyNot = !canRun
    ? kind === 'site'
      ? sites.length
        ? 'Choose a site in step 1.'
        : 'You have no sites yet. Add one, or choose a repository in step 1.'
      : kind === 'zip'
        ? 'Choose the zip in step 1.'
      : kind === 'github' && connected
        ? 'Choose a repository in step 1.'
        : 'Paste a token and choose a repository in step 1, or type its address.'
    : reviewer === 'model' && !model
      ? 'Choose a model on the AI tools page first.'
      : null
  const switchKind = (k: SourceKind): void => {
    setKind(k)
    setListed(null)
    setUrl('')
  }
  const listRepos = async (): Promise<void> => {
    const r = await act('review-repos', () => api.invoke('review:repos', kind === 'git' ? 'azure' : 'github', token, org))
    if (r) {
      setListed(r)
      setUrl(r[0]?.url ?? '')
    }
  }
  const picker = (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: kind === 'git' ? '200px 1fr auto' : '1fr auto', gap: 10 }}>
        {kind === 'git' && <input className="input mono" placeholder="Organization" value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Azure DevOps organization" />}
        <input
          className="input mono"
          type="password"
          autoComplete="off"
          placeholder={kind === 'git' ? 'Personal access token (Code: Read)' : 'GitHub token (ghp_… or github_pat_…)'}
          value={token}
          onChange={(e) => {
            setToken(e.target.value)
            setListed(null)
          }}
          aria-label="Access token"
        />
        <button className="btn" disabled={!token.trim() || (kind === 'git' && !org.trim()) || busy.has('review-repos')} onClick={listRepos}>
          <ListChecks size={14} /> {busy.has('review-repos') ? 'Loading…' : 'Show my repositories'}
        </button>
      </div>
      {listed &&
        (listed.length === 0 ? (
          <div className="hint">That token can’t see any repositories.</div>
        ) : (
          <select className="input" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Repository">
            {listed.map((r) => (
              <option key={r.url} value={r.url}>
                {r.name}
                {r.private ? ' (private)' : ''}
              </option>
            ))}
          </select>
        ))}
    </>
  )

  const sourceNow = (): Record<string, unknown> =>
    kind === 'site' ? { kind, site } : kind === 'zip' ? { kind, id: zip?.id } : kind === 'github' && connected ? { kind, repo } : { kind: 'git', url: url.trim(), ...(token.trim() ? { token: token.trim() } : {}) }
  const run = async (): Promise<void> => {
    const source = sourceNow()
    const r = await act('review', () => api.invoke('review:run', { source, reviewer, focus, scanners, second, skills } as never))
    if (r) {
      setResult(r)
      setOpened(null)
      setToken('')
      setHistory(await api.invoke('review:list'))
    }
  }

  return (
    <>
      <PageHead
        title={tab === 'review' ? 'Code review' : tab === 'scan' ? 'Web scan' : tab === 'domain' ? 'Domain check' : 'Dependencies'}
        desc={tab === 'review' ? 'An AI reviewer reads your project with Laramac’s security skills and every scanner result, and tells you what to fix first. Nothing here changes your code.' : tab === 'scan' ? 'Tests a running site as a stranger and as the people who use it: who can open whose pages, what the address lets in, and what was left lying around. Only reads.' : tab === 'domain' ? 'Everything a stranger can learn about a domain: forgotten subdomains and test sites, what each one runs, old pages, and what the JavaScript and public files give away. Only reads.' : 'Every package your project uses, checked against public lists of known flaws.'}
      >
        <div className="seg-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'review'} onClick={() => setTab('review')}>
            <ShieldCheck size={14} /> Code review
          </button>
          <button role="tab" aria-selected={tab === 'scan'} onClick={() => setTab('scan')}>
            <Radar size={14} /> Web scan
          </button>
          <button role="tab" aria-selected={tab === 'domain'} onClick={() => setTab('domain')}>
            <Globe2 size={14} /> Domain check
          </button>
          <button role="tab" aria-selected={tab === 'deps'} onClick={() => setTab('deps')}>
            <Package size={14} /> Dependencies
          </button>
        </div>
      </PageHead>

      {tab === 'review' ? (
        <>
          <PacksAsk />
          <div className="steps">
          <section className="step glass">
            <span className="step-n">1</span>
            <div className="step-body sec-form-in">
              <h2 className="step-title">What to review</h2>
              <p className="step-sub">A site in your projects folder, a repository on GitHub, Azure DevOps or any Git host, or a zip from anywhere.</p>
            <div className="field">
              <div className="seg" role="radiogroup" aria-label="Source">
                <button role="radio" aria-checked={kind === 'site'} onClick={() => switchKind('site')}>
                  <Laptop size={13} /> A site in www
                </button>
                <button role="radio" aria-checked={kind === 'github'} onClick={() => switchKind('github')}>
                  <GitBranch size={13} /> GitHub repository
                </button>
                <button role="radio" aria-checked={kind === 'git'} onClick={() => switchKind('git')}>
                  <Globe2 size={13} /> Azure DevOps or any Git
                </button>
                <button role="radio" aria-checked={kind === 'zip'} onClick={() => switchKind('zip')}>
                  <FileArchive size={13} /> A zip
                </button>
              </div>
            </div>
            {kind === 'site' && (
              <select className="input" value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site">
                {sites.length === 0 && <option value="">No sites yet</option>}
                {sites.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {kind === 'github' &&
              (connected ? (
                <select className="input" value={repo} onChange={(e) => setRepo(e.target.value)} aria-label="Repository">
                  <option value="">Pick a repository</option>
                  {repos.map((r) => (
                    <option key={r.fullName} value={r.fullName}>
                      {r.fullName}
                      {r.private ? ' (private)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  {picker}
                  <div className="hint">
                    Paste a token to pick from your repositories, or connect GitHub once on the{' '}
                    <button className="link" onClick={() => setPage('github')}>
                      GitHub page
                    </button>{' '}
                    so you never paste it again.
                  </div>
                </>
              ))}
            {kind === 'git' && (
              <>
                {picker}
                <details className="hint">
                  <summary>Another Git host, or type the address yourself</summary>
                  <input
                    className="input mono"
                    style={{ marginTop: 8 }}
                    placeholder="https://dev.azure.com/org/project/_git/repo"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    aria-label="Repository address"
                  />
                </details>
              </>
            )}
            {kind === 'zip' && (
              <button
                className="pd-zone"
                data-over={over}
                disabled={busy.has('pick-zip')}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(true)
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setOver(false)
                  const p = api.pathsOf([...e.dataTransfer.files])
                  if (p.length) void pickZip(p)
                }}
                onClick={() => void pickZip(null)}
              >
                {over ? 'Let go to add it' : zip ? `${zip.files.join(', ')} (${(zip.bytes / 1_000_000).toFixed(1)} MB). Click to choose another.` : 'Drop the zip here, or click to choose it. Several zips that belong together can go in at once.'}
              </button>
            )}
            {kind === 'zip' ? (
              <div className="hint">The zip is unpacked into a private folder that is deleted the moment the review finishes. Your zip stays where it is. {mode === 'omega' ? 'For a newer version of something Omega reviewed before, pick that review below and every old test runs again.' : ''}</div>
            ) : kind !== 'site' ? (
              <div className="hint">Each review downloads its own private copy, and the copy is deleted the moment the review finishes. Only the report stays. The token is used once and not saved.</div>
            ) : null}

            </div>
          </section>
          <section className="step glass">
            <span className="step-n">2</span>
            <div className="step-body sec-form-in">
              <h2 className="step-title">Who reviews it</h2>
              <p className="step-sub">The reviewer reads your code and every scanner result, decides what is real, and writes the report.</p>
            <div className="field">
              <div className="seg" role="radiogroup" aria-label="How to review">
                <button role="radio" aria-checked={mode === 'standard'} onClick={() => setMode('standard')}>
                  <ShieldCheck size={13} /> Quick review
                </button>
                <button role="radio" aria-checked={mode === 'omega'} onClick={() => setMode('omega')}>
                  <span className="om-glyph" aria-hidden>Ω</span> Omega review
                </button>
              </div>
              <div className="hint">
                {mode === 'omega' ? 'Runs a private copy of the project, attacks it, then has a second reviewer repeat every test. The most trustworthy, and the slowest.' : 'One careful read by the AI you pick, then a second look that tries to prove it wrong. Minutes, not hours. It reads the code and does not run it: use Omega before you go live.'}
              </div>
            </div>
            {mode === 'standard' && (
              <>

            <div className="sec-row">
              <div className="field">
                <label>Reviewer</label>
                <div className="reviewer-grid" role="radiogroup" aria-label="Reviewer">
                  {(reviewers.length ? reviewers.filter((r) => r.installed || r.id === 'claude') : [{ id: 'claude', name: 'Claude Code', installed: true } as ReviewerOption]).map((r) => (
                    <button
                      key={`${r.id}-${r.llm?.baseUrl ?? ''}`}
                      className="reviewer-card"
                      role="radio"
                      aria-checked={reviewer === r.id && (!r.llm || settings?.llm.baseUrl === r.llm.baseUrl)}
                      disabled={!r.installed}
                      title={r.note}
                      onClick={async () => {
                        if (r.llm) await updateSettings({ llm: r.llm })
                        setReviewer(r.id)
                      }}
                    >
                      <span className="reviewer-ic">{r.id === 'model' ? <Bot size={16} /> : <Sparkles size={16} />}</span>
                      <span className="reviewer-text">
                        <strong>{r.name}</strong>
                        <small>{r.installed ? (r.llm ? r.note : (REVIEWER_ABOUT[r.id] ?? r.note ?? '')) : (r.note ?? 'Not set up yet')}</small>
                      </span>
                      {!r.installed && <span className="tag">Not set up</span>}
                    </button>
                  ))}
                  {reviewers.length > 0 && !reviewers.some((r) => /DeepSeek/.test(r.name)) && (
                    <button className="reviewer-card" aria-expanded={adding} onClick={() => setAdding(!adding)}>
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
                {adding && (
                  <DeepSeekKey
                    onAdded={() => {
                      setAdding(false)
                      void api.invoke('review:reviewers').then(setReviewers)
                    }}
                  />
                )}
                {reviewers.some((r) => !r.installed && r.id !== 'claude') && (
                  <div className="hint">
                    {reviewers.filter((r) => !r.installed && r.id !== 'claude').length} more reviewers ({reviewers.filter((r) => !r.installed && r.id !== 'claude').map((r) => r.name).join(', ')}) appear here once they are set up.{' '}
                    <button className="link" onClick={() => setPage('tools')}>
                      Open AI tools
                    </button>
                  </div>
                )}
              </div>
              <div className="field">
                <label>Look for</label>
                <div className="seg" role="radiogroup" aria-label="Focus">
                  {(
                    [
                      ['security', 'Security'],
                      ['bugs', 'Bugs'],
                      ['all', 'Everything']
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} role="radio" aria-checked={focus === id} onClick={() => setFocus(id)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {reviewer === 'claude' && (
              <div className="field">
                <label htmlFor="claude-models">Claude model</label>
                <select id="claude-models" className="input" style={{ maxWidth: 420 }} value={settings?.claudeModels ?? 'auto'} onChange={(e) => void updateSettings({ claudeModels: e.target.value as 'auto' })}>
                  <option value="auto">The right one for each job (Sonnet reads, Opus attacks)</option>
                  <option value="opus">Always Opus: strongest, uses the most of your limit</option>
                  <option value="sonnet">Always Sonnet: quick and strong</option>
                  <option value="haiku">Always Haiku: fastest and lightest</option>
                  <option value="default">Whatever Claude Code is set to</option>
                </select>
              </div>
            )}
            {reviewer.startsWith('claude') && <SkillPicker site={kind === 'site' ? site || null : null} reviewer={reviewer} onChange={setSkills} />}
              </>
            )}
            </div>
          </section>
          {mode === 'standard' && (
          <section className="step glass">
            <span className="step-n">3</span>
            <div className="step-body sec-form-in">
              <h2 className="step-title">Start</h2>
            <label className="check-row">
              <input type="checkbox" checked={scanners} onChange={(e) => setScanners(e.target.checked)} />
              Run Laramac’s scanners first (Opengrep, Betterleaks and OSV-Scanner), and have the reviewer check each result. They are free, and Laramac downloads them the first time.
            </label>
            {reviewer !== 'model' && reviewer !== 'coderabbit' && (
              <label className="check-row">
                <input type="checkbox" checked={second} onChange={(e) => setSecond(e.target.checked)} />
                Second look: a fresh reviewer tries to prove each finding wrong, and looks for what was missed. It takes about as long again.
              </label>
            )}
            <div className="hint">
              {reviewer === 'claude-local'
                ? 'Claude Code does the review with all its tools and Laramac’s security skills, but every request goes to the model you chose in the Assistant. In LM Studio nothing leaves this Mac (load the model with a context length of 32,000 or more). If you chose an online one, such as DeepSeek with the “DeepSeek for Claude Code” server, the code it reads is sent to that provider.'
                : reviewer === 'codex' || reviewer === 'gemini'
                  ? `${reviewer === 'codex' ? 'Codex' : 'Gemini CLI'} reads the project in its read-only mode, with Laramac’s review method in the prompt.`
                  : reviewer === 'coderabbit'
                    ? 'CodeRabbit gives an independent second opinion on the changes in a Git project (not the whole project).'
                    : reviewer === 'claude'
                ? (
                  <>
                    Claude Code reads the whole project itself, in read-only mode: it can open and search files but not change or run anything. This needs Claude Code’s command line tool (the
                    Claude desktop app is separate).{' '}
                    <button className="link" onClick={() => act('install-claude', () => api.invoke('ai:install-tool', 'claude', 'cli')).then(() => notify({ kind: 'info', text: 'Terminal is installing Claude Code. When it finishes, run claude once to sign in, then start the review.' }))}>
                      <Download size={11} /> Install Claude Code
                    </button>
                  </>
                )
                : model
                  ? `${model} reads the most important files in parts (routes, controllers, login, database code first). Local models are private but slower; large projects take a while.`
                  : 'Pick a model on the AI tools page first.'}
            </div>
              <div className="step-go">
                <span className="hint">{whyNot ?? 'Nothing in your project is changed. You can keep working while it runs.'}</span>
                <button className="btn btn-primary" disabled={!!whyNot || busy.has('review')} onClick={run}>
                  <ShieldCheck size={14} /> {busy.has('review') ? 'Reviewing… you can keep working' : 'Start review'}
                </button>
              </div>
            </div>
          </section>
          )}
          </div>
            {mode !== 'omega' && (
            <div className="while-coding">
              <span>
                <strong>While you code</strong> Laramac Code checks PHP when you save (PHPStan, Psalm) and reviews one file with these same skills, from the editor.
              </span>
              <button className="btn btn-sm" onClick={() => setPage('code')}>
                Open Laramac Code
              </button>
            </div>
            )}

          {mode === 'omega' && (
          <Omega
            again={again}
            source={sourceNow()}
            canRun={canRun}
            name={kind === 'site' ? site : kind === 'github' && connected ? repo : kind === 'zip' ? (zip?.name ?? '') : (url.trim().replace(/\.git$/, '').split('/').filter(Boolean).pop() ?? '')}
            history={history}
            onResult={async (r) => {
              setResult(r)
              setOpened(null)
              setToken('')
              setHistory(await api.invoke('review:list'))
            }}
          />
          )}
          {(result || opened) && (
            <ReportView
              solved={(result && !opened ? result.omega : opened?.info.omega)?.solved}
              title={result && !opened ? result.title : opened!.info.title}
              md={result && !opened ? result.markdown : opened!.md}
              id={result && !opened ? result.id : opened!.info.id}
              remote={result && !opened ? result.remote : opened!.info.remote}
              omega={!!(result && !opened ? result.omega : opened!.info.omega)}
              onAgent={() => {
                const id = result && !opened ? result.id : opened!.info.id
                void act('review-open', () => api.invoke('review:open', id, 'agent')).then(() => notify({ kind: 'info', text: 'Your AI tool is open in the project, and the fix request is copied. Paste it in.' }))
              }}
            />
          )}

          <details className="fold">
            <summary>
              <strong>Skills and skill packs</strong>
              <span className="hint">What the reviewer is taught, and extra skill sets from security teams.</span>
            </summary>
            <ClaudeConnect />
            <SkillPacks />
          </details>

          {history.length > 0 && (
            <>
              <h2 className="section-title">Past reviews</h2>
              <div className="panel">
                {history.map((h) => (
                  <div key={h.id} className="ms-row">
                    <FileText size={16} style={{ color: 'var(--ink-3)' }} />
                    <button
                      className="row-main link-row"
                      onClick={async () => {
                        const md = await act('review-read', () => api.invoke('review:read', h.id))
                        if (md) {
                          setOpened({ info: h, md })
                          setResult(null)
                        }
                      }}
                    >
                      <div className="row-title">{h.title}</div>
                      <div className="row-sub">
                        {reviewers.find((r) => r.id === h.reviewer)?.name ?? h.reviewer} · {h.focus}
                        {h.skills?.length ? ` · ${h.skills.length} skills` : ''}
                        {h.omega ? ` · Omega: ${h.omega.proven} proven, ${h.omega.ruledOut} ruled out${h.omega.solved ? `, ${h.omega.solved} tested ${h.omega.solved === 1 ? 'fix' : 'fixes'}` : ''}${h.omega.fixed ? `, ${h.omega.fixed} fixed` : ''}` : ''}
                      </div>
                    </button>
                    <Counts counts={h.counts} secrets={h.secrets} omega={!!h.omega} />
                    {h.omega && sites.some((s) => s.path === h.folder) && (
                      <button
                        className="btn btn-sm"
                        title="Omega runs every old test again and says what is fixed"
                        onClick={() => {
                          setMode('omega')
                          setKind('site')
                          setSite(sites.find((s) => s.path === h.folder)!.name)
                          setAgain(h.id)
                          setTimeout(() => document.getElementById('omega')?.scrollIntoView({ behavior: 'smooth' }), 80)
                        }}
                      >
                        <RotateCcw size={12} /> Retest
                      </button>
                    )}
                    {h.session && !h.remote && (
                      <button className="btn btn-sm" title="Opens the same Claude Code conversation in Terminal" onClick={() => act('review-cont', () => api.invoke('review:continue', h.id, 'terminal'))}>
                        <Sparkles size={12} /> Continue in Claude Code
                      </button>
                    )}
                    {!h.remote && (
                      <button className="icon-btn" data-tip="Show folder" aria-label="Show folder" onClick={() => act('review-open', () => api.invoke('review:open', h.id, 'folder'))}>
                        <FolderOpen />
                      </button>
                    )}
                    <button
                      className="icon-btn danger-text"
                      data-tip="Delete"
                      aria-label="Delete review"
                      onClick={async () => {
                        const r = await act('review-del', () => api.invoke('review:delete', h.id))
                        if (r) setHistory(r)
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : tab === 'domain' ? (
        <Recon embedded />
      ) : tab === 'scan' ? (
        <WebCheck />
      ) : (
        <Packages />
      )}
    </>
  )
}

function ReportView({ title, md, id, onAgent, remote, omega, solved }: { solved?: number; title: string; md: string; id: string; onAgent: () => void; remote?: boolean; omega?: boolean }): React.JSX.Element {
  const { act } = useApp()
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const m of md.matchAll(/^#{2,4}\s*\[(CRITICAL|HIGH|MEDIUM|LOW)\]/gim)) counts[m[1].toLowerCase() as keyof typeof counts]++
  const secrets = (md.match(/^- .+ in `[^`]+:\d+`$/gm) ?? []).length
  return (
    <div className="report glass">
      <div className="report-head">
        <div>
          <strong>{title}</strong>
          <Counts counts={counts} secrets={secrets} omega={omega} />
        </div>
        <span style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => act('review-open', () => window.laramac.invoke('review:open', id, 'report'))}>
            <FileText size={13} /> Open report
          </button>
          {remote ? (
            <span className="hint" data-tip="The downloaded code was deleted when the review finished">
              Code deleted after review
            </span>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={onAgent}>
              <Sparkles size={13} /> Fix with AI
            </button>
          )}
        </span>
      </div>
      {omega && <OmegaFiles id={id} solved={solved} />}
      <ReviewFindings id={id} remote={remote} />
      <ReviewOwasp id={id} />
      <details className="report-full">
        <summary>The whole report</summary>
        <Answer text={md.replace(/^# .*\n/, '')} />
      </details>
    </div>
  )
}

function ReviewFindings({ id, remote }: { id: string; remote?: boolean }): React.JSX.Element | null {
  const [f, setF] = useState<ReviewFinding[] | null>(null)
  useEffect(() => {
    void window.laramac.invoke('review:findings', id).then(setF).catch(() => setF([]))
  }, [id])
  if (!f || f.length === 0) return null
  return <FindingsList id={id} findings={f} onChange={setF} canFix={!remote} />
}

const TRIAGE: Record<NonNullable<ReviewFinding['triage']>, string> = { fixed: 'Fixed', accepted: 'Risk accepted', 'not-a-problem': 'Not a problem' }

/** Each finding of a review, to fix with Claude Code or mark as dealt with. */
export function FindingsList({ id, findings, onChange, canFix = true }: { id: string; findings: ReviewFinding[]; onChange: (f: ReviewFinding[]) => void; canFix?: boolean }): React.JSX.Element {
  const { act, notify } = useApp()
  const api = window.laramac
  const open = findings.filter((x) => !x.triage).length
  // Everyday words first, with file names folded away. Remembered on this Mac.
  const [simple, setSimpleState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('laramac.explainSimply') === '1'
    } catch {
      return false
    }
  })
  const setSimple = (v: boolean): void => {
    setSimpleState(v)
    try {
      localStorage.setItem('laramac.explainSimply', v ? '1' : '0')
    } catch {
      // Not remembered; it still works.
    }
  }
  const asIssue = (f: ReviewFinding): string =>
    [`## ${f.title}`, '', `**Severity:** ${f.severity}`, ...(f.file ? [`**Where:** \`${f.file}${f.line ? `:${f.line}` : ''}\``] : []), ...(f.owasp ? [`**Reference:** ${f.owasp}`] : []), ...(f.what ? ['', '### What is wrong', f.what] : []), ...(f.fix ? ['', '### How to fix', f.fix] : []), '', 'Found by a Laramac code review.'].join('\n')
  const set = async (index: number, t: ReviewFinding['triage'] | null): Promise<void> => {
    const r = await act('triage', () => api.invoke('review:triage', id, index, t ?? null))
    if (r) onChange(r)
  }
  return (
    <div className="panel findings">
      <div className="findings-head">
        <b>{open} open</b>
        <span className="hint">of {findings.length} findings</span>
        <label className="check-row" style={{ marginLeft: 'auto' }}>
          <input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} /> Explain simply
        </label>
      </div>
      {findings.map((f) => (
        <details key={f.index} className="finding" data-done={!!f.triage}>
          <summary>
            <span className="sev" data-sev={f.severity}>
              {f.severity}
            </span>
            <span className="row-title">{f.title}</span>
            {!simple && f.file && <span className="mono hint">{f.file}{f.line ? `:${f.line}` : ''}</span>}
            {f.triage && <span className="tag">{TRIAGE[f.triage]}</span>}
          </summary>
          {f.what && (
            <p>
              {simple && <strong>What is wrong: </strong>}
              {f.what}
            </p>
          )}
          {f.fix && (
            <p>
              <strong>{simple ? 'What to do:' : 'Fix:'}</strong> {f.fix}
            </p>
          )}
          {simple && f.file && (
            <p className="hint mono">
              {f.file}
              {f.line ? `:${f.line}` : ''}
              {f.owasp ? ` · ${f.owasp}` : ''}
            </p>
          )}
          <div className="finding-actions">
            {canFix && !f.triage && (
              <button className="btn btn-sm btn-primary" onClick={() => void act('fix-one', () => api.invoke('review:fix-one', id, f.index))}>
                <Sparkles size={12} /> Fix with Claude Code
              </button>
            )}
            <button className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(asIssue(f)).then(() => notify({ kind: 'info', text: 'Copied. Paste it into GitHub, Jira or wherever you track work.' }))}>
              Copy as an issue
            </button>
            {f.triage ? (
              <button className="btn btn-sm" onClick={() => void set(f.index, null)}>
                Open again
              </button>
            ) : (
              (['fixed', 'accepted', 'not-a-problem'] as const).map((t) => (
                <button key={t} className="btn btn-sm btn-quiet" onClick={() => void set(f.index, t)}>
                  {t === 'fixed' ? 'Fixed' : t === 'accepted' ? 'Accept the risk' : 'Not a problem'}
                </button>
              ))
            )}
          </div>
        </details>
      ))}
    </div>
  )
}

function Packages(): React.JSX.Element {
  const { sites, act, busy } = useApp()
  const [site, setSite] = useState(sites[0]?.name ?? '')
  const [res, setRes] = useState<(AuditResult & { site: string }) | null>(null)
  return (
    <>
      <div className="sec-form glass">
        <div className="hint" style={{ marginBottom: 4 }}>
          Checks every Composer and npm package a site uses against the public lists of known security problems. Nothing is installed or changed. It reads composer.lock and
          package-lock.json, so run composer install or npm install first.
        </div>
        <select className="input" value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site">
          {sites.length === 0 && <option value="">No sites yet</option>}
          {sites.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="end">
          <button
            className="btn btn-primary"
            disabled={!site || busy.has('audit')}
            onClick={async () => {
              const r = await act('audit', () => window.laramac.invoke('audit:run', site))
              if (r) setRes({ ...r, site })
            }}
          >
            <Package size={14} /> {busy.has('audit') ? 'Checking…' : 'Check packages'}
          </button>
        </div>
      </div>
      {res && (
        <div className="report glass">
          <div className="report-head">
            <div>
              <strong>
                {res.site}:{' '}
                {res.checked.length === 0
                  ? 'no lock file found'
                  : res.findings.length === 0
                    ? 'no known problems'
                    : `${res.findings.length} ${res.findings.length === 1 ? 'problem' : 'problems'}`}
              </strong>
              {res.checked.length > 0 && <span className="hint">Checked {res.checked.join(' and ')}</span>}
            </div>
          </div>
          {res.problems.map((p) => (
            <div key={p} className="hint" style={{ color: 'var(--warn)' }}>
              {p}
            </div>
          ))}
          <div className="scan-list">
            {res.findings.map((f, i) => (
              <div key={i} className="scan-item">
                <span className="sev" data-sev={f.severity === 'unknown' ? 'low' : f.severity}>
                  {f.severity}
                </span>
                <div className="grow">
                  <strong>
                    {f.package} <span className="hint">({f.tool})</span>
                  </strong>
                  <p>
                    {f.title}
                    {f.id ? ` (${f.id})` : ''}
                  </p>
                  {f.affected && <span className="mono hint">Affected: {f.affected}</span>}
                  {f.fix && <p className="hint">Fix: {f.fix}</p>}
                  {f.link && (
                    <button className="link" onClick={() => window.laramac.invoke('tools:open-external', f.link!)}>
                      Details
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

/** Laramac's skills in every Claude Code session, and Claude desktop connected to Laramac. */
function ClaudeConnect(): React.JSX.Element {
  const { act, busy } = useApp()
  const api = window.laramac
  const [skills, setSkills] = useState<{ names: string[]; installed: boolean; desktop: boolean } | null>(null)
  const [desk, setDesk] = useState<{ app: boolean; connected: boolean; path: string } | null>(null)
  useEffect(() => {
    void api.invoke('skills:status').then(setSkills)
    void api.invoke('desktop:status').then(setDesk)
  }, [api])
  return (
    <div className="claude-connect glass">
      <div>
        <div className="row-title">Skills</div>
        <div className="row-sub" style={{ whiteSpace: 'normal' }}>
          Every Claude Code review loads Laramac’s {skills?.names.length ?? ''} security skills. Add your own in ~/.laramac/my-skills/skills.
          <details className="hint" style={{ marginTop: 4 }}>
            <summary>Show all {skills?.names.length ?? ''}</summary>
            {skills?.names.map((n) => n.replace(/-/g, ' ')).join(', ') ?? '…'}
          </details>
        </div>
      </div>
      <button
        className="btn btn-sm"
        disabled={busy.has('skills')}
        onClick={async () => {
          const r = await act('skills', () => api.invoke('skills:install', !skills?.installed))
          if (r) setSkills(r)
        }}
      >
        {skills?.installed ? 'Remove from Claude' : 'Install for Claude Code and Claude desktop'}
      </button>
      <div>
        <div className="row-title">Claude desktop</div>
        <div className="row-sub" style={{ whiteSpace: 'normal' }}>
          {desk?.app ? (desk.connected ? 'Connected. In the Claude app, ask it to review a site or run recon; it uses Laramac.' : 'Connect it, and Claude in the desktop app can review your sites, run recon and read the results through Laramac.') : 'The Claude desktop app is not installed (claude.ai/download).'}
        </div>
      </div>
      <button
        className="btn btn-sm"
        disabled={!desk?.app || busy.has('desktop')}
        onClick={async () => {
          const r = await act('desktop', () => api.invoke('desktop:connect'))
          if (r) setDesk({ app: true, connected: r.connected, path: r.path })
        }}
      >
        {desk?.connected ? 'Connect again' : 'Connect Claude desktop'}
      </button>
    </div>
  )
}
