import { describe, expect, it } from 'vitest'
import { labSections, statusLabel } from './labs'

describe('labSections', () => {
  it('lists the six lab sections from the plan with unique ids', () => {
    expect(labSections).toHaveLength(6)
    expect(new Set(labSections.map((s) => s.id)).size).toBe(6)
  })

  it('does not present any section as available in the Phase 0 skeleton @REQ-INF-005', () => {
    expect(labSections.every((s) => s.status !== 'available')).toBe(true)
  })

  it('labels statuses in Turkish', () => {
    expect(statusLabel('planned')).toBe('Planlı')
  })
})
