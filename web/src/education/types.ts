/**
 * BMS Engineering Lab egitim sistemi veri modeli.
 * Ana kaynak: docs/egitim/OGRETIM-PLANI.md (Bolum 6, 7, 15, 16, 17, 21).
 */

export type WorkMode = 'learning' | 'sandbox'

export type TrackId = 'embedded' | 'battery' | 'control'

export type ExplanationDepth = 'basic' | 'engineering' | 'register'

/** Cok boyutlu ders asamalari (OGRETIM-PLANI.md Bolum 17). */
export type ProgressStageKey = 'theory' | 'concept' | 'simulation' | 'coding' | 'sil' | 'hardware'

export type StageState = 'not_started' | 'in_progress' | 'done' | 'needs_review' | 'not_applicable'

export type CompetencyLevel =
  | 'needs_explanation'
  | 'understands_basics'
  | 'applies_with_help'
  | 'applies_independently'
  | 'can_teach'

export type VerificationMode = 'conceptual' | 'sim' | 'sil' | 'hardware' | 'archive'

export type ContentProvenance = 'report' | 'assumption' | 'conceptual' | 'archive'

export interface SourceReference {
  label: string
  provenance: ContentProvenance
  note?: string
}

export interface LessonCatalogEntry {
  /** Kalici ve benzersiz ders kimligi (orn. EMB-00.13, BAT-05, CTL-13). */
  id: string
  title: string
  titleEn: string
  track: TrackId
  module: string
  order: number
  /** Dersin interaktif icerigi bu surumde hazir mi; hazir degilse "Planlandi" gosterilir. */
  ready: boolean
  /** Ogretim planindaki su anki siradaki ders (EMB-00.13). */
  isNextLesson?: boolean
  /** Baslangic teorik durumu (Bolum 4: EMB-00.01..12 teorik olarak incelendi). */
  initialTheoryState: StageState
  /** Bu ders icin gecerli olan dogrulama asamalari (teorik derste donanim zorunlu olmayabilir). */
  applicableStages: ProgressStageKey[]
  prerequisites: string[]
  estimatedMinutes: number
  searchTerms: string[]
  summary: string
  relatedSystemComponents: string[]
  relatedFirmwareFiles: string[]
  relatedLegacyLessonIds?: string[]
  /** Gecmis deney/model arsiv notu (varsayilan gercek parametre degildir). */
  archiveNote?: string
}

export interface PredictionOption {
  id: string
  label: string
  isCorrect: boolean
  /** Cevaptaki dogru kisim (varsa). */
  correctPart: string
  /** Eksik veya hatali kisim. */
  wrongPart: string
  /** Dogru fiziksel/yazilimsal mekanizma. */
  explanation: string
  /** Yanilgi kaydina eklenecek kimlik (yanlis secenekte). */
  misconceptionId?: string
  misconceptionTitle?: string
}

export interface PredictionChallenge {
  id: string
  scenarioId: string
  prompt: string
  contextHint: string
  options: PredictionOption[]
  recheckPrompt: string
}

/** 5 seviyeli asamali ipucu merdiveni (Bolum 5.8). */
export interface HintLadder {
  id: string
  title: string
  problemStatement: string
  starterCode: string
  levels: [string, string, string, string, string]
}

export type ExerciseKind = 'concept' | 'numeric' | 'ordering' | 'code_reading' | 'debug' | 'free_text'

export interface LessonExercise {
  id: string
  kind: ExerciseKind
  title: string
  prompt: string
  codeSnippet?: string
  /** concept / code_reading / debug secenekleri */
  options?: PredictionOption[]
  /** numeric icin beklenen deger ve tolerans */
  numericExpected?: number
  numericTolerance?: number
  numericUnit?: string
  numericExplanation?: string
  /** ordering icin dogru sira */
  orderItems?: string[]
  orderExplanation?: string
  /** free_text icin ornek cevap ve degerlendirme olcutleri (yerel, AI gerektirmez) */
  rubricCriteria?: string[]
  modelAnswer?: string
}

export interface InterviewQuestion {
  id: string
  category: 'tanım' | 'kod okuma' | 'hata ayıklama' | 'sistem tasarımı'
  question: string
  guidance: string
  experimentLink: string
}

export interface WhyQuestion {
  index: number
  question: string
  answer: string
}

export interface PredictionRecord {
  challengeId: string
  scenarioId: string
  selectedOptionId: string
  selectedLabel: string
  isCorrect: boolean
  observedSummary?: string
  timestamp: string
}

export interface MisconceptionRecord {
  id: string
  lessonId: string
  title: string
  wrongBelief: string
  correction: string
  recordedAt: string
  retested: boolean
  resolved: boolean
}

export interface ExperimentLogEntry {
  id: string
  lessonId: string
  experimentId: string
  title: string
  verificationMode: VerificationMode
  parameters: Record<string, string | number | boolean>
  predictionSummary: string
  actualResult: string
  note: string
  timestamp: string
}

export interface LessonProgress {
  lessonId: string
  stages: Record<ProgressStageKey, StageState>
  competency: CompetencyLevel
  lastVisitedStep: string
  lastExperimentId: string | null
  predictions: Record<string, PredictionRecord>
  completedExercises: string[]
  notes: string
  updatedAt: string
}

export interface EducationStoreState {
  version: number
  activeLessonId: string
  lessons: Record<string, LessonProgress>
  misconceptions: MisconceptionRecord[]
  experimentLog: ExperimentLogEntry[]
  /** Degistirilebilir 8 haftalik calisma plani hedefi (dk/gun). */
  dailyMinutesGoal: number
}

/** ChatGPT'den uygulamaya guvenli talimat ice aktarma paketi (Bolum 16.3). */
export interface ChatGptInstruction {
  lessonId: string
  experimentId?: string
  stepId?: string
  parameterOverrides?: Record<string, number | boolean | string>
  instruction?: string
  questions?: string[]
}

export const STAGE_LABELS: Record<ProgressStageKey, string> = {
  theory: 'Teori incelendi',
  concept: 'Kavram kontrolü',
  simulation: 'Simülasyon deneyi',
  coding: 'C kodu yazıldı',
  sil: 'SIL testi',
  hardware: 'Gerçek kart (NUCLEO)',
}

export const STAGE_STATE_LABELS: Record<StageState, string> = {
  not_started: 'Henüz başlanmadı',
  in_progress: 'Devam ediyor',
  done: 'Tamamlandı',
  needs_review: 'Tekrar gerekiyor',
  not_applicable: 'Uygulanmaz',
}

export const COMPETENCY_LABELS: Record<CompetencyLevel, string> = {
  needs_explanation: 'Açıklamaya ihtiyaç duyuyor',
  understands_basics: 'Temel kavramı anlıyor',
  applies_with_help: 'Yardımla uygulayabiliyor',
  applies_independently: 'Bağımsız uygulayabiliyor',
  can_teach: 'Başkasına açıklayabiliyor',
}

export const TRACK_LABELS: Record<TrackId, { title: string; subtitle: string }> = {
  embedded: {
    title: 'Gömülü Sistemler (STM32 & FreeRTOS)',
    subtitle: 'Test00 bare-metal, FreeRTOS, çevre birimleri ve BMS C yazılımı',
  },
  battery: {
    title: 'Batarya Modelleme',
    subtitle: '35S8P hücre/paket yapısı, Rint, Thevenin ve termal ağ',
  },
  control: {
    title: 'Kontrol Mühendisliği',
    subtitle: 'Durum uzayı, gözlemleyiciler, SOC/EKF ve SOP/dinamik limitler',
  },
}
