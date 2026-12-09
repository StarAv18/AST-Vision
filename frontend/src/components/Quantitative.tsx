import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { Benchmark } from '../types'

export default function Quantitative({ run }: { run: Benchmark }) {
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
