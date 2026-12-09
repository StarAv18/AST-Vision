import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { CircleAlert, Crosshair, FlaskConical, Image as ImageIcon, Info, LoaderCircle, Ruler, Upload } from 'lucide-react'
import { downloadReport, runAnalysis, sampleImage, sampleList } from '../api/client'
import { Viewer } from '../components/Viewer'
import { ExportBar, Inspector, Results } from '../components/Results'
import type { Analysis, CalibrationInput, Circle, Disk, Revision, Sample } from '../types'
import { saveFile, toCsv } from '../utils/exports'
import { circleFits, flagLabel } from '../utils/geometry'

type Source = { file: File; sample?: Sample; url: string }
const getError = (error: unknown) => error instanceof TypeError ? 'Could not reach the analysis service. Check your connection and retry.'
  : error instanceof Error && error.name === 'TimeoutError' ? 'The service took too long to respond. Please retry.'
  : error instanceof Error ? error.message : 'Something went wrong. Please retry.'

export function Workspace() {
  const [samples, setSamples] = useState<Sample[]>([])
  const [galleryState, setGalleryState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [galleryAttempt, setGalleryAttempt] = useState(0)
  const [source, setSource] = useState<Source | null>(null)
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null)
  const [pendingSample, setPendingSample] = useState<string | null>(null)
  const [sourceError, setSourceError] = useState<string | null>(null)
  const [mode, setMode] = useState<'sample' | 'upload'>(window.location.search.includes('upload') ? 'upload' : 'sample')
  const [calibrated, setCalibrated] = useState(false)
  const [mm, setMm] = useState('')
  const [pixels, setPixels] = useState('')
  const [reference, setReference] = useState('')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [draft, setDraft] = useState<Circle | null>(null)
  const [draftEdited, setDraftEdited] = useState(false)
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [revisionError, setRevisionError] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  const selection = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const autoSelected = useRef(false)

  useEffect(() => {
    const abort = new AbortController()
    sampleList(AbortSignal.any([abort.signal, AbortSignal.timeout(35000)])).then(items => {
      setSamples(items)
      setGalleryState('ready')
    }).catch(() => {
      if (!abort.signal.aborted) setGalleryState('error')
    })
    return () => abort.abort()
  }, [galleryAttempt])

  useEffect(() => () => {
    request.current?.abort()
    selection.current?.abort()
  }, [])

  useEffect(() => {
    if (!source) return
    const img = new Image()
    img.onload = () => setDimensions({ width: img.naturalWidth, height: img.naturalHeight })
    img.src = source.url
    return () => {
      img.onload = null
      URL.revokeObjectURL(source.url)
    }
  }, [source])

  function resetImage(next: Source | null) {
    request.current?.abort()
    request.current = null
    setSource(next)
    setDimensions(null)
    setSourceError(null)
    setAnalysis(null)
    setAnalysisError(null)
    setBusy(false)
    setSelected(null)
    setDraft(null)
    setRevisions([])
    setExportError(null)
    setCalibrated(false)
    setVerified(false)
    setMm('')
    setPixels('')
    setReference('')
  }

  async function selectSample(sample: Sample) {
    selection.current?.abort()
    const abort = new AbortController()
    selection.current = abort
    resetImage(null)
    setPendingSample(sample.asset_id)
    try {
      const file = await sampleImage(sample, AbortSignal.any([abort.signal, AbortSignal.timeout(35000)]))
      if (!abort.signal.aborted) resetImage({ file, sample, url: URL.createObjectURL(file) })
    } catch (error) {
      if (!abort.signal.aborted) setSourceError(getError(error))
    } finally {
      if (selection.current === abort) setPendingSample(null)
    }
  }

  useEffect(() => {
    if (window.location.search.includes('sample=1') && samples[0] && !autoSelected.current) {
      autoSelected.current = true
      void selectSample(samples[0])
    }
  }, [samples])

  function selectUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    selection.current?.abort()
    setPendingSample(null)
    resetImage(null)
    if (file.size > 10 * 1024 * 1024) {
      setSourceError('The image exceeds 10 MB. Choose a smaller image.')
      return
    }
    if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSourceError('Unsupported file. Choose a JPEG, PNG or WebP image.')
      return
    }
    resetImage({ file, url: URL.createObjectURL(file) })
  }

  async function analyze() {
    if (!source || request.current) return
    let calibration: CalibrationInput | null = null
    if (calibrated) {
      if (!verified || !Number.isFinite(Number(mm)) || !Number.isFinite(Number(pixels))
        || Number(mm) <= 0 || Number(pixels) <= 0 || reference.trim().length < 3) {
        setAnalysisError('Enter positive reference lengths, describe the source, and confirm verification.')
        return
      }
      calibration = { source: reference.trim(), reference_mm: Number(mm), reference_px: Number(pixels), verified: true }
    }
    const abort = new AbortController()
    request.current = abort
    setAnalysisError(null)
    setBusy(true)
    try {
      const result = await runAnalysis(source.file, calibration, AbortSignal.any([abort.signal, AbortSignal.timeout(55000)]))
      if (abort.signal.aborted) return
      setAnalysis(result)
      setSelected(null)
      setDraft(null)
      setRevisions([])
    } catch (error) {
      if (!abort.signal.aborted) setAnalysisError(getError(error))
    } finally {
      if (request.current === abort) {
        request.current = null
        setBusy(false)
      }
    }
  }

  function inspect(disk: Disk) {
    setSelected(disk.id)
    setRevisionError(null)
    setDraftEdited(false)
    const revision = revisions.find(item => item.disk_id === disk.id)
    setDraft(revision?.zone_geometry ?? disk.zone_geometry ?? {
      kind: 'circle', center: disk.center, radius_px: Math.round(disk.disk_radius_px * 2),
    })
  }

  function commitRevision(action: Revision['action'], note: string) {
    if (!analysis || !selected || !draft) return
    if (action === 'corrected' && !circleFits(draft, analysis.image_width, analysis.image_height)) {
      setRevisionError('Enter a positive radius and keep the entire circle inside the image.')
      return
    }
    const next: Revision = {
      disk_id: selected, action, zone_geometry: action === 'corrected' ? draft : null, note,
      source: 'manual', timestamp: new Date().toISOString(),
    }
    setRevisions(previous => [...previous.filter(item => item.disk_id !== selected), next])
    setDraftEdited(false)
    setRevisionError(null)
  }

  async function exportResults(format: 'CSV' | 'JSON' | 'PDF') {
    if (!analysis || !source) return
    const sourceId = source.sample?.asset_id ?? 'user-upload'
    const name = `ast-vision-${analysis.analysis_id.slice(0, 8)}.${format.toLowerCase()}`
    const exportedAt = new Date().toISOString()
    setExportError(null)
    if (format === 'CSV') {
      saveFile(new Blob([toCsv(analysis, revisions, sourceId, exportedAt)], { type: 'text/csv;charset=utf-8' }), name)
    } else if (format === 'JSON') {
      const provenance = source.sample ? {
        source_url: source.sample.source_url, license: source.sample.license, attribution: source.sample.attribution,
      } : null
      saveFile(new Blob([JSON.stringify({
        source_id: sourceId, provenance, analysis, revisions, exported_at: exportedAt, research_only: true,
      }, null, 2)], { type: 'application/json' }), name)
    } else {
      setExportBusy(true)
      try {
        saveFile(await downloadReport(source.file, analysis, revisions, sourceId), name)
      } catch (error) {
        setExportError(getError(error))
      } finally {
        setExportBusy(false)
      }
    }
  }

  const active = analysis?.disks.find(disk => disk.id === selected)
  const flags = analysis?.image_quality_flags ?? []
  const hasReview = analysis?.disks.some(disk => disk.status !== 'accepted')
  const name = source?.sample?.title ?? source?.file.name ?? ''
  const showDraft = draft && analysis && circleFits(draft, analysis.image_width, analysis.image_height) ? draft : null

  return <main className="shell workspace" id="main">
    <div className="page-lead"><div><div className="crumb"><a href="/">AST Vision</a><span>/</span> Workspace</div>
      <h1>Analysis workspace</h1><p>Measure disk and zone geometry from a plate image.</p>
    </div><span className="research-tag"><FlaskConical size={15}/> Research use only</span></div>
    <div className="workspace-grid">
      <div className="workspace-main">
        <Viewer key={source?.url ?? 'empty'} url={source?.url ?? null} name={name} dimensions={dimensions}
          analysis={analysis} revisions={revisions} selected={selected} select={inspect}
          draft={draftEdited ? showDraft : null}/>
        {source?.sample && <p className="source-credit">Photo by {source.sample.attribution} ·
          {' '}<a href={source.sample.source_url} target="_blank" rel="noreferrer">{source.sample.license} source ↗</a></p>}
        {analysis && <section className="card quality-card"><header className="card-heading split">
          <div><h2>Image quality</h2><p>{analysis.image_width} × {analysis.image_height} px · {analysis.engine_version}</p></div><Info size={19}/>
        </header><div className="card-body compact">
          <div className="tags">{flags.length ? flags.map(flag => <span key={flag} className="badge review_required">{flagLabel(flag)}</span>)
            : <span className="badge accepted">No global flags</span>}</div>
          {analysis.warnings.map(warning => <p key={warning}>{warning}</p>)}
        </div></section>}
        {active && draft && <Inspector key={active.id} disk={active} revision={revisions.find(item => item.disk_id === active.id)}
          draft={draft} onDraft={next => { setDraft(next); setDraftEdited(true) }} onCommit={commitRevision} onReset={() => {
            setRevisions(previous => previous.filter(item => item.disk_id !== active.id))
            setDraft(active.zone_geometry ?? { kind: 'circle', center: active.center, radius_px: active.disk_radius_px * 2 })
            setRevisionError(null)
            setDraftEdited(false)
          }} error={revisionError}/>}
      </div>
      <aside className="control-stack" aria-label="Analysis controls">
        <section className="card">
          <header className="card-heading split"><div><h2>Image source</h2><p>Select a sample or bring your own</p></div><ImageIcon size={19}/></header>
          <div className="card-body compact">
            <div className="segment full" aria-label="Source options">
              <button aria-pressed={mode === 'sample'} onClick={() => setMode('sample')}>Sample gallery</button>
              <button aria-pressed={mode === 'upload'} onClick={() => setMode('upload')}>Upload image</button>
            </div>
            {mode === 'sample' && <>
              {galleryState === 'loading' && <p role="status" className="muted small"><LoaderCircle className="spin" size={16}/> Loading gallery…</p>}
              {galleryState === 'error' && <div className="notice error" role="alert">Gallery unavailable.
                <button className="button text-button" onClick={() => { setGalleryState('loading'); setGalleryAttempt(x => x + 1) }}>Retry gallery</button>
              </div>}
              {galleryState === 'ready' && (samples.length ? <div className="sample-grid">
                {samples.map(sample => <button key={sample.asset_id} className="sample" aria-label={sample.title}
                  aria-pressed={sample.asset_id === source?.sample?.asset_id}
                  disabled={sample.asset_id === pendingSample} onClick={() => void selectSample(sample)}>
                  <img src={sample.image_url} alt="" /><span>{sample.title}</span>
                </button>)}
              </div> : <p>No licensed samples are available.</p>)}
              {pendingSample && <p role="status" className="muted small">Loading selected image…</p>}
            </>}
            {mode === 'upload' && <><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp"
                aria-label="Upload plate image" onChange={selectUpload} className="sr-only" />
              <button className="upload-area" onClick={() => fileInput.current?.click()}><Upload size={20}/><strong>Choose image</strong>
                <span>JPEG, PNG or WebP · up to 10 MB</span></button>
            </>}
            {sourceError && <div className="notice error" role="alert"><CircleAlert size={17}/>{sourceError}</div>}
          </div>
        </section>
        <section className="card">
          <header className="card-heading split"><div><h2>Calibration</h2><p>Choose measurement units</p></div><Ruler size={19}/></header>
          <div className="card-body compact">
            <div className="segment full" aria-label="Calibration mode">
              <button aria-pressed={!calibrated} onClick={() => setCalibrated(false)}>Pixel only</button>
              <button aria-pressed={calibrated} onClick={() => setCalibrated(true)}>Verified scale</button>
            </div>
            {calibrated ? <>
              <div className="field-grid two">
                <label>Reference length (mm)<input type="number" min="0" step="any" value={mm} onChange={e => setMm(e.target.value)}/></label>
                <label>Image length (px)<input type="number" min="0" step="any" value={pixels} onChange={e => setPixels(e.target.value)}/></label>
              </div>
              <label>Reference source<input maxLength={180} placeholder="e.g. In-frame scale marker" value={reference} onChange={e => setReference(e.target.value)}/></label>
              <label className="check"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)}/> I verified this scale in the plane of the image.</label>
            </> : <p className="small muted">Diameters are reported in image pixels.</p>}
            <button className="button primary run" disabled={!source || busy} onClick={() => void analyze()}>
              {busy ? <LoaderCircle className="spin" size={17}/> : <Crosshair size={17}/>}
              {busy ? 'Analyzing image…' : analysisError && source ? 'Retry analysis' : 'Run analysis'}
            </button>
            {busy && <p role="status" className="small muted">Processing the selected image on the CPU engine.</p>}
            {analysisError && <div className="notice error" role="alert"><CircleAlert size={17}/>{analysisError}</div>}
            {analysis && !busy && <p role="status" className="small muted">
              {analysis.disks.length === 0 ? 'Analysis complete · no disks' : hasReview ? 'Analysis complete · review needed' : 'Analysis complete'}
            </p>}
          </div>
        </section>
        <Results analysis={analysis} selected={selected} select={inspect} revisions={revisions}/>
        <ExportBar disabled={!analysis || busy} busy={exportBusy} onExport={format => void exportResults(format)} error={exportError}/>
      </aside>
    </div>
  </main>
}
