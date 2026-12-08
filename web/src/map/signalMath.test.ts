import { describe, expect, it } from 'vitest'
import { buildSignalTrace, computeSignalSnapshot, DEFAULT_SIGNAL_INPUTS } from './signalMath'

describe('signalMath', () => {
  it('matches InterimReport measurement chain equations at 50 A and 147 V @REQ-SIM-004 @REQ-DATA-002', () => {
    const snap = computeSignalSnapshot({
      ...DEFAULT_SIGNAL_INPUTS,
      packCurrent_A: 50,
      cellVoltage_V: 4.2,
      vdda_V: 3.3,
      dividerBottom_Ohm: 62_000,
    })

    // Sont: 50 A * 0.33 mOhm = 16.5 mV
    expect(snap.shuntVoltage_mV).toBeCloseTo(16.5, 4)
    // Duyarlilik: 0.33 mOhm * 41 = 13.53 mV/A
    expect(snap.currentSens_mVperA).toBeCloseTo(13.53, 4)
    // AMC3302 cikisi: 1.65 V + 0.0165 * 41 = 2.3265 V
    expect(snap.amc3302Out_V).toBeCloseTo(2.3265, 4)
    // Paket gerilimi: 35 * 4.2 = 147 V, bolucu orani k = 62k / 5062k = 0.01224812
    expect(snap.packVoltage_V).toBeCloseTo(147, 4)
    expect(snap.dividerRatio).toBeCloseTo(0.01224812, 6)
    expect(snap.dividerOut_V).toBeCloseTo(147 * snap.dividerRatio, 4)
    expect(snap.amc3311Saturated).toBe(false)
    // LSB hedefleri: ~60 mA ve ~66 mV
    expect(snap.currentLsb_mA).toBeCloseTo(59.56, 1)
    expect(snap.packLsb_mV).toBeCloseTo(65.78, 1)
  })

  it('demonstrates the VDDA 3.20 V fixed-voltage offset error (~ -3.7 A) vs ratiometric code offset @REQ-EMB-006', () => {
    const good = computeSignalSnapshot({
      ...DEFAULT_SIGNAL_INPUTS,
      packCurrent_A: 0,
      vdda_V: 3.2,
      useWrongVoltOffset: false,
    })
    const wrong = computeSignalSnapshot({
      ...DEFAULT_SIGNAL_INPUTS,
      packCurrent_A: 0,
      vdda_V: 3.2,
      useWrongVoltOffset: true,
    })

    expect(good.currentAdcCode).toBe(2048)
    expect(Math.abs(good.measuredCurrent_A)).toBeLessThan(0.05)
    // (2048/4096 * 3.20 - 1.65) / 0.01353 = -0.05 / 0.01353 = -3.695 A
    expect(wrong.measuredCurrent_A).toBeCloseTo(-3.695, 2)
  })

  it('separates software protection (OV/UV/OC/OT) from hardware fuse and flags NTC blind spots @REQ-SIM-006 @REQ-SIM-008', () => {
    const chargeOc = computeSignalSnapshot({ ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: -80 })
    expect(chargeOc.fault).toBe('ChargeOc')
    expect(chargeOc.contactorClosed).toBe(false)
    expect(chargeOc.fuseBlown).toBe(false)

    const fuseTrip = computeSignalSnapshot({ ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: 105 })
    expect(fuseTrip.fuseBlown).toBe(true)

    const blindSpot = computeSignalSnapshot({
      ...DEFAULT_SIGNAL_INPUTS,
      packCurrent_A: 40,
      trueMaxTemp_C: 63,
      ntcBlindSpot_C: 6, // NTC 57 C goruyor -> 60 C desarj OT kacirildi!
    })
    expect(blindSpot.fault).toBe('None')
    expect(blindSpot.contactorClosed).toBe(true)
    expect(blindSpot.blindSpotMissedOt).toBe(true)
  })

  it('produces complete step-by-step traces for current, voltage, and temperature paths @REQ-PHY-001', () => {
    const snap = computeSignalSnapshot(DEFAULT_SIGNAL_INPUTS)
    expect(buildSignalTrace('current', snap)).toHaveLength(7)
    expect(buildSignalTrace('voltage', snap)).toHaveLength(7)
    expect(buildSignalTrace('temperature', snap)).toHaveLength(6)
  })
})
