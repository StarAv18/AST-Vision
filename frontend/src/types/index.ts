export type Point = { x: number; y: number }
export type Circle = { kind: 'circle'; center: Point; radius_px: number }
export type DiskStatus = 'accepted' | 'review_required' | 'abstained'
export type CalibrationInput = {
  source: string
  reference_mm: number
  reference_px: number
  verified: true
}
export type Calibration = {
  status: 'pixel_only' | 'verified' | 'review_required'
  source: string | null
  mm_per_px: number | null
  reference_mm: number | null
  reference_px: number | null
}
export type Evidence = {
  angular_support: number
  edge_strength: number
  radius_px: number[]
  radial_edge: number[]
}
export type Disk = {
  id: string
  center: Point
  disk_radius_px: number
  zone_geometry: Circle | null
  diameter_px: number | null
  diameter_mm: number | null
  status: DiskStatus
  quality_flags: string[]
  method: string
  evidence: Evidence | null
}
export type Analysis = {
  analysis_id: string
  schema_version: string
  engine_version: string
  image_width: number
  image_height: number
  duration_ms: number
  calibration: Calibration
  image_quality_flags: string[]
  disks: Disk[]
  warnings: string[]
}
export type Sample = {
  asset_id: string
  title: string
  image_url: string
  source_url: string
  license: string
  attribution: string
  has_calibration: boolean
}
export type Revision = {
  disk_id: string
  action: 'corrected' | 'rejected'
  zone_geometry: Circle | null
  note: string
  timestamp: string
  source: 'manual'
}
export type Benchmark = {
  status: 'unavailable' | 'available'
  run_id: string | null
  reference_plate_count: number
  reference_measurement_count: number
  reason?: string
  reference_provenance?: string
  unit?: string
  matched_count?: number
  abstention_count?: number
  coverage?: number
  mae?: number | null
  rmse?: number | null
  bias?: number | null
  excluded_count?: number
  failures?: { plate: string; reason: string }[]
  pairs?: { plate: string; predicted: number; reference: number }[]
}
