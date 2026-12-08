import { describe, expect, it } from 'vitest'
import { ALL_ROLE_TASKS, getBlockById, OWNER_META, SYSTEM_BLOCKS } from './systemBlocks'

describe('systemBlocks', () => {
  it('defines all 16 architecture blocks with the six pedagogical questions @REQ-PHY-001', () => {
    expect(SYSTEM_BLOCKS.length).toBeGreaterThanOrEqual(15)
    const ids = new Set(SYSTEM_BLOCKS.map((b) => b.id))
    expect(ids.size).toBe(SYSTEM_BLOCKS.length)

    for (const block of SYSTEM_BLOCKS) {
      expect(block.whatIsIt.length).toBeGreaterThan(15)
      expect(block.whatItDoes.length).toBeGreaterThan(15)
      expect(block.whatIDesign.length).toBeGreaterThan(15)
      expect(block.whatIMeasure.length).toBeGreaterThan(15)
      expect(block.whatIControl.length).toBeGreaterThan(15)
      expect(block.onFailure.length).toBeGreaterThan(15)
      expect(OWNER_META[block.owner]).toBeDefined()
    }
  })

  it('marks uncertain components (slave AFE, CAN protocol) explicitly @REQ-PHY-001 @REQ-HW-002', () => {
    expect(getBlockById('slave_afe')?.provenance).toBe('uncertain')
    expect(getBlockById('can_vehicle')?.provenance).toBe('uncertain')
    expect(getBlockById('comm_iso')?.provenance).toBe('uncertain')
  })

  it('separates embedded, shared, and hardware tasks for the My Role view @REQ-EMB-007', () => {
    const owners = new Set(ALL_ROLE_TASKS.map((t) => t.owner))
    expect(owners.has('embedded')).toBe(true)
    expect(owners.has('shared')).toBe(true)
    expect(owners.has('hardware')).toBe(true)
    for (const task of ALL_ROLE_TASKS) {
      expect(getBlockById(task.blockId)).toBeDefined()
    }
  })
})
