import { describe, expect, it } from 'vitest'
import {
  computeAdcQuantization,
  computeTimerFrequency,
  createRingBuffer,
  getRingIndices,
  pushRingSample,
  runSarAdc,
  simulateGpioAtomicity,
} from './foundationsSim'

describe('EMB-00.04..12 foundational interactive lab engines', () => {
  it('computes 12-bit and 8-bit ADC quantization and BMS ~60 mA LSB @REQ-SIM-004', () => {
    const q12 = computeAdcQuantization(1.65, 12, 3.3)
    expect(q12.code).toBe(2048)
    expect(q12.bmsCurrentLsbMa).toBeCloseTo(59.54, 1)

    const q8 = computeAdcQuantization(1.65, 8, 3.3)
    expect(q8.code).toBe(128)
    expect(q8.bmsCurrentLsbMa).toBeGreaterThan(900)
  })

  it('executes ideal 3-bit SAR ADC binary search for 2.5 V / 3.3 V -> 110 (6) @REQ-SIM-004', () => {
    const sar = runSarAdc(2.5, 3, 3.3)
    expect(sar.steps).toHaveLength(3)
    expect(sar.finalBinary).toBe('110')
    expect(sar.finalCode).toBe(6)
    expect(sar.steps[0].decidedBit).toBe(1)
    expect(sar.steps[1].decidedBit).toBe(1)
    expect(sar.steps[2].decidedBit).toBe(0)
  })

  it('manages 5-element circular buffer indices and guards empty read @REQ-EMB-001', () => {
    let rb = createRingBuffer(5)
    expect(getRingIndices(rb).hasData).toBe(false)

    for (const v of [100, 200, 300, 400, 500]) {
      rb = pushRingSample(rb, v)
    }
    expect(rb.writeIdx).toBe(0)
    expect(getRingIndices(rb).latestIdx).toBe(4)
    expect(getRingIndices(rb).oldestIdx).toBe(0)

    // 6. ornek en eski (100) uzerine yazar
    rb = pushRingSample(rb, 600)
    expect(rb.lastOverwritten).toBe(100)
    expect(rb.writeIdx).toBe(1)
    expect(getRingIndices(rb).latestIdx).toBe(0)
    expect(getRingIndices(rb).latestValue).toBe(600)
    expect(getRingIndices(rb).oldestIdx).toBe(1)
  })

  it('computes F446RE (ARR 329) and F401RE (ARR 307) TIM2 = 272 727 Hz and ~9.999 ms block @REQ-EMB-002', () => {
    const f446 = computeTimerFrequency(90_000_000, 0, 329)
    expect(f446.updateHz).toBeCloseTo(272_727.27, 1)
    expect(f446.block2727Ms).toBeCloseTo(9.999, 3)
    expect(f446.driftBurstPeriodS).toBeGreaterThan(95)
    expect(f446.driftBurstPeriodS).toBeLessThan(105)

    const f401 = computeTimerFrequency(84_000_000, 0, 307)
    expect(f401.updateHz).toBeCloseTo(272_727.27, 1)
  })

  it('demonstrates ODR |= read-modify-write ISR race vs atomic BSRR @REQ-EMB-001', () => {
    const rmw = simulateGpioAtomicity('odr_rmw')
    expect(rmw.isrWriteLost).toBe(true)
    expect(rmw.finalOdr & (1 << 6)).not.toBe(0) // ISR'nin Pin 6=0 yazmasi ezildi

    const bsrr = simulateGpioAtomicity('bsrr_atomic')
    expect(bsrr.isrWriteLost).toBe(false)
    expect(bsrr.finalOdr & (1 << 5)).not.toBe(0)
    expect(bsrr.finalOdr & (1 << 6)).toBe(0)
  })
})
