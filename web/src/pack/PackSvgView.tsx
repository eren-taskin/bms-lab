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
 * RobotArmLab ArmViews.tsx gorsel dili: radyal koyu tuval, teknik izgara, yakinlastirma/kaydirma,
 * canli hucre sicaklik haritasi, baralar, kesinlesmemis parcalar (kesikli) ve surukle-birak NTC'ler.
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
        clampPackView({ ...panRef.current.startView, x: panRef.current.startView.x - dx, y: panRef.current.startView.y - dy }),
        null,
      )
    }
  }

  function onSvgPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    if (dragNtc) {
      if (dragNtc.snap && !disabled) {
        const snap = dragNtc.snap
        const mod = layout.modules[snap.moduleIndex]
        const edge = mod ? isEdgeCell(mod, snap.localRow, snap.parallelCol) : false
        const cur = placements[dragNtc.index]
        const updated: NtcPlacement = {
          ...cur,
          moduleIndex: snap.moduleIndex,
          localRow: snap.localRow,
          parallelCol: snap.parallelCol,
          label: `M${snap.moduleIndex + 1} ${edge ? 'Kenar' : 'Merkez'}`,
        }
        const next = placements.map((p, i) => (i === dragNtc.index ? updated : p))
        onChangePlacements(next)
      }
      setDragNtc(null)
    }
    if (panRef.current) {
      panRef.current = null
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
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

  // Inter-module HV copper busbars
  const m1 = geom.modules[0]
  const m2 = geom.modules[1]
  const m3 = geom.modules[2]
  const m4 = geom.modules[3]
  const m5 = geom.modules[4]

  // Floating HUD text
  let hudText = 'Yakınlaştırmak için kaydır veya modül seç · NTC problarını sürükle'
  if (dragNtc?.snap) {
    const s = dragNtc.snap
    const mod = layout.modules[s.moduleIndex]
    const zone = mod && isEdgeCell(mod, s.localRow, s.parallelCol) ? 'Kenar' : 'Merkez/İç'
    hudText = `Bırak: ${placements[dragNtc.index].id} → ${cellLabel(layout, s.cellIndex)} (${zone})`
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
          <linearGradient id="copperBus" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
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

        {/* Arka plan teknik izgarasi (ArmViews.tsx stili) */}
        <g stroke="#1e293b" strokeWidth={0.55}>
          {Array.from({ length: 22 }, (_, i) => (
            <line key={`vx-${i}`} x1={i * 22} x2={i * 22} y1={0} y2={PACK_VIEW_H} />
          ))}
          {Array.from({ length: 28 }, (_, i) => (
            <line key={`hy-${i}`} x1={0} x2={PACK_VIEW_W} y1={i * 22} y2={i * 22} />
          ))}
        </g>

        {/* HV olcum zinciri ve donanim guvenligi ust hatti (PHY-001) */}
        <g className="pack-hv-rail">
          <rect x={14} y={10} width={412} height={48} rx={8} fill="#0f172a" fillOpacity={0.86} stroke="#334155" strokeWidth={1} />
          <text x={24} y={23} fill="#64748b" fontSize={7.5} fontWeight={700} letterSpacing={0.6}>
            HV HAT · ÖLÇÜM ZİNCİRİ VE DONANIM GÜVENLİĞİ (ARA RAPOR)
          </text>
          {/* Ana HV bara yolu */}
          <line x1={32} y1={41} x2={408} y2={41} stroke="#d97706" strokeWidth={2.4} strokeOpacity={0.75} />

          {/* B- */}
          <rect x={22} y={31} width={28} height={20} rx={4} fill="#1e293b" stroke="#60a5fa" strokeWidth={1} />
          <text x={36} y={44} textAnchor="middle" fill="#93c5fd" fontSize={8.5} fontWeight={700}>
            B−
          </text>

          {/* 0,33 mOhm Sont + AMC3302 */}
          <rect x={60} y={29} width={76} height={24} rx={4} fill="#0c4a6e" fillOpacity={0.45} stroke="#38bdf8" strokeWidth={1} />
          <text x={98} y={39.5} textAnchor="middle" fill="#e0f2fe" fontSize={7.2} fontWeight={600}>
            0,33 mΩ Şönt
          </text>
          <text x={98} y={49} textAnchor="middle" fill="#7dd3fc" fontSize={6.4}>
            AMC3302 · 41×
          </text>

          {/* Gerilim Bolucu + AMC3311 */}
          <rect x={146} y={29} width={86} height={24} rx={4} fill="#312e81" fillOpacity={0.45} stroke="#818cf8" strokeWidth={1} />
          <text x={189} y={39.5} textAnchor="middle" fill="#e0e7ff" fontSize={7.2} fontWeight={600}>
            5×1 MΩ / 62 kΩ
          </text>
          <text x={189} y={49} textAnchor="middle" fill="#a5b4fc" fontSize={6.4}>
            AMC3311 · k=0,0122
          </text>

          {/* 100 A Sigorta (ayri donanim katmani) */}
          <rect x={242} y={29} width={66} height={24} rx={4} fill="#451a03" fillOpacity={0.65} stroke="#f59e0b" strokeWidth={1.1} />
          <text x={275} y={39.5} textAnchor="middle" fill="#fef3c7" fontSize={7.2} fontWeight={700}>
            100 A Sigorta
          </text>
          <text x={275} y={49} textAnchor="middle" fill="#fcd34d" fontSize={6.2}>
            donanım katmanı
          </text>

          {/* AIR+ Kontaktor (canli acik/kapali) */}
          <rect
            x={318}
            y={29}
            width={68}
            height={24}
            rx={4}
            fill={contactorClosed ? '#064e3b' : '#450a0a'}
            fillOpacity={0.7}
            stroke={contactorClosed ? '#34d399' : '#f87171'}
            strokeWidth={1.2}
          />
          <circle cx={327} cy={41} r={2} fill={contactorClosed ? '#34d399' : '#f87171'} />
          <circle cx={343} cy={41} r={2} fill={contactorClosed ? '#34d399' : '#f87171'} />
          <line
            x1={327}
            y1={41}
            x2={contactorClosed ? 343 : 341}
            y2={contactorClosed ? 41 : 33}
            stroke={contactorClosed ? '#6ee7b7' : '#fca5a5'}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <text x={365} y={39.5} textAnchor="middle" fill={contactorClosed ? '#d1fae5' : '#fecaca'} fontSize={7.2} fontWeight={700}>
            AIR+
          </text>
          <text x={365} y={49} textAnchor="middle" fill={contactorClosed ? '#6ee7b7' : '#fca5a5'} fontSize={6.2}>
            {contactorClosed ? 'kapalı' : 'AÇIK'}
          </text>

          {/* B+ */}
          <rect x={394} y={31} width={26} height={20} rx={4} fill="#1e293b" stroke="#f87171" strokeWidth={1} />
          <text x={407} y={44} textAnchor="middle" fill="#fca5a5" fontSize={8.5} fontWeight={700}>
            B+
          </text>
        </g>

        {/* Moduller arasi HV bakir baralar */}
        {m1 && m2 && m3 && m4 && m5 && (
          <g fill="none" stroke="url(#copperBus)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
            {/* B- -> M1 */}
            <path d={`M 36 58 L 36 66 L ${m1.x + 24} 66 L ${m1.x + 24} ${m1.y}`} stroke="#60a5fa" strokeWidth={2.5} />
            {/* M1+ -> M2- */}
            <path d={`M ${m1.x + m1.w} ${m1.y + m1.h - 18} L ${m2.x} ${m2.y + 30}`} />
            {/* M2+ -> M3- */}
            <path
              d={`M ${m2.x + m2.w - 22} ${m2.y + m2.h} L ${m2.x + m2.w - 22} ${m2.y + m2.h + 9} L ${m3.x + 24} ${m2.y + m2.h + 9} L ${m3.x + 24} ${m3.y}`}
            />
            {/* M3+ -> M4- */}
            <path d={`M ${m3.x + m3.w} ${m3.y + m3.h - 18} L ${m4.x} ${m4.y + 30}`} />
            {/* M4+ -> M5- */}
            <path
              d={`M ${m4.x + m4.w - 22} ${m4.y + m4.h} L ${m4.x + m4.w - 22} ${m4.y + m4.h + 9} L ${m5.x + 24} ${m4.y + m4.h + 9} L ${m5.x + 24} ${m5.y}`}
            />
            {/* M5+ -> B+ hatti */}
            <path
              d={`M ${m5.x + m5.w} ${m5.y + m5.h - 16} L ${m5.x + m5.w + 18} ${m5.y + m5.h - 16} L ${m5.x + m5.w + 18} 66 L 407 66 L 407 58`}
              stroke="#f87171"
              strokeWidth={2.5}
              strokeDasharray="6 3"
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
              {/* Modul kasasi */}
              <rect
                x={mg.x}
                y={mg.y}
                width={mg.w}
                height={mg.h}
                rx={8}
                fill="#0b1224"
                fillOpacity={0.92}
                stroke={activeModule === mod.index ? '#38bdf8' : '#334155'}
                strokeWidth={activeModule === mod.index ? 1.5 : 1}
              />

              {/* Modul basligi */}
              <text x={mg.x + 8} y={mg.y + 13} fill="#e2e8f0" fontSize={8.2} fontWeight={700}>
                {mod.name}
              </text>
              <text x={mg.x + 74} y={mg.y + 13} fill="#64748b" fontSize={7}>
                S{sFrom}–S{sTo}
              </text>

              {/* Kesinlesmemis Slave AFE karti: kesikli cizgi + "belirsiz" etiketi (PHY-001) */}
              {!mod.slaveAfeFinalized && (
                <g>
                  <rect
                    x={mg.x + mg.w - 64}
                    y={mg.y + 4}
                    width={58}
                    height={13}
                    rx={3}
                    fill="#1e293b"
                    fillOpacity={0.55}
                    stroke="#94a3b8"
                    strokeWidth={0.8}
                    strokeDasharray="3 2"
                  />
                  <text x={mg.x + mg.w - 35} y={mg.y + 12.6} textAnchor="middle" fill="#cbd5e1" fontSize={6.2}>
                    AFE belirsiz
                  </text>
                </g>
              )}

              {/* Seri-paralel nikel/bakir baralar (8P satir baralari + yilan atlamalar) */}
              <g>
                {mg.parallelBars.map((bar) => (
                  <line
                    key={bar.seriesGroup}
                    x1={bar.x1}
                    x2={bar.x2}
                    y1={bar.y}
                    y2={bar.y}
                    stroke="#d97706"
                    strokeOpacity={0.55}
                    strokeWidth={3.6}
                    strokeLinecap="round"
                  />
                ))}
                {mg.seriesJumpers.map((j, idx) => (
                  <path
                    key={idx}
                    d={`M ${j.x} ${j.y1} L ${j.x} ${j.y2}`}
                    stroke="#f59e0b"
                    strokeOpacity={0.85}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                  />
                ))}
              </g>

              {/* Yakinlastirinca satir (S) ve sutun (P) etiketleri */}
              {showCellText && (
                <g fill="#64748b" fontSize={5.5} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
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
              rx={8}
              fill="#0b1224"
              fillOpacity={0.92}
              stroke="#334155"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            <text x={246} y={m5.y + 15} fill="#e2e8f0" fontSize={8.2} fontWeight={700}>
              Master BMS · STM32F446RE
            </text>
            <text x={246} y={m5.y + 27} fill="#94a3b8" fontSize={6.8}>
              ADC 272,7 kSPS · 2727 örnek/blok (10 ms)
            </text>
            <text x={246} y={m5.y + 39} fill="#38bdf8" fontSize={6.8}>
              Koruma (20 ms): yalnız NTC okumaları gider
            </text>
            <text x={246} y={m5.y + 52} fill="#fbbf24" fontSize={6.6}>
              Tablo 2: Şarj 0–45 °C · Deşarj ≤ 60 °C
            </text>
            <text x={246} y={m5.y + 65} fill="#94a3b8" fontSize={6.3}>
              Kesikli çerçeveler: belirsiz / lab varsayımı
            </text>
            <text x={246} y={m5.y + 76} fill="#64748b" fontSize={6.1}>
              5 slave AFE (2d) · tutucu &amp; soğutma (varsayım)
            </text>
          </g>
        )}

        {/* 280 tekil Molicel P30B 18650 hucre (canli sicaklik haritasi) */}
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
                  stroke={isSnap ? '#38bdf8' : isHot ? '#fda4af' : isHover ? '#f8fafc' : '#1e293b'}
                  strokeWidth={isSnap ? 2.2 : isHot ? 1.6 : isHover ? 1.4 : 0.9}
                />
                {/* 18650 metal kapak / kutup merkezi */}
                <circle cx={cell.cx} cy={cell.cy} r={cell.r * 0.3} fill="#0f172a" fillOpacity={0.35} />
                {isHot && (
                  <circle
                    cx={cell.cx}
                    cy={cell.cy}
                    r={cell.r + 2.4}
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth={1.3}
                    strokeDasharray="2.5 2"
                  />
                )}
                {showCellText && (
                  <text
                    x={cell.cx}
                    y={cell.cy + 2.1}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize={4.8}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    pointerEvents="none"
                  >
                    {Math.round(tempC)}°
                  </text>
                )}
              </g>
            )
          })}
        </g>

        {/* Suruklenebilir fiziksel NTC problari */}
        <g>
          {placements.map((ntc, idx) => {
            const isDragging = dragNtc?.index === idx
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
                {/* NTC algilayici halkasi ve elmas baslik */}
                <circle r={isDragging ? 10.5 : 8.6} fill="#020617" fillOpacity={0.45} stroke="#38bdf8" strokeWidth={1.4} />
                <polygon points="0,-5.4 5.4,0 0,5.4 -5.4,0" fill="#a78bfa" stroke="#f8fafc" strokeWidth={1.1} />
                <rect x={6.5} y={-9.5} width={22} height={11} rx={3} fill="#020617" fillOpacity={0.88} stroke="#38bdf8" strokeWidth={0.75} />
                <text
                  x={17.5}
                  y={-2}
                  textAnchor="middle"
                  fill="#e0f2fe"
                  fontSize={6.2}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {tag}
                </text>
                <title>
                  {ntc.id} ({ntc.label})
                  {ntcT !== undefined ? ` — ${ntcT.toFixed(1)} °C` : ''}
                </title>
              </g>
            )
          })}
        </g>

        {/* Alt sicaklik renk haritasi skalasi */}
        <g transform={`translate(18, ${PACK_VIEW_H - 22})`}>
          <rect x={0} y={0} width={404} height={7} rx={3.5} fill="url(#tempScale)" stroke="#334155" strokeWidth={0.7} />
          {/* 45 C sarj OT ve 60 C desarj OT isaretleri */}
          <line x1={404 * (45 / 62)} y1={-2} x2={404 * (45 / 62)} y2={9} stroke="#fed7aa" strokeWidth={1.2} />
          <line x1={404 * (60 / 62)} y1={-2} x2={404 * (60 / 62)} y2={9} stroke="#fecdd3" strokeWidth={1.2} />
          <g fill="#94a3b8" fontSize={6.5} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
            <text x={0} y={16}>
              0 °C
            </text>
            <text x={404 * (25 / 62)} y={16} textAnchor="middle">
              25 °C
            </text>
            <text x={404 * (45 / 62)} y={16} textAnchor="middle" fill="#fdba74">
              45 °C (Şarj)
            </text>
            <text x={404} y={16} textAnchor="end" fill="#fda4af">
              60 °C (Deşarj)
            </text>
          </g>
        </g>
      </svg>

      <div className="pack-hud" role="status">
        {hudText}
      </div>
    </div>
  )
}
