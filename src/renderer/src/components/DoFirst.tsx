/** The three most urgent things, in plain words, above a long list of findings. */
const RANK = ['critical', 'high', 'medium', 'low', 'info']

export default function DoFirst({ items }: { items: { severity: string; title: string; fix?: string }[] }): React.JSX.Element | null {
  const top = items.filter((i) => i.severity !== 'info').sort((a, b) => RANK.indexOf(a.severity) - RANK.indexOf(b.severity))
  if (top.length < 2) return null
  return (
    <div className="do-first">
      <strong>Do these first</strong>
      <ol>
        {top.slice(0, 3).map((i, n) => (
          <li key={`${i.title}-${n}`} data-sev={i.severity}>
            <span>{i.title}</span>
            {i.fix && <small>{i.fix}</small>}
          </li>
        ))}
      </ol>
    </div>
  )
}
