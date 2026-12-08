import { describe, expect, it } from 'vitest'
import { GLOSSARY, GLOSSARY_LIST } from './glossary'

describe('glossary', () => {
  it('explains core BMS and embedded abbreviations in Turkish @REQ-DATA-001', () => {
    const required = ['OCV', 'SOC', 'OV', 'UV', 'OC', 'OT', 'UT', 'AFE', 'NTC', 'WCET', 'RTA', 'LIU_LAYLAND', 'VDDA', 'DMA', 'CAN']
    for (const key of required) {
      const entry = GLOSSARY[key]
      expect(entry, `${key} sozlukte olmali`).toBeDefined()
      expect(entry.expansion.length).toBeGreaterThan(4)
      expect(entry.short.length).toBeGreaterThan(15)
    }
  })

  it('tags every glossary entry with a valid provenance @REQ-DATA-001', () => {
    for (const entry of GLOSSARY_LIST) {
      expect(['report', 'assumption', 'concept']).toContain(entry.provenance)
    }
  })
})
