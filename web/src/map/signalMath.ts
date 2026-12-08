import type { ProtectionFault, TelemetryFrame } from '../contracts/generated'

/** Ara rapor (30.11.2026) sabitleri — src/Bms.Core/Parameters/InterimReport.cs ile birebir. */
export const REPORT_CONSTANTS = {
  seriesCount: 35,
  parallelCount: 8,
  totalCells: 280,
  moduleCount: 5,
  cellCapacity_Ah: 3.0,
  packCapacity_Ah: 24.0,
  cellNominal_V: 3.6,
  cellMax_V: 4.2,
  cellMin_V: 2.5,
  cellOvTrip_V: 4.22,
  cellUvTrip_V: 2.5,
  chargeOcTrip_A: 72.0,
  fuseRating_A: 100.0,
  dcLinkCapacitance_uF: 270,
  shunt_Ohm: 0.00033,
  amc3302Gain: 41,
  dividerTop_Ohm: 5_000_000,
  dividerBottom_Ohm: 62_000,
  amc3311InputMax_V: 2.0,
  adcBits: 12,
  adcCodes: 4096,
  adcMaxCode: 4095,
  vddaNominal_V: 3.3,
  adcSampleRate_Hz: 272_700,
  adcBlockSamples: 2727,
  measurePeriod_ms: 10,
  protectPeriod_ms: 20,
  socPeriod_ms: 100,
  canPeriod_ms: 100,
  balancePeriod_ms: 1000,
  faultToSafeMax_ms: 100,
  chargeTempMin_C: 0.0,
  chargeTempMax_C: 45.0,
  dischargeTempMax_C: 60.0,
  chargeDetectDeadband_A: 0.5,
  cellAccuracyTarget_mV: 5.0,
  currentAccuracyTarget_pct: 1.0,
} as const

/** Egitim varsayimlari (raporda yok — TrainingAssumptions.cs ile uyumlu). */
export const LAB_ASSUMPTIONS = {
  cellR0_Ohm: 0.0085,
  ocvMin_V: 2.5,
  ocvMax_V: 4.2,
} as const

export type SignalPathKind = 'current' | 'voltage' | 'temperature'

export interface SignalInputs {
  /** Paket akimi (A): pozitif desarj, negatif sarj. */
  packCurrent_A: number
  /** Ortalama / en yuksek hucre gerilimi (V). */
  cellVoltage_V: number
  /** Canli kosudan gelirse gercek en yuksek / en dusuk hucre gerilimi. */
  cellMax_V?: number
  cellMin_V?: number
  /** Paketteki gercek en sicak hucre (C). */
  trueMaxTemp_C: number
  /** NTC kor nokta farki (C): Gercek maks - NTC maks. */
  ntcBlindSpot_C: number
  /** Gercek STM32 VDDA beslemesi (V). */
  vdda_V: number
  /** Gerilim bolucu alt direnci (Ohm). Rapor varsayilani 62 kOhm. */
  dividerBottom_Ohm: number
  /** Egitim secenegi: ofseti kod yerine sabit 1,65 V olarak cikarma hatasini goster. */
  useWrongVoltOffset: boolean
}

export const DEFAULT_SIGNAL_INPUTS: SignalInputs = {
  packCurrent_A: 50,
  cellVoltage_V: 3.7,
  trueMaxTemp_C: 34,
  ntcBlindSpot_C: 1.5,
  vdda_V: 3.3,
  dividerBottom_Ohm: 62_000,
  useWrongVoltOffset: false,
}

export interface SignalSnapshot {
  inputs: SignalInputs
  /** Paket seviyesi fiziksel degerler */
  packVoltage_V: number
  packPower_kW: number
  cellMax_V: number
  cellMin_V: number
  estimatedSoc_pct: number
  /** Akim olcum zinciri */
  shuntVoltage_mV: number
  currentSens_mVperA: number
  amc3302Offset_V: number
  amc3302Out_V: number
  currentSaturated: boolean
  currentAdcCode: number
  currentLsb_mA: number
  measuredCurrent_A: number
  wrongVoltOffsetCurrent_A: number
  currentError_A: number
  /** Gerilim olcum zinciri */
  dividerRatio: number
  dividerOut_V: number
  amc3311Out_V: number
  amc3311Saturated: boolean
  voltageAdcCode: number
  packLsb_mV: number
  cellLsb_mV: number
  measuredPackVoltage_V: number
  /** Sicaklik zinciri */
  ntcMeasured_C: number
  blindSpotDelta_C: number
  /** Koruma & Donanim guvenligi (ayri katmanlar!) */
  charging: boolean
  fault: ProtectionFault
  faultLabel: string
  contactorClosed: boolean
  /** Gercek hucre OT esigini asti ama NTC kor nokta yuzunden gormedi. */
  blindSpotMissedOt: boolean
  /** 100 A donanim sigortasi (yazilim korumasindan bagimsiz). */
  fuseBlown: boolean
  /** 2727 orneklik DMA blogunun gercek suresi (ms). */
  dmaBlockPeriod_ms: number
}

export interface SignalTraceStep {
  index: number
  blockId: string
  title: string
  formula: string
  valueText: string
  status: 'ok' | 'warn' | 'fault'
  note: string
}

const FAULT_LABELS: Record<ProtectionFault, string> = {
  None: 'Hata yok (Normal)',
  CellOv: 'Aşırı gerilim (OV ≥ 4,22 V)',
  CellUv: 'Düşük gerilim (UV ≤ 2,50 V)',
  ChargeOc: 'Şarjda aşırı akım (OC > 72 A)',
  ChargeOt: 'Şarjda aşırı sıcaklık (OT ≥ 45 °C)',
  ChargeUt: 'Şarjda düşük sıcaklık (UT < 0 °C)',
  DischargeOt: 'Deşarjda aşırı sıcaklık (OT ≥ 60 °C)',
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

/**
 * Ara rapordaki gercek olcum zinciri ve koruma denklemlerini (Denklem 1, Tablo 1, Tablo 2, bms_adc.c, bms_protect.c)
 * tek bir anlik goruntude hesaplar.
 */
export function computeSignalSnapshot(inputs: SignalInputs): SignalSnapshot {
  const c = REPORT_CONSTANTS
  const vdda = Math.max(2.0, inputs.vdda_V)
  const cellMax_V = inputs.cellMax_V ?? inputs.cellVoltage_V
  const cellMin_V = inputs.cellMin_V ?? inputs.cellVoltage_V
  const packVoltage_V = inputs.cellVoltage_V * c.seriesCount
  const packPower_kW = (packVoltage_V * inputs.packCurrent_A) / 1000

  // Lab varsayimi: 2,5-4,2 V arasi dogrusal OCV yaklasimi (yalniz gosterim/egitim icin).
  const ocvApprox = inputs.cellVoltage_V + (inputs.packCurrent_A / c.parallelCount) * LAB_ASSUMPTIONS.cellR0_Ohm
  const estimatedSoc_pct = clamp(
    ((ocvApprox - LAB_ASSUMPTIONS.ocvMin_V) / (LAB_ASSUMPTIONS.ocvMax_V - LAB_ASSUMPTIONS.ocvMin_V)) * 100,
    0,
    100,
  )

  // --- Akim yolu: Sont (0,33 mOhm) -> AMC3302 (x41 + VDDA/2 ofset) -> 12-bit ADC -> bms_adc.c ---
  const shuntVoltage_V = inputs.packCurrent_A * c.shunt_Ohm
  const shuntVoltage_mV = shuntVoltage_V * 1000
  const currentSens_VperA = c.shunt_Ohm * c.amc3302Gain // 0.01353 V/A = 13.53 mV/A
  const amc3302Offset_V = vdda / 2 // 47k/47k oranli ofset (VDDA ile birlikte kayar)
  const amc3302Ideal_V = amc3302Offset_V + shuntVoltage_V * c.amc3302Gain
  const currentSaturated = amc3302Ideal_V <= 0 || amc3302Ideal_V >= vdda
  const amc3302Out_V = clamp(amc3302Ideal_V, 0, vdda)
  const currentAdcCode = clamp(Math.round((amc3302Out_V / vdda) * c.adcCodes), 0, c.adcMaxCode)

  // Dogru kod-birimli ofset cikarma (bms_adc.c): ofset = 2048 kod (VDDA'dan bagimsiz!).
  // Not: VREFINT ile VDDA olculdugunde gercek vdda kullanilir; burada MCU'nun vdda'yi bildigini (VREFINT kalibre)
  // ve oranli ofset cikardigini varsayiyoruz.
  const offsetCode = c.adcCodes / 2 // 2048
  const measuredCurrent_A = (((currentAdcCode - offsetCode) * vdda) / c.adcCodes) / currentSens_VperA

  // Yanlis yontem (Ders 02 alistirma 2): ofseti sabit 1,65 V olarak cikarmak.
  // VDDA 3,20 V'a dusunce ADC kodu yine 2048'de kalir ama (2048/4096)*3,20 - 1,65 = -0,05 V -> -3,7 A sahte akim!
  const adcVoltsNominal = (currentAdcCode * vdda) / c.adcCodes
  const wrongVoltOffsetCurrent_A = (adcVoltsNominal - c.vddaNominal_V / 2) / currentSens_VperA

  const displayedCurrent_A = inputs.useWrongVoltOffset ? wrongVoltOffsetCurrent_A : measuredCurrent_A
  const currentError_A = displayedCurrent_A - inputs.packCurrent_A
  const currentLsb_mA = ((vdda / c.adcCodes) / currentSens_VperA) * 1000

  // --- Gerilim yolu: 5x1 MOhm / R_alt -> AMC3311 (0-2 V giris siniri) -> 12-bit ADC ---
  const rBottom = Math.max(1000, inputs.dividerBottom_Ohm)
  const dividerRatio = rBottom / (c.dividerTop_Ohm + rBottom)
  const dividerOut_V = packVoltage_V * dividerRatio
  const amc3311Saturated = dividerOut_V > c.amc3311InputMax_V
  const amc3311Out_V = clamp(dividerOut_V, 0, c.amc3311InputMax_V)
  const voltageAdcCode = clamp(Math.round((amc3311Out_V / vdda) * c.adcCodes), 0, c.adcMaxCode)
  const measuredPackVoltage_V = ((voltageAdcCode * vdda) / c.adcCodes) / dividerRatio
  const packLsb_mV = ((vdda / c.adcCodes) / dividerRatio) * 1000
  const cellLsb_mV = packLsb_mV / c.seriesCount

  // --- Sicaklik yolu: Gercek hucre -> NTC (kor nokta kadar geride) ---
  const blindSpotDelta_C = Math.max(0, inputs.ntcBlindSpot_C)
  const ntcMeasured_C = inputs.trueMaxTemp_C - blindSpotDelta_C

  // --- Koruma karari (bms_protect.c ile ayni kurallar) ---
  const charging = displayedCurrent_A < -c.chargeDetectDeadband_A
  let fault: ProtectionFault = 'None'
  if (cellMax_V >= c.cellOvTrip_V) {
    fault = 'CellOv'
  } else if (cellMin_V <= c.cellUvTrip_V) {
    fault = 'CellUv'
  } else if (-displayedCurrent_A > c.chargeOcTrip_A) {
    fault = 'ChargeOc'
  } else if (charging && ntcMeasured_C >= c.chargeTempMax_C) {
    fault = 'ChargeOt'
  } else if (charging && ntcMeasured_C < c.chargeTempMin_C) {
    fault = 'ChargeUt'
  } else if (!charging && ntcMeasured_C >= c.dischargeTempMax_C) {
    fault = 'DischargeOt'
  }

  const trueOverTemp = charging
    ? inputs.trueMaxTemp_C >= c.chargeTempMax_C || inputs.trueMaxTemp_C < c.chargeTempMin_C
    : inputs.trueMaxTemp_C >= c.dischargeTempMax_C
  const ntcOverTemp = fault === 'ChargeOt' || fault === 'ChargeUt' || fault === 'DischargeOt'
  const blindSpotMissedOt = trueOverTemp && !ntcOverTemp

  const fuseBlown = Math.abs(inputs.packCurrent_A) >= c.fuseRating_A
  const contactorClosed = fault === 'None'
  const dmaBlockPeriod_ms = (c.adcBlockSamples / c.adcSampleRate_Hz) * 1000

  return {
    inputs,
    packVoltage_V,
    packPower_kW,
    cellMax_V,
    cellMin_V,
    estimatedSoc_pct,
    shuntVoltage_mV,
    currentSens_mVperA: currentSens_VperA * 1000,
    amc3302Offset_V,
    amc3302Out_V,
    currentSaturated,
    currentAdcCode,
    currentLsb_mA,
    measuredCurrent_A: displayedCurrent_A,
    wrongVoltOffsetCurrent_A,
    currentError_A,
    dividerRatio,
    dividerOut_V,
    amc3311Out_V,
    amc3311Saturated,
    voltageAdcCode,
    packLsb_mV,
    cellLsb_mV,
    measuredPackVoltage_V,
    ntcMeasured_C,
    blindSpotDelta_C,
    charging,
    fault,
    faultLabel: FAULT_LABELS[fault],
    contactorClosed,
    blindSpotMissedOt,
    fuseBlown,
    dmaBlockPeriod_ms,
  }
}

/** Canli kosudan gelen TelemetryFrame'i sinyal haritasi girdilerine donusturur. */
export function inputsFromLiveFrame(frame: TelemetryFrame, base: SignalInputs = DEFAULT_SIGNAL_INPUTS): SignalInputs {
  const avgCell = frame.packVoltage_V / REPORT_CONSTANTS.seriesCount
  const groups = frame.groupVoltages_V
  const cellMax = groups.length > 0 ? Math.max(...groups) : avgCell
  const cellMin = groups.length > 0 ? Math.min(...groups) : avgCell
  const trueMax = frame.thermal?.trueMax_C ?? base.trueMaxTemp_C
  const ntcMax = frame.thermal?.ntcMax_C ?? trueMax
  return {
    ...base,
    packCurrent_A: frame.packCurrent_A,
    cellVoltage_V: avgCell,
    cellMax_V: cellMax,
    cellMin_V: cellMin,
    trueMaxTemp_C: trueMax,
    ntcBlindSpot_C: Math.max(0, trueMax - ntcMax),
  }
}

function fmt(v: number, digits = 2): string {
  return v.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Secili sinyal yolu (akim, gerilim veya sicaklik) icin adim adim canli deger zinciri uretir. */
export function buildSignalTrace(path: SignalPathKind, s: SignalSnapshot): SignalTraceStep[] {
  const c = REPORT_CONSTANTS

  if (path === 'current') {
    const dir = s.inputs.packCurrent_A < -0.5 ? 'şarj' : s.inputs.packCurrent_A > 0.5 ? 'deşarj' : 'boşta'
    const ocFault = s.fault === 'ChargeOc'
    const offsetWarn = Math.abs(s.currentError_A) >= 0.8
    return [
      {
        index: 0,
        blockId: 'modules',
        title: 'Fiziksel Akım',
        formula: `I_paket (${dir})`,
        valueText: `${fmt(s.inputs.packCurrent_A, 1)} A`,
        status: s.fuseBlown ? 'fault' : ocFault ? 'warn' : 'ok',
        note: s.fuseBlown
          ? `100 A donanım sigortası erir! (Yazılımdan bağımsız son çare katmanı)`
          : `8 paralel hücre bu akımı paylaşır: hücre başına ${fmt(s.inputs.packCurrent_A / c.parallelCount, 2)} A.`,
      },
      {
        index: 1,
        blockId: 'shunt',
        title: 'Şönt (0,33 mΩ)',
        formula: 'V_şönt = I × 0,33 mΩ',
        valueText: `${fmt(s.shuntVoltage_mV, 2)} mV`,
        status: 'ok',
        note: `Güç kaybı: ${fmt(s.inputs.packCurrent_A * s.inputs.packCurrent_A * c.shunt_Ohm, 2)} W. Kelvin (4 uçlu) bağlantı kablo direncini dışlar.`,
      },
      {
        index: 2,
        blockId: 'analog_iso',
        title: 'AMC3302 (×41 + ofset)',
        formula: `V_çık = VDDA/2 + 41 × V_şönt`,
        valueText: `${fmt(s.amc3302Out_V, 3)} V`,
        status: s.currentSaturated ? 'fault' : 'ok',
        note: s.currentSaturated
          ? `DOYUM! Çıkış 0–${fmt(s.inputs.vdda_V, 2)} V sınırına dayandı (±122 A üstü).`
          : `Yüksek gerilimi izole eder. Ofset VDDA/2 = ${fmt(s.amc3302Offset_V, 3)} V, duyarlılık 13,53 mV/A.`,
      },
      {
        index: 3,
        blockId: 'adc_dma',
        title: '12-bit ADC + DMA',
        formula: 'Kod = (V_çık / VDDA) × 4096',
        valueText: `Kod ${s.currentAdcCode}`,
        status: s.currentSaturated ? 'fault' : 'ok',
        note: `1 LSB = ${fmt(s.currentLsb_mA, 1)} mA. DMA 2727 örneği (${fmt(s.dmaBlockPeriod_ms, 2)} ms) CPU'yu yormadan RAM'e yazar.`,
      },
      {
        index: 4,
        blockId: 'rtos_tasks',
        title: 'measure (bms_adc.c)',
        formula: s.inputs.useWrongVoltOffset
          ? '(Kod·VDDA/4096 − 1,65 V) / 13,53 mV/A'
          : '((Kod − 2048)·VDDA/4096) / 13,53 mV/A',
        valueText: `${fmt(s.measuredCurrent_A, 2)} A`,
        status: offsetWarn ? 'warn' : 'ok',
        note: offsetWarn
          ? `DİKKAT: Sabit 1,65 V ofset hatası! VDDA = ${fmt(s.inputs.vdda_V, 2)} V iken ${fmt(s.currentError_A, 2)} A sahte sapma oluştu.`
          : `Oranlı kod ofseti (2048) VDDA dalgalanmasını iptal eder. Hata: ${fmt(s.currentError_A, 2)} A.`,
      },
      {
        index: 5,
        blockId: 'mcu_master',
        title: 'protect (bms_protect.c)',
        formula: '−I_ölçülen > 72 A ise Şarj OC',
        valueText: ocFault ? 'AÇMA (Şarj OC)' : s.fault === 'None' ? 'Normal' : s.fault,
        status: s.fault !== 'None' ? 'fault' : 'ok',
        note: `Koruma görevi 20 ms periyotla eşikleri denetler (Tablo 2 hedefi: hata → güvenli durum ≤ 100 ms).`,
      },
      {
        index: 6,
        blockId: 'contactor',
        title: 'Kontaktör (AIR+)',
        formula: 'bms_hal_contactor_set(bool)',
        valueText: s.contactorClosed ? 'KAPALI (İletimde)' : 'AÇIK (Güvenli)',
        status: s.contactorClosed ? 'ok' : 'fault',
        note: s.contactorClosed
          ? 'Hata yok; yüksek gerilim hattı yüke/şarja bağlı.'
          : `Koruma tetiklendi (${s.faultLabel}): kontaktör bobin enerjisi kesildi.`,
      },
    ]
  }

  if (path === 'voltage') {
    const vFault = s.fault === 'CellOv' || s.fault === 'CellUv'
    return [
      {
        index: 0,
        blockId: 'cells',
        title: 'Hücre & Paket Gerilimi',
        formula: 'V_paket = 35 × V_hücre',
        valueText: `${fmt(s.packVoltage_V, 1)} V (${fmt(s.inputs.cellVoltage_V, 2)} V/hücre)`,
        status: vFault ? 'fault' : 'ok',
        note: `35 seri grup gerilimleri toplanır. Hücre aralığı: 2,50 V (UV) – 4,20 V (şarj) / 4,22 V (OV).`,
      },
      {
        index: 1,
        blockId: 'divider',
        title: 'Gerilim Bölücü',
        formula: `k = R_alt / (5 MΩ + R_alt) = ${s.dividerRatio.toFixed(6)}`,
        valueText: `${fmt(s.dividerOut_V, 3)} V`,
        status: s.amc3311Saturated ? 'fault' : 'ok',
        note: `Üstte 5×1 MΩ, altta ${fmt(s.inputs.dividerBottom_Ohm / 1000, 0)} kΩ. Yüksek gerilimi 0–2 V bandına indirir.`,
      },
      {
        index: 2,
        blockId: 'analog_iso',
        title: 'AMC3311 (0–2 V izole)',
        formula: 'V_çık = min(V_bölücü, 2,00 V)',
        valueText: `${fmt(s.amc3311Out_V, 3)} V`,
        status: s.amc3311Saturated ? 'fault' : 'ok',
        note: s.amc3311Saturated
          ? 'DOYUM! Bölücü çıkışı 2,00 V sınırını aştı — MCU daha yüksek gerilimi göremez!'
          : '147 V iken 1,80 V ile güvenli bölgede; HV ve LV taraflarını galvanik olarak ayırır.',
      },
      {
        index: 3,
        blockId: 'adc_dma',
        title: '12-bit ADC + DMA',
        formula: 'Kod = (V_çık / VDDA) × 4096',
        valueText: `Kod ${s.voltageAdcCode}`,
        status: s.amc3311Saturated ? 'fault' : 'ok',
        note: `1 LSB ≈ ${fmt(s.packLsb_mV, 1)} mV paket (hücre başına ~${fmt(s.cellLsb_mV, 2)} mV).`,
      },
      {
        index: 4,
        blockId: 'rtos_tasks',
        title: 'measure (bms_adc.c)',
        formula: 'V_paket = (Kod·VDDA/4096) / k',
        valueText: `${fmt(s.measuredPackVoltage_V, 2)} V`,
        status: s.amc3311Saturated ? 'fault' : 'ok',
        note: 'Toplam paket gerilimi master ADC ile; tekil 35 grup gerilimi ise 5 slave AFE üzerinden okunur (±5 mV hedefi).',
      },
      {
        index: 5,
        blockId: 'mcu_master',
        title: 'protect (OV / UV)',
        formula: 'V_maks ≥ 4,22 V veya V_min ≤ 2,50 V',
        valueText: vFault ? `AÇMA (${s.fault})` : 'Normal',
        status: vFault ? 'fault' : 'ok',
        note: 'Tek bir hücre grubu bile sınırı aşsa paket korunmalıdır — ortalama gerilim tek başına yetmez.',
      },
      {
        index: 6,
        blockId: 'contactor',
        title: 'Kontaktör (AIR+)',
        formula: 'bms_hal_contactor_set(bool)',
        valueText: s.contactorClosed ? 'KAPALI (İletimde)' : 'AÇIK (Güvenli)',
        status: s.contactorClosed ? 'ok' : 'fault',
        note: s.contactorClosed ? 'Tüm hücreler güvenli gerilim penceresinde.' : `Hata nedeniyle kontaktör açıldı: ${s.faultLabel}.`,
      },
    ]
  }

  // Sicaklik yolu
  const thFault = s.fault === 'ChargeOt' || s.fault === 'ChargeUt' || s.fault === 'DischargeOt'
  return [
    {
      index: 0,
      blockId: 'cells',
      title: 'Hücre Isı Üretimi',
      formula: 'P_ısı = I_hücre² × R_toplam',
      valueText: `${fmt(s.inputs.trueMaxTemp_C, 1)} °C (gerçek maks.)`,
      status: s.blindSpotMissedOt || thFault ? 'fault' : s.inputs.trueMaxTemp_C >= 45 ? 'warn' : 'ok',
      note: 'Modül merkezindeki hücreler kenarlara göre daha az hava alır ve daha sıcak kalır (lab varsayımı termal ağ).',
    },
    {
      index: 1,
      blockId: 'ntc',
      title: 'NTC Sensörleri (≥2/modül)',
      formula: 'T_NTC = T_gerçek − ΔT_kör_nokta',
      valueText: `${fmt(s.ntcMeasured_C, 1)} °C (ΔT = ${fmt(s.blindSpotDelta_C, 1)} °C)`,
      status: s.blindSpotMissedOt ? 'fault' : s.blindSpotDelta_C >= 3 ? 'warn' : 'ok',
      note: s.blindSpotMissedOt
        ? 'KÖR NOKTA TEHLİKESİ! Gerçek hücre sınırı aştı ama NTC uzakta kaldığı için hâlâ güvenli görüyor!'
        : 'Ara rapor: her modülde biri merkezde biri kenarda en az 2 NTC.',
    },
    {
      index: 2,
      blockId: 'slave_afe',
      title: 'Slave Kart (AFE · belirsiz)',
      formula: 'NTC direnç → gerilim → sayısal',
      valueText: `${fmt(s.ntcMeasured_C, 1)} °C`,
      status: 'ok',
      note: '5 slave kart modül NTC\'lerini okur. AFE entegresi henüz seçilmediği için haritada kesikli çizgiyle gösterilir.',
    },
    {
      index: 3,
      blockId: 'comm_iso',
      title: 'İzolasyon Hattı',
      formula: 'HV modül → LV master',
      valueText: 'İzole aktarım',
      status: 'ok',
      note: 'Yüksek gerilim potansiyelindeki slave kartlar master MCU\'ya galvanik izolasyon üzerinden sıcaklık verisi yollar.',
    },
    {
      index: 4,
      blockId: 'mcu_master',
      title: 'protect (OT / UT)',
      formula: s.charging ? 'Şarj: 0 °C ≤ T < 45 °C' : 'Deşarj: T < 60 °C',
      valueText: thFault ? `AÇMA (${s.fault})` : s.blindSpotMissedOt ? 'Göremedi!' : 'Normal',
      status: thFault || s.blindSpotMissedOt ? 'fault' : 'ok',
      note: 'Koruma yalnız fiziksel NTC okumalarını görür; gerçek hücre sıcaklığını doğrudan bilemez.',
    },
    {
      index: 5,
      blockId: 'contactor',
      title: 'Kontaktör (AIR+)',
      formula: 'bms_hal_contactor_set(bool)',
      valueText: s.contactorClosed ? 'KAPALI (İletimde)' : 'AÇIK (Güvenli)',
      status: s.blindSpotMissedOt ? 'warn' : s.contactorClosed ? 'ok' : 'fault',
      note: s.blindSpotMissedOt
        ? 'Kontaktör hâlâ KAPALI — çünkü NTC kör noktada kaldı! NTC\'yi merkeze taşı.'
        : s.contactorClosed
          ? 'Sıcaklık güvenli aralıkta.'
          : `Termal koruma kontaktörü açtı: ${s.faultLabel}.`,
    },
  ]
}
