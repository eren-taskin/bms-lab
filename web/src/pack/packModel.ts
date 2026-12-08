import type { ModuleLayout, NtcPlacement, PackLayout, ThermalValues } from '../contracts/generated'

export interface CellGeom {
  cellIndex: number
  moduleIndex: number
  seriesGroup: number
  localRow: number
  parallelCol: number
  isEdge: boolean
  cx: number
  cy: number
  r: number
}

export interface ModuleGeom {
  module: ModuleLayout
  x: number
  y: number
  w: number
  h: number
  gridX: number
  gridY: number
  pitchX: number
  pitchY: number
  /** Her seri grup (8P satir) icin yatay paralel bara cizgisi. */
  parallelBars: { seriesGroup: number; x1: number; x2: number; y: number }[]
  /** Ardisik seri gruplar arasi yilan (serpentine) baglanti baralari. */
  seriesJumpers: { x: number; y1: number; y2: number; side: 'left' | 'right' }[]
}

export interface PackGeometry {
  viewWidth: number
  viewHeight: number
  modules: ModuleGeom[]
  cells: CellGeom[]
}

export interface ModuleThermalSummary {
  moduleIndex: number
  name: string
  trueMax_C: number | null
  hottestCellLabel: string | null
  ntcCount: number
  ntcMax_C: number | null
  delta_C: number | null
  hasCenterNtc: boolean
  underMinimum: boolean
}

export const PACK_VIEW_W = 440
export const PACK_VIEW_H = 604

export interface PackViewBox {
  x: number
  y: number
  w: number
  h: number
}

export const FULL_PACK_VIEW: PackViewBox = { x: 0, y: 0, w: PACK_VIEW_W, h: PACK_VIEW_H }
export const MIN_PACK_ZOOM = 1
export const MAX_PACK_ZOOM = 4.5

export function clampPackView(vb: PackViewBox): PackViewBox {
  const w = Math.max(PACK_VIEW_W / MAX_PACK_ZOOM, Math.min(PACK_VIEW_W / MIN_PACK_ZOOM, vb.w))
  const h = (w / PACK_VIEW_W) * PACK_VIEW_H
  const x = Math.max(-16, Math.min(PACK_VIEW_W - w + 16, vb.x))
  const y = Math.max(-16, Math.min(PACK_VIEW_H - h + 16, vb.y))
  return { x, y, w, h }
}

export function moduleViewBox(geom: PackGeometry, modIdx: number): PackViewBox {
  const mg = geom.modules[modIdx]
  if (!mg) return FULL_PACK_VIEW
  const pad = 16
  const targetW = Math.max(mg.w + pad * 2, ((mg.h + pad * 2) * PACK_VIEW_W) / PACK_VIEW_H)
  const targetH = (targetW / PACK_VIEW_W) * PACK_VIEW_H
  const cx = mg.x + mg.w / 2
  const cy = mg.y + mg.h / 2
  return clampPackView({ x: cx - targetW / 2, y: cy - targetH / 2, w: targetW, h: targetH })
}

/**
 * 4 x 8S8P + 1 x 3S8P (280 hucre) icin 2B ustten gorunum geometrisi.
 * M1..M4 iki sutun x iki satir, M5 (3S8P) sol altta; ustte HV olcum/guvenlik hatti,
 * sag altta Master BMS / belirsiz parca aciklamasi yer alir (PHY-001).
 */
export function buildPackGeometry(layout: PackLayout): PackGeometry {
  const modW = 186
  const leftX = 18
  const rightX = 236
  const topOffset = 74
  const rowGap = 18
  const headerH = 22
  const padX = 14
  const padBottom = 10
  const pitchX = 21.5
  const pitchY = 18.5
  const cellR = 7.4

  const modules: ModuleGeom[] = []
  const cells: CellGeom[] = []

  const slots: { x: number; y: number }[] = [
    { x: leftX, y: topOffset },
    { x: rightX, y: topOffset },
    { x: leftX, y: topOffset + headerH + 8 * pitchY + padBottom + rowGap },
    { x: rightX, y: topOffset + headerH + 8 * pitchY + padBottom + rowGap },
    { x: leftX, y: topOffset + 2 * (headerH + 8 * pitchY + padBottom + rowGap) },
  ]

  layout.modules.forEach((mod, idx) => {
    const pos = slots[idx] ?? { x: leftX, y: topOffset + idx * 185 }
    const h = headerH + mod.seriesCount * pitchY + padBottom
    const gridX = pos.x + padX + cellR
    const gridY = pos.y + headerH + pitchY * 0.5

    const parallelBars: ModuleGeom['parallelBars'] = []
    const seriesJumpers: ModuleGeom['seriesJumpers'] = []

    for (let r = 0; r < mod.seriesCount; r++) {
      const cy = gridY + r * pitchY
      const xFirst = gridX
      const xLast = gridX + (mod.parallelCount - 1) * pitchX
      parallelBars.push({
        seriesGroup: mod.firstSeriesGroup + r,
        x1: xFirst - cellR * 0.75,
        x2: xLast + cellR * 0.75,
        y: cy,
      })

      if (r + 1 < mod.seriesCount) {
        const side: 'left' | 'right' = r % 2 === 0 ? 'right' : 'left'
        const jx = side === 'right' ? xLast + cellR * 0.92 : xFirst - cellR * 0.92
        seriesJumpers.push({ x: jx, y1: cy, y2: cy + pitchY, side })
      }

      for (let c = 0; c < mod.parallelCount; c++) {
        const cx = gridX + c * pitchX
        const cellIndex = mod.firstCellIndex + r * mod.parallelCount + c
        cells.push({
          cellIndex,
          moduleIndex: mod.index,
          seriesGroup: mod.firstSeriesGroup + r,
          localRow: r,
          parallelCol: c,
          isEdge: isEdgeCell(mod, r, c),
          cx,
          cy,
          r: cellR,
        })
      }
    }

    modules.push({
      module: mod,
      x: pos.x,
      y: pos.y,
      w: modW,
      h,
      gridX,
      gridY,
      pitchX,
      pitchY,
      parallelBars,
      seriesJumpers,
    })
  })

  return { viewWidth: PACK_VIEW_W, viewHeight: PACK_VIEW_H, modules, cells }
}

export function isEdgeCell(mod: ModuleLayout, localRow: number, parallelCol: number): boolean {
  return (
    localRow === 0 ||
    localRow === mod.seriesCount - 1 ||
    parallelCol === 0 ||
    parallelCol === mod.parallelCount - 1
  )
}

export function cellIndexOf(layout: PackLayout, moduleIndex: number, localRow: number, parallelCol: number): number {
  const mod = layout.modules[moduleIndex]
  if (!mod) return 0
  return mod.firstCellIndex + localRow * mod.parallelCount + parallelCol
}

export function cellLabel(layout: PackLayout, cellIndex: number): string {
  for (const mod of layout.modules) {
    if (cellIndex >= mod.firstCellIndex && cellIndex < mod.firstCellIndex + mod.cellCount) {
      const local = cellIndex - mod.firstCellIndex
      const row = Math.floor(local / mod.parallelCount)
      const col = local % mod.parallelCount
      const s = mod.firstSeriesGroup + row + 1
      return `M${mod.index + 1} · S${String(s).padStart(2, '0')} · P${col + 1}`
    }
  }
  return `#${cellIndex + 1}`
}

/** Verilen SVG (x, y) noktasina en yakin hucreyi bulur (NTC surukle-birak icin). */
export function findNearestCell(geom: PackGeometry, x: number, y: number): CellGeom | null {
  let best: CellGeom | null = null
  let bestD2 = Infinity
  for (const c of geom.cells) {
    const dx = c.cx - x
    const dy = c.cy - y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      best = c
    }
  }
  return best
}

interface ColorStop {
  t: number
  rgb: [number, number, number]
}

const TEMP_STOPS: ColorStop[] = [
  { t: 0, rgb: [37, 99, 235] },     // 0 C: soguk mavi (sarj alt siniri)
  { t: 18, rgb: [14, 165, 233] },   // 18 C: serin camgobegi
  { t: 25, rgb: [16, 185, 129] },   // 25 C: oda sicakligi zumrut
  { t: 36, rgb: [234, 179, 8] },    // 36 C: ilik sari
  { t: 45, rgb: [249, 115, 22] },   // 45 C: sarj OT siniri turuncu
  { t: 55, rgb: [239, 68, 68] },    // 55 C: yuksek sicaklik kirmizi
  { t: 62, rgb: [225, 29, 72] },    // >=60 C: desarj OT koyu kirmizi
]

/** Hucre sicakligini (C) koyu zeminli muhendislik isi haritasi rengine cevirir. */
export function temperatureColor(tempC: number): string {
  if (!Number.isFinite(tempC)) return '#334155'
  if (tempC <= TEMP_STOPS[0].t) {
    const [r, g, b] = TEMP_STOPS[0].rgb
    return `rgb(${r}, ${g}, ${b})`
  }
  const last = TEMP_STOPS[TEMP_STOPS.length - 1]
  if (tempC >= last.t) {
    const [r, g, b] = last.rgb
    return `rgb(${r}, ${g}, ${b})`
  }
  for (let i = 0; i < TEMP_STOPS.length - 1; i++) {
    const a = TEMP_STOPS[i]
    const b = TEMP_STOPS[i + 1]
    if (tempC >= a.t && tempC <= b.t) {
      const f = (tempC - a.t) / (b.t - a.t)
      const r = Math.round(a.rgb[0] + f * (b.rgb[0] - a.rgb[0]))
      const g = Math.round(a.rgb[1] + f * (b.rgb[1] - a.rgb[1]))
      const bl = Math.round(a.rgb[2] + f * (b.rgb[2] - a.rgb[2]))
      return `rgb(${r}, ${g}, ${bl})`
    }
  }
  return '#10b981'
}

/** Modul bazinda gercek en sicak hucre, NTC olcumu ve kor nokta farki (PHY-002). */
export function buildModuleSummaries(
  layout: PackLayout,
  placements: readonly NtcPlacement[],
  thermal: ThermalValues | null,
): ModuleThermalSummary[] {
  return layout.modules.map((mod) => {
    const modNtcs = placements
      .map((p, i) => ({ placement: p, index: i }))
      .filter((x) => x.placement.moduleIndex === mod.index)

    const hasCenterNtc = modNtcs.some((x) => !isEdgeCell(mod, x.placement.localRow, x.placement.parallelCol))

    let trueMax: number | null = null
    let hottestCell: number | null = null
    if (thermal && thermal.cellTemperatures_C.length >= mod.firstCellIndex + mod.cellCount) {
      for (let i = mod.firstCellIndex; i < mod.firstCellIndex + mod.cellCount; i++) {
        const v = thermal.cellTemperatures_C[i]
        if (trueMax === null || v > trueMax) {
          trueMax = v
          hottestCell = i
        }
      }
    }

    let ntcMax: number | null = null
    if (thermal) {
      for (const item of modNtcs) {
        const v = thermal.ntcTemperatures_C[item.index]
        if (v !== undefined && (ntcMax === null || v > ntcMax)) {
          ntcMax = v
        }
      }
    }

    return {
      moduleIndex: mod.index,
      name: mod.name,
      trueMax_C: trueMax,
      hottestCellLabel: hottestCell !== null ? cellLabel(layout, hottestCell) : null,
      ntcCount: modNtcs.length,
      ntcMax_C: ntcMax,
      delta_C: trueMax !== null && ntcMax !== null ? trueMax - ntcMax : null,
      hasCenterNtc,
      underMinimum: modNtcs.length < layout.minNtcPerModule,
    }
  })
}

export function shortNtcTag(p: NtcPlacement): string {
  return p.id.replace(/^M/, '')
}

export function placementsEqual(a: readonly NtcPlacement[], b: readonly NtcPlacement[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].id !== b[i].id ||
      a[i].moduleIndex !== b[i].moduleIndex ||
      a[i].localRow !== b[i].localRow ||
      a[i].parallelCol !== b[i].parallelCol
    ) {
      return false
    }
  }
  return true
}
