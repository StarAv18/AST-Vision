import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, ChartNoAxesCombined, CircleAlert, Crosshair, FlaskConical, ScanLine, Upload } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { getBenchmark } from '../api/client'
import type { Benchmark } from '../types'

export function Home() {
  return <main className="shell home" id="main">
    <section className="home-hero">
      <div className="home-copy">
        <div className="eyebrow"><FlaskConical size={16}/> Disk-diffusion image analysis</div>
        <h1>Measure the image.<br/>Review the evidence.</h1>
        <p>Detect disks and candidate zone boundaries in real plate images. Inspect the overlays, revise uncertain geometry, and export your measurements.</p>
        <div className="actions">
          <a href="/workspace?sample=1" className="button primary">Try a sample <ArrowRight size={17}/></a>
          <a href="/workspace?upload=1" className="button secondary"><Upload size={17}/> Upload an image</a>
        </div>
        <p className="research-note">Research use only. Measurements are for image analysis and review.</p>
      </div>
      <figure className="hero-preview">
        <img src="/workspace-preview.webp" alt="AST Vision workspace with a real amber plate photograph, disk labels, and zone overlays" width={950} height={685}/>
        <figcaption><span className="indicator"/> Live analysis of a public plate image</figcaption>
      </figure>
    </section>
    <section className="home-links" aria-label="Explore AST Vision">
      <a href="/workspace"><ScanLine size={23}/><div><h2>Analysis workspace</h2><p>Open a sample or analyze your own image.</p></div><ArrowRight size={16}/></a>
      <a href="/benchmark"><ChartNoAxesCombined size={23}/><div><h2>Benchmark</h2><p>See evaluation availability and reference criteria.</p></div><ArrowRight size={16}/></a>
      <a href="/methodology"><BookOpen size={23}/><div><h2>Methodology</h2><p>Follow the geometry and review rules.</p></div><ArrowRight size={16}/></a>
    </section>
  </main>
}

export function Methodology() {
  return <main className="shell reference" id="main">
    <div className="page-lead"><div><div className="crumb"><a href="/">AST Vision</a><span>/</span> Methodology</div>
      <h1>Methodology</h1><p>How AST Vision turns a photograph into reviewable geometry.</p></div><span className="research-tag"><FlaskConical size={15}/> Research use only</span>
    </div>
    <div className="method-grid">
      <section className="card"><header className="card-heading split"><h2>1. Decode and check quality</h2><ScanLine size={19}/></header>
        <div className="card-body prose"><p>The image is decoded, oriented using EXIF metadata, and converted to grayscale for analysis. A reduced-resolution working image limits CPU cost. All output coordinates map back to the full decoded image.</p>
          <p>Sharpness, saturation, intensity range and a visible elliptical plate outline can trigger review flags. These are heuristic signals.</p></div></section>
      <section className="card"><header className="card-heading split"><h2>2. Locate disks</h2><Crosshair size={18}/></header>
        <div className="card-body prose"><p>Bright closed contours and Hough circle votes propose small circles. The engine compares brightness inside and just outside each candidate and removes candidates that duplicate a stronger neighbor.</p>
          <div className="formula">Circularity = 4π × area / perimeter²</div></div></section>
      <section className="card"><header className="card-heading"><h2>3. Estimate the zone boundary</h2></header>
        <div className="card-body prose"><p>Polar sampling measures intensity along 96 rays. The engine tests for a coherent radial change and masks neighboring disks. Clipped candidates and weak evidence can produce abstentions. Overlap or competing peaks can require review.</p>
          <div className="formula">Diameter (px) = 2 × radius (px)</div></div></section>
      <section className="card"><header className="card-heading"><h2>4. Calibrate, review, export</h2></header>
        <div className="card-body prose"><p>A verified physical reference in the same plane can supply a scale. Without one, the workspace reports pixels. If a fitted plate outline indicates tilt, the engine withholds millimetres.</p>
          <div className="formula">mm/px = reference mm ÷ reference px</div><p>Manual revisions preserve the original estimate and record the action, note and timestamp.</p></div></section>
      <section className="card wide"><header className="card-heading"><h2>Limitations and sources</h2></header>
        <div className="card-body prose"><p>Irregular zones, low contrast, close neighbors, glare and tilt can cause both missed disks and false candidates. Circles summarize approximate image geometry. Values require visual review and are for research only.</p>
          <p>The public gallery uses cited research and demonstration photographs. Photos alone supply no independent matched reference diameter or verified physical scale.</p>
          <ul><li><a href="https://github.com/mpascucci/AST-image-processing">AST Image Processing test-image collection ↗</a></li>
            <li><a href="https://datadryad.org/dataset/doi:10.5061/dryad.5dv41nsfj">Dryad SIRscan data and metadata ↗</a></li>
            <li><a href="https://docs.opencv.org/4.x/d4/d70/tutorial_hough_circle.html">OpenCV Hough circle documentation ↗</a></li></ul>
        </div></section>
    </div>
  </main>
}

export function BenchmarkPage() {
  const [run, setRun] = useState<Benchmark | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    getBenchmark(AbortSignal.any([abort.signal, AbortSignal.timeout(35000)])).then(setRun).catch(() => {
      if (!abort.signal.aborted) setFailed(true)
    })
    return () => abort.abort()
  }, [retry])
  return <main className="shell reference" id="main">
    <div className="page-lead"><div><div className="crumb"><a href="/">AST Vision</a><span>/</span> Benchmark</div>
      <h1>Evaluation benchmark</h1><p>Held-out measurement accuracy and coverage.</p></div>
    </div>
    {failed ? <div role="alert" className="notice error"><CircleAlert size={19}/> Evaluation service could not be reached.
      <button className="button secondary" onClick={() => { setFailed(false); setRetry(x => x + 1) }}>Retry</button>
    </div> : !run ? <section className="card empty-benchmark" role="status"><ChartNoAxesCombined size={28}/><h2>Loading evaluation…</h2></section>
      : run.status === 'unavailable' ? <section className="card empty-benchmark"><ChartNoAxesCombined size={34}/>
        <h2>Quantitative benchmark unavailable</h2><p>{run.reason}</p>
        <p>{run.reference_plate_count} audited reference plates · {run.reference_measurement_count} eligible reference measurements</p>
        <a href="/methodology" className="button secondary">Read methodology <ArrowRight size={16}/></a>
      </section> : <Quantitative run={run}/>}
  </main>
}

function Quantitative({ run }: { run: Benchmark }) {
  const pairs = run.pairs ?? []
  const upper = Math.max(1, ...pairs.flatMap(pair => [pair.reference, pair.predicted]))
  const differences = pairs.map(p => ({ mean: (p.predicted + p.reference) / 2, difference: p.predicted - p.reference }))
  const unit = run.unit ?? ''
  const bins = differences.slice().sort((a, b) => a.difference - b.difference).map((p, index) => ({ ...p, index: index + 1 }))
  return <>
    <section className="card"><header className="card-heading"><h2>Run {run.run_id}</h2><p>{run.reference_provenance}</p></header>
      <div className="card-body"><p>{run.reference_plate_count} plates · {run.reference_measurement_count} reference measurements · {run.matched_count} matched · {run.abstention_count} unmatched or abstained · {run.excluded_count} excluded</p>
        <div className="metric-row">{[['MAE', run.mae], ['RMSE', run.rmse], ['Bias', run.bias], ['Coverage', run.coverage === undefined ? null : run.coverage * 100]].map(([name, value]) =>
          <div key={name}><strong>{typeof value === 'number' ? value.toFixed(2) : '—'}</strong><span>{name} {name === 'Coverage' ? '%' : unit}</span></div>)}</div>
      </div></section>
    {pairs.length > 0 && <div className="method-grid chart-grid">
      <section className="card"><header className="card-heading"><h2>Predicted vs reference</h2></header>
        <ResponsiveContainer width="100%" height={260}><ScatterChart margin={{ top: 15, bottom: 25, left: 10, right: 25 }}>
          <CartesianGrid/><XAxis type="number" dataKey="reference" domain={[0, upper]} label={`Reference (${unit})`}/>
          <YAxis type="number" dataKey="predicted" domain={[0, upper]} label={{ value: `Predicted (${unit})`, angle: -90, position: 'insideLeft' }}/>
          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: upper, y: upper }]} stroke="#80918b"/><Tooltip/><Scatter data={pairs} fill="#137c69"/>
        </ScatterChart></ResponsiveContainer></section>
      <section className="card"><header className="card-heading"><h2>Difference vs mean</h2></header>
        <ResponsiveContainer width="100%" height={260}><ScatterChart margin={{ top: 15, bottom: 25, left: 10, right: 25 }}>
          <CartesianGrid/><XAxis type="number" dataKey="mean" label={`Mean (${unit})`}/><YAxis type="number" dataKey="difference" label={{ value: `Error (${unit})`, angle: -90, position: 'insideLeft' }}/>
          <ReferenceLine y={run.bias ?? 0} stroke="#80918b"/><Tooltip/><Scatter data={differences} fill="#137c69"/>
        </ScatterChart></ResponsiveContainer></section>
      <section className="card"><header className="card-heading"><h2>Ordered measurement errors</h2></header>
        <ResponsiveContainer width="100%" height={260}><LineChart data={bins} margin={{ top: 15, bottom: 25, left: 10, right: 25 }}>
          <CartesianGrid/><XAxis dataKey="index" label="Error rank"/><YAxis label={{ value: `Error (${unit})`, angle: -90, position: 'insideLeft' }}/>
          <ReferenceLine y={0} stroke="#80918b"/><Tooltip/><Line dataKey="difference" stroke="#137c69" dot={false}/>
        </LineChart></ResponsiveContainer></section>
      <section className="card"><header className="card-heading"><h2>Unmatched references</h2></header>
        <div className="card-body prose">{run.failures?.length ? <ul>{run.failures.map((item, index) =>
          <li key={index}>{item.plate} · {item.reason}</li>)}</ul> : <p>No unmatched examples recorded in this run.</p>}</div></section>
    </div>}
  </>
}
