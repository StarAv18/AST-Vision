import { useRef, useState, type PointerEvent } from 'react'
import { Image as ImageIcon, Minus, Plus, RotateCcw } from 'lucide-react'
import type { Analysis, Circle, Disk, Revision } from '../types'

type Props = {
  url: string | null
  name: string
  dimensions: { width: number; height: number } | null
  analysis: Analysis | null
  revisions: Revision[]
  selected: string | null
  select: (disk: Disk) => void
  draft: Circle | null
}

export function Viewer({ url, name, dimensions, analysis, revisions, selected, select, draft }: Props) {
  const [overlay, setOverlay] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const pointer = useRef<{ x: number; y: number; id: number } | null>(null)
  const w = analysis?.image_width ?? dimensions?.width ?? 100
  const h = analysis?.image_height ?? dimensions?.height ?? 100
  const zoomBy = (direction: number) => {
    const next = Math.max(1, Math.min(4, zoom + direction * 0.25))
    setZoom(next)
    if (next === 1) setPan({ x: 0, y: 0 })
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id !== event.pointerId) return
    const dx = event.clientX - pointer.current.x
    const dy = event.clientY - pointer.current.y
    pointer.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
    const limitX = event.currentTarget.clientWidth * (zoom - 1) * 0.55
    const limitY = event.currentTarget.clientHeight * (zoom - 1) * 0.55
    setPan(previous => ({
      x: Math.max(-limitX, Math.min(limitX, previous.x + dx)),
      y: Math.max(-limitY, Math.min(limitY, previous.y + dy)),
    }))
  }

  return <section className="card viewer-card" aria-label="Image viewer">
    <header className="card-heading viewer-heading">
      <div><h2>Plate viewer</h2><p>{url ? name : 'Choose an image to inspect'}</p></div>
      <div className="segment" aria-label="Image display">
        <button aria-pressed={!overlay} onClick={() => setOverlay(false)}>Original</button>
        <button aria-pressed={overlay} onClick={() => setOverlay(true)}>Overlay</button>
      </div>
    </header>
    <div className={`viewer-stage ${zoom > 1 ? 'pannable' : ''}`}
      tabIndex={zoom > 1 ? 0 : undefined}
      role="group"
      aria-label={zoom > 1 ? 'Zoomed view. Use arrow keys to pan.' : 'Plate image'}
      onKeyDown={event => {
        if (zoom <= 1 || event.target !== event.currentTarget) return
        const delta = { ArrowUp: [0, 24], ArrowDown: [0, -24], ArrowLeft: [24, 0], ArrowRight: [-24, 0] }[event.key]
        if (!delta) return
        event.preventDefault()
        const limitX = event.currentTarget.clientWidth * (zoom - 1) * 0.55
        const limitY = event.currentTarget.clientHeight * (zoom - 1) * 0.55
        setPan(previous => ({
          x: Math.max(-limitX, Math.min(limitX, previous.x + delta[0])),
          y: Math.max(-limitY, Math.min(limitY, previous.y + delta[1])),
        }))
      }}
      onPointerDown={event => {
        if (zoom <= 1 || (event.target as Element).closest('[role="button"]')) return
        pointer.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={move}
      onPointerUp={() => { pointer.current = null }}
      onPointerCancel={() => { pointer.current = null }}>
      {url && dimensions ? <svg className="plate-svg" viewBox={`0 0 ${w} ${h}`}
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        role="group" aria-label={`Image of ${name}`} data-testid="plate-svg">
        <image href={url} width={w} height={h} />
        {overlay && analysis?.disks.map(disk => {
          const revision = revisions.find(item => item.disk_id === disk.id)
          const circle = selected === disk.id && draft ? draft : revision ? revision.zone_geometry : disk.zone_geometry
          const label = revision?.action === 'rejected' ? 'rejected' : revision ? 'manual' : disk.status
          const r = Math.max(w, h) * (w / h > 1 ? 0.013 : 0.016)
          return <g key={disk.id} className={`disk-mark ${label} ${disk.id === selected ? 'selected' : ''}`}
            aria-label={`Inspect disk ${disk.id}`} role="button" tabIndex={0}
            onClick={() => select(disk)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                select(disk)
              }
            }}>
            {circle && <circle className="zone-ring" cx={circle.center.x} cy={circle.center.y} r={circle.radius_px}
              vectorEffect="non-scaling-stroke" />}
            <circle className="disk-ring" cx={disk.center.x} cy={disk.center.y} r={disk.disk_radius_px}
              vectorEffect="non-scaling-stroke"/>
            <text x={disk.center.x} y={disk.center.y - disk.disk_radius_px - r * .5}
              textAnchor="middle" fontSize={r}>{disk.id}</text>
          </g>
        })}
      </svg> : <div className="viewer-empty"><ImageIcon size={35} /><strong>No image selected</strong>
        <span>Choose a public sample or upload a plate image.</span></div>}
    </div>
    <footer className="viewer-footer">
      <div className="legend"><span><i/>Accepted</span><span><i/>Review</span><span><i/>Disk</span></div>
      <div className="zoom" aria-label="Zoom controls">
        <button className="icon-button" title="Zoom out" aria-label="Zoom out" disabled={!url || zoom <= 1} onClick={() => zoomBy(-1)}><Minus size={16}/></button>
        <span>{Math.round(zoom * 100)}%</span>
        <button className="icon-button" title="Zoom in" aria-label="Zoom in" disabled={!url || zoom >= 4} onClick={() => zoomBy(1)}><Plus size={16}/></button>
        <button className="icon-button" title="Reset view" aria-label="Reset view" disabled={!url} onClick={() => {
          setZoom(1)
          setPan({ x: 0, y: 0 })
        }}><RotateCcw size={15}/></button>
      </div>
    </footer>
  </section>
}
