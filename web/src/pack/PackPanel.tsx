import { useMemo, useState } from 'react'
import { CollapsibleBar } from '../components/CollapsibleBar'
import type { NtcPlacement, PackLayout, TelemetryFrame } from '../contracts/generated'
import { InfoTip } from '../help/InfoTip'
import {
  buildModuleSummaries,
  buildPackGeometry,
  cellLabel,
  FULL_PACK_VIEW,
  moduleViewBox,
  placementsEqual,
  type PackViewBox,
} from './packModel'
import { PackSvgView } from './PackSvgView'

interface Props {
  layout: PackLayout | null
  error: string | null
  placements: readonly NtcPlacement[]
  frame: TelemetryFrame | null
  disabled: boolean
  dirtyAfterRun: boolean
  onChangePlacements: (next: NtcPlacement[]) => void
  /** 'wide': tam ekran iki sutunlu duzen (sol/orta paket, sagda okumalar ve NTC tablosu). */
  layoutMode?: 'sidebar' | 'wide'
}

function fmtTemp(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

function fmtDelay(sec: number): string {
  if (sec < 1) return `${Math.round(sec * 1000)} ms`
  return `${sec.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} s`
}

type ChipKind = 'idle' | 'ok' | 'warn' | 'fault'

function statusChipInfo(frame: TelemetryFrame | null): { kind: ChipKind; text: string } {
  if (!frame) return { kind: 'idle', text: 'Hazır · koşu bekleniyor' }
  const prot = frame.protection
  const th = frame.thermal
  if (prot && !prot.contactorClosed) {
    switch (prot.fault) {
      case 'DischargeOt':
        return { kind: 'fault', text: 'Deşarj OT (≥ 60 °C) · AIR+ açık' }
      case 'ChargeOt':
        return { kind: 'fault', text: 'Şarj OT (≥ 45 °C) · AIR+ açık' }
      case 'ChargeUt':
        return { kind: 'fault', text: 'Şarj UT (< 0 °C) · AIR+ açık' }
      case 'CellOv':
        return { kind: 'fault', text: 'Aşırı gerilim (OV) · AIR+ açık' }
      case 'CellUv':
        return { kind: 'fault', text: 'Düşük gerilim (UV) · AIR+ açık' }
      case 'ChargeOc':
        return { kind: 'fault', text: 'Şarj OC · AIR+ açık' }
      default:
        return { kind: 'warn', text: 'Kontaktör açık (INIT)' }
    }
  }
  if (prot && prot.conditionAt_s !== null && prot.tripAt_s === null) {
    return { kind: 'fault', text: 'Eşik aşıldı · NTC henüz görmedi!' }
  }
  if (th && th.maxDelta_C >= 3.0) {
    return { kind: 'warn', text: `Kör nokta ΔT = +${fmtTemp(th.maxDelta_C)} °C` }
  }
  return { kind: 'ok', text: `Kontaktör kapalı · t = ${frame.t_s.toFixed(1)} s` }
}

/**
 * Sol bolme: 280 hucreli fiziksel batarya paketi (4x8S8P + 1x3S8P), canli hucre sicaklik
 * haritasi, suruklenebilir NTC sensorleri ve gercek-olculen sicaklik farki (PHY-001, PHY-002, SIM-008).
 * Gorsel dil: robot-kol-sanal-lab-main (koyu zemin, radyal tuval, monospaced okuma karolari).
 */
export function PackPanel({
  layout,
  error,
  placements,
  frame,
  disabled,
  dirtyAfterRun,
  onChangePlacements,
  layoutMode = 'sidebar',
}: Props) {
  const geom = useMemo(() => (layout ? buildPackGeometry(layout) : null), [layout])
  const [activeModule, setActiveModule] = useState<number | null>(null)
  const [view, setView] = useState<PackViewBox>(FULL_PACK_VIEW)

  const selectFocus = (moduleIndex: number | null) => {
    setActiveModule(moduleIndex)
    setView(moduleIndex === null || !geom ? FULL_PACK_VIEW : moduleViewBox(geom, moduleIndex))
  }
  const handleViewChange = (nextView: PackViewBox, nextModule: number | null) => {
    setView(nextView)
    setActiveModule(nextModule)
  }

  if (!layout) {
    return (
      <section className="pack-shell">
        <div className="pack-header">
          <div>
            <h2>Fiziksel Paket · 35S8P</h2>
            <p className="pack-sub">280 × Molicel P30B · 4×8S8P + 1×3S8P</p>
          </div>
        </div>
        <p className="pack-note">{error ? `Paket yerleşimi alınamadı: ${error}` : 'Paket yerleşimi sunucudan alınıyor…'}</p>
      </section>
    )
  }

  const thermal = frame?.thermal ?? null
  const prot = frame?.protection ?? null
  const chip = statusChipInfo(frame)
  const summaries = buildModuleSummaries(layout, placements, thermal)
  const underMinModules = summaries.filter((s) => s.underMinimum)
  const noCenterModules = summaries.filter((s) => !s.hasCenterNtc)
  const isDefaultPreset = placementsEqual(placements, layout.defaultNtcPlacements)
  const isEdgePreset = placementsEqual(placements, layout.edgeOnlyNtcPlacements)

  const hottestLabel = thermal ? cellLabel(layout, thermal.hottestCellIndex) : '—'
  let warmestNtcLabel = '—'
  if (thermal && thermal.ntcTemperatures_C.length > 0) {
    let bestIdx = 0
    for (let i = 1; i < thermal.ntcTemperatures_C.length; i++) {
      if (thermal.ntcTemperatures_C[i] > thermal.ntcTemperatures_C[bestIdx]) bestIdx = i
    }
    warmestNtcLabel = placements[bestIdx]?.id ?? `NTC-${bestIdx + 1}`
  }

  let otTileValue = 'Normal'
  let otTileSub = `Şarj 0–${layout.chargeTempMax_C} · Deşarj ≤ ${layout.dischargeTempMax_C} °C`
  let otTileTone: 'normal' | 'warn' | 'fault' = 'normal'
  if (prot) {
    const isThermalFault = prot.fault === 'DischargeOt' || prot.fault === 'ChargeOt' || prot.fault === 'ChargeUt'
    if (prot.conditionAt_s !== null && prot.tripAt_s !== null && isThermalFault) {
      const delay = prot.tripAt_s - prot.conditionAt_s
      otTileValue = `+${fmtDelay(delay)}`
      otTileSub = `Gerçek ${prot.conditionAt_s.toFixed(1)} s → NTC ${prot.tripAt_s.toFixed(1)} s`
      otTileTone = delay >= 5 ? 'fault' : delay >= 2 ? 'warn' : 'normal'
    } else if (prot.conditionAt_s !== null && prot.tripAt_s === null) {
      otTileValue = 'Algılanmadı!'
      otTileSub = `Gerçek aşım t = ${prot.conditionAt_s.toFixed(1)} s (kör nokta)`
      otTileTone = 'fault'
    } else if (prot.fault !== 'None') {
      otTileValue = prot.fault
      otTileSub = prot.tripAt_s !== null ? `Açma t = ${prot.tripAt_s.toFixed(2)} s` : ''
    }
  }

  const deltaTone: 'normal' | 'warn' | 'fault' =
    thermal && thermal.maxDelta_C >= 5 ? 'fault' : thermal && thermal.maxDelta_C >= 2 ? 'warn' : 'normal'

  const headerEl = (
    <header className="pack-header">
      <div className="pack-title-block">
        <h2>
          Fiziksel Paket · {layout.seriesCount}S{layout.parallelCount}P
        </h2>
        <p className="pack-sub">
          {layout.totalCells} × Molicel P30B · 4×8S8P + 1×3S8P
        </p>
      </div>
      <span className={`pack-chip pack-chip-${chip.kind}`} role="status">
        <span className="pack-chip-dot" />
        <span>{chip.text}</span>
      </span>
    </header>
  )

  const svgEl = (
    <PackSvgView
      layout={layout}
      geom={geom!}
      placements={placements}
      frame={frame}
      disabled={disabled}
      activeModule={activeModule}
      view={view}
      onViewChange={handleViewChange}
      onSelectFocus={selectFocus}
      onChangePlacements={onChangePlacements}
    />
  )

  const sideContent = (
    <>
      {headerEl}

      <div className="pack-tiles">
        <div className="pack-tile">
          <div className="pack-tile-label">Gerçek en sıcak</div>
          <div className="pack-tile-value">
            {fmtTemp(thermal?.trueMax_C)}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">{hottestLabel}</div>
        </div>
        <div className="pack-tile">
          <div className="pack-tile-label">
            NTC en sıcak <InfoTip termKey="NTC" />
          </div>
          <div className="pack-tile-value">
            {fmtTemp(thermal?.ntcMax_C)}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">{warmestNtcLabel} (kontrolcüye gider)</div>
        </div>
        <div className={`pack-tile pack-tile-${deltaTone}`}>
          <div className="pack-tile-label">
            Kör nokta ΔT <InfoTip termKey="DELTA_T" />
          </div>
          <div className="pack-tile-value">
            {thermal ? `${thermal.maxDelta_C >= 0 ? '+' : ''}${fmtTemp(thermal.maxDelta_C)}` : '—'}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">Gerçek maks − NTC maks</div>
        </div>
        <div className={`pack-tile pack-tile-${otTileTone}`}>
          <div className="pack-tile-label">
            OT algılama <InfoTip termKey="OT" />
          </div>
          <div className="pack-tile-value">{otTileValue}</div>
          <div className="pack-tile-sub">{otTileSub}</div>
        </div>
      </div>

      <CollapsibleBar
        title="NTC yerleşim deneyi"
        summary={`${placements.length} sensör · ${isDefaultPreset ? 'Merkez + Kenar' : isEdgePreset ? 'Yalnız Kenar' : 'Özel'}`}
        defaultOpen={layoutMode === 'wide'}
      >
        <div className="pack-preset-row">
          <button
            type="button"
            disabled={disabled}
            className={`pack-pill ${isDefaultPreset ? 'active' : ''}`}
            onClick={() => onChangePlacements([...layout.defaultNtcPlacements])}
          >
            Rapor: Merkez + Kenar
          </button>
          <button
            type="button"
            disabled={disabled}
            className={`pack-pill ${isEdgePreset ? 'active' : ''}`}
            onClick={() => onChangePlacements([...layout.edgeOnlyNtcPlacements])}
          >
            Yanlış: Yalnız Kenar
          </button>
        </div>
        <p className="pack-hint">
          {disabled
            ? 'Koşu sürerken NTC konumları kilitli. Durdurunca sürükleyebilirsin.'
            : 'Paketteki mor elmas NTC problarını istediğin hücreye sürükle; OT koruması yalnız bu ölçümleri görür.'}
        </p>
        {dirtyAfterRun && !disabled && (
          <p className="pack-alert pack-alert-sky">
            NTC konumu değişti. Yeni yerleşimin OT algılama gecikmesine etkisini görmek için Canlı Koşuyu yeniden başlat.
          </p>
        )}
        {underMinModules.length > 0 && (
          <p className="pack-alert pack-alert-amber">
            Ara rapor Tablo 2 uyarısı: {underMinModules.map((m) => `M${m.moduleIndex + 1}`).join(', ')} modülünde{' '}
            {layout.minNtcPerModule}'den az NTC var.
          </p>
        )}
        {noCenterModules.length > 0 && underMinModules.length === 0 && (
          <p className="pack-alert pack-alert-amber">
            Merkez NTC yok ({noCenterModules.map((m) => `M${m.moduleIndex + 1}`).join(', ')}): sıcak merkez hücrelerde geç OT
            algılaması / kör nokta oluşabilir.
          </p>
        )}
      </CollapsibleBar>

      <CollapsibleBar
        title="Modül sıcaklık ve kör nokta tablosu"
        summary={thermal ? `Maks ΔT +${fmtTemp(thermal.maxDelta_C)} °C` : '5 modül'}
        defaultOpen={layoutMode === 'wide'}
      >
        <table className="pack-table">
          <thead>
            <tr>
              <th>Modül</th>
              <th>Gerçek</th>
              <th>NTC</th>
              <th>ΔT</th>
              <th>Sensör</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => (
              <tr
                key={s.moduleIndex}
                className={activeModule === s.moduleIndex ? 'selected' : undefined}
                onClick={() => selectFocus(activeModule === s.moduleIndex ? null : s.moduleIndex)}
                title="Modüle yakınlaşmak için tıkla"
              >
                <td>
                  <strong>M{s.moduleIndex + 1}</strong>
                  <span className="pack-muted"> {s.moduleIndex === 4 ? '3S8P' : '8S8P'}</span>
                </td>
                <td className="num">{fmtTemp(s.trueMax_C)}°</td>
                <td className="num">{fmtTemp(s.ntcMax_C)}°</td>
                <td className={`num ${s.delta_C !== null && s.delta_C >= 3 ? 'pack-delta-hot' : ''}`}>
                  {s.delta_C !== null ? `${s.delta_C >= 0 ? '+' : ''}${fmtTemp(s.delta_C)}°` : '—'}
                </td>
                <td className="num">
                  <span className={s.underMinimum || !s.hasCenterNtc ? 'pack-delta-warn' : ''}>
                    {s.ntcCount}
                    {!s.hasCenterNtc ? ' ⚠' : ''}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CollapsibleBar>

      <details className="pack-assumption">
        <summary>
          <span className="pack-tag-assumption">Lab varsayımı</span> Termal model &amp; ara rapor sınırları
        </summary>
        <ul>
          <li>
            <strong>Ara rapor (30.11.2026):</strong> 35S8P (280 × P30B), 4×8S8P + 1×3S8P, modül başına ≥ 2 NTC (merkez + kenar),
            şarj 0–45 °C, deşarj ≤ 60 °C, 100 A sigorta, 0,33 mΩ şönt / AMC3302, 5×1 MΩ / 62 kΩ / AMC3311.
          </li>
          <li>
            <strong>Lab varsayımı (raporda yok):</strong> Hücre ısıl sığası {layout.thermalAssumptions.cellThermalCap_JperK} J/K,
            yanal iletkenlik {layout.thermalAssumptions.cellToCellConductance_WperK} W/K, iç/kenar taşınım{' '}
            {layout.thermalAssumptions.ambientBaseConductance_WperK} / {layout.thermalAssumptions.ambientEdgeConductance_WperK} W/K,
            polarizasyon+bara ısı direnci {(layout.thermalAssumptions.cellThermalExtraResistance_Ohm * 1000).toFixed(1)} mΩ, NTC
            zaman sabiti {layout.thermalAssumptions.ntcTimeConstant_s} s, bara/tutucu geometrisi ve sıcak nokta senaryo çarpanı.
          </li>
          <li>
            <strong>Belirsiz (kesikli çizgi):</strong> 5 slave kartındaki AFE entegresi henüz seçilmedi (Faz 2d).
          </li>
        </ul>
      </details>
    </>
  )

  if (layoutMode === 'wide') {
    return (
      <section className="pack-shell pack-shell-wide">
        <div className="pack-wide-canvas">{svgEl}</div>
        <div className="pack-wide-side">{sideContent}</div>
      </section>
    )
  }

  return (
    <section className="pack-shell">
      {headerEl}
      {svgEl}
      <div className="pack-tiles">
        <div className="pack-tile">
          <div className="pack-tile-label">Gerçek en sıcak</div>
          <div className="pack-tile-value">
            {fmtTemp(thermal?.trueMax_C)}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">{hottestLabel}</div>
        </div>
        <div className="pack-tile">
          <div className="pack-tile-label">
            NTC en sıcak <InfoTip termKey="NTC" />
          </div>
          <div className="pack-tile-value">
            {fmtTemp(thermal?.ntcMax_C)}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">{warmestNtcLabel} (kontrolcüye gider)</div>
        </div>
        <div className={`pack-tile pack-tile-${deltaTone}`}>
          <div className="pack-tile-label">
            Kör nokta ΔT <InfoTip termKey="DELTA_T" />
          </div>
          <div className="pack-tile-value">
            {thermal ? `${thermal.maxDelta_C >= 0 ? '+' : ''}${fmtTemp(thermal.maxDelta_C)}` : '—'}
            <span className="pack-tile-unit">°C</span>
          </div>
          <div className="pack-tile-sub">Gerçek maks − NTC maks</div>
        </div>
        <div className={`pack-tile pack-tile-${otTileTone}`}>
          <div className="pack-tile-label">
            OT algılama <InfoTip termKey="OT" />
          </div>
          <div className="pack-tile-value">{otTileValue}</div>
          <div className="pack-tile-sub">{otTileSub}</div>
        </div>
      </div>

      <div className="pack-card">
        <div className="pack-card-head">
          <span className="pack-section-label">NTC yerleşim deneyi ({placements.length} sensör)</span>
        </div>
        <div className="pack-preset-row">
          <button
            type="button"
            disabled={disabled}
            className={`pack-pill ${isDefaultPreset ? 'active-violet' : ''}`}
            onClick={() => onChangePlacements([...layout.defaultNtcPlacements])}
          >
            Rapor: Merkez + Kenar
          </button>
          <button
            type="button"
            disabled={disabled}
            className={`pack-pill ${isEdgePreset ? 'active-amber' : ''}`}
            onClick={() => onChangePlacements([...layout.edgeOnlyNtcPlacements])}
          >
            Yanlış: Yalnız Kenar
          </button>
        </div>
        <p className="pack-hint">
          {disabled
            ? 'Koşu sürerken NTC konumları kilitli. Durdurunca sürükleyebilirsin.'
            : 'Üstteki pakette mor elmas NTC problarını istediğin hücreye sürükle; OT koruması yalnız bu ölçümleri görür.'}
        </p>
        {dirtyAfterRun && !disabled && (
          <p className="pack-alert pack-alert-sky">
            NTC konumu değişti. Yeni yerleşimin OT algılama gecikmesine etkisini görmek için ortadan koşuyu yeniden başlat.
          </p>
        )}
        {underMinModules.length > 0 && (
          <p className="pack-alert pack-alert-amber">
            Ara rapor Tablo 2 uyarısı: {underMinModules.map((m) => `M${m.moduleIndex + 1}`).join(', ')} modülünde{' '}
            {layout.minNtcPerModule}'den az NTC var.
          </p>
        )}
        {noCenterModules.length > 0 && underMinModules.length === 0 && (
          <p className="pack-alert pack-alert-amber">
            Merkez NTC yok ({noCenterModules.map((m) => `M${m.moduleIndex + 1}`).join(', ')}): sıcak merkez hücrelerde geç OT
            algılaması / kör nokta oluşabilir.
          </p>
        )}
      </div>

      <div className="pack-card">
        <div className="pack-card-head">
          <span className="pack-section-label">Modül sıcaklık ve kör nokta tablosu</span>
        </div>
        <table className="pack-table">
          <thead>
            <tr>
              <th>Modül</th>
              <th>Gerçek</th>
              <th>NTC</th>
              <th>ΔT</th>
              <th>Sensör</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => (
              <tr
                key={s.moduleIndex}
                className={activeModule === s.moduleIndex ? 'selected' : undefined}
                onClick={() => selectFocus(activeModule === s.moduleIndex ? null : s.moduleIndex)}
                title="Modüle yakınlaşmak için tıkla"
              >
                <td>
                  <strong>M{s.moduleIndex + 1}</strong>
                  <span className="pack-muted"> {s.moduleIndex === 4 ? '3S8P' : '8S8P'}</span>
                </td>
                <td className="num">{fmtTemp(s.trueMax_C)}°</td>
                <td className="num">{fmtTemp(s.ntcMax_C)}°</td>
                <td className={`num ${s.delta_C !== null && s.delta_C >= 3 ? 'pack-delta-hot' : ''}`}>
                  {s.delta_C !== null ? `${s.delta_C >= 0 ? '+' : ''}${fmtTemp(s.delta_C)}°` : '—'}
                </td>
                <td className="num">
                  <span className={s.underMinimum || !s.hasCenterNtc ? 'pack-delta-warn' : ''}>
                    {s.ntcCount}
                    {!s.hasCenterNtc ? ' ⚠' : ''}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="pack-assumption">
        <summary>
          <span className="pack-tag-assumption">Lab varsayımı</span> Termal model &amp; ara rapor sınırları
        </summary>
        <ul>
          <li>
            <strong>Ara rapor (30.11.2026):</strong> 35S8P (280 × P30B), 4×8S8P + 1×3S8P, modül başına ≥ 2 NTC (merkez + kenar),
            şarj 0–45 °C, deşarj ≤ 60 °C, 100 A sigorta, 0,33 mΩ şönt / AMC3302, 5×1 MΩ / 62 kΩ / AMC3311.
          </li>
          <li>
            <strong>Lab varsayımı (raporda yok):</strong> Hücre ısıl sığası {layout.thermalAssumptions.cellThermalCap_JperK} J/K,
            yanal iletkenlik {layout.thermalAssumptions.cellToCellConductance_WperK} W/K, iç/kenar taşınım{' '}
            {layout.thermalAssumptions.ambientBaseConductance_WperK} / {layout.thermalAssumptions.ambientEdgeConductance_WperK} W/K,
            polarizasyon+bara ısı direnci {(layout.thermalAssumptions.cellThermalExtraResistance_Ohm * 1000).toFixed(1)} mΩ, NTC
            zaman sabiti {layout.thermalAssumptions.ntcTimeConstant_s} s, bara/tutucu geometrisi ve sıcak nokta senaryo çarpanı.
          </li>
          <li>
            <strong>Belirsiz (kesikli çizgi):</strong> 5 slave kartındaki AFE entegresi henüz seçilmedi (Faz 2d).
          </li>
        </ul>
      </details>
    </section>
  )
}
