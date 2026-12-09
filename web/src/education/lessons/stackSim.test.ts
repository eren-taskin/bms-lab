import { describe, expect, it } from 'vitest'
import { EMB0014_EXERCISES, EMB0014_HINT_LADDER, EMB0014_PREDICTIONS, EMB0014_WHY_QUESTIONS } from './emb0014Data'
import { evaluateStackBudget, STACK_SCENARIOS } from './stackSim'

describe('EMB-00.14 Stack and Context simulator', () => {
  it('includes without-this problems on every step of all 3 scenarios @REQ-EMB-001', () => {
    for (const sc of Object.values(STACK_SCENARIOS)) {
      expect(sc.steps.length).toBeGreaterThanOrEqual(2)
      for (const step of sc.steps) {
        expect(step.withoutThisProblem.length).toBeGreaterThan(35)
        expect(step.solutionExplanation.length).toBeGreaterThan(30)
        expect(step.slots.length).toBeGreaterThanOrEqual(2)
      }
    }
    // FreeRTOS context switch MSP/PSP ve R4-R11 yazilim cercevesini gosterir
    expect(STACK_SCENARIOS.rtos_switch.steps[1].slots.some((s) => s.kind === 'sw_frame')).toBe(true)
    expect(STACK_SCENARIOS.rtos_switch.steps[2].activePointer).toBe('PSP (protect)')
  })

  it('detects stack overflow when local uint16_t[512] exceeds 256-word (1 KB) BMS task stack @REQ-EMB-002', () => {
    const safe = evaluateStackBudget(256, 32, 3, true)
    expect(safe.stackLimitBytes).toBe(1024)
    expect(safe.overflowed).toBe(false)
    expect(safe.highWaterMarkWords).toBeGreaterThan(100)

    const overflow = evaluateStackBudget(256, 512, 3, true)
    expect(overflow.overflowed).toBe(true)
    expect(overflow.overflowBytes).toBeGreaterThan(0)
    expect(overflow.highWaterMarkWords).toBe(0)
  })

  it('provides 10 why questions, prediction challenges, 5-level hints, and exercises @REQ-EMB-001', () => {
    expect(EMB0014_WHY_QUESTIONS).toHaveLength(10)
    expect(EMB0014_PREDICTIONS).toHaveLength(2)
    expect(EMB0014_HINT_LADDER.levels).toHaveLength(5)
    expect(EMB0014_EXERCISES.length).toBeGreaterThanOrEqual(3)
  })
})
