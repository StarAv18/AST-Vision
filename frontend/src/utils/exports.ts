import type { Analysis, Revision } from '../types'
import { displayedDisk } from './geometry'

export function csvCell(value: string | number | null) {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const text = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + text.replaceAll('"', '""') + '"'
}

export function toCsv(analysis: Analysis, revisions: Revision[], source: string, exported: string) {
  const header = [
    'source_id', 'analysis_id', 'disk_id', 'original_px', 'original_mm', 'revised_px', 'revised_mm',
    'scale_mm_per_px', 'scale_source', 'calibration_status', 'original_status', 'review_status',
    'flags', 'method', 'engine_version', 'exported_at', 'revision_at', 'revision_source', 'revision_note',
  ]
  const rows = analysis.disks.map(disk => {
    const revision = revisions.find(item => item.disk_id === disk.id)
    const current = displayedDisk(disk, revision, analysis.calibration)
    const flags = new Set([...analysis.image_quality_flags, ...disk.quality_flags])
    if (revision) flags.add('manual_edit')
    return [
      source, analysis.analysis_id, disk.id, disk.diameter_px, disk.diameter_mm,
      revision ? current.diameterPx : null, revision ? current.diameterMm : null,
      analysis.calibration.mm_per_px, analysis.calibration.source, analysis.calibration.status, disk.status,
      current.status, [...flags].join('|'), disk.method, analysis.engine_version, exported,
      revision?.timestamp ?? null, revision?.source ?? null, revision?.note ?? null,
    ].map(csvCell).join(',')
  })
  return [header.join(','), ...rows].join('\r\n') + '\r\n'
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}
