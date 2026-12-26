import { Check, Copy, HelpCircle } from 'lucide-react'
import { useState } from 'react'
import { explain } from '@shared/findingdetail'
import type { ReconFindingInfo as Finding } from '@shared/types'

/** "Confirmed" or "Possible", with what proves it. Nothing here is a guess: if there is no proof, it says so. */
export function ConfidenceTag({ f }: { f: Finding }): React.JSX.Element | null {
  if (!f.confidence) return null
  return f.confidence === 'confirmed' ? (
    <span className="tag tag-ok" title="The problem itself was seen. The proof is below.">
      <Check size={11} /> Confirmed
    </span>
  ) : (
    <span className="tag tag-warn" title="The evidence points at it but does not prove it.">
      <HelpCircle size={11} /> Possible
    </span>
  )
}

export default function ProofBlock({ f }: { f: Finding }): React.JSX.Element | null {
  const [copied, setCopied] = useState(false)
  const p = f.proof
  const x = explain(f)
  const after = (
    <div className="finding-more">
      {x.attacker && (
        <>
          <h5>What somebody can do with it</h5>
          <p>
            {x.attacker} {x.risk}
          </p>
        </>
      )}
      {x.steps.length > 0 && (
        <>
          <h5>Steps to repeat it</h5>
          <ol>
            {x.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      <h5>How to check it is fixed</h5>
      <p>{x.recheck}</p>
    </div>
  )
  if (!p) return after
  const copy = (): void => {
    void navigator.clipboard.writeText(p.reproduce).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    })
  }
  return (
    <>
    <div className="proof">
      <h5>{f.confidence === 'possible' ? 'The evidence (not proof)' : 'The proof'}</h5>
      <ul className="proof-shows">
        {p.shows.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <dl className="proof-meta">
        <dt>Request</dt>
        <dd>{p.request}</dd>
        {!p.browser && (
          <>
        <dt>Answer</dt>
        <dd>
          HTTP {p.status}
          {p.contentType ? `, ${p.contentType}` : ''}, {p.bytes.toLocaleString()} bytes read
        </dd>
        {x.fields.length > 0 && (
          <>
            <dt>Names in it</dt>
            <dd>{x.fields.join(', ')} (values are not kept)</dd>
          </>
        )}
        <dt>Fingerprint</dt>
        <dd className="mono" title="SHA-256 of the answer that was read. Compare it later to see if it changed.">
          {p.sha256.slice(0, 16)}…
        </dd>
          </>
        )}
        <dt>Seen</dt>
        <dd>{new Date(p.at).toLocaleString()}</dd>
      </dl>
      <button className="btn btn-sm" onClick={copy} aria-label="Copy what repeats this request">
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : p.browser ? 'Copy the link to repeat it' : 'Copy the command to repeat it'}
      </button>
    </div>
    {after}
    </>
  )
}
