import { GUIDED_STEPS, type GuidedStep } from './curriculum'

export interface GuidedProgress {
  currentStepIndex: number
  completedExperiments: string[]
  /** questionId -> secilen sik indeksi */
  answeredQuiz: Record<string, number>
}

export const GUIDED_STORAGE_KEY = 'bms-lab.guided-progress.v1'

export function emptyProgress(): GuidedProgress {
  return {
    currentStepIndex: 0,
    completedExperiments: [],
    answeredQuiz: {},
  }
}

export function loadGuidedProgress(): GuidedProgress {
  if (typeof window === 'undefined') return emptyProgress()
  try {
    const raw = window.localStorage.getItem(GUIDED_STORAGE_KEY)
    if (!raw) return emptyProgress()
    const parsed = JSON.parse(raw) as Partial<GuidedProgress>
    const idx =
      typeof parsed.currentStepIndex === 'number' &&
      parsed.currentStepIndex >= 0 &&
      parsed.currentStepIndex < GUIDED_STEPS.length
        ? parsed.currentStepIndex
        : 0
    const completedExperiments = Array.isArray(parsed.completedExperiments)
      ? parsed.completedExperiments.filter((x): x is string => typeof x === 'string')
      : []
    const answeredQuiz: Record<string, number> = {}
    if (parsed.answeredQuiz && typeof parsed.answeredQuiz === 'object') {
      for (const [k, v] of Object.entries(parsed.answeredQuiz)) {
        if (typeof v === 'number') answeredQuiz[k] = v
      }
    }
    return { currentStepIndex: idx, completedExperiments, answeredQuiz }
  } catch {
    return emptyProgress()
  }
}

export function saveGuidedProgress(p: GuidedProgress): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(GUIDED_STORAGE_KEY, JSON.stringify(p))
  } catch {
    // localStorage kisitliysa yalniz bellek ici
  }
}

export function isQuizPassed(step: GuidedStep, progress: GuidedProgress): boolean {
  return step.quiz.every((q) => progress.answeredQuiz[q.id] === q.correctIndex)
}

export function isExperimentDone(step: GuidedStep, progress: GuidedProgress): boolean {
  return progress.completedExperiments.includes(step.id)
}

export function isStepComplete(step: GuidedStep, progress: GuidedProgress): boolean {
  return isExperimentDone(step, progress) && isQuizPassed(step, progress)
}

export function countCompletedSteps(progress: GuidedProgress): number {
  return GUIDED_STEPS.filter((s) => isStepComplete(s, progress)).length
}

export function markExperimentDone(progress: GuidedProgress, stepId: string): GuidedProgress {
  if (progress.completedExperiments.includes(stepId)) return progress
  return {
    ...progress,
    completedExperiments: [...progress.completedExperiments, stepId],
  }
}

export function recordQuizAnswer(progress: GuidedProgress, questionId: string, optionIndex: number): GuidedProgress {
  return {
    ...progress,
    answeredQuiz: {
      ...progress.answeredQuiz,
      [questionId]: optionIndex,
    },
  }
}
