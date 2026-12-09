import { describe, expect, it } from 'vitest'
import { circleFits, displayedDisk } from '../src/utils/geometry'
import { csvCell, toCsv } from '../src/utils/exports'
import type { Analysis, Calibration, Disk, Revision } from '../src/types'

const center = { x: 50, y: 50 }
const circle = { kind: 'circle' as const, center, radius_px: 20 }
const calibration: Calibration = {
  status: 'verified', source: 'In-frame ruler', mm_per_px: .1, reference_mm: 10, reference_px: 100,
}
const disk: Disk = {
  id: 'D01', center, disk_radius_px: 6, zone_geometry: null, diameter_px: null, diameter_mm: null,
  status: 'abstained', quality_flags: ['uncertain_boundary'], method: 'test geometry', evidence: null,
}
const revision: Revision = {
  disk_id: 'D01', action: 'corrected', zone_geometry: circle, note: 'clear arc',
  source: 'manual', timestamp: '2026-12-09T10:00:00Z',
}
const example: Analysis = {
  analysis_id: 'test', schema_version: '1.0', engine_version: 'test', duration_ms: 1,
  image_width: 100, image_height: 100, calibration, image_quality_flags: [], disks: [disk], warnings: [],
}

describe('geometry and exports', () => {
  it('requires a finite circle entirely in the original image', () => {
    expect(circleFits(circle, 100, 100)).toBe(true)
    expect(circleFits({ ...circle, radius_px: 51 }, 100, 100)).toBe(false)
    expect(circleFits({ ...circle, radius_px: NaN }, 100, 100)).toBe(false)
  })

  it('converts an edited diameter without mutating the original', () => {
    expect(displayedDisk(disk, revision, calibration)).toEqual({ diameterPx: 40, diameterMm: 4, status: 'corrected' })
    expect(disk.diameter_px).toBeNull()
    expect(displayedDisk(disk, revision, { ...calibration, status: 'review_required' }).diameterMm).toBeNull()
  })

  it('preserves null values for a rejection', () => {
    expect(displayedDisk(disk, { ...revision, action: 'rejected', zone_geometry: null }, calibration))
      .toEqual({ diameterPx: null, diameterMm: null, status: 'rejected' })
  })

  it('escapes text and spreadsheet formula prefixes', () => {
    expect(csvCell('x,"y"')).toBe('"x,""y"""')
    expect(csvCell('=1+1')).toBe('"\'=1+1"')
    expect(csvCell(-1)).toBe('-1')
    expect(csvCell(null)).toBe('')
  })

  it('exports one row and retains nullable original fields and provenance', () => {
    const rows = toCsv(example, [revision], 'sample', revision.timestamp).trimEnd().split('\r\n')
    expect(rows).toHaveLength(2)
    expect(rows[1]).toContain('"D01",,,40,4')
    expect(rows[1]).toContain('"abstained","corrected","uncertain_boundary|manual_edit"')
    expect(rows[1]).toContain('"manual","clear arc"')
  })
})
