import { describe, expect, it } from 'vitest'
import { getLessonById, getLessonsForComponent, LESSON_CATALOG, searchLessons } from './catalog'
import { buildChatGptContext, parseChatGptInstruction } from './contextBridge'
import {
  appendExperimentLog,
  createDefaultEducationState,
  exportLearningStateJson,
  getLessonProgress,
  getLessonStatusBadge,
  importLearningStateJson,
  markMisconceptionResolved,
  recordPrediction,
  setLessonStage,
} from './progressStore'

describe('education catalog and progress store', () => {
  it('has unique persistent lesson IDs and matches Section 4 initial states @REQ-EMB-001 @REQ-EMB-003', () => {
    const ids = LESSON_CATALOG.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)

    const state = createDefaultEducationState()
    expect(state.activeLessonId).toBe('EMB-00.13')

    // EMB-00.01..12: "Teorik incelendi", asla otomatik tamamlandi veya kartta dogrulandi degil
    for (let i = 1; i <= 12; i++) {
      const id = `EMB-00.${String(i).padStart(2, '0')}`
      const entry = getLessonById(id)!
      expect(entry).toBeDefined()
      const prog = getLessonProgress(state, id)
      expect(prog.stages.theory).toBe('done')
      expect(prog.stages.hardware).not.toBe('done')
      expect(getLessonStatusBadge(entry, prog).label).toBe('Teorik incelendi')
    }

    // EMB-00.13: Siradaki ders ve etkilesimli hazir
    const emb13 = getLessonById('EMB-00.13')!
    expect(emb13.ready).toBe(true)
    expect(emb13.isNextLesson).toBe(true)
    expect(getLessonStatusBadge(emb13, getLessonProgress(state, 'EMB-00.13')).label).toBe('Sıradaki ders')

    // Eski Test01A/B arsiv notu tasir, otomatik tamamlanmaz
    const emb01a = getLessonById('EMB-01A')!
    expect(emb01a.archiveNote).toContain('Arşiv')
    expect(getLessonStatusBadge(emb01a, getLessonProgress(state, 'EMB-01A')).label).toBe('Planlandı')
  })

  it('supports lesson search by ID/keyword and links system components @REQ-EMB-007', () => {
    expect(searchLessons('EMB-00.13')[0]?.id).toBe('EMB-00.13')
    expect(searchLessons('nvic').some((l) => l.id === 'EMB-00.13')).toBe(true)
    expect(searchLessons('BASEPRI').some((l) => l.id === 'EMB-00.13')).toBe(true)
    expect(getLessonsForComponent('adc_dma').some((l) => l.id === 'EMB-00.13')).toBe(true)
  })

  it('tracks predictions, misconception log, experiment log, and JSON roundtrip @REQ-UI-002 @REQ-EMB-003', () => {
    let state = createDefaultEducationState()

    state = recordPrediction(
      state,
      'EMB-00.13',
      {
        challengeId: 'pred-preempt',
        scenarioId: 'preempt',
        selectedOptionId: 'dma_wins',
        selectedLabel: 'DMA kazanır',
        isCorrect: false,
        observedSummary: 'EXTI böldü',
        timestamp: '2026-12-09T03:00:00.000Z',
      },
      {
        id: 'M-INT-01',
        title: 'NVIC öncelik yönü',
        wrongBelief: 'Büyük sayı yüksek öncelik sanıldı',
        correction: 'Cortex-M4 NVIC’de küçük sayı yüksek önceliktir.',
      },
    )
    expect(state.misconceptions).toHaveLength(1)
    expect(state.misconceptions[0].resolved).toBe(false)

    state = markMisconceptionResolved(state, 'M-INT-01', true)
    expect(state.misconceptions[0].retested).toBe(true)
    expect(state.misconceptions[0].resolved).toBe(true)

    state = setLessonStage(state, 'EMB-00.13', 'simulation', 'done')
    expect(getLessonProgress(state, 'EMB-00.13').stages.simulation).toBe('done')
    // Donanim dogrulamasi kullanici isaretlemedikce asla done olmaz
    expect(getLessonProgress(state, 'EMB-00.13').stages.hardware).toBe('not_started')

    state = appendExperimentLog(state, {
      id: 'exp-1',
      lessonId: 'EMB-00.13',
      experimentId: 'nvic-preempt',
      title: 'Preemption testi',
      verificationMode: 'conceptual',
      parameters: { dmaPriority: 5, extiPriority: 2 },
      predictionSummary: 'DMA kazanır',
      actualResult: 'EXTI böldü',
      note: '',
      timestamp: '2026-12-09T03:01:00.000Z',
    })

    const json = exportLearningStateJson(state)
    const reimported = importLearningStateJson(json)
    expect(reimported.ok).toBe(true)
    if (reimported.ok) {
      expect(reimported.state.lessons['EMB-00.13'].stages.simulation).toBe('done')
      expect(reimported.state.misconceptions[0].resolved).toBe(true)
      expect(reimported.state.experimentLog).toHaveLength(1)
    }
  })

  it('builds ChatGPT working context and safely validates imported instructions @REQ-EMB-001', () => {
    const state = createDefaultEducationState()
    const ctx = buildChatGptContext(state, {
      lessonId: 'EMB-00.13',
      stepTitle: '4. NVIC hakemi',
      activeQuestion: 'BASEPRI=5 nasıl çalışır?',
    })
    expect(ctx).toContain('Ders kimliği: EMB-00.13')
    expect(ctx).toContain('Interrupt ve NVIC')
    expect(ctx).toContain('BASEPRI=5 nasıl çalışır?')
    expect(ctx).toContain('target/bms_target.c')

    // Kisa yol ders kimligi
    const direct = parseChatGptInstruction('EMB-00.13')
    expect(direct.ok).toBe(true)

    // Guvenli JSON + izinsiz parametrelerin filtrelenmesi
    const valid = parseChatGptInstruction(
      JSON.stringify({
        lessonId: 'EMB-00.13',
        experimentId: 'masked',
        parameterOverrides: { dmaPriority: 3, basepri: 5, evilExec: 'rm -rf /' },
        instruction: 'BASEPRI testini incele.',
      }),
    )
    expect(valid.ok).toBe(true)
    if (valid.ok) {
      expect(valid.value.parameterOverrides).toEqual({ dmaPriority: 3, basepri: 5 })
    }

    // Bilinmeyen ders reddedilir
    const invalid = parseChatGptInstruction(JSON.stringify({ lessonId: 'UNKNOWN-99' }))
    expect(invalid.ok).toBe(false)
  })
})
