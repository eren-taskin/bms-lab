import { describe, expect, it } from 'vitest'
import { EMB0013_EXERCISES, EMB0013_HINT_LADDER, EMB0013_PREDICTIONS, EMB0013_WHY_QUESTIONS } from './emb0013Data'
import {
  computePollingComparison,
  DEFAULT_PRIORITY_CONFIGS,
  INTERRUPT_LIFECYCLE_STEPS,
  isMaskedByBasepri,
  simulatePriorityScenario,
} from './nvicSim'

describe('EMB-00.13 NVIC conceptual simulator and content', () => {
  it('has 9 lifecycle steps where every step starts with a "without this" problem @REQ-EMB-001', () => {
    expect(INTERRUPT_LIFECYCLE_STEPS).toHaveLength(9)
    for (const step of INTERRUPT_LIFECYCLE_STEPS) {
      expect(step.withoutThisProblem.length).toBeGreaterThan(40)
      expect(step.solutionExplanation.length).toBeGreaterThan(30)
      expect(step.stack.length).toBeGreaterThanOrEqual(2)
    }
    // Adim 5 (index 4) Cortex-M4 donanimsal stack frame itmesini gosterir
    expect(INTERRUPT_LIFECYCLE_STEPS[4].stack.some((s) => s.kind === 'hw_frame')).toBe(true)
    expect(INTERRUPT_LIFECYCLE_STEPS[4].cpu.lr).toContain('EXC_RETURN')
  })

  it('quantifies polling vs per-sample IRQ vs DMA block IRQ load @REQ-EMB-002', () => {
    const m = computePollingComparison(272_727, 2727)
    expect(m.dmaIrqCountPerSec).toBe(100)
    expect(m.perSampleIrqCountPerSec).toBe(272_727)
    expect(m.pollingBusyWaitPct).toBeGreaterThan(90)
    expect(m.dmaBlockIrqPct).toBeLessThan(5)
    expect(m.cpuFreeForBmsMs).toBeGreaterThan(9.5)
  })

  it('enforces Cortex-M4 NVIC priority direction (lower number = higher priority) @REQ-EMB-002', () => {
    // Preemption: EXTI (2) < DMA (5) -> EXTI DMA'yi boler, 2 stack cercevesi
    const preempt = simulatePriorityScenario(DEFAULT_PRIORITY_CONFIGS.preempt)
    expect(preempt.didPreempt).toBe(true)
    expect(preempt.maxStackDepthFrames).toBe(2)

    // EXTI (7) >= DMA (5) yapilirsa preemption olmaz, pending bekler
    const noPreempt = simulatePriorityScenario({
      ...DEFAULT_PRIORITY_CONFIGS.preempt,
      extiPriority: 7,
      dmaPriority: 5,
    })
    expect(noPreempt.didPreempt).toBe(false)
    expect(noPreempt.wasPending).toBe(true)
    expect(noPreempt.maxStackDepthFrames).toBe(1)

    // Pending senaryosu: EXTI (2) calisirken DMA (5) gelir -> kaybolmaz, ISPR'de bekler
    const pending = simulatePriorityScenario(DEFAULT_PRIORITY_CONFIGS.pending)
    expect(pending.didPreempt).toBe(false)
    expect(pending.wasPending).toBe(true)
    expect(pending.dmaLatencyUs).toBeGreaterThan(0)
  })

  it('models BASEPRI masking, critical-section breach, ISER disable, and long ISR overrun @REQ-EMB-002', () => {
    expect(isMaskedByBasepri(5, 5)).toBe(true)
    expect(isMaskedByBasepri(6, 5)).toBe(true)
    expect(isMaskedByBasepri(3, 5)).toBe(false)
    expect(isMaskedByBasepri(5, 0)).toBe(false)

    // BASEPRI=5, DMA=5 -> guvenle maskelenir
    const safeMask = simulatePriorityScenario(DEFAULT_PRIORITY_CONFIGS.masked)
    expect(safeMask.wasMasked).toBe(true)
    expect(safeMask.didPreempt).toBe(false)

    // BASEPRI=5, DMA=3 -> kritik bolgeyi deler (yaris durumu uyarisi)
    const breached = simulatePriorityScenario({ ...DEFAULT_PRIORITY_CONFIGS.masked, dmaPriority: 3 })
    expect(breached.wasMasked).toBe(false)
    expect(breached.didPreempt).toBe(true)
    expect(breached.bmsWarning).toContain('configASSERT')

    // ISER=0 -> kesme hic calismaz
    const disabled = simulatePriorityScenario({ ...DEFAULT_PRIORITY_CONFIGS.masked, dmaEnabled: false })
    expect(disabled.wasMasked).toBe(true)
    expect(disabled.maxStackDepthFrames).toBe(0)

    // Uzun ISR (11,5 ms > 10 ms blok) -> tasma
    const overrun = simulatePriorityScenario(DEFAULT_PRIORITY_CONFIGS.long_isr)
    expect(overrun.hadOverrun).toBe(true)

    // Kisa ISR (180 us) -> tasma yok
    const okIsr = simulatePriorityScenario({ ...DEFAULT_PRIORITY_CONFIGS.long_isr, dmaIsrUs: 180 })
    expect(okIsr.hadOverrun).toBe(false)
  })

  it('provides 10 why-questions, 4 prediction challenges, 5-level hints, and diverse exercises @REQ-EMB-001', () => {
    expect(EMB0013_WHY_QUESTIONS).toHaveLength(10)
    expect(EMB0013_PREDICTIONS).toHaveLength(4)
    expect(EMB0013_HINT_LADDER.levels).toHaveLength(5)
    const kinds = new Set(EMB0013_EXERCISES.map((e) => e.kind))
    expect(kinds.has('ordering')).toBe(true)
    expect(kinds.has('numeric')).toBe(true)
    expect(kinds.has('code_reading')).toBe(true)
    expect(kinds.has('debug')).toBe(true)
    expect(kinds.has('free_text')).toBe(true)
  })
})
