import { describe, expect, it } from 'vitest'
import { computeSignalSnapshot, DEFAULT_SIGNAL_INPUTS } from '../map/signalMath'
import { GUIDED_STEPS } from './curriculum'
import {
  countCompletedSteps,
  emptyProgress,
  isStepComplete,
  markExperimentDone,
  recordQuizAnswer,
} from './progressStore'

describe('guided curriculum and progressStore', () => {
  it('provides 12 ordered BMS steps with focus blocks, experiments, and 2-3 quiz questions each @REQ-EMB-001 @REQ-EMB-007', () => {
    expect(GUIDED_STEPS).toHaveLength(12)
    const ids = new Set(GUIDED_STEPS.map((s) => s.id))
    expect(ids.size).toBe(12)

    GUIDED_STEPS.forEach((step, idx) => {
      expect(step.number).toBe(idx + 1)
      expect(step.focusBlocks.length).toBeGreaterThan(0)
      expect(step.quiz.length).toBeGreaterThanOrEqual(2)
      expect(step.quiz.length).toBeLessThanOrEqual(3)
      for (const q of step.quiz) {
        expect(q.options).toHaveLength(3)
        expect(q.explanation.length).toBeGreaterThan(10)
      }
    })
  })

  it('tracks experiment completion and quiz correctness per step @REQ-EMB-003 @REQ-DATA-001', () => {
    const step4 = GUIDED_STEPS[3] // Akim olcumu (ChargeOc)
    const snapNormal = computeSignalSnapshot(DEFAULT_SIGNAL_INPUTS)
    const snapOc = computeSignalSnapshot({ ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: -80 })

    expect(
      step4.tryThis.check({
        snapshot: snapNormal,
        viewMode: 'signal',
        signalPath: 'current',
        selectedCommFrameId: 'can-180',
        visitedCodeOrAdvanced: false,
      }),
    ).toBe(false)

    expect(
      step4.tryThis.check({
        snapshot: snapOc,
        viewMode: 'signal',
        signalPath: 'current',
        selectedCommFrameId: 'can-180',
        visitedCodeOrAdvanced: false,
      }),
    ).toBe(true)

    let p = emptyProgress()
    expect(countCompletedSteps(p)).toBe(0)
    p = markExperimentDone(p, step4.id)
    expect(isStepComplete(step4, p)).toBe(false)
    for (const q of step4.quiz) {
      p = recordQuizAnswer(p, q.id, q.correctIndex)
    }
    expect(isStepComplete(step4, p)).toBe(true)
    expect(countCompletedSteps(p)).toBe(1)
  })
})
