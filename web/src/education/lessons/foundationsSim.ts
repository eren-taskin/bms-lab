/**
 * EMB-00.04, 00.05, 00.07, 00.08, 00.11, 00.12 icin saf kavramsal hesaplama motorlari.
 * Tum modeller egitim amacli kavramsal/ideal modellerdir; gercek donanim kalibrasyonu
 * veya olculmus performans olarak sunulmaz (OGRETIM-PLANI.md Bolum 8 & 20).
 */

// ==================== EMB-00.04: ADC VE NICEMLEME ====================

export interface AdcQuantResult {
  bits: number
  levels: number
  maxCode: number
  vref: number
  vin: number
  lsbV: number
  code: number
  binary: string
  reconstructedV: number
  errorMv: number
  /** Ayni binary koda dusen analog gerilim araligi [minV, maxV]. */
  sameCodeRangeV: [number, number]
  /** BMS akim zinciri (13,53 mV/A, VDDA/2 ofset) icin LSB basina akim cozünürlüğü (mA). */
  bmsCurrentLsbMa: number
}

export function computeAdcQuantization(vin: number, bits: number, vref = 3.3): AdcQuantResult {
  const safeBits = [3, 6, 8, 10, 12].includes(bits) ? bits : 12
  const safeVref = Math.max(1.8, Math.min(5.0, vref))
  const clampedVin = Math.max(0, Math.min(safeVref, vin))
  const levels = 1 << safeBits
  const maxCode = levels - 1
  const lsbV = safeVref / levels
  const code = Math.min(maxCode, Math.floor(clampedVin / lsbV))
  const reconstructedV = code * lsbV
  const errorMv = (reconstructedV - clampedVin) * 1000
  const low = code * lsbV
  const high = Math.min(safeVref, (code + 1) * lsbV)
  // BMS akim duyarliligi: 0,33 mOhm * 41 = 13,53 mV/A = 0,01353 V/A
  const bmsCurrentLsbMa = (lsbV / 0.01353) * 1000

  return {
    bits: safeBits,
    levels,
    maxCode,
    vref: safeVref,
    vin: clampedVin,
    lsbV,
    code,
    binary: code.toString(2).padStart(safeBits, '0'),
    reconstructedV,
    errorMv,
    sameCodeRangeV: [low, high],
    bmsCurrentLsbMa,
  }
}

// ==================== EMB-00.05: SAR ADC IKILI ARAMA ====================

export interface SarStep {
  step: number
  bitIndex: number
  trialCode: number
  trialBinary: string
  dacV: number
  comparatorHigh: boolean
  decidedBit: 0 | 1
  rangeLowV: number
  rangeHighV: number
}

export interface SarConversionResult {
  bits: number
  vref: number
  vin: number
  finalCode: number
  finalBinary: string
  finalDacV: number
  steps: SarStep[]
}

/**
 * Ideal SAR (Successive Approximation Register) ikili arama modeli.
 * Ornek (OGRETIM-PLANI.md Bolum 8): 3 bit, Vref=3,3 V, Vin=2,5 V -> 110 (6).
 */
export function runSarAdc(vin: number, bits: 3 | 12 = 3, vref = 3.3): SarConversionResult {
  const safeVref = Math.max(1.8, Math.min(5.0, vref))
  const clampedVin = Math.max(0, Math.min(safeVref, vin))
  const levels = 1 << bits
  let acc = 0
  let low = 0
  let high = safeVref
  const steps: SarStep[] = []

  for (let s = 0; s < bits; s++) {
    const bitIndex = bits - 1 - s
    const trialCode = acc | (1 << bitIndex)
    const dacV = (trialCode / levels) * safeVref
    const comparatorHigh = clampedVin >= dacV
    const decidedBit: 0 | 1 = comparatorHigh ? 1 : 0
    if (comparatorHigh) {
      acc = trialCode
      low = dacV
    } else {
      high = dacV
    }
    steps.push({
      step: s + 1,
      bitIndex,
      trialCode,
      trialBinary: trialCode.toString(2).padStart(bits, '0'),
      dacV,
      comparatorHigh,
      decidedBit,
      rangeLowV: low,
      rangeHighV: high,
    })
  }

  return {
    bits,
    vref: safeVref,
    vin: clampedVin,
    finalCode: acc,
    finalBinary: acc.toString(2).padStart(bits, '0'),
    finalDacV: (acc / levels) * safeVref,
    steps,
  }
}

// ==================== EMB-00.08: CIRCULAR BUFFER & PING-PONG ====================

export interface RingBufferState {
  capacity: number
  slots: Array<number | null>
  writeIdx: number
  count: number
  totalWritten: number
  lastOverwritten: number | null
}

export function createRingBuffer(capacity = 5): RingBufferState {
  return {
    capacity,
    slots: Array.from({ length: capacity }, () => null),
    writeIdx: 0,
    count: 0,
    totalWritten: 0,
    lastOverwritten: null,
  }
}

export function pushRingSample(state: RingBufferState, value: number): RingBufferState {
  const prev = state.slots[state.writeIdx]
  const nextSlots = [...state.slots]
  nextSlots[state.writeIdx] = value
  return {
    capacity: state.capacity,
    slots: nextSlots,
    writeIdx: (state.writeIdx + 1) % state.capacity,
    count: Math.min(state.capacity, state.count + 1),
    totalWritten: state.totalWritten + 1,
    lastOverwritten: prev,
  }
}

export function getRingIndices(state: RingBufferState): {
  hasData: boolean
  latestIdx: number | null
  oldestIdx: number | null
  latestValue: number | null
  oldestValue: number | null
} {
  if (state.count === 0) {
    return { hasData: false, latestIdx: null, oldestIdx: null, latestValue: null, oldestValue: null }
  }
  const latestIdx = (state.writeIdx + state.capacity - 1) % state.capacity
  const oldestIdx = state.count < state.capacity ? 0 : state.writeIdx
  return {
    hasData: true,
    latestIdx,
    oldestIdx,
    latestValue: state.slots[latestIdx],
    oldestValue: state.slots[oldestIdx],
  }
}

// ==================== EMB-00.11: TIMER (PSC, ARR, CNT) ====================

export interface TimerCalcResult {
  timClockHz: number
  psc: number
  arr: number
  counterHz: number
  updateHz: number
  periodUs: number
  block2727Ms: number
  /** 10,000 ms gorev periyoduyla karsilastirildiginda ~kac saniyede bir blok kaybi patlamasi olur (null: kayma yok). */
  driftBurstPeriodS: number | null
}

/**
 * Yukari sayan STM32 Timer: f_update = f_TIM / ((PSC + 1) * (ARR + 1)).
 * BMS hedef (F446RE): f_TIM = 90 MHz, PSC = 0, ARR = 329 -> 272 727,27 Hz -> 9,999 ms/blok.
 * NUCLEO-F401RE: f_TIM = 84 MHz, PSC = 0, ARR = 307 -> 272 727,27 Hz -> 9,999 ms/blok.
 */
export function computeTimerFrequency(timClockHz: number, psc: number, arr: number): TimerCalcResult {
  const safeClk = Math.max(1_000, timClockHz)
  const safePsc = Math.max(0, Math.min(65535, Math.round(psc)))
  const safeArr = Math.max(1, Math.min(65535, Math.round(arr)))
  const counterHz = safeClk / (safePsc + 1)
  const updateHz = counterHz / (safeArr + 1)
  const periodUs = 1_000_000 / updateHz
  const block2727Ms = (2727 / updateHz) * 1000
  const diffMs = Math.abs(10.0 - block2727Ms)
  const driftBurstPeriodS = diffMs > 1e-6 && block2727Ms < 10.0 ? (10.0 / diffMs) * 0.01 : null

  return {
    timClockHz: safeClk,
    psc: safePsc,
    arr: safeArr,
    counterHz,
    updateHz,
    periodUs,
    block2727Ms,
    driftBurstPeriodS,
  }
}

// ==================== EMB-00.12: REGISTER (ODR vs BSRR) & ATOMIKLIK ====================

export interface GpioRaceResult {
  method: 'odr_rmw' | 'bsrr_atomic'
  initialOdr: number
  finalOdr: number
  /** Ana kod pin 5'i (LED) acarken araya giren ISR pin 6'yi (kontaktor) kapatti mi? */
  isrWriteLost: boolean
  explanation: string
}

/**
 * ODR |= (1<<5) oku-degistir-yaz (Read-Modify-Write) ile atomik BSRR = (1<<5) karsilastirmasi.
 * Baslangic: Pin 6 = 1 (orn. bir cikis aktif), Pin 5 = 0 (LD2 kapali).
 * Ana program Pin 5'i 1 yaparken, tam okuma ile yazma arasinda bir ISR Pin 6'yi 0 yapiyor.
 */
export function simulateGpioAtomicity(method: 'odr_rmw' | 'bsrr_atomic'): GpioRaceResult {
  const initialOdr = 1 << 6 // 0x0040: Pin 6 = 1, Pin 5 = 0
  if (method === 'odr_rmw') {
    // 1) Ana kod ODR okur: 0x0040
    // 2) Araya ISR girer ve Pin 6'yi 0 yapar -> ODR = 0x0000
    // 3) Ana kod eski okudugu 0x0040 | (1<<5) = 0x0060 yazar -> ISR'nin Pin 6=0 komutu EZILDI!
    const finalOdr = initialOdr | (1 << 5)
    return {
      method,
      initialOdr,
      finalOdr,
      isrWriteLost: true,
      explanation:
        'YARIŞ DURUMU! Ana program ODR=0x0040 okudu, tam o anda ISR Pin 6’yı 0 yaptı; ama ana program eski kopyayı (0x0040 | 0x0020 = 0x0060) geri yazınca ISR’nin Pin 6 kapatma komutu SİLİNDİ!',
    }
  }

  // BSRR tek yazma (atomik): Ana kod BSRR = (1<<5) yazar; ISR BSRR = (1<<(6+16)) yazar.
  // Iki donanim komutu birbirinin bitine dokunmaz -> Pin 5 = 1, Pin 6 = 0!
  const finalOdr = 1 << 5
  return {
    method,
    initialOdr,
    finalOdr,
    isrWriteLost: false,
    explanation:
      'ATOMİK VE GÜVENLİ: HAL_GPIO_WritePin arka planda GPIOA->BSRR register’ını tek yazma komutuyla kullanır (Set alt 16 bit, Reset üst 16 bit). ISR’nin Pin 6=0 komutu korunur.',
  }
}
