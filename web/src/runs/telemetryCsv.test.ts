import { describe, expect, it } from 'vitest'
import type { TelemetryFrame } from '../contracts/generated'
import csv from '../contracts/fixtures/recording.csv?raw'
import recording from '../contracts/fixtures/recording.json'
import { parseTelemetryCsv } from './telemetryCsv'

const expected = recording as TelemetryFrame[]
const header = 'seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc'

describe('parseTelemetryCsv @REQ-UI-001', () => {
  it('reads the C#-written CSV back to the exact same frames', () => {
    const frames = parseTelemetryCsv(csv, expected[0].sessionId)
    expect(frames).toEqual(expected)
  })

  it('keeps full double precision (0.1 + 0.2)', () => {
    const frames = parseTelemetryCsv(csv, 's')
    expect(frames[2].packSoc).toBe(0.1 + 0.2)
  })

  it('accepts Windows line endings', () => {
    expect(parseTelemetryCsv(csv.replace(/\n/g, '\r\n'), 's')).toHaveLength(3)
  })

  it.each([
    ['a,b\n1,2\n', 'başlığı'],
    [`${header}\n0,0,Sim,1,2\n`, 'Satır 2'],
    [`${header}\n0,0,Lab,1,2,0.5\n`, 'kip'],
    [`${header}\n0,0,Sim,1,2,x\n`, 'sayı'],
    [`${header}\n`, 'veri satırı'],
    [`${header}\n0,0,Sim,1,2,0.5\n2,0.1,Sim,1,2,0.5\n`, 'ardışık'],
  ])('rejects malformed CSV %#', (text, message) => {
    expect(() => parseTelemetryCsv(text, 's')).toThrow(message)
  })

  it('still reads the phase 1c CSV without measurement columns', () => {
    const old = `${header},v01_V\n0,0,Sim,126,0,0.5,3.6\n1,0.05,Sim,125.9,20,0.4999,3.597\n`
    const frames = parseTelemetryCsv(old, 's')
    expect(frames).toHaveLength(2)
    expect(frames[1].measured).toBeNull()
    expect(frames[1].groupVoltages_V).toEqual([3.597])
  })

  it('rejects mixed modes @REQ-DATA-003', () => {
    expect(() => parseTelemetryCsv(`${header}\n0,0,Sim,1,2,0.5\n1,0.1,Meas,1,2,0.5\n`, 's')).toThrow('karıştırılamaz')
  })
})
