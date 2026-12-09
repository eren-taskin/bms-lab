import { InfoTip } from '../help/InfoTip'
import { OWNER_META, SYSTEM_BLOCKS, type BlockOwner, type SystemBlockInfo } from './systemBlocks'
import type { SignalPathKind, SignalSnapshot, SignalTraceStep } from './signalMath'

export type MapViewMode = 'physical' | 'signal' | 'comm' | 'role'

interface Props {
  viewMode: MapViewMode
  signalPath: SignalPathKind
  snapshot: SignalSnapshot
  trace: readonly SignalTraceStep[]
  activeStepIndex: number
  selectedBlockId: string
  highlightedBlockIds?: readonly string[]
  onSelectBlock: (blockId: string) => void
  onSelectStep?: (stepIndex: number) => void
  taskCountsByBlock?: Readonly<Record<string, { done: number; total: number }>>
  /** Haberlesme kipinde secili paket ID ve tiklama geri cagirimi. */
  activeCommFrameId?: string
  activeCommLabel?: string
  onSelectCommLink?: (link: 'slave_to_master' | 'master_to_vehicle') => void
}

interface NodeRect {
  id: string
  x: number
  y: number
  w: number
  h: number
}

/**
 * Duzlemsel (sifir kablo kesisimi) dik acili grid koordinatlari.
 * Her kutu icerigine gore genislik alir; kutular arasinda temiz kablo koridorlari birakilir.
 */
const NODES: Record<string, NodeRect> = {
  // HV Ust Guc Hatti (soldan saga)
  cells: { id: 'cells', x: 28, y: 74, w: 132, h: 68 },
  modules: { id: 'modules', x: 178, y: 74, w: 136, h: 68 },
  busbar: { id: 'busbar', x: 332, y: 74, w: 126, h: 68 },
  shunt: { id: 'shunt', x: 476, y: 74, w: 134, h: 68 },

  // HV Orta & Alt Guc + Algilama
  fuse: { id: 'fuse', x: 332, y: 178, w: 126, h: 64 },
  divider: { id: 'divider', x: 476, y: 178, w: 134, h: 68 },
  contactor: { id: 'contactor', x: 332, y: 266, w: 126, h: 68 },
  load_charger: { id: 'load_charger', x: 332, y: 358, w: 126, h: 64 },

  ntc: { id: 'ntc', x: 28, y: 256, w: 132, h: 68 },
  slave_afe: { id: 'slave_afe', x: 178, y: 256, w: 136, h: 74 },

  // Izolasyon Bariyeri (orta kolon: ust analog, alt haberlesme; ortadaki y=300 koridoru kontaktor komutuna acik)
  analog_iso: { id: 'analog_iso', x: 648, y: 108, w: 136, h: 86 },
  comm_iso: { id: 'comm_iso', x: 648, y: 346, w: 136, h: 68 },

  // LV Master & Yazilim (sag kolon)
  adc_dma: { id: 'adc_dma', x: 822, y: 74, w: 148, h: 72 },
  rtos_tasks: { id: 'rtos_tasks', x: 822, y: 172, w: 148, h: 72 },
  mcu_master: { id: 'mcu_master', x: 822, y: 268, w: 148, h: 76 },
  can_vehicle: { id: 'can_vehicle', x: 990, y: 268, w: 142, h: 76 },
}

interface WireDef {
  id: string
  d: string
  kind: 'power' | 'analog' | 'digital' | 'control' | 'uncertain'
  paths?: SignalPathKind[]
}

/**
 * Tum baglantilar dik acili, kutularin arkasindan gecen ve birbirini kesmeyen (planar) yollardir.
 */
const WIRES: readonly WireDef[] = [
  // Ana HV seri guc hatti: cells -> modules -> busbar -> shunt -> fuse -> contactor -> load
  { id: 'w-cells-mod', d: 'M 160 108 L 178 108', kind: 'power', paths: ['current', 'voltage'] },
  { id: 'w-mod-bus', d: 'M 314 108 L 332 108', kind: 'power', paths: ['current', 'voltage'] },
  { id: 'w-bus-shunt', d: 'M 458 108 L 476 108', kind: 'power', paths: ['current'] },
  { id: 'w-shunt-fuse', d: 'M 522 142 L 522 160 L 395 160 L 395 178', kind: 'power' },
  { id: 'w-fuse-cont', d: 'M 395 242 L 395 266', kind: 'power' },
  { id: 'w-cont-load', d: 'M 395 334 L 395 358', kind: 'power' },

  // Bolucu hatti (bara/sont ust kolundan dik iner)
  { id: 'w-bara-div', d: 'M 552 142 L 552 178', kind: 'analog', paths: ['voltage'] },

  // Sont & bolucu -> AMC izole yukselticiler
  { id: 'w-shunt-amc', d: 'M 610 108 L 628 108 L 628 134 L 648 134', kind: 'analog', paths: ['current'] },
  { id: 'w-div-amc', d: 'M 610 212 L 628 212 L 628 172 L 648 172', kind: 'analog', paths: ['voltage'] },

  // NTC & Moduller -> Slave -> alt koridordan Izolasyon -> Master
  { id: 'w-cells-ntc', d: 'M 94 142 L 94 256', kind: 'analog', paths: ['temperature'] },
  { id: 'w-ntc-slave', d: 'M 160 290 L 178 290', kind: 'analog', paths: ['temperature'] },
  { id: 'w-mod-slave', d: 'M 246 142 L 246 256', kind: 'uncertain', paths: ['voltage'] },
  { id: 'w-slave-ciso', d: 'M 246 330 L 246 438 L 716 438 L 716 414', kind: 'uncertain', paths: ['temperature'] },
  { id: 'w-ciso-mcu', d: 'M 784 380 L 896 380 L 896 344', kind: 'uncertain', paths: ['temperature'] },

  // AMC -> ADC/DMA -> RTOS -> Master -> CAN
  { id: 'w-amc-adc', d: 'M 784 150 L 802 150 L 802 110 L 822 110', kind: 'digital', paths: ['current', 'voltage'] },
  { id: 'w-adc-rtos', d: 'M 896 146 L 896 172', kind: 'digital', paths: ['current', 'voltage'] },
  { id: 'w-rtos-mcu', d: 'M 896 244 L 896 268', kind: 'digital', paths: ['current', 'voltage'] },
  { id: 'w-mcu-can', d: 'M 970 306 L 990 306', kind: 'uncertain' },

  // Koruma geri beslemesi: Master -> Kontaktor (y=300 temiz bos koridordan dumduz)
  { id: 'w-mcu-cont', d: 'M 822 300 L 458 300', kind: 'control', paths: ['current', 'voltage', 'temperature'] },
]

function fmt(v: number, digits = 1): string {
  return v.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function liveReadoutFor(id: string, s: SignalSnapshot): { line1: string; line2?: string; tone?: 'ok' | 'warn' | 'fault' } {
  switch (id) {
    case 'cells':
      return {
        line1: `${fmt(s.inputs.cellVoltage_V, 2)} V/hücre`,
        line2: `SOC ≈ %${fmt(s.estimatedSoc_pct, 0)} (vars.)`,
        tone: s.fault === 'CellOv' || s.fault === 'CellUv' ? 'fault' : 'ok',
      }
    case 'modules':
      return {
        line1: `${fmt(s.packVoltage_V, 1)} V · ${fmt(s.inputs.packCurrent_A, 1)} A`,
        line2: '4×8S8P + 1×3S8P',
        tone: 'ok',
      }
    case 'busbar':
      return {
        line1: `${fmt(Math.abs(s.packPower_kW), 2)} kW`,
        line2: s.inputs.packCurrent_A < -0.5 ? '← Şarj akımı' : s.inputs.packCurrent_A > 0.5 ? 'Deşarj →' : 'Boşta',
      }
    case 'shunt':
      return {
        line1: `${fmt(s.shuntVoltage_mV, 2)} mV`,
        line2: '0,33 mΩ Kelvin',
      }
    case 'divider':
      return {
        line1: `${fmt(s.dividerOut_V, 2)} V`,
        line2: `k = ${s.dividerRatio.toFixed(4)}`,
        tone: s.amc3311Saturated ? 'fault' : 'ok',
      }
    case 'analog_iso':
      return {
        line1: `I: ${fmt(s.amc3302Out_V, 2)} V`,
        line2: `V: ${fmt(s.amc3311Out_V, 2)} V`,
        tone: s.currentSaturated || s.amc3311Saturated ? 'fault' : 'ok',
      }
    case 'ntc':
      return {
        line1: `NTC ${fmt(s.ntcMeasured_C, 1)} °C`,
        line2: s.blindSpotDelta_C > 0.1 ? `ΔT +${fmt(s.blindSpotDelta_C, 1)} °C` : 'Gerçekle eşit',
        tone: s.blindSpotMissedOt ? 'fault' : s.blindSpotDelta_C >= 3 ? 'warn' : 'ok',
      }
    case 'slave_afe':
      return {
        line1: '5 kart · 35 grup',
        line2: 'AFE seçilmedi',
      }
    case 'comm_iso':
      return {
        line1: 'HV ╎ LV izolasyon',
        line2: 'Veri aktarım hattı',
      }
    case 'fuse':
      return {
        line1: s.fuseBlown ? 'ATTI (≥100 A)' : '100 A · Sağlam',
        line2: 'Donanım katmanı',
        tone: s.fuseBlown ? 'fault' : 'ok',
      }
    case 'contactor':
      return {
        line1: s.contactorClosed ? 'AIR+ · KAPALI' : 'AIR+ · AÇIK',
        line2: s.fault === 'None' ? 'İletimde' : s.fault,
        tone: s.contactorClosed ? 'ok' : 'fault',
      }
    case 'load_charger':
      return {
        line1: s.inputs.packCurrent_A < -0.5 ? `Şarj ${fmt(-s.inputs.packCurrent_A, 1)} A` : `Yük ${fmt(s.inputs.packCurrent_A, 1)} A`,
        line2: '270 µF DC-link',
      }
    case 'adc_dma':
      return {
        line1: `I: ${s.currentAdcCode} · V: ${s.voltageAdcCode}`,
        line2: '2727 örnek / 10 ms',
        tone: s.currentSaturated || s.amc3311Saturated ? 'fault' : 'ok',
      }
    case 'rtos_tasks':
      return {
        line1: `I: ${fmt(s.measuredCurrent_A, 1)} A`,
        line2: `V: ${fmt(s.measuredPackVoltage_V, 1)} V`,
        tone: Math.abs(s.currentError_A) >= 0.8 ? 'warn' : 'ok',
      }
    case 'mcu_master':
      return {
        line1: s.fault === 'None' ? 'READY' : `FAULT · ${s.fault}`,
        line2: `VDDA ${fmt(s.inputs.vdda_V, 2)} V`,
        tone: s.fault !== 'None' ? 'fault' : s.blindSpotMissedOt ? 'warn' : 'ok',
      }
    case 'can_vehicle':
      return {
        line1: '100 ms (taslak)',
        line2: 'VCU / Gösterge',
      }
    default:
      return { line1: '' }
  }
}

function shortValueForBox(text: string): string {
  // Uzun degerlerin (orn. "129,5 V (3,70 V/hucre)") kutudan tasmamasini saglar.
  const paren = text.indexOf(' (')
  if (paren > 0 && text.length > 18) return text.slice(0, paren)
  return text
}

function ownerStroke(owner: BlockOwner): string {
  return OWNER_META[owner].color
}

/**
 * Ana ekranin interaktif SVG Sistem Haritasi:
 * - Soft pastel HV / Izolasyon / LV bolgeleri ve sade Apple basliklar
 * - Ince yumusak kenarlikli, hafif golgeli bloklar, SF Pro tabular-nums sayilar
 * - Dik acili, kutularin arkasindan gecen, birbirini kesmeyen yollar
 */
const COMM_BLOCK_IDS = new Set(['ntc', 'modules', 'slave_afe', 'comm_iso', 'mcu_master', 'can_vehicle', 'contactor'])
const COMM_WIRE_IDS = new Set(['w-mod-slave', 'w-ntc-slave', 'w-slave-ciso', 'w-ciso-mcu', 'w-mcu-can', 'w-mcu-cont'])

export function SystemMapSvg({
  viewMode,
  signalPath,
  snapshot,
  trace,
  activeStepIndex,
  selectedBlockId,
  highlightedBlockIds,
  onSelectBlock,
  onSelectStep,
  taskCountsByBlock,
  activeCommFrameId,
  activeCommLabel,
  onSelectCommLink,
}: Props) {
  const activeStep = trace[activeStepIndex] ?? trace[0]
  const traceBlockIds = new Set(trace.map((t) => t.blockId))
  const powerFlowing = snapshot.contactorClosed && !snapshot.fuseBlown && Math.abs(snapshot.inputs.packCurrent_A) > 0.5
  const isCharging = snapshot.inputs.packCurrent_A < -0.5
  const blockMap = new Map<string, SystemBlockInfo>(SYSTEM_BLOCKS.map((b) => [b.id, b]))

  function isNodeDimmed(id: string): boolean {
    if (highlightedBlockIds && highlightedBlockIds.length > 0) return !highlightedBlockIds.includes(id)
    if (viewMode === 'signal') return !traceBlockIds.has(id)
    if (viewMode === 'comm') return !COMM_BLOCK_IDS.has(id)
    return false
  }

  return (
    <div className="sysmap-canvas-wrap">
      <svg
        viewBox="0 0 1160 462"
        className="sysmap-svg"
        role="img"
        aria-label="BMS Sistem Haritası: yüksek gerilim güç hattı, izolasyon bariyeri ve STM32 kontrol mimarisi"
      >
        <defs>
          <pattern id="sysmap-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="var(--sys-grid)" strokeWidth="0.8" />
          </pattern>
          <filter id="sysmap-card-shadow" x="-8%" y="-8%" width="116%" height="124%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.08" />
          </filter>
        </defs>

        {/* Hafif teknik izgara */}
        <rect x="0" y="0" width="1160" height="462" fill="url(#sysmap-grid)" />

        {/* Soft pastel HV, Izolasyon ve LV bolgeleri */}
        <rect x="16" y="14" width="606" height="436" rx="16" fill="var(--sys-hv-bg)" stroke="var(--sys-hv-stroke)" strokeWidth="1" />
        <text x="30" y="38" className="sysmap-zone-title sysmap-zone-hv">
          Yüksek Gerilim (HV · 87,5–147 V)
        </text>
        <text x="30" y="54" className="sysmap-zone-sub">
          Batarya paketi, baralar, sensörler, 100 A sigorta ve kontaktör
        </text>

        <rect x="636" y="14" width="160" height="436" rx="16" fill="var(--sys-iso-bg)" stroke="var(--sys-iso-stroke)" strokeDasharray="5 5" strokeWidth="1" />
        <text x="716" y="38" textAnchor="middle" className="sysmap-zone-title sysmap-zone-iso">
          İzolasyon Sınırı
        </text>
        <text x="716" y="54" textAnchor="middle" className="sysmap-zone-sub">
          HV ╎ LV Güvenlik Duvarı
        </text>

        <rect x="810" y="14" width="334" height="436" rx="16" fill="var(--sys-lv-bg)" stroke="var(--sys-lv-stroke)" strokeWidth="1" />
        <text x="824" y="38" className="sysmap-zone-title sysmap-zone-lv">
          Düşük Gerilim &amp; Yazılım (LV · 3,3 V)
        </text>
        <text x="824" y="54" className="sysmap-zone-sub">
          STM32F446RE (hedef) · ADC/DMA · FreeRTOS · CAN
        </text>

        {/* Tum kablolar bloklarin ARKASINDA cizilir (dik acili, sifir kesisim) */}
        <g className="sysmap-wires">
          {WIRES.map((w) => {
            const onActivePath = viewMode === 'signal' && Boolean(w.paths?.includes(signalPath))
            const onCommPath = viewMode === 'comm' && COMM_WIRE_IDS.has(w.id)
            const dimmed = (viewMode === 'signal' && !onActivePath) || (viewMode === 'comm' && !onCommPath)
            let stroke = 'var(--c-86868b)'
            let strokeWidth = 1.8
            let dash: string | undefined

            if (w.kind === 'power') {
              stroke = powerFlowing ? (isCharging ? 'var(--wire-charge)' : 'var(--wire-discharge)') : 'var(--c-86868b)'
              strokeWidth = 3.4
            } else if (w.kind === 'analog') {
              stroke = 'var(--wire-analog)'
              strokeWidth = 1.8
            } else if (w.kind === 'digital') {
              stroke = 'var(--wire-digital)'
              strokeWidth = 2
            } else if (w.kind === 'control') {
              stroke = snapshot.contactorClosed ? 'var(--tone-ok-stroke)' : 'var(--tone-fault-stroke)'
              strokeWidth = 1.9
              dash = '5 4'
            } else if (w.kind === 'uncertain') {
              stroke = 'var(--c-86868b)'
              strokeWidth = 1.5
              dash = '4 4'
            }

            if (onActivePath) {
              stroke = 'var(--wire-active)'
              strokeWidth = w.kind === 'power' ? 4 : 2.8
            } else if (onCommPath) {
              stroke = w.id === 'w-mcu-can' ? 'var(--wire-charge)' : 'var(--wire-analog)'
              strokeWidth = 2.8
            }

            const animatePower = viewMode === 'physical' && w.kind === 'power' && powerFlowing
            const animateFlow = animatePower || onActivePath || onCommPath
            const flowClass = animatePower
              ? isCharging
                ? 'sysmap-wire-flow-rev'
                : 'sysmap-wire-flow'
              : onActivePath || onCommPath
                ? 'sysmap-wire-signal'
                : ''

            return (
              <g key={w.id} opacity={dimmed ? 0.16 : 0.92}>
                <path
                  d={w.d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={dash}
                />
                {animateFlow && (
                  <path
                    d={w.d}
                    fill="none"
                    stroke="var(--wire-pulse)"
                    strokeWidth={onActivePath || onCommPath ? 2 : 1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="6 14"
                    className={flowClass}
                  />
                )}
              </g>
            )
          })}
        </g>

        {/* Haberlesme kipinde iki hat uzerinde tiklanabilir canli paket rozetleri */}
        {viewMode === 'comm' && (
          <g>
            <g
              transform="translate(432, 427)"
              className="sysmap-node"
              role="button"
              tabIndex={0}
              aria-label="Slave → Master paketini incele"
              onClick={() => onSelectCommLink?.('slave_to_master')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectCommLink?.('slave_to_master')
                }
              }}
            >
              <rect
                x="0"
                y="0"
                width="172"
                height="22"
                rx="11"
                fill={activeCommFrameId?.startsWith('slv-') ? 'var(--c-1d1d1f)' : 'var(--sys-node-fill)'}
                stroke="var(--owner-shared)"
                strokeWidth="1.2"
              />
              <text
                x="86"
                y="14.5"
                textAnchor="middle"
                className={`sysmap-comm-pill ${activeCommFrameId?.startsWith('slv-') ? 'active' : ''}`}
              >
                {activeCommFrameId?.startsWith('slv-') && activeCommLabel ? activeCommLabel : 'SLV-01..05 · 8 bayt (tıkla)'}
              </text>
            </g>

            <g
              transform="translate(944, 240)"
              className="sysmap-node"
              role="button"
              tabIndex={0}
              aria-label="Master → Araç CAN paketini incele"
              onClick={() => onSelectCommLink?.('master_to_vehicle')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectCommLink?.('master_to_vehicle')
                }
              }}
            >
              <rect
                x="0"
                y="0"
                width="180"
                height="22"
                rx="11"
                fill={activeCommFrameId?.startsWith('can-') ? 'var(--c-1d1d1f)' : 'var(--sys-node-fill)'}
                stroke="var(--wire-charge)"
                strokeWidth="1.2"
              />
              <text
                x="90"
                y="14.5"
                textAnchor="middle"
                className={`sysmap-comm-pill ${activeCommFrameId?.startsWith('can-') ? 'active' : ''}`}
              >
                {activeCommFrameId?.startsWith('can-') && activeCommLabel ? activeCommLabel : 'CAN 0x180..183 · 100 ms'}
              </text>
            </g>
          </g>
        )}

        {/* Kontaktor komut etiketi: y=300 bos koridoru uzerinde kendi temiz hapinda */}
        <g transform="translate(556, 288)" opacity={viewMode === 'signal' ? 0.95 : 0.88}>
          <rect
            x="0"
            y="0"
            width="170"
            height="22"
            rx="11"
            fill="var(--sys-node-fill)"
            stroke="var(--border-soft)"
            strokeWidth="0.9"
          />
          <text x="85" y="14.5" textAnchor="middle" className="sysmap-wire-label">
            Kontaktör komutu (AIR+)
          </text>
        </g>

        {/* Bloklar */}
        {Object.values(NODES).map((node) => {
          const info = blockMap.get(node.id)
          if (!info) return null
          const isSelected = selectedBlockId === node.id
          const isSignalActive = viewMode === 'signal' && activeStep?.blockId === node.id
          const stepMatch = viewMode === 'signal' ? trace.find((t) => t.blockId === node.id) : undefined
          const dimmed = isNodeDimmed(node.id)
          const readout = liveReadoutFor(node.id, snapshot)
          const uncertain = info.provenance === 'uncertain'
          const taskCount = taskCountsByBlock?.[node.id]
          const titleLabel = node.id === 'contactor' ? 'Kontaktör' : info.shortName
          const valueLabel = stepMatch ? shortValueForBox(stepMatch.valueText) : readout.line1

          let borderColor = 'var(--border-soft)'
          let fillColor = 'var(--sys-node-fill)'
          if (viewMode === 'role') {
            borderColor = ownerStroke(info.owner)
            fillColor =
              info.owner === 'embedded'
                ? 'var(--owner-embedded-bg)'
                : info.owner === 'shared'
                  ? 'var(--owner-shared-bg)'
                  : 'var(--owner-hardware-bg)'
          } else if (isSignalActive) {
            borderColor = 'var(--wire-active)'
            fillColor = 'var(--sys-node-active)'
          } else if (readout.tone === 'fault') {
            borderColor = 'var(--tone-fault-stroke)'
            fillColor = 'var(--tone-fault-bg)'
          } else if (readout.tone === 'warn') {
            borderColor = 'var(--tone-warn-stroke)'
            fillColor = 'var(--tone-warn-bg)'
          } else if (isSelected) {
            borderColor = 'var(--border-strong)'
            fillColor = 'var(--sys-node-selected)'
          }

          return (
            <g
              key={node.id}
              className="sysmap-node"
              opacity={dimmed ? 0.24 : 1}
              onClick={() => {
                onSelectBlock(node.id)
                if (stepMatch && onSelectStep) onSelectStep(stepMatch.index)
              }}
              role="button"
              tabIndex={0}
              aria-label={`${info.title} bloğunu incele`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectBlock(node.id)
                  if (stepMatch && onSelectStep) onSelectStep(stepMatch.index)
                }
              }}
            >
              {/* Secili veya aktif sinyal adimi ince odak halkasi */}
              {(isSelected || isSignalActive) && (
                <rect
                  x={node.x - 3.5}
                  y={node.y - 3.5}
                  width={node.w + 7}
                  height={node.h + 7}
                  rx="14"
                  fill="none"
                  stroke={isSignalActive ? 'var(--wire-active)' : 'var(--border-strong)'}
                  strokeWidth={isSignalActive ? 1.8 : 1.2}
                />
              )}

              {/* Ana blok karti (ince yumusak kenarlik + hafif golge) */}
              <rect
                x={node.x}
                y={node.y}
                width={node.w}
                height={node.h}
                rx="11"
                fill={fillColor}
                stroke={borderColor}
                strokeWidth={isSelected || isSignalActive || viewMode === 'role' ? 1.5 : 1}
                strokeDasharray={uncertain ? '5 4' : undefined}
                filter="url(#sysmap-card-shadow)"
              />

              {/* Ust ince sahiplik seridi */}
              <rect
                x={node.x + 10}
                y={node.y + 3}
                width={node.w - 20}
                height="2.5"
                rx="1.25"
                fill={ownerStroke(info.owner)}
                opacity={viewMode === 'role' ? 0.95 : 0.6}
              />

              {/* Blok basligi */}
              <text x={node.x + 10} y={node.y + 22} className="sysmap-node-title">
                {titleLabel}
              </text>

              {/* Kontaktor mekanik anahtar sembolu (sag ust boslukta, basliktan ayri) */}
              {node.id === 'contactor' && (
                <g transform={`translate(${node.x + node.w - 28}, ${node.y + 11})`}>
                  <circle cx="0" cy="8" r="2.2" fill="var(--c-6e6e73)" />
                  <circle cx="16" cy="8" r="2.2" fill="var(--c-6e6e73)" />
                  <line
                    x1="2"
                    y1="8"
                    x2="14"
                    y2={snapshot.contactorClosed ? 8 : 1}
                    stroke={snapshot.contactorClosed ? 'var(--tone-ok-stroke)' : 'var(--tone-fault-stroke)'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* Canli okuma satirlari (SF Pro tabular-nums) */}
              <text
                x={node.x + 10}
                y={node.y + 39}
                className={`sysmap-node-val ${readout.tone ? `tone-${readout.tone}` : ''}`}
              >
                {valueLabel}
              </text>
              {readout.line2 && (
                <text x={node.x + 10} y={node.y + 54} className="sysmap-node-sub">
                  {viewMode === 'role' ? OWNER_META[info.owner].short : readout.line2}
                </text>
              )}

              {/* Sinyal adimi sira numarasi */}
              {stepMatch && (
                <g transform={`translate(${node.x + node.w - 8}, ${node.y - 2})`}>
                  <circle
                    r="10"
                    fill={isSignalActive ? 'var(--c-1d1d1f)' : 'var(--sys-node-fill)'}
                    stroke="var(--border-strong)"
                    strokeWidth="1.1"
                  />
                  <text y="3.5" textAnchor="middle" className={`sysmap-step-badge ${isSignalActive ? 'active' : ''}`}>
                    {stepMatch.index + 1}
                  </text>
                </g>
              )}

              {/* Rol gorunumunde gorev sayisi rozeti */}
              {viewMode === 'role' && taskCount && taskCount.total > 0 && (
                <g transform={`translate(${node.x + node.w - 36}, ${node.y - 9})`}>
                  <rect width="34" height="16" rx="8" fill="var(--sys-node-fill)" stroke={ownerStroke(info.owner)} strokeWidth="1" />
                  <text x="17" y="11" textAnchor="middle" className="sysmap-role-count">
                    {taskCount.done}/{taskCount.total}
                  </text>
                </g>
              )}

              {/* Belirsiz / taslak rozeti */}
              {uncertain && !stepMatch && viewMode !== 'role' && (
                <g transform={`translate(${node.x + node.w - 50}, ${node.y - 8})`}>
                  <rect width="48" height="15" rx="7.5" fill="var(--sys-node-fill)" stroke="var(--c-86868b)" strokeDasharray="3 2" strokeWidth="0.9" />
                  <text x="24" y="10.2" textAnchor="middle" className="sysmap-uncertain-tag">
                    belirsiz
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>

      {/* Esnek HTML alt lejant seridi (hicbir ekran genisliginde kesilmez) */}
      <div className="sysmap-legend-bar">
        {viewMode === 'role' ? (
          <>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: OWNER_META.embedded.color }} />
              Benim işim (Kontrol &amp; Gömülü)
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: OWNER_META.shared.color }} />
              Ortak arayüz (Donanım + Gömülü)
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: OWNER_META.hardware.color }} />
              Donanım / Mekanik ekibi
            </span>
            <span className="legend-hint">· İncelemek için bir bloğa tıkla</span>
          </>
        ) : (
          <>
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--wire-discharge)' }} />
              Güç hattı (deşarj +A)
            </span>
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--wire-charge)' }} />
              Şarj (−A) / Dijital
            </span>
            <span className="legend-item">
              <span className="legend-line thin" style={{ background: 'var(--wire-analog)' }} />
              Analog algılama
            </span>
            <span className="legend-item">
              <span className="legend-line dashed" />
              Belirsiz / raporda tanımsız
            </span>
            <span className="legend-hint">· İncelemek için bir bloğa tıkla</span>
          </>
        )}
      </div>

      {/* Hizli kisaltma bilgi balonlari */}
      <div className="sysmap-quick-tips">
        <span className="pack-muted">Hızlı terimler:</span>
        <InfoTip termKey="35S8P" label="35S8P" />
        <InfoTip termKey="SHUNT" label="Şönt" />
        <InfoTip termKey="AMC3302" label="AMC3302" />
        <InfoTip termKey="AMC3311" label="AMC3311" />
        <InfoTip termKey="AFE" label="AFE" />
        <InfoTip termKey="NTC" label="NTC" />
        <InfoTip termKey="AIR" label="AIR+" />
        <InfoTip termKey="FUSE" label="100 A Sigorta" />
      </div>
    </div>
  )
}
