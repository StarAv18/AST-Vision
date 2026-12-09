import type { Analysis, Benchmark, CalibrationInput, Revision, Sample } from '../types'

const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

async function checked(response: Response): Promise<Response> {
  if (response.ok) return response
  const body = await response.json().catch(() => null)
  throw new Error(body?.error?.message || `Server returned HTTP ${response.status}. Please retry.`)
}

export async function sampleList(signal: AbortSignal): Promise<Sample[]> {
  const res = await checked(await fetch(`${base}/api/v1/samples`, { signal }))
  const data: { samples: Sample[] } = await res.json()
  return data.samples.map(sample => ({ ...sample, image_url: new URL(sample.image_url, base || location.origin).href }))
}

export async function sampleImage(sample: Sample, signal: AbortSignal): Promise<File> {
  const response = await checked(await fetch(sample.image_url, { signal }))
  const data = await response.blob()
  return new File([data], `${sample.asset_id}.jpg`, { type: data.type })
}

export async function runAnalysis(image: File, calibration: CalibrationInput | null, signal: AbortSignal): Promise<Analysis> {
  const body = new FormData()
  body.set('image', image)
  if (calibration) body.set('calibration', JSON.stringify(calibration))
  const response = await checked(await fetch(`${base}/api/v1/analyze`, { method: 'POST', body, signal }))
  return response.json()
}

export async function getBenchmark(signal: AbortSignal): Promise<Benchmark> {
  return (await checked(await fetch(`${base}/api/v1/benchmark`, { signal }))).json()
}

export async function downloadReport(image: File, analysis: Analysis, revisions: Revision[], source_id: string) {
  const body = new FormData()
  body.set('image', image)
  body.set('report', JSON.stringify({ analysis, revisions, source_id }))
  const response = await checked(await fetch(`${base}/api/v1/report`, {
    method: 'POST', body, signal: AbortSignal.timeout(35000),
  }))
  return response.blob()
}
