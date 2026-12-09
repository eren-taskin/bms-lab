import { describe, expect, it } from 'vitest'
import { buildCommFrames } from './commFrames'
import { computeSignalSnapshot, DEFAULT_SIGNAL_INPUTS } from './signalMath'

describe('commFrames', () => {
  it('encodes 8-byte draft slave and CAN frames from live snapshot values @REQ-HW-002 @REQ-EMB-002', () => {
    const snap = computeSignalSnapshot(DEFAULT_SIGNAL_INPUTS)
    const frames = buildCommFrames(snap, 3)

    expect(frames).toHaveLength(6)
    for (const f of frames) {
      expect(f.bytes).toHaveLength(8)
      expect(f.hexBytes).toHaveLength(8)
      expect(f.dlc).toBe(8)
    }

    const status = frames.find((f) => f.id === 'can-180')!
    expect(status.period_ms).toBe(100)
    // Contactor closed = 1, state = READY (1), alive = 3
    expect(status.bytes[5]).toBe(1)
    expect(status.bytes[6]).toBe(1)
    expect(status.bytes[7]).toBe(3)
  })

  it('drops CAN charge/discharge limits to 0 A and sets fault bitmask on ChargeOc @REQ-SIM-006', () => {
    const snap = computeSignalSnapshot({ ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: -80 })
    const frames = buildCommFrames(snap, 1)

    const limits = frames.find((f) => f.id === 'can-181')!
    // CCL (B0-B1) = 0, DCL (B2-B3) = 0 because contactor is open
    expect(limits.bytes[0]).toBe(0)
    expect(limits.bytes[1]).toBe(0)
    expect(limits.bytes[2]).toBe(0)
    expect(limits.bytes[3]).toBe(0)

    const faults = frames.find((f) => f.id === 'can-183')!
    // ChargeOc = bit 2 -> 0x04
    expect(faults.bytes[2] & 0x04).toBe(0x04)
  })
})
