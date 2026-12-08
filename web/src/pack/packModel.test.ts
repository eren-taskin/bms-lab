import { describe, expect, it } from 'vitest'
import type { NtcPlacement, PackLayout, ThermalValues } from '../contracts/generated'
import {
  buildModuleSummaries,
  buildPackGeometry,
  cellLabel,
  findNearestCell,
  placementsEqual,
  temperatureColor,
} from './packModel'

function sampleLayout(): PackLayout {
  const seriesCounts = [8, 8, 8, 8, 3]
  const modules = []
  let firstSeries = 0
  let firstCell = 0
  for (let i = 0; i < seriesCounts.length; i++) {
    const s = seriesCounts[i]
    modules.push({
      index: i,
      name: `M${i + 1} (${s}S8P)`,
      seriesCount: s,
      parallelCount: 8,
      firstSeriesGroup: firstSeries,
      firstCellIndex: firstCell,
      cellCount: s * 8,
      slaveAfeFinalized: false,
    })
    firstSeries += s
    firstCell += s * 8
  }
  const defaultNtcPlacements: NtcPlacement[] = modules.flatMap((m) => [
    { id: `M${m.index + 1}-M`, label: `M${m.index + 1} Merkez`, moduleIndex: m.index, localRow: Math.floor((m.seriesCount - 1) / 2), parallelCol: 3 },
    { id: `M${m.index + 1}-K`, label: `M${m.index + 1} Kenar`, moduleIndex: m.index, localRow: 0, parallelCol: 0 },
  ])
  const edgeOnlyNtcPlacements: NtcPlacement[] = modules.flatMap((m) => [
    { id: `M${m.index + 1}-M`, label: `M${m.index + 1} Kenar-2`, moduleIndex: m.index, localRow: m.seriesCount - 1, parallelCol: 7 },
    { id: `M${m.index + 1}-K`, label: `M${m.index + 1} Kenar-1`, moduleIndex: m.index, localRow: 0, parallelCol: 0 },
  ])
  return {
    totalCells: 280,
    seriesCount: 35,
    parallelCount: 8,
    minNtcPerModule: 2,
    chargeTempMin_C: 0,
    chargeTempMax_C: 45,
    dischargeTempMax_C: 60,
    modules,
    defaultNtcPlacements,
    edgeOnlyNtcPlacements,
    thermalAssumptions: {
      cellThermalCap_JperK: 45,
      cellToCellConductance_WperK: 0.18,
      ambientBaseConductance_WperK: 0.035,
      ambientEdgeConductance_WperK: 0.22,
      cellThermalExtraResistance_Ohm: 0.0165,
      ntcTimeConstant_s: 1.5,
      sourceNote: 'Lab varsayimi',
    },
  }
}

describe('packModel geometry @REQ-PHY-001', () => {
  it('lays out all 280 cells across 4x8S8P + 1x3S8P modules with busbars and unfinalized slave AFEs', () => {
    const layout = sampleLayout()
    const geom = buildPackGeometry(layout)

    expect(geom.modules).toHaveLength(5)
    expect(geom.cells).toHaveLength(280)
    expect(geom.modules.map((m) => m.module.seriesCount)).toEqual([8, 8, 8, 8, 3])
    expect(geom.modules.every((m) => m.module.slaveAfeFinalized === false)).toBe(true)
    expect(geom.modules[0].parallelBars).toHaveLength(8)
    expect(geom.modules[0].seriesJumpers).toHaveLength(7)
    expect(geom.modules[4].parallelBars).toHaveLength(3)
    expect(geom.modules[4].seriesJumpers).toHaveLength(2)
    expect(cellLabel(layout, 64 + 3 * 8 + 3)).toBe('M2 · S12 · P4')
  })

  it('snaps drag coordinates to the nearest cell @REQ-PHY-002', () => {
    const geom = buildPackGeometry(sampleLayout())
    const target = geom.cells[91]
    const found = findNearestCell(geom, target.cx + 1.5, target.cy - 1.2)
    expect(found?.cellIndex).toBe(91)
  })
})

describe('packModel thermal summaries @REQ-PHY-002', () => {
  it('computes true-vs-NTC delta per module and flags missing center or <2 NTCs', () => {
    const layout = sampleLayout()
    const cells = new Array<number>(280).fill(30)
    // M2 merkezinde 62 C sicak nokta (cell 64 + 3*8 + 3 = 91)
    cells[91] = 62.0
    const ntcTemps = [30, 29, 51.5, 49.0, 30, 29, 30, 29, 30, 29]
    const thermal: ThermalValues = {
      trueMax_C: 62.0,
      trueMin_C: 30.0,
      hottestCellIndex: 91,
      ntcMax_C: 51.5,
      ntcMin_C: 29.0,
      maxDelta_C: 10.5,
      ntcTemperatures_C: ntcTemps,
      cellTemperatures_C: cells,
    }

    const edgeSummaries = buildModuleSummaries(layout, layout.edgeOnlyNtcPlacements, thermal)
    expect(edgeSummaries[1].trueMax_C).toBe(62.0)
    expect(edgeSummaries[1].ntcMax_C).toBe(51.5)
    expect(edgeSummaries[1].delta_C).toBeCloseTo(10.5, 5)
    expect(edgeSummaries[1].hasCenterNtc).toBe(false)
    expect(edgeSummaries[1].underMinimum).toBe(false)

    // M2'deki bir NTC'yi M1'e tasi -> M2'de 1 NTC kalir (underMinimum = true)
    const moved = layout.defaultNtcPlacements.map((n) => (n.id === 'M2-K' ? { ...n, moduleIndex: 0 } : n))
    const movedSummaries = buildModuleSummaries(layout, moved, thermal)
    expect(movedSummaries[1].underMinimum).toBe(true)
    expect(movedSummaries[0].ntcCount).toBe(3)
    expect(placementsEqual(layout.defaultNtcPlacements, moved)).toBe(false)
  })

  it('maps temperatures smoothly across cold, ambient, charge-OT and discharge-OT ranges', () => {
    const c0 = temperatureColor(-5)
    const c25 = temperatureColor(25)
    const c45 = temperatureColor(45)
    const c65 = temperatureColor(65)
    expect([c0, c25, c45, c65].every((c) => c.startsWith('rgb('))).toBe(true)
    expect(new Set([c0, c25, c45, c65]).size).toBe(4)
  })
})
