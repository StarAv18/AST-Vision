import { useState } from 'react'
import { Activity, CircleAlert, ClipboardList, Download, Pencil, RotateCcw } from 'lucide-react'
import type { Analysis, Circle, Disk, Revision } from '../types'
import { displayedDisk, flagLabel } from '../utils/geometry'

export const statusText: Record<string, string> = {
  accepted: 'Accepted', review_required: 'Review required', abstained: 'Abstained',
  corrected: 'Corrected', rejected: 'Rejected',
}

export function Results({ analysis, selected, select, revisions }: {
  analysis: Analysis | null
  selected: string | null
  select: (disk: Disk) => void
  revisions: Revision[]
}) {
  return <section className="card" aria-labelledby="measurements">
    <header className="card-heading split"><div><h2 id="measurements">Measurements</h2>
      <p>{analysis ? `${analysis.disks.length} disk candidates · ${analysis.duration_ms.toFixed(0)} ms engine time` : 'Results appear here after analysis'}</p>
    </div><ClipboardList size={20}/></header>
    {!analysis?.disks.length ? <div className="results-empty">
      <Activity size={20}/><p>{analysis ? 'No disks detected in this image.' : 'Waiting for analysis'}</p>
      <span>{analysis ? 'Try a brighter, sharper photo with the plate fully visible.' : 'Run the engine to inspect detected disks and zone boundaries.'}</span>
    </div> : <div className="table-wrap"><table><thead><tr><th>Disk</th><th>Diameter</th><th>Review status</th></tr></thead>
      <tbody>{analysis.disks.map(disk => {
        const revision = revisions.find(item => item.disk_id === disk.id)
        const current = displayedDisk(disk, revision, analysis.calibration)
        return <tr key={disk.id} className={selected === disk.id ? 'active-row' : ''}>
          <td><button className="disk-link" onClick={() => select(disk)} aria-pressed={selected === disk.id}>{disk.id}</button></td>
          <td>{current.diameterMm !== null ? `${current.diameterMm.toFixed(2)} mm`
            : current.diameterPx !== null ? `${current.diameterPx.toFixed(1)} px` : '—'}</td>
          <td><span className={`badge ${current.status}`}>{statusText[current.status]}</span></td>
        </tr>
      })}</tbody></table></div>}
  </section>
}

export function Inspector({ disk, revision, draft, onDraft, onCommit, onReset, error }: {
  disk: Disk
  revision: Revision | undefined
  draft: Circle
  onDraft: (circle: Circle) => void
  onCommit: (action: Revision['action'], note: string) => void
  onReset: () => void
  error: string | null
}) {
  const [note, setNote] = useState(revision?.note ?? '')
  const e = disk.evidence
  return <section className="card inspector" aria-label={`Review ${disk.id}`}>
    <header className="card-heading split"><div><h2>Review {disk.id}</h2>
      <p>Original estimate {disk.diameter_px === null ? 'abstained' : `${disk.diameter_px.toFixed(1)} px`}</p>
    </div><Pencil size={18}/></header>
    <div className="card-body compact">
      {disk.quality_flags.length > 0 && <div className="tags">{disk.quality_flags.map(flag => <span className="badge review_required" key={flag}>{flagLabel(flag)}</span>)}</div>}
      {e && <details className="evidence"><summary>Radial edge evidence</summary>
        <p>{Math.round(e.angular_support * 100)}% angular support at the selected edge. Values are heuristic.</p>
        <svg viewBox="0 0 280 65" role="img" aria-label="Radial edge strength by radius">
          <path d="M5 5v55h270" fill="none" stroke="#adbdb7"/>
          <polyline fill="none" stroke="#137c69" strokeWidth="2" points={e.radial_edge.map((y, i) =>
            `${5 + 270 * i / Math.max(1, e.radial_edge.length - 1)},${60 - 50 * y / Math.max(1, ...e.radial_edge)}`
          ).join(' ')}/>
        </svg>
        <small>{e.radius_px.at(0)}–{e.radius_px.at(-1)} px from disk center</small>
      </details>}
      <div className="field-grid">
        <label>Center X (px)<input type="number" step="0.1" value={Number.isFinite(draft.center.x) ? draft.center.x : ''}
          onChange={event => onDraft({ ...draft, center: { ...draft.center, x: event.target.valueAsNumber } })}/></label>
        <label>Center Y (px)<input type="number" step="0.1" value={Number.isFinite(draft.center.y) ? draft.center.y : ''}
          onChange={event => onDraft({ ...draft, center: { ...draft.center, y: event.target.valueAsNumber } })}/></label>
        <label>Radius (px)<input type="number" min="0.1" step="0.1" value={Number.isFinite(draft.radius_px) ? draft.radius_px : ''}
          onChange={event => onDraft({ ...draft, radius_px: event.target.valueAsNumber })}/></label>
      </div>
      <label>Review note <span>(optional)</span><input maxLength={300} value={note} onChange={event => setNote(event.target.value)}/></label>
      {error && <p role="alert" className="error-text">{error}</p>}
      {revision && <p className="revision-info">Manual {revision.action === 'corrected' ? 'correction' : 'rejection'} saved · {new Date(revision.timestamp).toLocaleTimeString()}</p>}
      <div className="actions">
        <button className="button primary" onClick={() => onCommit('corrected', note)}>Save revision</button>
        <button className="button secondary" onClick={() => onCommit('rejected', note)}>Reject</button>
        {revision && <button className="button text-button" onClick={onReset}><RotateCcw size={15}/> Reset</button>}
      </div>
    </div>
  </section>
}

export function ExportBar({ disabled, busy, onExport, error }: {
  disabled: boolean
  busy: boolean
  onExport: (format: 'CSV' | 'JSON' | 'PDF') => void
  error: string | null
}) {
  return <section className="card export-card" aria-label="Research exports">
    <header className="card-heading split"><div><h2>Export results</h2><p>Original estimates and manual revisions</p></div><Download size={19}/></header>
    <div className="card-body">
      <div className="actions">{(['CSV', 'JSON', 'PDF'] as const).map(format =>
        <button className="button secondary" key={format} disabled={disabled || (busy && format === 'PDF')} onClick={() => onExport(format)}>
          <Download size={14}/>{busy && format === 'PDF' ? 'Preparing PDF' : format}
        </button>)}</div>
      {error && <p className="error-text" role="alert"><CircleAlert size={15}/> {error}</p>}
    </div>
  </section>
}
