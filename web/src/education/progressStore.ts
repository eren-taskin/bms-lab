import { getLessonById, LESSON_CATALOG } from './catalog'
import type {
  CompetencyLevel,
  EducationStoreState,
  ExperimentLogEntry,
  LessonCatalogEntry,
  LessonProgress,
  MisconceptionRecord,
  PredictionRecord,
  ProgressStageKey,
  StageState,
} from './types'

export const EDUCATION_STORAGE_KEY = 'bms-lab.education.v1'
export const DEFAULT_ACTIVE_LESSON_ID = 'EMB-00.13'

const ALL_STAGES: ProgressStageKey[] = ['theory', 'concept', 'simulation', 'coding', 'sil', 'hardware']

export function createInitialLessonProgress(entry: LessonCatalogEntry): LessonProgress {
  const stages = {} as Record<ProgressStageKey, StageState>
  for (const key of ALL_STAGES) {
    if (!entry.applicableStages.includes(key)) {
      stages[key] = 'not_applicable'
    } else if (key === 'theory') {
      stages[key] = entry.initialTheoryState
    } else {
      stages[key] = 'not_started'
    }
  }
  return {
    lessonId: entry.id,
    stages,
    competency: entry.initialTheoryState === 'done' ? 'understands_basics' : 'needs_explanation',
    lastVisitedStep: 'problem',
    lastExperimentId: null,
    predictions: {},
    completedExercises: [],
    notes: '',
    updatedAt: new Date(0).toISOString(),
  }
}

export function createDefaultEducationState(): EducationStoreState {
  const lessons: Record<string, LessonProgress> = {}
  for (const entry of LESSON_CATALOG) {
    lessons[entry.id] = createInitialLessonProgress(entry)
  }
  return {
    version: 1,
    activeLessonId: DEFAULT_ACTIVE_LESSON_ID,
    lessons,
    misconceptions: [],
    experimentLog: [],
    dailyMinutesGoal: 240,
  }
}

export function loadEducationState(): EducationStoreState {
  const fallback = createDefaultEducationState()
  try {
    const raw = window.localStorage.getItem(EDUCATION_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<EducationStoreState>
    return mergeWithCatalog(parsed, fallback)
  } catch {
    return fallback
  }
}

export function saveEducationState(state: EducationStoreState): void {
  try {
    window.localStorage.setItem(EDUCATION_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ozel pencere veya depolama kotasi durumunda sessizce devam et.
  }
}

function mergeWithCatalog(
  raw: Partial<EducationStoreState>,
  fallback: EducationStoreState,
): EducationStoreState {
  const lessons: Record<string, LessonProgress> = { ...fallback.lessons }
  if (raw.lessons && typeof raw.lessons === 'object') {
    for (const entry of LESSON_CATALOG) {
      const saved = raw.lessons[entry.id]
      if (!saved || typeof saved !== 'object') continue
      const base = fallback.lessons[entry.id]
      const mergedStages = { ...base.stages }
      if (saved.stages && typeof saved.stages === 'object') {
        for (const key of ALL_STAGES) {
          if (!entry.applicableStages.includes(key)) {
            mergedStages[key] = 'not_applicable'
          } else if (isValidStageState(saved.stages[key])) {
            mergedStages[key] = saved.stages[key]
          }
        }
      }
      lessons[entry.id] = {
        lessonId: entry.id,
        stages: mergedStages,
        competency: isValidCompetency(saved.competency) ? saved.competency : base.competency,
        lastVisitedStep: typeof saved.lastVisitedStep === 'string' ? saved.lastVisitedStep : base.lastVisitedStep,
        lastExperimentId: typeof saved.lastExperimentId === 'string' ? saved.lastExperimentId : null,
        predictions:
          saved.predictions && typeof saved.predictions === 'object' ? { ...saved.predictions } : {},
        completedExercises: Array.isArray(saved.completedExercises)
          ? saved.completedExercises.filter((x): x is string => typeof x === 'string')
          : [],
        notes: typeof saved.notes === 'string' ? saved.notes : '',
        updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : base.updatedAt,
      }
    }
  }
  const activeLessonId =
    typeof raw.activeLessonId === 'string' && getLessonById(raw.activeLessonId)
      ? getLessonById(raw.activeLessonId)!.id
      : fallback.activeLessonId

  return {
    version: 1,
    activeLessonId,
    lessons,
    misconceptions: Array.isArray(raw.misconceptions) ? raw.misconceptions : [],
    experimentLog: Array.isArray(raw.experimentLog) ? raw.experimentLog : [],
    dailyMinutesGoal:
      typeof raw.dailyMinutesGoal === 'number' && raw.dailyMinutesGoal >= 30 && raw.dailyMinutesGoal <= 600
        ? raw.dailyMinutesGoal
        : fallback.dailyMinutesGoal,
  }
}

function isValidStageState(v: unknown): v is StageState {
  return (
    v === 'not_started' ||
    v === 'in_progress' ||
    v === 'done' ||
    v === 'needs_review' ||
    v === 'not_applicable'
  )
}

function isValidCompetency(v: unknown): v is CompetencyLevel {
  return (
    v === 'needs_explanation' ||
    v === 'understands_basics' ||
    v === 'applies_with_help' ||
    v === 'applies_independently' ||
    v === 'can_teach'
  )
}

export function getLessonProgress(state: EducationStoreState, lessonId: string): LessonProgress {
  const existing = state.lessons[lessonId]
  if (existing) return existing
  const entry = getLessonById(lessonId)
  if (entry) return createInitialLessonProgress(entry)
  return createInitialLessonProgress(LESSON_CATALOG[0])
}

/**
 * Ders durumunu kullaniciya durust ve tek anlamsiz "tamamlandi" kutusu olmadan ozetler.
 * Gercek kart testi yapilmadan hicbir ders "Kartta dogrulandi" olarak gosterilmez.
 */
export function getLessonStatusBadge(
  entry: LessonCatalogEntry,
  progress: LessonProgress,
): { label: string; tone: 'next' | 'theory' | 'active' | 'waiting_hw' | 'verified' | 'planned' | 'review' } {
  const applicable = entry.applicableStages
  const states = applicable.map((k) => progress.stages[k])
  if (states.some((s) => s === 'needs_review')) {
    return { label: 'Tekrar gerekiyor', tone: 'review' }
  }
  const allDone = applicable.length > 0 && states.every((s) => s === 'done')
  if (allDone) {
    return {
      label: applicable.includes('hardware') ? 'Kartta doğrulandı' : 'Doğrulandı',
      tone: 'verified',
    }
  }
  const nonTheoryDone = applicable.filter((k) => k !== 'theory').some((k) => progress.stages[k] === 'done')
  const nonTheoryActive = applicable.filter((k) => k !== 'theory').some((k) => progress.stages[k] === 'in_progress')

  if (
    applicable.includes('hardware') &&
    progress.stages.hardware === 'not_started' &&
    applicable.filter((k) => k !== 'hardware').every((k) => progress.stages[k] === 'done')
  ) {
    return { label: 'Kart testi bekliyor', tone: 'waiting_hw' }
  }
  if (nonTheoryDone || nonTheoryActive || progress.stages.theory === 'in_progress') {
    return { label: 'Devam ediyor', tone: 'active' }
  }
  if (progress.stages.theory === 'done') {
    return { label: 'Teorik incelendi', tone: 'theory' }
  }
  if (entry.isNextLesson) {
    return { label: 'Sıradaki ders', tone: 'next' }
  }
  if (!entry.ready) {
    return { label: 'Planlandı', tone: 'planned' }
  }
  return { label: 'Henüz başlanmadı', tone: 'planned' }
}

/** Yalniz kullanici tarafindan acikca degistirilen asama durumu (@REQ-EMB-003). */
export function setLessonStage(
  state: EducationStoreState,
  lessonId: string,
  stage: ProgressStageKey,
  nextState: StageState,
  nowIso = new Date().toISOString(),
): EducationStoreState {
  const entry = getLessonById(lessonId)
  if (!entry || !entry.applicableStages.includes(stage)) return state
  const prev = getLessonProgress(state, lessonId)
  return {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prev,
        stages: { ...prev.stages, [stage]: nextState },
        updatedAt: nowIso,
      },
    },
  }
}

export function setLessonCompetency(
  state: EducationStoreState,
  lessonId: string,
  competency: CompetencyLevel,
  nowIso = new Date().toISOString(),
): EducationStoreState {
  const prev = getLessonProgress(state, lessonId)
  return {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: { ...prev, competency, updatedAt: nowIso },
    },
  }
}

export function updateLessonVisit(
  state: EducationStoreState,
  lessonId: string,
  stepId: string,
  experimentId?: string,
  nowIso = new Date().toISOString(),
): EducationStoreState {
  const prev = getLessonProgress(state, lessonId)
  return {
    ...state,
    activeLessonId: lessonId,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prev,
        lastVisitedStep: stepId,
        lastExperimentId: experimentId ?? prev.lastExperimentId,
        updatedAt: nowIso,
      },
    },
  }
}

export function updateLessonNotes(
  state: EducationStoreState,
  lessonId: string,
  notes: string,
  nowIso = new Date().toISOString(),
): EducationStoreState {
  const prev = getLessonProgress(state, lessonId)
  return {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: { ...prev, notes, updatedAt: nowIso },
    },
  }
}

export function recordPrediction(
  state: EducationStoreState,
  lessonId: string,
  record: PredictionRecord,
  misconception?: { id: string; title: string; wrongBelief: string; correction: string },
): EducationStoreState {
  const prev = getLessonProgress(state, lessonId)
  let misconceptions = state.misconceptions
  if (!record.isCorrect && misconception) {
    const exists = misconceptions.some((m) => m.id === misconception.id)
    if (!exists) {
      const nextMisc: MisconceptionRecord = {
        id: misconception.id,
        lessonId,
        title: misconception.title,
        wrongBelief: misconception.wrongBelief,
        correction: misconception.correction,
        recordedAt: record.timestamp,
        retested: false,
        resolved: false,
      }
      misconceptions = [nextMisc, ...misconceptions]
    }
  }
  return {
    ...state,
    misconceptions,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prev,
        lastExperimentId: record.scenarioId,
        predictions: {
          ...prev.predictions,
          [record.challengeId]: record,
        },
        updatedAt: record.timestamp,
      },
    },
  }
}

export function markMisconceptionResolved(
  state: EducationStoreState,
  misconceptionId: string,
  resolved: boolean,
): EducationStoreState {
  return {
    ...state,
    misconceptions: state.misconceptions.map((m) =>
      m.id === misconceptionId ? { ...m, retested: true, resolved } : m,
    ),
  }
}

export function markExerciseCompleted(
  state: EducationStoreState,
  lessonId: string,
  exerciseId: string,
  nowIso = new Date().toISOString(),
): EducationStoreState {
  const prev = getLessonProgress(state, lessonId)
  if (prev.completedExercises.includes(exerciseId)) return state
  return {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        ...prev,
        completedExercises: [...prev.completedExercises, exerciseId],
        updatedAt: nowIso,
      },
    },
  }
}

export function appendExperimentLog(
  state: EducationStoreState,
  entry: ExperimentLogEntry,
): EducationStoreState {
  return {
    ...state,
    experimentLog: [entry, ...state.experimentLog].slice(0, 100),
  }
}

export function exportLearningStateJson(state: EducationStoreState): string {
  return JSON.stringify(state, null, 2)
}

export function importLearningStateJson(jsonText: string): { ok: true; state: EducationStoreState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as Partial<EducationStoreState>
    if (!parsed || typeof parsed !== 'object' || typeof parsed.lessons !== 'object') {
      return { ok: false, error: 'Geçerli bir LEARNING_STATE.json nesnesi bulunamadı.' }
    }
    return { ok: true, state: mergeWithCatalog(parsed, createDefaultEducationState()) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'JSON ayrıştırılamadı.' }
  }
}
