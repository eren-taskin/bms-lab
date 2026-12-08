import { describe, expect, it } from 'vitest'
import type { TimingTask } from '../contracts/generated'
import { clampWindowStart, formatPercent, formatUs, mergeFirmwareTasks, windowAroundOverwrite } from './timingClient'

describe('timingClient @REQ-EMB-002', () => {
  it('formats durations in microseconds and milliseconds with Turkish decimal separator', () => {
    expect(formatUs(30)).toBe('30 µs')
    expect(formatUs(999.5)).toBe('999,5 µs')
    expect(formatUs(1250)).toBe('1,25 ms')
    expect(formatUs(10000)).toBe('10 ms')
  })

  it('formats utilization ratios as Turkish percentages', () => {
    expect(formatPercent(0.7)).toBe('%70')
    expect(formatPercent(0.7435)).toBe('%74,4')
  })

  it('clamps Gantt window and jumps near the first block overwrite', () => {
    expect(clampWindowStart(-5, 60, 120)).toBe(0)
    expect(clampWindowStart(120_000, 60, 120)).toBe(119_940)
    expect(windowAroundOverwrite(99_980, 60, 120)).toBe(99_959)
    expect(windowAroundOverwrite(10, 60, 120)).toBe(0)
  })

  it('keeps user WCET and lock values when refreshing task priorities from firmware', () => {
    const edited: TimingTask[] = [
      { name: 'protect', period_ms: 20, priority: 5, wcet_us: 120, lockHold_us: 10 },
      { name: 'measure', period_ms: 10, priority: 4, wcet_us: 250, lockHold_us: 15 },
    ]
    const fromFirmware: TimingTask[] = [
      { name: 'measure', period_ms: 10, priority: 5, wcet_us: 60, lockHold_us: 3 },
      { name: 'protect', period_ms: 20, priority: 4, wcet_us: 30, lockHold_us: 2 },
      { name: 'soc', period_ms: 100, priority: 3, wcet_us: 15, lockHold_us: 1 },
    ]

    expect(mergeFirmwareTasks(edited, fromFirmware)).toEqual([
      { name: 'measure', period_ms: 10, priority: 5, wcet_us: 250, lockHold_us: 15 },
      { name: 'protect', period_ms: 20, priority: 4, wcet_us: 120, lockHold_us: 10 },
      { name: 'soc', period_ms: 100, priority: 3, wcet_us: 15, lockHold_us: 1 },
    ])
  })
})
