import { describe, expect, it } from 'vitest'
import { BmsSettingsFields, type BmsSettings } from '../contracts/generated'
import fixture from '../contracts/fixtures/bmsSettings.json'
import { changedSettings, formatSi } from './bmsClient'

const report = fixture as BmsSettings

describe('BMS settings @REQ-DATA-004', () => {
  it('fixture carries exactly the generated fields', () => {
    expect(Object.keys(fixture).sort()).toEqual([...BmsSettingsFields].sort())
  })

  it('reports only changed settings @REQ-DATA-001', () => {
    expect(changedSettings(report, report)).toEqual([])
    expect(changedSettings({ ...report, cellOvTrip_V: 4.25 }, report)).toEqual(['cellOvTrip_V'])
  })
})

describe('formatSi @REQ-SIM-004', () => {
  it('formats the report resolutions', () => {
    expect(formatSi(0.0658, 'V')).toBe('65,8 mV')
    expect(formatSi(0.0596, 'A', 2)).toBe('60 mA')
    expect(formatSi(122, 'A')).toBe('122 A')
  })
})
