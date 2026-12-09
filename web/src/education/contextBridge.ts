import { getLessonById } from './catalog'
import { getLessonProgress } from './progressStore'
import {
  COMPETENCY_LABELS,
  STAGE_LABELS,
  STAGE_STATE_LABELS,
  type ChatGptInstruction,
  type EducationStoreState,
} from './types'

export interface ChatGptContextOptions {
  lessonId: string
  stepTitle?: string
  experimentSummary?: string
  activeQuestion?: string
  simulationSettings?: Record<string, string | number | boolean>
}

/**
 * ChatGPT ile paralel calisma icin yapilandirilmis baglam metni uretir (Bolum 16.2).
 * Tek tikla panoya kopyalanip ChatGPT sohbetine yapistirilabilir.
 */
export function buildChatGptContext(
  state: EducationStoreState,
  opts: ChatGptContextOptions,
): string {
  const entry = getLessonById(opts.lessonId)
  const prog = getLessonProgress(state, opts.lessonId)
  const lessonTitle = entry ? entry.title : opts.lessonId

  const stageLines = (entry?.applicableStages ?? ['theory', 'concept', 'simulation']).map(
    (k) => `- ${STAGE_LABELS[k]}: ${STAGE_STATE_LABELS[prog.stages[k]]}`,
  )

  const predList = Object.values(prog.predictions)
  const lastPred = predList.length > 0 ? predList[predList.length - 1] : null
  const openMisconceptions = state.misconceptions.filter((m) => m.lessonId === opts.lessonId && !m.resolved)
  const lastExp = state.experimentLog.find((e) => e.lessonId === opts.lessonId)

  const lines: string[] = [
    'BMS Engineering Lab çalışma bağlamı',
    '',
    `Ders kimliği: ${opts.lessonId}`,
    `Ders: ${lessonTitle}${entry ? ` (${entry.titleEn})` : ''}`,
    `Mevcut adım: ${opts.stepTitle ?? prog.lastVisitedStep}`,
    `Öz değerlendirme düzeyi: ${COMPETENCY_LABELS[prog.competency]}`,
    '',
    'Aşama durumları:',
    ...stageLines,
  ]

  if (lastPred) {
    lines.push(
      '',
      'Son tahminim:',
      `- Seçim: ${lastPred.selectedLabel} (${lastPred.isCorrect ? 'Deneyle uyuştu' : 'Deneyle çelişti'})`,
    )
    if (lastPred.observedSummary) {
      lines.push(`- Gözlenen sonuç: ${lastPred.observedSummary}`)
    }
  }

  if (opts.experimentSummary || lastExp) {
    lines.push('', 'Son deney:', opts.experimentSummary ?? `${lastExp!.title}: ${lastExp!.actualResult}`)
  }

  if (openMisconceptions.length > 0) {
    lines.push('', 'Açık yanılgı kayıtları:')
    for (const m of openMisconceptions) {
      lines.push(`- [${m.id}] ${m.title}: ${m.wrongBelief}`)
    }
  }

  if (opts.activeQuestion && opts.activeQuestion.trim().length > 0) {
    lines.push('', 'Anlamadığım / sorduğum nokta:', opts.activeQuestion.trim())
  }

  if (prog.notes.trim().length > 0) {
    lines.push('', 'Öğrenci notlarım:', prog.notes.trim())
  }

  if (entry && entry.relatedFirmwareFiles.length > 0) {
    lines.push('', `İlgili firmware dosyaları: ${entry.relatedFirmwareFiles.join(', ')}`)
  }

  if (opts.simulationSettings && Object.keys(opts.simulationSettings).length > 0) {
    lines.push('', 'Simülasyon ayarları:')
    for (const [k, v] of Object.entries(opts.simulationSettings)) {
      lines.push(`- ${k}: ${String(v)}`)
    }
  }

  lines.push(
    '',
    'İstek: Bu noktadan devam edelim; önce eksik anladığım kısmı sorgula, sonra bir sonraki adımı ver.',
  )

  return lines.join('\n')
}

const ALLOWED_OVERRIDE_KEYS = new Set([
  'dmaPriority',
  'extiPriority',
  'uartPriority',
  'dmaIsrUs',
  'basepri',
  'dmaEnabled',
  'sampleRateHz',
  'blockSamples',
  'scenarioId',
])

/**
 * ChatGPT'nin verdigi yapilandirilmis JSON talimatini guvenli sekilde dogrular (Bolum 16.3).
 * Asla kod calistirmaz; yalniz izinli ders kimligi ve sinirli parametreleri kabul eder.
 */
export function parseChatGptInstruction(
  rawText: string,
): { ok: true; value: ChatGptInstruction } | { ok: false; error: string } {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { ok: false, error: 'Boş metin içe aktarılamaz.' }
  }

  // Kisa yol: kullanici sadece ders kimligi (orn. "EMB-00.13") yapistirdiysa doğrudan kabul et.
  const directLesson = getLessonById(trimmed)
  if (directLesson) {
    return { ok: true, value: { lessonId: directLesson.id } }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return {
      ok: false,
      error: 'Geçerli bir ders kimliği (ör. EMB-00.13) veya JSON talimat nesnesi bekleniyor.',
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'JSON kök elemanı bir nesne olmalıdır.' }
  }

  const obj = parsed as Record<string, unknown>
  if (typeof obj.lessonId !== 'string') {
    return { ok: false, error: 'lessonId alanı zorunludur (ör. "EMB-00.13").' }
  }

  const lesson = getLessonById(obj.lessonId)
  if (!lesson) {
    return { ok: false, error: `Bilinmeyen ders kimliği: "${obj.lessonId}".` }
  }

  const result: ChatGptInstruction = { lessonId: lesson.id }

  if (typeof obj.experimentId === 'string' && obj.experimentId.length <= 64) {
    result.experimentId = obj.experimentId
  }
  if (typeof obj.stepId === 'string' && obj.stepId.length <= 64) {
    result.stepId = obj.stepId
  }
  if (typeof obj.instruction === 'string') {
    result.instruction = obj.instruction.slice(0, 1200)
  }
  if (Array.isArray(obj.questions)) {
    result.questions = obj.questions
      .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
      .slice(0, 6)
      .map((q) => q.slice(0, 300))
  }
  if (obj.parameterOverrides && typeof obj.parameterOverrides === 'object' && !Array.isArray(obj.parameterOverrides)) {
    const safeOverrides: Record<string, number | boolean | string> = {}
    for (const [k, v] of Object.entries(obj.parameterOverrides as Record<string, unknown>)) {
      if (!ALLOWED_OVERRIDE_KEYS.has(k)) continue
      if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7) {
        safeOverrides[k] = v
      } else if (typeof v === 'boolean') {
        safeOverrides[k] = v
      } else if (typeof v === 'string' && v.length <= 40) {
        safeOverrides[k] = v
      }
    }
    if (Object.keys(safeOverrides).length > 0) {
      result.parameterOverrides = safeOverrides
    }
  }

  return { ok: true, value: result }
}
