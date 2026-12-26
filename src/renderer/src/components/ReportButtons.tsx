import { Download, FileText } from 'lucide-react'

/** The same two buttons wherever there is a report, so it is easy to find. */
export default function ReportButtons({ busy, onSave }: { busy: boolean; onSave: (kind: 'pdf' | 'docx') => void }): React.JSX.Element {
  return (
    <span className="report-dl" role="group" aria-label="Download the report">
      <span>
        <Download size={13} /> Report
      </span>
      <button type="button" disabled={busy} onClick={() => onSave('pdf')}>
        <FileText size={13} /> PDF
      </button>
      <button type="button" disabled={busy} onClick={() => onSave('docx')}>
        <FileText size={13} /> Word
      </button>
    </span>
  )
}
