import { describe, expect, it } from 'vitest'
import { DataSourceValues, SCHEMA_VERSION, TelemetryFrameFields, type TelemetryFrame } from '../contracts/generated'
import fixture from '../contracts/fixtures/telemetryFrame.json'
import { appendFrame, emptyBuffer, series } from './frameBuffer'

const frame = (seq: number, sessionId = 's1'): TelemetryFrame => ({
  schemaVersion: SCHEMA_VERSION,
  sessionId,
  source: 'Sim',
  seq,
  t_s: seq * 0.05,
  packVoltage_V: 129,
  packCurrent_A: 20,
  packSoc: 0.65,
  groupVoltages_V: [3.7],
  measured: null,
  protection: null,
  firmware: null,
  thermal: null,
})

describe('appendFrame @REQ-UI-003', () => {
  it('counts no gaps for consecutive frames', () => {
    let b = emptyBuffer()
    for (let i = 0; i < 5; i++) b = appendFrame(b, frame(i))
    expect(b.frames).toHaveLength(5)
    expect(b.gaps).toBe(0)
  })

  it('counts a gap when a frame is missing', () => {
    let b = appendFrame(emptyBuffer(), frame(0))
    b = appendFrame(b, frame(2))
    expect(b.gaps).toBe(1)
  })

  it('refuses frames from another session', () => {
    const b = appendFrame(emptyBuffer(), frame(0, 'a'))
    expect(() => appendFrame(b, frame(1, 'b'))).toThrow()
  })

  it('extracts a time series', () => {
    const b = appendFrame(appendFrame(emptyBuffer(), frame(0)), frame(1))
    expect(series(b.frames, (f) => f.packSoc)).toEqual([
      { t: 0, v: 0.65 },
      { t: 0.05, v: 0.65 },
    ])
  })
})

describe('C# sozlesme ornegi @REQ-DATA-004', () => {
  it('has exactly the fields of the generated TelemetryFrame type', () => {
    expect(Object.keys(fixture).sort()).toEqual([...TelemetryFrameFields].sort())
  })

  it('uses a text enum value and the current schema version', () => {
    expect(DataSourceValues).toContain(fixture.source)
    expect(fixture.schemaVersion).toBe(SCHEMA_VERSION)
  })
})
