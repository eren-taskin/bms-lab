import type { ProtectionFault } from '../contracts/generated'
import { REPORT_CONSTANTS, type SignalSnapshot } from './signalMath'

export type CommLinkKind = 'slave_to_master' | 'master_to_vehicle'
export type FieldProvenance = 'report' | 'assumption' | 'proposal'

export interface FrameField {
  byteRange: string
  byteIndices: number[]
  name: string
  rawHex: string
  formula: string
  physicalValue: string
  provenance: FieldProvenance
}

export interface CommFrame {
  id: string
  frameIdHex: string
  name: string
  link: CommLinkKind
  directionLabel: string
  period_ms: number
  periodNote: string
  dlc: number
  bytes: number[]
  hexBytes: string[]
  summary: string
  fields: FrameField[]
}

function clampInt(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(v)))
}

function u16LE(v: number): [number, number] {
  const n = clampInt(v, 0, 0xffff)
  return [n & 0xff, (n >> 8) & 0xff]
}

function i16LE(v: number): [number, number] {
  const clamped = clampInt(v, -32768, 32767)
  const u = clamped < 0 ? 0x10000 + clamped : clamped
  return [u & 0xff, (u >> 8) & 0xff]
}

function hexByte(b: number): string {
  return (b & 0xff).toString(16).toUpperCase().padStart(2, '0')
}

function crc8(bytes: readonly number[]): number {
  let crc = 0
  for (const b of bytes) {
    crc ^= b & 0xff
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff
    }
  }
  return crc
}

function faultBitmask(fault: ProtectionFault, fuseBlown: boolean): number {
  let mask = 0
  if (fault === 'CellOv') mask |= 1 << 0
  if (fault === 'CellUv') mask |= 1 << 1
  if (fault === 'ChargeOc') mask |= 1 << 2
  if (fault === 'ChargeOt') mask |= 1 << 3
  if (fault === 'ChargeUt') mask |= 1 << 4
  if (fault === 'DischargeOt') mask |= 1 << 5
  if (fuseBlown) mask |= 1 << 6
  return mask
}

function makeHex(bytes: number[]): string[] {
  return bytes.map(hexByte)
}

/**
 * Canli SignalSnapshot degerlerinden Slave -> Master ve Master -> Arac CAN taslak cerceveleri uretir.
 * Kural (GEMINI.md #2 ve #3): Ara raporda yalniz 5 slave kart ve 100 ms CAN periyodu tanimlidir;
 * mesaj ID'leri ve bayt yerlesimi "Lab onerisi (raporda tanimsiz)" olarak acikca etiketlenir.
 */
export function buildCommFrames(snap: SignalSnapshot, aliveCounter = 0): CommFrame[] {
  const c = REPORT_CONSTANTS
  const alive = aliveCounter & 0x0f
  const vMax_mV = clampInt(snap.cellMax_V * 1000, 0, 5000)
  const vMin_mV = clampInt(snap.cellMin_V * 1000, 0, 5000)
  const ntcHotRaw = clampInt((snap.ntcMeasured_C + 40) * 2, 0, 255) // 0.5 C/bit, -40 C ofset
  const ntcEdgeRaw = clampInt((Math.max(-40, snap.ntcMeasured_C - 2.5) + 40) * 2, 0, 255)

  // 1) Slave M1..M4 -> Master (8S8P modul ozet taslagi)
  const slv1Payload = [...u16LE(vMax_mV), ...u16LE(vMin_mV), ntcHotRaw, ntcEdgeRaw, (0x01 << 4) | alive]
  const slv1Bytes = [...slv1Payload, crc8(slv1Payload)]
  const slv1Hex = makeHex(slv1Bytes)

  // 2) Slave M5 -> Master (3S8P son modul taslagi)
  const slv5Payload = [...u16LE(vMax_mV), ...u16LE(vMin_mV), ntcHotRaw, ntcEdgeRaw, (0x05 << 4) | alive]
  const slv5Bytes = [...slv5Payload, crc8(slv5Payload)]
  const slv5Hex = makeHex(slv5Bytes)

  // 3) CAN 0x180 BMS_PackStatus (Master -> Arac VCU)
  const vPackRaw = u16LE(snap.measuredPackVoltage_V * 10) // 0.1 V/bit
  const iPackRaw = i16LE(snap.measuredCurrent_A * 10) // 0.1 A/bit, isaretli
  const socRaw = clampInt(snap.estimatedSoc_pct * 2, 0, 200) // 0.5 %/bit
  const stateByte = snap.fault !== 'None' ? 2 : 1 // 0=INIT, 1=READY, 2=FAULT
  const contactorByte = snap.contactorClosed ? 1 : 0
  const can180Bytes = [...vPackRaw, ...iPackRaw, socRaw, stateByte, contactorByte, alive]
  const can180Hex = makeHex(can180Bytes)

  // 4) CAN 0x181 BMS_Limits (Master -> Motor Surucu / Sarj Cihazi)
  const allowCharge = snap.contactorClosed && !snap.fuseBlown && snap.ntcMeasured_C >= c.chargeTempMin_C && snap.ntcMeasured_C < c.chargeTempMax_C
  const allowDischarge = snap.contactorClosed && !snap.fuseBlown && snap.ntcMeasured_C < c.dischargeTempMax_C
  const ccl_A = allowCharge ? c.chargeOcTrip_A : 0 // 72 A rapor ust siniri
  const dcl_A = allowDischarge ? 90 : 0 // Lab onerisi: 100 A donanim sigortasinin altinda yazilim limiti
  const can181Bytes = [
    ...u16LE(ccl_A * 10),
    ...u16LE(dcl_A * 10),
    ...u16LE(c.seriesCount * c.cellMax_V * 10), // 147.0 V
    ...u16LE(c.seriesCount * c.cellMin_V * 10), // 87.5 V
  ]
  const can181Hex = makeHex(can181Bytes)

  // 5) CAN 0x182 BMS_CellExtremes (Master -> Arac VCU)
  const deltaV_mV = Math.max(0, vMax_mV - vMin_mV)
  const can182Bytes = [...u16LE(vMax_mV), ...u16LE(vMin_mV), ...u16LE(deltaV_mV), 1, 5]
  const can182Hex = makeHex(can182Bytes)

  // 6) CAN 0x183 BMS_ThermalFaults (Master -> Arac VCU / Gosterge)
  const mask = faultBitmask(snap.fault, snap.fuseBlown)
  const blindSpotFlag = snap.blindSpotMissedOt ? 1 : 0
  const ntcCold_C = Math.round(snap.ntcMeasured_C - 2.5)
  const can183Bytes = [
    clampInt(snap.ntcMeasured_C + 40, 0, 255),
    clampInt(ntcCold_C + 40, 0, 255),
    mask,
    snap.fuseBlown ? 1 : 0,
    blindSpotFlag,
    snap.amc3311Saturated || snap.currentSaturated ? 1 : 0,
    0,
    alive,
  ]
  const can183Hex = makeHex(can183Bytes)

  return [
    {
      id: 'slv-m1',
      frameIdHex: 'SLV-01..04',
      name: 'Slave M1–M4 Modül Paketi',
      link: 'slave_to_master',
      directionLabel: '5× Slave (AFE) → İzolasyon → Master MCU',
      period_ms: 10,
      periodNote: 'Ölçüm göreviyle eşzamanlı (10 ms taslak · AFE seçilmedi)',
      dlc: 8,
      bytes: slv1Bytes,
      hexBytes: slv1Hex,
      summary: `V_maks ${snap.cellMax_V.toFixed(2)} V · NTC ${snap.ntcMeasured_C.toFixed(1)} °C · CRC 0x${slv1Hex[7]}`,
      fields: [
        {
          byteRange: 'B0–B1',
          byteIndices: [0, 1],
          name: 'Modül en yüksek grup gerilimi',
          rawHex: `${slv1Hex[0]} ${slv1Hex[1]}`,
          formula: 'u16 LE × 1 mV/bit',
          physicalValue: `${(vMax_mV / 1000).toFixed(3)} V`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B2–B3',
          byteIndices: [2, 3],
          name: 'Modül en düşük grup gerilimi',
          rawHex: `${slv1Hex[2]} ${slv1Hex[3]}`,
          formula: 'u16 LE × 1 mV/bit',
          physicalValue: `${(vMin_mV / 1000).toFixed(3)} V`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B4',
          byteIndices: [4],
          name: 'Merkez NTC sıcaklığı',
          rawHex: slv1Hex[4],
          formula: '(u8 × 0,5) − 40 °C',
          physicalValue: `${(ntcHotRaw * 0.5 - 40).toFixed(1)} °C`,
          provenance: 'report',
        },
        {
          byteRange: 'B5',
          byteIndices: [5],
          name: 'Kenar NTC sıcaklığı',
          rawHex: slv1Hex[5],
          formula: '(u8 × 0,5) − 40 °C',
          physicalValue: `${(ntcEdgeRaw * 0.5 - 40).toFixed(1)} °C`,
          provenance: 'assumption',
        },
        {
          byteRange: 'B6',
          byteIndices: [6],
          name: 'Slave ID + canlılık sayacı',
          rawHex: slv1Hex[6],
          formula: 'üst 4 bit: modül, alt 4 bit: sayaç',
          physicalValue: `Modül 1 · sayaç ${alive}`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B7',
          byteIndices: [7],
          name: 'CRC-8 veri bütünlüğü',
          rawHex: slv1Hex[7],
          formula: 'CRC-8 (polinom 0x07)',
          physicalValue: `0x${slv1Hex[7]} (geçerli)`,
          provenance: 'proposal',
        },
      ],
    },
    {
      id: 'slv-m5',
      frameIdHex: 'SLV-05',
      name: 'Slave M5 (3S8P) Modül Paketi',
      link: 'slave_to_master',
      directionLabel: 'Slave 5 (3S8P) → İzolasyon → Master MCU',
      period_ms: 10,
      periodNote: 'Son 3 seri grup (S33–S35) + 2 NTC (taslak)',
      dlc: 8,
      bytes: slv5Bytes,
      hexBytes: slv5Hex,
      summary: `3S8P · S33–S35 · NTC ${snap.ntcMeasured_C.toFixed(1)} °C · CRC 0x${slv5Hex[7]}`,
      fields: [
        {
          byteRange: 'B0–B1',
          byteIndices: [0, 1],
          name: 'S33–S35 maks. grup gerilimi',
          rawHex: `${slv5Hex[0]} ${slv5Hex[1]}`,
          formula: 'u16 LE × 1 mV/bit',
          physicalValue: `${(vMax_mV / 1000).toFixed(3)} V`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B2–B3',
          byteIndices: [2, 3],
          name: 'S33–S35 min. grup gerilimi',
          rawHex: `${slv5Hex[2]} ${slv5Hex[3]}`,
          formula: 'u16 LE × 1 mV/bit',
          physicalValue: `${(vMin_mV / 1000).toFixed(3)} V`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B4–B5',
          byteIndices: [4, 5],
          name: 'M5 Merkez / Kenar NTC',
          rawHex: `${slv5Hex[4]} ${slv5Hex[5]}`,
          formula: '(u8 × 0,5) − 40 °C',
          physicalValue: `${(ntcHotRaw * 0.5 - 40).toFixed(1)} / ${(ntcEdgeRaw * 0.5 - 40).toFixed(1)} °C`,
          provenance: 'report',
        },
        {
          byteRange: 'B6–B7',
          byteIndices: [6, 7],
          name: 'Modül 5 + sayaç + CRC-8',
          rawHex: `${slv5Hex[6]} ${slv5Hex[7]}`,
          formula: 'ID=5, sayaç, CRC-8',
          physicalValue: `Modül 5 · sayaç ${alive} · 0x${slv5Hex[7]}`,
          provenance: 'proposal',
        },
      ],
    },
    {
      id: 'can-180',
      frameIdHex: '0x180',
      name: 'BMS_PackStatus',
      link: 'master_to_vehicle',
      directionLabel: 'Master MCU → CAN → Araç (VCU / Gösterge)',
      period_ms: c.canPeriod_ms,
      periodNote: 'Periyot 100 ms (Ara rapor IP12) · ID/bayt düzeni lab önerisi',
      dlc: 8,
      bytes: can180Bytes,
      hexBytes: can180Hex,
      summary: `${snap.measuredPackVoltage_V.toFixed(1)} V · ${snap.measuredCurrent_A.toFixed(1)} A · SOC %${snap.estimatedSoc_pct.toFixed(0)} · ${snap.contactorClosed ? 'KAPALI' : 'AÇIK'}`,
      fields: [
        {
          byteRange: 'B0–B1',
          byteIndices: [0, 1],
          name: 'Ölçülen paket gerilimi',
          rawHex: `${can180Hex[0]} ${can180Hex[1]}`,
          formula: 'u16 LE × 0,1 V/bit',
          physicalValue: `${snap.measuredPackVoltage_V.toFixed(1)} V`,
          provenance: 'report',
        },
        {
          byteRange: 'B2–B3',
          byteIndices: [2, 3],
          name: 'Ölçülen paket akımı (işaretli)',
          rawHex: `${can180Hex[2]} ${can180Hex[3]}`,
          formula: 'i16 LE × 0,1 A/bit (+deşarj / −şarj)',
          physicalValue: `${snap.measuredCurrent_A.toFixed(1)} A`,
          provenance: 'report',
        },
        {
          byteRange: 'B4',
          byteIndices: [4],
          name: 'Şarj durumu (SOC)',
          rawHex: can180Hex[4],
          formula: 'u8 × 0,5 %/bit',
          physicalValue: `%${(socRaw * 0.5).toFixed(1)}`,
          provenance: 'assumption',
        },
        {
          byteRange: 'B5',
          byteIndices: [5],
          name: 'BMS durum makinesi',
          rawHex: can180Hex[5],
          formula: '0: INIT · 1: READY · 2: FAULT',
          physicalValue: stateByte === 2 ? 'FAULT (kilitli)' : 'READY',
          provenance: 'report',
        },
        {
          byteRange: 'B6',
          byteIndices: [6],
          name: 'Kontaktör (AIR+) durumu',
          rawHex: can180Hex[6],
          formula: '0: AÇIK · 1: KAPALI',
          physicalValue: snap.contactorClosed ? 'KAPALI (iletimde)' : 'AÇIK (güvenli)',
          provenance: 'report',
        },
        {
          byteRange: 'B7',
          byteIndices: [7],
          name: 'Canlılık sayacı (Alive)',
          rawHex: can180Hex[7],
          formula: '0..15 her 100 ms artar',
          physicalValue: `${alive}`,
          provenance: 'proposal',
        },
      ],
    },
    {
      id: 'can-181',
      frameIdHex: '0x181',
      name: 'BMS_Limits',
      link: 'master_to_vehicle',
      directionLabel: 'Master MCU → CAN → Motor Sürücü / Şarj',
      period_ms: c.canPeriod_ms,
      periodNote: 'Periyot 100 ms (Ara rapor IP12) · ID/bayt düzeni lab önerisi',
      dlc: 8,
      bytes: can181Bytes,
      hexBytes: can181Hex,
      summary: `Şarj limiti ${ccl_A} A · Deşarj limiti ${dcl_A} A · 87,5–147,0 V`,
      fields: [
        {
          byteRange: 'B0–B1',
          byteIndices: [0, 1],
          name: 'İzin verilen şarj akımı (CCL)',
          rawHex: `${can181Hex[0]} ${can181Hex[1]}`,
          formula: 'u16 LE × 0,1 A/bit (Tablo 1: ≤ 72 A)',
          physicalValue: `${ccl_A.toFixed(1)} A`,
          provenance: 'report',
        },
        {
          byteRange: 'B2–B3',
          byteIndices: [2, 3],
          name: 'İzin verilen deşarj akımı (DCL)',
          rawHex: `${can181Hex[2]} ${can181Hex[3]}`,
          formula: 'u16 LE × 0,1 A/bit (< 100 A sigorta)',
          physicalValue: `${dcl_A.toFixed(1)} A`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B4–B5',
          byteIndices: [4, 5],
          name: 'Üst paket şarj gerilimi',
          rawHex: `${can181Hex[4]} ${can181Hex[5]}`,
          formula: 'u16 LE × 0,1 V/bit (35 × 4,20 V)',
          physicalValue: '147,0 V',
          provenance: 'report',
        },
        {
          byteRange: 'B6–B7',
          byteIndices: [6, 7],
          name: 'Alt paket kesme gerilimi',
          rawHex: `${can181Hex[6]} ${can181Hex[7]}`,
          formula: 'u16 LE × 0,1 V/bit (35 × 2,50 V)',
          physicalValue: '87,5 V',
          provenance: 'report',
        },
      ],
    },
    {
      id: 'can-182',
      frameIdHex: '0x182',
      name: 'BMS_CellExtremes',
      link: 'master_to_vehicle',
      directionLabel: 'Master MCU → CAN → Araç (VCU)',
      period_ms: c.canPeriod_ms,
      periodNote: 'Periyot 100 ms · en yüksek/düşük hücre özeti (lab önerisi)',
      dlc: 8,
      bytes: can182Bytes,
      hexBytes: can182Hex,
      summary: `V_maks ${(vMax_mV / 1000).toFixed(2)} V · V_min ${(vMin_mV / 1000).toFixed(2)} V · ΔV ${deltaV_mV} mV`,
      fields: [
        {
          byteRange: 'B0–B1',
          byteIndices: [0, 1],
          name: 'En yüksek seri grup gerilimi',
          rawHex: `${can182Hex[0]} ${can182Hex[1]}`,
          formula: 'u16 LE × 1 mV/bit (OV: 4220 mV)',
          physicalValue: `${vMax_mV} mV`,
          provenance: 'report',
        },
        {
          byteRange: 'B2–B3',
          byteIndices: [2, 3],
          name: 'En düşük seri grup gerilimi',
          rawHex: `${can182Hex[2]} ${can182Hex[3]}`,
          formula: 'u16 LE × 1 mV/bit (UV: 2500 mV)',
          physicalValue: `${vMin_mV} mV`,
          provenance: 'report',
        },
        {
          byteRange: 'B4–B5',
          byteIndices: [4, 5],
          name: 'Hücre dengesizliği (ΔV)',
          rawHex: `${can182Hex[4]} ${can182Hex[5]}`,
          formula: 'V_maks − V_min (mV)',
          physicalValue: `${deltaV_mV} mV`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B6–B7',
          byteIndices: [6, 7],
          name: 'Maks / Min modül numarası',
          rawHex: `${can182Hex[6]} ${can182Hex[7]}`,
          formula: '1..5 (5 slave kartı)',
          physicalValue: 'M1 / M5',
          provenance: 'proposal',
        },
      ],
    },
    {
      id: 'can-183',
      frameIdHex: '0x183',
      name: 'BMS_ThermalFaults',
      link: 'master_to_vehicle',
      directionLabel: 'Master MCU → CAN → Araç (Teşhis)',
      period_ms: c.canPeriod_ms,
      periodNote: 'Periyot 100 ms · NTC sıcaklıkları ve hata bayrakları (lab önerisi)',
      dlc: 8,
      bytes: can183Bytes,
      hexBytes: can183Hex,
      summary: `NTC ${snap.ntcMeasured_C.toFixed(1)} °C · Hata 0x${can183Hex[2]} (${snap.fault})`,
      fields: [
        {
          byteRange: 'B0',
          byteIndices: [0],
          name: 'En sıcak NTC okuması',
          rawHex: can183Hex[0],
          formula: 'u8 − 40 °C (Şarj <45, Deşarj <60)',
          physicalValue: `${Math.round(snap.ntcMeasured_C)} °C`,
          provenance: 'report',
        },
        {
          byteRange: 'B1',
          byteIndices: [1],
          name: 'En soğuk NTC okuması',
          rawHex: can183Hex[1],
          formula: 'u8 − 40 °C (Şarj ≥ 0 °C)',
          physicalValue: `${ntcCold_C} °C`,
          provenance: 'assumption',
        },
        {
          byteRange: 'B2',
          byteIndices: [2],
          name: 'Yazılım koruma hata bayrakları',
          rawHex: can183Hex[2],
          formula: 'b0:OV b1:UV b2:OC b3:ChOT b4:UT b5:DsOT b6:Sigorta',
          physicalValue: mask === 0 ? '0x00 (Hata yok)' : `0x${can183Hex[2]} (${snap.faultLabel})`,
          provenance: 'report',
        },
        {
          byteRange: 'B3–B5',
          byteIndices: [3, 4, 5],
          name: 'Sigorta / Kör nokta / ADC doyum bayrakları',
          rawHex: `${can183Hex[3]} ${can183Hex[4]} ${can183Hex[5]}`,
          formula: 'B3: 100 A sigorta · B4: kör nokta · B5: ADC doyum',
          physicalValue: `Sigorta:${snap.fuseBlown ? 'ATTI' : 'OK'} · Doyum:${snap.amc3311Saturated || snap.currentSaturated ? 'EVET' : 'yok'}`,
          provenance: 'proposal',
        },
        {
          byteRange: 'B6–B7',
          byteIndices: [6, 7],
          name: 'Yedek + canlılık sayacı',
          rawHex: `${can183Hex[6]} ${can183Hex[7]}`,
          formula: 'B6: 0x00 · B7: 0..15',
          physicalValue: `Sayaç ${alive}`,
          provenance: 'proposal',
        },
      ],
    },
  ]
}
