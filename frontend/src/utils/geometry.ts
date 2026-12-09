import type { Calibration, Circle, Disk, Revision } from '../types'

export const flagLabel = (flag: string) => ({
  missing_scale: 'Missing scale', low_contrast: 'Low contrast', glare: 'Glare', blur: 'Blur',
  overlap: 'Overlap', edge_clipped: 'Edge clipped', uncertain_boundary: 'Uncertain boundary',
  perspective: 'Perspective', manual_edit: 'Manual edit',
}[flag] || flag.replaceAll('_', ' '))

export function circleFits(circle: Circle, width: number, height: number) {
  const { x, y } = circle.center
  const r = circle.radius_px
  return [x, y, r].every(Number.isFinite) && r > 0 &&
    x - r >= 0 && y - r >= 0 && x + r <= width && y + r <= height
}

export function displayedDisk(disk: Disk, revision: Revision | undefined, calibration: Calibration) {
  if (!revision) return { diameterPx: disk.diameter_px, diameterMm: disk.diameter_mm, status: disk.status }
  if (!revision.zone_geometry) return { diameterPx: null, diameterMm: null, status: 'rejected' }
  const diameterPx = revision.zone_geometry.radius_px * 2
  const diameterMm = calibration.status === 'verified' && calibration.mm_per_px !== null
    ? diameterPx * calibration.mm_per_px : null
  return { diameterPx, diameterMm, status: 'corrected' }
}
