import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import type { NtcPlacement, PackLayout, TelemetryFrame } from '../contracts/generated'
import {
  cellIndexOf,
  cellLabel,
  clampPackView,
  findNearestCell,
  isEdgeCell,
  MAX_PACK_ZOOM,
  MIN_PACK_ZOOM,
  PACK_VIEW_H,
  PACK_VIEW_W,
  shortNtcTag,
  temperatureColor,
  type CellGeom,
  type PackGeometry,
  type PackViewBox,
} from './packModel'

interface Props {
  layout: PackLayout
  geom: PackGeometry
  placements: readonly NtcPlacement[]
  frame: TelemetryFrame | null
  disabled: boolean
  activeModule: number | null
  view: PackViewBox
  onViewChange: (next: PackViewBox, activeModule: number | null) => void
  onSelectFocus: (moduleIndex: number | null) => void
  onChangePlacements: (next: NtcPlacement[]) => void
}

function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } | null {
  const ctm = svg.getScreenCTM()
  if (!ctm) return null
  const pt = svg.createSVGPoint()
  pt.x = clientX
  pt.y = clientY
  const res = pt.matrixTransform(ctm.inverse())
  return { x: res.x, y: res.y }
}

/**
 * 280 hucrelik fiziksel paketin (4x8S8P + 1x3S8P) etkilesimli 2B ustten gorunumu.
 * Acik ve koyu Apple laboratuvar temasina uyumlu, sade duz renkli hucreler, ince baralar,
 * hucreleri kapatmayan NTC isaretcileri ve cakismayan alt renk skalasi (PHY-001, PHY-002).
 */
export function PackSvgView({
  layout,
  geom,
  placements,
  frame,
  disabled,
  activeModule,
  view,
  onViewChange,
  onSelectFocus,
  onChangePlacements,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoveredCell, setHoveredCell] = useState<CellGeom | null>(null)
  const [hoveredNtcIdx, setHoveredNtcIdx] = useState<number | null>(null)
  const [dragNtc, setDragNtc] = useState<{ index: number; x: number; y: number; snap: CellGeom | null } | null>(null)
  const panRef = useRef<{ startClientX: number; startClientY: number; startView: PackViewBox } | null>(null)

  const zoom = PACK_VIEW_W / view.w
  const showCellText = zoom >= 1.85
  const thermal = frame?.thermal ?? null
  const contactorClosed = frame?.protection ? frame.protection.contactorClosed : true
  const hottestCellIdx = thermal ? thermal.hottestCellIndex : null

  function zoomBy(factor: number, anchor?: { x: number; y: number }) {
    const nextW = Math.max(PACK_VIEW_W / MAX_PACK_ZOOM, Math.min(PACK_VIEW_W / MIN_PACK_ZOOM, view.w / factor))
    const nextH = (nextW / PACK_VIEW_W) * PACK_VIEW_H
    const ax = anchor?.x ?? view.x + view.w / 2
    const ay = anchor?.y ?? view.y + view.h / 2
    const rx = (ax - view.x) / view.w
    const ry = (ay - view.y) / view.h
    onViewChange(clampPackView({ x: ax - rx * nextW, y: ay - ry * nextH, w: nextW, h: nextH }), null)
  }

  function focusOnModule(modIdx: number | null) {
    onSelectFocus(modIdx)
  }

  function onWheel(e: ReactWheelEvent<SVGSVGElement>) {
    e.preventDefault()
    const svg = svgRef.current
    const pt = svg ? clientToSvg(svg, e.clientX, e.clientY) : null
    zoomBy(e.deltaY < 0 ? 1.22 : 1 / 1.22, pt ?? undefined)
  }

  function onSvgPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (dragNtc || zoom <= 1.02) return
    e.currentTarget.setPointerCapture(e.pointerId)
    panRef.current = { startClientX: e.clientX, startClientY: e.clientY, startView: view }
  }

  function onSvgPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg) return

    if (dragNtc) {
      const pt = clientToSvg(svg, e.clientX, e.clientY)
      if (!pt) return
      const snap = findNearestCell(geom, pt.x, pt.y)
      setDragNtc({ index: dragNtc.index, x: pt.x, y: pt.y, snap })
      return
    }

    if (panRef.current) {
      const rect = svg.getBoundingClientRect()
      const dx = ((e.clientX - panRef.current.startClientX) / rect.width) * panRef.current.startView.w
      const dy = ((e.clientY - panRef.current.startClientY) / rect.height) * panRef.current.startView.h
      onViewChange(
        clampPackView({
          x: panRef.current.startView.x - dx,
          y: panRef.current.startView.y - dy,
          w: panRef.current.startView.w,
          h: panRef.current.startView.h,
        }),
        null,
      )
    }
  }

  function onSvgPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    if (panRef.current) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
      panRef.current = null
    }
    if (dragNtc) {
      const snap = dragNtc.snap
      const idx = dragNtc.index
      setDragNtc(null)
      if (!snap || disabled) return
      const current = placements[idx]
      if (!current) return
      const targetMod = layout.modules[snap.moduleIndex]
      const edge = targetMod ? isEdgeCell(targetMod, snap.localRow, snap.parallelCol) : snap.isEdge
      const next = placements.map((p, i) =>
        i === idx
          ? {
              ...p,
              moduleIndex: snap.moduleIndex,
              localRow: snap.localRow,
              parallelCol: snap.parallelCol,
              label: `M${snap.moduleIndex + 1} ${edge ? 'kenar' : 'merkez'}`,
            }
          : p,
      )
      onChangePlacements(next)
    }
  }

  function startNtcDrag(index: number, e: ReactPointerEvent<SVGGElement>) {
    if (disabled) return
    e.stopPropagation()
    const svg = svgRef.current
    if (!svg) return
    svg.setPointerCapture(e.pointerId)
    const pt = clientToSvg(svg, e.clientX, e.clientY)
    if (!pt) return
    setDragNtc({ index, x: pt.x, y: pt.y, snap: findNearestCell(geom, pt.x, pt.y) })
  }

  const m1 = geom.modules[0]
  const m2 = geom.modules[1]
  const m3 = geom.modules[2]
  const m4 = geom.modules[3]
  const m5 = geom.modules[4]

  let hudText = 'Tekerlek: yakınlaştır · NTC elmaslarını sürükle · Hücre üzerine gel: ayrıntı'
  if (dragNtc?.snap) {
    const p = placements[dragNtc.index]
    hudText = `${p?.id ?? 'NTC'} → ${cellLabel(layout, dragNtc.snap.cellIndex)} (${dragNtc.snap.isEdge ? 'kenar' : 'merkez'})`
  } else if (hoveredNtcIdx !== null && placements[hoveredNtcIdx]) {
    const p = placements[hoveredNtcIdx]
    const ci = cellIndexOf(layout, p.moduleIndex, p.localRow, p.parallelCol)
    const ntcT = thermal?.ntcTemperatures_C[hoveredNtcIdx]
    const cellT = thermal?.cellTemperatures_C[ci]
    hudText =
      ntcT !== undefined && cellT !== undefined
        ? `${p.id} (${p.label}) · Ölçülen ${ntcT.toFixed(1)} °C · Hücre ${cellT.toFixed(1)} °C`
        : `${p.id} (${p.label}) · ${cellLabel(layout, ci)} · Sürükleyerek taşı`
  } else if (hoveredCell) {
    const tVal = thermal?.cellTemperatures_C[hoveredCell.cellIndex]
    const vVal = frame?.groupVoltages_V[hoveredCell.seriesGroup]
    hudText = `${cellLabel(layout, hoveredCell.cellIndex)} · ${
      tVal !== undefined ? `${tVal.toFixed(1)} °C` : '25,0 °C'
    }${vVal !== undefined ? ` · ${vVal.toFixed(3)} V` : ''} · ${hoveredCell.isEdge ? 'Kenar' : 'İç hücre'}`
  }

  return (
    <div className="pack-viewport">
      <div className="pack-viewport-bar">
        <div className="pack-pills" role="group" aria-label="Modül odağı">
          <button
            type="button"
            className={`pack-pill ${activeModule === null && zoom <= 1.05 ? 'active' : ''}`}
            onClick={() => focusOnModule(null)}
          >
            Tümü
          </button>
          {layout.modules.map((m) => (
            <button
              key={m.index}
              type="button"
              className={`pack-pill ${activeModule === m.index ? 'active' : ''}`}
              onClick={() => focusOnModule(m.index)}
            >
              M{m.index + 1}
            </button>
          ))}
        </div>
        <div className="pack-zoom-controls" role="group" aria-label="Yakınlaştırma">
          <button type="button" className="pack-icon-btn" onClick={() => zoomBy(1 / 1.35)} aria-label="Uzaklaştır">
            −
          </button>
          <span className="pack-zoom-readout">{Math.round(zoom * 100)}%</span>
          <button type="button" className="pack-icon-btn" onClick={() => zoomBy(1.35)} aria-label="Yakınlaştır">
            +
          </button>
          {zoom > 1.05 && (
            <button type="button" className="pack-icon-btn" onClick={() => focusOnModule(null)} title="Görünümü sıfırla">
              ↺
            </button>
          )}
        </div>
      </div>

      <div className="pack-svg-stage">
        <svg
          ref={svgRef}
          className={`pack-svg ${dragNtc ? 'dragging' : zoom > 1.02 ? 'pannable' : ''}`}
          viewBox={`${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`}
          role="img"
          aria-label="35S8P 280 hücreli fiziksel batarya paketi, baralar ve NTC yerleşimi"
          onWheel={onWheel}
          onPointerDown={onSvgPointerDown}
          onPointerMove={onSvgPointerMove}
          onPointerUp={onSvgPointerUp}
          onPointerCancel={onSvgPointerUp}
        >
          <defs>
            <linearGradient id="tempScale" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="28%" stopColor="#0ea5e9" />
              <stop offset="40%" stopColor="#10b981" />
              <stop offset="58%" stopColor="#eab308" />
              <stop offset="72%" stopColor="#f97316" />
              <stop offset="88%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>

          {/* Hafif teknik izgara (acik ve koyu tema duyarli) */}
          <g stroke="var(--sys-grid)" strokeWidth={0.6}>
            {Array.from({ length: 21 }, (_, i) => (
              <line key={`vx-${i}`} x1={i * 22} x2={i * 22} y1={0} y2={PACK_VIEW_H} />
            ))}
            {Array.from({ length: 28 }, (_, i) => (
              <line key={`hy-${i}`} x1={0} x2={PACK_VIEW_W} y1={i * 22} y2={i * 22} />
            ))}
          </g>

          {/* HV olcum zinciri ve donanim guvenligi ust hatti (PHY-001) */}
          <g className="pack-hv-rail">
            <rect
              x={16}
              y={10}
              width={408}
              height={48}
              rx={10}
              fill="var(--sys-node-fill)"
              stroke="var(--border-soft)"
              strokeWidth={0.9}
            />
            <text x={24} y={22} fill="var(--c-6e6e73)" fontSize={7.2} fontWeight={600} letterSpacing={0.3}>
              HV Hat · Ölçüm Zinciri ve Donanım Güvenliği (Ara rapor)
            </text>
            <line x1={34} y1={41} x2={406} y2={41} stroke="var(--pack-bus-main)" strokeWidth={1.8} />

            {/* B- */}
            <rect x={22} y={31} width={28} height={20} rx={5} fill="var(--c-f5f5f7)" stroke="var(--owner-embedded)" strokeWidth={0.9} />
            <text x={36} y={44} textAnchor="middle" fill="var(--owner-embedded)" fontSize={8.2} fontWeight={600}>
              B−
            </text>

            {/* 0,33 mOhm Sont + AMC3302 */}
            <rect x={58} y={29} width={76} height={24} rx={5} fill="var(--owner-embedded-bg)" stroke="var(--owner-embedded)" strokeWidth={0.8} />
            <text x={96} y={39.5} textAnchor="middle" fill="var(--c-1d1d1f)" fontSize={7} fontWeight={600}>
              0,33 mΩ Şönt
            </text>
            <text x={96} y={49} textAnchor="middle" fill="var(--c-6e6e73)" fontSize={6.2}>
              AMC3302 · 41×
            </text>

            {/* Gerilim Bolucu + AMC3311 */}
            <rect x={142} y={29} width={86} height={24} rx={5} fill="var(--owner-shared-bg)" stroke="var(--owner-shared)" strokeWidth={0.8} />
            <text x={185} y={39.5} textAnchor="middle" fill="var(--c-1d1d1f)" fontSize={7} fontWeight={600}>
              5×1 MΩ / 62 kΩ
            </text>
            <text x={185} y={49} textAnchor="middle" fill="var(--c-6e6e73)" fontSize={6.2}>
              AMC3311 · k=0,0122
            </text>

            {/* 100 A Sigorta */}
            <rect x={236} y={29} width={70} height={24} rx={5} fill="var(--tone-warn-bg)" stroke="var(--tone-warn-stroke)" strokeWidth={0.85} />
            <text x={271} y={39.5} textAnchor="middle" fill="var(--tone-warn-text)" fontSize={7} fontWeight={600}>
              100 A Sigorta
            </text>
            <text x={271} y={49} textAnchor="middle" fill="var(--c-6e6e73)" fontSize={6.1}>
              donanım katmanı
            </text>

            {/* AIR+ Kontaktor */}
            <rect
              x={314}
              y={29}
              width={70}
              height={24}
              rx={5}
              fill={contactorClosed ? 'var(--tone-ok-bg)' : 'var(--tone-fault-bg)'}
              stroke={contactorClosed ? 'var(--tone-ok-stroke)' : 'var(--tone-fault-stroke)'}
              strokeWidth={0.9}
            />
            <circle cx={323} cy={41} r={1.8} fill={contactorClosed ? 'var(--tone-ok-stroke)' : 'var(--tone-fault-stroke)'} />
            <circle cx={337} cy={41} r={1.8} fill={contactorClosed ? 'var(--tone-ok-stroke)' : 'var(--tone-fault-stroke)'} />
            <line
              x1={323}
              y1={41}
              x2={contactorClosed ? 337 : 335}
              y2={contactorClosed ? 41 : 34}
              stroke={contactorClosed ? 'var(--tone-ok-text)' : 'var(--tone-fault-text)'}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            <text x={362} y={39.5} textAnchor="middle" fill={contactorClosed ? 'var(--tone-ok-text)' : 'var(--tone-fault-text)'} fontSize={7} fontWeight={600}>
              AIR+
            </text>
            <text x={362} y={49} textAnchor="middle" fill="var(--c-6e6e73)" fontSize={6.1}>
              {contactorClosed ? 'kapalı' : 'AÇIK'}
            </text>

            {/* B+ */}
            <rect x={392} y={31} width={26} height={20} rx={5} fill="var(--tone-fault-bg)" stroke="var(--tone-fault-stroke)" strokeWidth={0.9} />
            <text x={405} y={44} textAnchor="middle" fill="var(--tone-fault-text)" fontSize={8.2} fontWeight={600}>
              B+
            </text>
          </g>

          {/* Moduller arasi ince HV baglanti baralari */}
          {m1 && m2 && m3 && m4 && m5 && (
            <g fill="none" stroke="var(--pack-bus-main)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d={`M 36 58 L 36 66 L ${m1.x + 24} 66 L ${m1.x + 24} ${m1.y}`} stroke="var(--owner-embedded)" strokeWidth={1.8} />
              <path d={`M ${m1.x + m1.w} ${m1.y + m1.h - 18} L ${m2.x} ${m2.y + 30}`} />
              <path
                d={`M ${m2.x + m2.w - 22} ${m2.y + m2.h} L ${m2.x + m2.w - 22} ${m2.y + m2.h + 9} L ${m3.x + 24} ${m2.y + m2.h + 9} L ${m3.x + 24} ${m3.y}`}
              />
              <path d={`M ${m3.x + m3.w} ${m3.y + m3.h - 18} L ${m4.x} ${m4.y + 30}`} />
              <path
                d={`M ${m4.x + m4.w - 22} ${m4.y + m4.h} L ${m4.x + m4.w - 22} ${m4.y + m4.h + 9} L ${m5.x + 24} ${m4.y + m4.h + 9} L ${m5.x + 24} ${m5.y}`}
              />
              <path
                d={`M ${m5.x + m5.w} ${m5.y + m5.h - 16} L ${m5.x + m5.w + 14} ${m5.y + m5.h - 16} L ${m5.x + m5.w + 14} 66 L 405 66 L 405 58`}
                stroke="var(--tone-fault-stroke)"
                strokeWidth={1.8}
                strokeDasharray="5 3"
              />
            </g>
          )}

          {/* 5 Modul: 4 x 8S8P + 1 x 3S8P */}
          {geom.modules.map((mg) => {
            const mod = mg.module
            const sFrom = String(mod.firstSeriesGroup + 1).padStart(2, '0')
            const sTo = String(mod.firstSeriesGroup + mod.seriesCount).padStart(2, '0')
            return (
              <g key={mod.index}>
                <rect
                  x={mg.x}
                  y={mg.y}
                  width={mg.w}
                  height={mg.h}
                  rx={10}
                  fill="var(--sys-node-fill)"
                  stroke={activeModule === mod.index ? 'var(--wire-active)' : 'var(--border-soft)'}
                  strokeWidth={activeModule === mod.index ? 1.5 : 0.9}
                />

                <text x={mg.x + 8} y={mg.y + 13} fill="var(--c-1d1d1f)" fontSize={8} fontWeight={600}>
                  {mod.name}
                </text>
                <text x={mg.x + 74} y={mg.y + 13} fill="var(--c-6e6e73)" fontSize={6.8}>
                  S{sFrom}–S{sTo}
                </text>

                {!mod.slaveAfeFinalized && (
                  <g>
                    <rect
                      x={mg.x + mg.w - 62}
                      y={mg.y + 4}
                      width={56}
                      height={12.5}
                      rx={6}
                      fill="var(--c-f5f5f7)"
                      stroke="var(--c-86868b)"
                      strokeWidth={0.7}
                      strokeDasharray="3 2"
                    />
                    <text x={mg.x + mg.w - 34} y={mg.y + 12.2} textAnchor="middle" fill="var(--c-6e6e73)" fontSize={6}>
                      AFE belirsiz
                    </text>
                  </g>
                )}

                {/* Ince sade paralel ve seri baralar */}
                <g>
                  {mg.parallelBars.map((bar) => (
                    <line
                      key={bar.seriesGroup}
                      x1={bar.x1}
                      x2={bar.x2}
                      y1={bar.y}
                      y2={bar.y}
                      stroke="var(--pack-bar-parallel)"
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  ))}
                  {mg.seriesJumpers.map((j, idx) => (
                    <path
                      key={idx}
                      d={`M ${j.x} ${j.y1} L ${j.x} ${j.y2}`}
                      stroke="var(--pack-bar-series)"
                      strokeWidth={1.4}
                      strokeLinecap="round"
                    />
                  ))}
                </g>

                {showCellText && (
                  <g fill="var(--c-86868b)" fontSize={5.4}>
                    {Array.from({ length: mod.seriesCount }, (_, r) => (
                      <text key={`r-${r}`} x={mg.x + 3} y={mg.gridY + r * mg.pitchY + 2}>
                        S{mod.firstSeriesGroup + r + 1}
                      </text>
                    ))}
                    {Array.from({ length: mod.parallelCount }, (_, c) => (
                      <text key={`c-${c}`} x={mg.gridX + c * mg.pitchX} y={mg.y + mg.h - 2} textAnchor="middle">
                        P{c + 1}
                      </text>
                    ))}
                  </g>
                )}
              </g>
            )
          })}

          {/* Sag alt: Master BMS ve lab varsayimi aciklama karti */}
          {m5 && (
            <g>
              <rect
                x={236}
                y={m5.y}
                width={186}
                height={m5.h}
                rx={10}
                fill="var(--sys-node-fill)"
                stroke="var(--border-soft)"
                strokeWidth={0.9}
                strokeDasharray="4 3"
              />
              <text x={246} y={m5.y + 15} fill="var(--c-1d1d1f)" fontSize={8} fontWeight={600}>
                Master BMS · STM32F446RE
              </text>
              <text x={246} y={m5.y + 28} fill="var(--c-6e6e73)" fontSize={6.7}>
                ADC 272,7 kSPS · 2727 örnek/blok (10 ms)
              </text>
              <text x={246} y={m5.y + 40} fill="var(--owner-embedded)" fontSize={6.7} fontWeight={500}>
                Koruma (20 ms): yalnız NTC okumaları gider
              </text>
              <text x={246} y={m5.y + 53} fill="var(--tone-warn-text)" fontSize={6.6} fontWeight={500}>
                Tablo 2: Şarj 0–45 °C · Deşarj ≤ 60 °C
              </text>
              <text x={246} y={m5.y + 66} fill="var(--c-6e6e73)" fontSize={6.3}>
                Kesikli çerçeveler: belirsiz / lab varsayımı
              </text>
              <text x={246} y={m5.y + 77} fill="var(--c-6e6e73)" fontSize={6}>
                5 slave AFE (2d) · tutucu &amp; soğutma (varsayım)
              </text>
            </g>
          )}

          {/* 280 sade duz renkli 18650 hucre (parlama / ekstra kapak noktasi yok) */}
          <g>
            {geom.cells.map((cell) => {
              const tempC = thermal?.cellTemperatures_C[cell.cellIndex] ?? 25
              const fill = temperatureColor(tempC)
              const isHot = hottestCellIdx === cell.cellIndex
              const isSnap = dragNtc?.snap?.cellIndex === cell.cellIndex
              const isHover = hoveredCell?.cellIndex === cell.cellIndex
              return (
                <g
                  key={cell.cellIndex}
                  onPointerEnter={() => setHoveredCell(cell)}
                  onPointerLeave={() => setHoveredCell((h) => (h?.cellIndex === cell.cellIndex ? null : h))}
                >
                  <circle
                    cx={cell.cx}
                    cy={cell.cy}
                    r={cell.r}
                    fill={fill}
                    stroke={isSnap ? 'var(--wire-active)' : isHot ? 'var(--tone-fault-stroke)' : isHover ? 'var(--c-1d1d1f)' : 'var(--pack-cell-stroke)'}
                    strokeWidth={isSnap ? 1.8 : isHot ? 1.4 : isHover ? 1.2 : 0.6}
                  />
                  {isHot && (
                    <circle
                      cx={cell.cx}
                      cy={cell.cy}
                      r={cell.r + 2.1}
                      fill="none"
                      stroke="var(--tone-fault-stroke)"
                      strokeWidth={1}
                      strokeDasharray="2.5 2"
                    />
                  )}
                  {showCellText && (
                    <text
                      x={cell.cx}
                      y={cell.cy + 1.8}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={4.8}
                      fontWeight={600}
                      pointerEvents="none"
                    >
                      {Math.round(tempC)}°
                    </text>
                  )}
                </g>
              )
            })}
          </g>

          {/* Suruklenebilir sade NTC isaretcileri (etiket yalniz uzerine gelince/suruklenince gorunur) */}
          <g>
            {placements.map((ntc, idx) => {
              const isDragging = dragNtc?.index === idx
              const isHovered = hoveredNtcIdx === idx
              const ci = cellIndexOf(layout, ntc.moduleIndex, ntc.localRow, ntc.parallelCol)
              const targetCell = geom.cells[ci]
              if (!targetCell) return null
              const x = isDragging ? dragNtc.x : targetCell.cx
              const y = isDragging ? dragNtc.y : targetCell.cy
              const ntcT = thermal?.ntcTemperatures_C[idx]
              const tag = shortNtcTag(ntc)

              return (
                <g
                  key={ntc.id}
                  transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                  className={`ntc-probe ${disabled ? 'locked' : ''}`}
                  onPointerDown={(e) => startNtcDrag(idx, e)}
                  onPointerEnter={() => setHoveredNtcIdx(idx)}
                  onPointerLeave={() => setHoveredNtcIdx((h) => (h === idx ? null : h))}
                >
                  <circle
                    r={isDragging ? 9 : 7.8}
                    fill="none"
                    stroke="var(--c-1d1d1f)"
                    strokeWidth={isDragging || isHovered ? 1.4 : 1}
                    strokeOpacity={0.85}
                  />
                  <polygon points="0,-4.2 4.2,0 0,4.2 -4.2,0" fill="var(--owner-shared)" stroke="#ffffff" strokeWidth={0.9} />
                  {(isHovered || isDragging) && (
                    <g transform="translate(0, -14)">
                      <rect x={-16} y={-7} width={32} height={12} rx={6} fill="var(--c-1d1d1f)" />
                      <text x={0} y={1.5} textAnchor="middle" fill="var(--c-ffffff)" fontSize={6.2} fontWeight={600}>
                        {tag}
                      </text>
                    </g>
                  )}
                  <title>
                    {ntc.id} ({ntc.label})
                    {ntcT !== undefined ? ` — ${ntcT.toFixed(1)} °C` : ''}
                  </title>
                </g>
              )
            })}
          </g>

          {/* Alt sicaklik renk haritasi skalasi (M5 ve Master kartindan 18 px asagida, cakisma yok) */}
          <g transform={`translate(18, ${PACK_VIEW_H - 28})`}>
            <rect x={0} y={0} width={404} height={7} rx={3.5} fill="url(#tempScale)" stroke="var(--border-soft)" strokeWidth={0.6} />
            <line x1={404 * (45 / 62)} y1={-2} x2={404 * (45 / 62)} y2={9} stroke="var(--tone-warn-text)" strokeWidth={1.1} />
            <line x1={404 * (60 / 62)} y1={-2} x2={404 * (60 / 62)} y2={9} stroke="var(--tone-fault-text)" strokeWidth={1.1} />
            <g fill="var(--c-6e6e73)" fontSize={6.8} fontWeight={500}>
              <text x={0} y={18}>
                0 °C
              </text>
              <text x={404 * (25 / 62)} y={18} textAnchor="middle">
                25 °C
              </text>
              <text x={404 * (45 / 62)} y={18} textAnchor="middle" fill="var(--tone-warn-text)">
                45 °C (Şarj)
              </text>
              <text x={404} y={18} textAnchor="end" fill="var(--tone-fault-text)">
                60 °C (Deşarj)
              </text>
            </g>
          </g>
        </svg>
      </div>

      <div className="pack-hud" role="status">
        {hudText}
      </div>
    </div>
  )
}
