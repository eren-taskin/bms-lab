import { useMemo, useState, type PointerEvent } from 'react'
import type {
  ScheduleMark,
  ScheduleMarkKind,
  ScheduleSegment,
  TimingIsrResult,
  TimingTaskResult,
} from '../contracts/generated'
import { clampWindowStart, formatUs, windowAroundOverwrite } from './timingClient'

interface Props {
  isrs: readonly TimingIsrResult[]
  tasks: readonly TimingTaskResult[]
  segments: readonly ScheduleSegment[]
  marks: readonly ScheduleMark[]
  windowStart_ms: number
  windowLength_ms: number
  simDuration_s: number
  firstOverwrite_ms: number | null
  busy?: boolean
  onWindowChange: (start_ms: number, length_ms: number) => void
}

interface Row {
  name: string
  label: string
  isIsr: boolean
  color: string
}

const W = 760
const M = { top: 14, right: 16, bottom: 28, left: 108 }
const ROW_H = 26
const BAR_H = 14
const TASK_COLORS = ['#257de0', '#2a8f6a', '#8c5ad9', '#c97a16', '#3d7c98', '#6b7280']
const ISR_COLOR = '#c94a38'

const MARK_LABELS: Record<ScheduleMarkKind, string> = {
  Release: 'Hazır',
  DeadlineMiss: 'Termin aşımı',
  BlockPublished: 'Blok yayınlandı',
  BlockTaken: 'Blok alındı',
  BlockOverwritten: 'Blok kaybı (üzerine yazıldı)',
}

const WINDOW_PRESETS = [10, 30, 60, 120, 250]

function niceTicks(lo: number, hi: number, count = 6): number[] {
  const span = hi - lo || 1
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const start = Math.ceil(lo / step) * step
  const ticks: number[] = []
  for (let v = start; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)))
  return ticks
}

/** SVG Gantt cizelgesi: her satir bir kesme ya da gorev, pencere kaydirma ve ilk blok kaybina atlama. */
export function GanttChart({
  isrs,
  tasks,
  segments,
  marks,
  windowStart_ms,
  windowLength_ms,
  simDuration_s,
  firstOverwrite_ms,
  busy = false,
  onWindowChange,
}: Props) {
  const [hoverT_us, setHoverT_us] = useState<number | null>(null)

  const rows = useMemo<Row[]>(() => {
    const isrRows: Row[] = isrs.map((i) => ({
      name: i.name,
      label: `${i.name} (ISR)`,
      isIsr: true,
      color: ISR_COLOR,
    }))
    const taskRows: Row[] = tasks.map((t, idx) => ({
      name: t.name,
      label: `${t.name} (P${t.priority})`,
      isIsr: false,
      color: TASK_COLORS[idx % TASK_COLORS.length],
    }))
    return [...isrRows, ...taskRows]
  }, [isrs, tasks])

  const rowIndex = useMemo(() => new Map(rows.map((r, i) => [r.name, i])), [rows])

  const w0_us = windowStart_ms * 1000
  const w1_us = (windowStart_ms + windowLength_ms) * 1000
  const span_us = Math.max(1, w1_us - w0_us)
  const plotW = W - M.left - M.right
  const H = M.top + Math.max(1, rows.length) * ROW_H + M.bottom

  const xs = (t_us: number) => M.left + ((t_us - w0_us) / span_us) * plotW
  const rowY = (idx: number) => M.top + idx * ROW_H
  const ticks_ms = niceTicks(windowStart_ms, windowStart_ms + windowLength_ms, 6)
  const maxStart = Math.max(0, simDuration_s * 1000 - windowLength_ms)

  function pan(deltaFraction: number) {
    const next = clampWindowStart(windowStart_ms + windowLength_ms * deltaFraction, windowLength_ms, simDuration_s)
    onWindowChange(Math.round(next * 10) / 10, windowLength_ms)
  }

  function jumpToOverwrite() {
    if (firstOverwrite_ms === null) return
    const next = windowAroundOverwrite(firstOverwrite_ms, windowLength_ms, simDuration_s)
    onWindowChange(Math.round(next * 10) / 10, windowLength_ms)
  }

  function onMove(e: PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    setHoverT_us(w0_us + ratio * span_us)
  }

  const hoverInfo = useMemo(() => {
    if (hoverT_us === null) return null
    const seg = segments.find((s) => hoverT_us >= s.start_us && hoverT_us <= s.end_us)
    let nearestMark: ScheduleMark | null = null
    let bestDist = span_us * 0.02
    for (const m of marks) {
      if (m.kind === 'Release') continue
      const d = Math.abs(m.t_us - hoverT_us)
      if (d < bestDist) {
        bestDist = d
        nearestMark = m
      }
    }
    return { t_us: hoverT_us, seg, mark: nearestMark }
  }, [hoverT_us, segments, marks, span_us])

  return (
    <div className="gantt">
      <div className="gantt-controls">
        <button type="button" onClick={() => pan(-0.5)} disabled={busy || windowStart_ms <= 0} aria-label="Pencereyi sola kaydır">
          ←
        </button>
        <button type="button" onClick={() => pan(0.5)} disabled={busy || windowStart_ms >= maxStart} aria-label="Pencereyi sağa kaydır">
          →
        </button>
        <label className="small">
          Başlangıç (ms){' '}
          <input
            type="number"
            min={0}
            max={maxStart}
            step={Math.max(1, Math.round(windowLength_ms / 6))}
            value={windowStart_ms}
            disabled={busy}
            onChange={(e) => onWindowChange(clampWindowStart(Number(e.target.value), windowLength_ms, simDuration_s), windowLength_ms)}
          />
        </label>
        <label className="small">
          Pencere{' '}
          <select
            value={WINDOW_PRESETS.includes(windowLength_ms) ? windowLength_ms : ''}
            disabled={busy}
            onChange={(e) => {
              const len = Number(e.target.value)
              if (len > 0) onWindowChange(clampWindowStart(windowStart_ms, len, simDuration_s), len)
            }}
          >
            {WINDOW_PRESETS.map((p) => (
              <option key={p} value={p}>
                {p} ms
              </option>
            ))}
            {!WINDOW_PRESETS.includes(windowLength_ms) && <option value="">{windowLength_ms} ms</option>}
          </select>
        </label>
        <button type="button" onClick={jumpToOverwrite} disabled={busy || firstOverwrite_ms === null}>
          İlk blok kaybına git
        </button>
      </div>

      <input
        className="gantt-slider"
        type="range"
        min={0}
        max={maxStart || 1}
        step={Math.max(1, Math.round(windowLength_ms / 4))}
        value={Math.min(windowStart_ms, maxStart || 1)}
        disabled={busy || maxStart <= 0}
        aria-label="Zaman penceresi konumu"
        onChange={(e) => onWindowChange(clampWindowStart(Number(e.target.value), windowLength_ms, simDuration_s), windowLength_ms)}
      />

      <figure className="chart gantt-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="RTOS zamanlama Gantt çizelgesi">
          <g className="grid">
            {ticks_ms.map((t) => {
              const x = xs(t * 1000)
              return (
                <g key={t}>
                  <line x1={x} x2={x} y1={M.top} y2={H - M.bottom} />
                  <text x={x} y={H - 8} textAnchor="middle">
                    {t.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ms
                  </text>
                </g>
              )
            })}
            {rows.map((r, i) => {
              const y = rowY(i)
              return (
                <g key={r.name}>
                  <line x1={M.left} x2={W - M.right} y1={y + ROW_H} y2={y + ROW_H} />
                  <text x={M.left - 8} y={y + ROW_H / 2 + 4} textAnchor="end" className={r.isIsr ? 'gantt-label-isr' : ''}>
                    {r.label}
                  </text>
                </g>
              )
            })}
          </g>

          <g className="gantt-segments">
            {segments.map((s, idx) => {
              const i = rowIndex.get(s.name)
              if (i === undefined) return null
              const x0 = xs(s.start_us)
              const x1 = xs(s.end_us)
              const w = Math.max(1.5, x1 - x0)
              const y = rowY(i) + (ROW_H - BAR_H) / 2
              return <rect key={idx} x={x0} y={y} width={w} height={BAR_H} rx={2} fill={rows[i].color} opacity={0.9} />
            })}
          </g>

          <g className="gantt-marks">
            {marks.map((m, idx) => {
              const i = rowIndex.get(m.name)
              if (i === undefined) return null
              const x = xs(m.t_us)
              const yTop = rowY(i) + 2
              const yBot = rowY(i) + ROW_H - 2
              const yMid = rowY(i) + ROW_H / 2

              if (m.kind === 'Release') {
                return <line key={idx} x1={x} x2={x} y1={yBot - 5} y2={yBot} stroke="var(--text-2)" strokeWidth={1} />
              }
              if (m.kind === 'BlockPublished') {
                return <line key={idx} x1={x} x2={x} y1={yTop} y2={yTop + 5} stroke="#2a8f6a" strokeWidth={1.5} />
              }
              if (m.kind === 'BlockTaken') {
                return <circle key={idx} cx={x} cy={yTop + 3} r={2.2} fill="#257de0" />
              }
              if (m.kind === 'BlockOverwritten') {
                return (
                  <g key={idx}>
                    <line x1={x} x2={x} y1={M.top} y2={H - M.bottom} stroke="#d03b3b" strokeWidth={1} strokeDasharray="3 2" opacity={0.65} />
                    <polygon points={`${x},${yTop} ${x - 4},${yTop + 7} ${x + 4},${yTop + 7}`} fill="#d03b3b" />
                  </g>
                )
              }
              // DeadlineMiss
              return (
                <g key={idx}>
                  <line x1={x} x2={x} y1={M.top} y2={H - M.bottom} stroke="#d03b3b" strokeWidth={1.2} strokeDasharray="2 2" />
                  <polygon points={`${x},${yMid - 5} ${x + 5},${yMid} ${x},${yMid + 5} ${x - 5},${yMid}`} fill="#d03b3b" />
                </g>
              )
            })}
          </g>

          {hoverT_us !== null && (
            <g className="hover">
              <line x1={xs(hoverT_us)} x2={xs(hoverT_us)} y1={M.top} y2={H - M.bottom} />
            </g>
          )}

          <rect
            x={M.left}
            y={M.top}
            width={plotW}
            height={H - M.top - M.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHoverT_us(null)}
          />
        </svg>
        {hoverInfo && (
          <div className="tooltip" role="status">
            t = {(hoverInfo.t_us / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 3 })} ms
            {hoverInfo.seg && ` · ${hoverInfo.seg.name} (${formatUs(hoverInfo.seg.end_us - hoverInfo.seg.start_us)})`}
            {hoverInfo.mark && ` · ${MARK_LABELS[hoverInfo.mark.kind]} (${hoverInfo.mark.name})`}
          </div>
        )}
      </figure>

      <p className="muted small gantt-legend">
        <span>Alt çizgi: hazır</span> · <span className="legend-pub">Yeşil çizgi: blok yayınlandı</span> ·{' '}
        <span className="legend-take">Mavi nokta: blok alındı</span> ·{' '}
        <span className="legend-err">Kırmızı üçgen: blok kaybı</span> ·{' '}
        <span className="legend-err">Kırmızı eşkenar: termin aşımı</span>
      </p>
    </div>
  )
}
