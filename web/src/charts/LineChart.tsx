import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { downloadBlob, pngFileName, svgToPng } from './exportPng'
import type { Point } from '../live/frameBuffer'

interface Props {
  title: string
  unit: string
  points: readonly Point[]
  xMax: number
  digits?: number
  /** Sabit y araligi; verilmezse veriden hesaplanir. */
  yDomain?: [number, number]
  /** Verilirse basligin yaninda PNG indirme dugmesi cikar; dosya adinin on eki. */
  exportName?: string
  /** Kesikli yatay referans cizgisi (ornegin koruma esigi). Seri degildir, etiketiyle cizilir. */
  reference?: { value: number; label: string }
  /** Kesikli dikey isaret (ornegin kontaktorun acildigi an). */
  marker?: { t: number; label: string }
}

const W = 720
const H = 180
const M = { top: 12, right: 16, bottom: 28, left: 56 }

function niceTicks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo || 1
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const start = Math.ceil(lo / step) * step
  const ticks: number[] = []
  for (let v = start; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)))
  return ticks
}

/** Tek seri, tek eksen zaman grafigi; ustune gelince ince cizgi ve deger kutusu. */
export function LineChart({ title, unit, points, xMax, digits = 2, yDomain, exportName, reference, marker }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const [y0, y1] = useMemo<[number, number]>(() => {
    if (yDomain) return yDomain
    if (points.length === 0) return reference ? [reference.value - 1, reference.value + 1] : [0, 1]
    let lo = reference?.value ?? Infinity
    let hi = reference?.value ?? -Infinity
    for (const p of points) {
      lo = Math.min(lo, p.v)
      hi = Math.max(hi, p.v)
    }
    const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.05 || 1
    return [lo - pad, hi + pad]
  }, [points, yDomain, reference])

  const xs = (t: number) => M.left + (t / (xMax || 1)) * (W - M.left - M.right)
  const ys = (v: number) => M.top + (1 - (v - y0) / (y1 - y0)) * (H - M.top - M.bottom)
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(p.t).toFixed(1)},${ys(p.v).toFixed(1)}`).join('')
  const yTicks = niceTicks(y0, y1)
  const xTicks = niceTicks(0, xMax, 6)
  const last = points.at(-1)
  const hovered = hover === null ? null : points[hover]

  function onMove(e: PointerEvent<SVGRectElement>) {
    if (points.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const t = ((e.clientX - rect.left) / rect.width) * xMax
    let best = 0
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i
    }
    setHover(best)
  }

  return (
    <figure className="chart">
      <figcaption>
        <span className="chart-title">{title}</span>
        <span className="chart-value">
          {last ? `${last.v.toFixed(digits)} ${unit}` : '—'}
          {exportName && points.length > 0 && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                if (svgRef.current) void svgToPng(svgRef.current, title).then((b) => downloadBlob(b, pngFileName(exportName, title)))
              }}
            >
              PNG
            </button>
          )}
        </span>
      </figcaption>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, ${unit}`}>
        <g className="grid">
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={M.left} x2={W - M.right} y1={ys(v)} y2={ys(v)} />
              <text x={M.left - 8} y={ys(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text
              key={t}
              x={xs(t)}
              y={H - 8}
              textAnchor={i === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {i === xTicks.length - 1 ? `${t} s` : t}
            </text>
          ))}
        </g>
        {reference && (
          <g className="reference">
            <line x1={M.left} x2={W - M.right} y1={ys(reference.value)} y2={ys(reference.value)} />
            <text x={W - M.right} y={ys(reference.value) - 4} textAnchor="end">
              {reference.label}
            </text>
          </g>
        )}
        {marker && (
          <g className="reference">
            <line x1={xs(marker.t)} x2={xs(marker.t)} y1={M.top} y2={H - M.bottom} />
            <text x={xs(marker.t) - 4} y={M.top + 10} textAnchor="end">
              {marker.label}
            </text>
          </g>
        )}
        <path d={path} className="series" />
        {hovered && (
          <g className="hover">
            <line x1={xs(hovered.t)} x2={xs(hovered.t)} y1={M.top} y2={H - M.bottom} />
            <circle cx={xs(hovered.t)} cy={ys(hovered.v)} r={4} />
          </g>
        )}
        <rect
          x={M.left}
          y={M.top}
          width={W - M.left - M.right}
          height={H - M.top - M.bottom}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hovered && (
        <div className="tooltip" role="status">
          t = {hovered.t.toFixed(2)} s · {hovered.v.toFixed(digits)} {unit}
        </div>
      )}
    </figure>
  )
}
