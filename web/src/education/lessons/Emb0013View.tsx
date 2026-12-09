import { useEffect, useMemo, useState } from 'react'
import { useFirmware } from '../../code/firmwareStore'
import { InfoTip } from '../../help/InfoTip'
import { sfx } from '../../sound'
import { HintLadder } from '../HintLadder'
import { PredictionBox } from '../PredictionBox'
import {
  COMPETENCY_LABELS,
  STAGE_LABELS,
  STAGE_STATE_LABELS,
  type CompetencyLevel,
  type EducationStoreState,
  type ExperimentLogEntry,
  type ExplanationDepth,
  type LessonCatalogEntry,
  type LessonProgress,
  type PredictionOption,
  type ProgressStageKey,
  type StageState,
} from '../types'
import {
  EMB0013_EXERCISES,
  EMB0013_HINT_LADDER,
  EMB0013_INTERVIEW_QUESTIONS,
  EMB0013_META,
  EMB0013_PREDICTIONS,
  EMB0013_WHY_QUESTIONS,
} from './emb0013Data'
import {
  computePollingComparison,
  DEFAULT_PRIORITY_CONFIGS,
  INTERRUPT_LIFECYCLE_STEPS,
  simulatePriorityScenario,
  type PriorityScenarioConfig,
  type PriorityScenarioId,
} from './nvicSim'

export type Emb0013SubTab = 'lifecycle' | 'priority' | 'chain' | 'exercises' | 'notebook'

interface Props {
  entry: LessonCatalogEntry
  progress: LessonProgress
  storeState: EducationStoreState
  depth: ExplanationDepth
  externalScenario?: PriorityScenarioId
  externalOverrides?: Record<string, number | boolean | string>
  externalInstruction?: string
  onStepChange: (stepId: string, stepTitle: string) => void
  onSavePrediction: (
    challengeId: string,
    scenarioId: string,
    option: PredictionOption,
    observedSummary?: string,
  ) => void
  onMarkExercise: (exerciseId: string) => void
  onSetStage: (stage: ProgressStageKey, next: StageState) => void
  onSetCompetency: (level: CompetencyLevel) => void
  onUpdateNotes: (notes: string) => void
  onAppendExperimentLog: (entry: ExperimentLogEntry) => void
  onResolveMisconception: (id: string, resolved: boolean) => void
  onOpenSystemMapFocus: (blocks: string[]) => void
  onOpenMyRole: () => void
  onOpenSandboxTiming: () => void
}

const SCENARIO_TABS: Array<{ id: PriorityScenarioId; label: string }> = [
  { id: 'preempt', label: 'Preemption (İç İçe)' },
  { id: 'pending', label: 'Pending (ISPR Bekleme)' },
  { id: 'masked', label: 'Kritik Bölge (BASEPRI)' },
  { id: 'long_isr', label: 'Uzun ISR Taşması' },
]

const STAGE_OPTIONS: StageState[] = ['not_started', 'in_progress', 'done', 'needs_review']

export function Emb0013View({
  entry,
  progress,
  storeState,
  depth,
  externalScenario,
  externalOverrides,
  externalInstruction,
  onStepChange,
  onSavePrediction,
  onMarkExercise,
  onSetStage,
  onSetCompetency,
  onUpdateNotes,
  onAppendExperimentLog,
  onResolveMisconception,
  onOpenSystemMapFocus,
  onOpenMyRole,
  onOpenSandboxTiming,
}: Props) {
  const fw = useFirmware()
  const [subTab, setSubTab] = useState<Emb0013SubTab>(() =>
    externalScenario || externalOverrides ? 'priority' : 'lifecycle',
  )
  const [stepIdx, setStepIdx] = useState(0)
  const [playing, setPlaying] = useState(false)

  // Oncelik & Hata deneyi durumu (varsa ChatGPT ice aktarim degerleriyle baslar)
  const [scenarioId, setScenarioId] = useState<PriorityScenarioId>(() => externalScenario ?? 'preempt')
  const [prioConfig, setPrioConfig] = useState<PriorityScenarioConfig>(() => {
    const id: PriorityScenarioId = externalScenario ?? 'preempt'
    const base = DEFAULT_PRIORITY_CONFIGS[id] ?? DEFAULT_PRIORITY_CONFIGS.preempt
    if (!externalOverrides) return base
    return {
      ...base,
      scenarioId: id,
      dmaPriority:
        typeof externalOverrides.dmaPriority === 'number' ? externalOverrides.dmaPriority : base.dmaPriority,
      extiPriority:
        typeof externalOverrides.extiPriority === 'number' ? externalOverrides.extiPriority : base.extiPriority,
      basepri: typeof externalOverrides.basepri === 'number' ? externalOverrides.basepri : base.basepri,
      dmaEnabled:
        typeof externalOverrides.dmaEnabled === 'boolean' ? externalOverrides.dmaEnabled : base.dmaEnabled,
      dmaIsrUs: typeof externalOverrides.dmaIsrUs === 'number' ? externalOverrides.dmaIsrUs : base.dmaIsrUs,
    }
  })
  const [runMap, setRunMap] = useState<Record<PriorityScenarioId, boolean>>({
    preempt: false,
    pending: false,
    masked: false,
    long_isr: false,
  })
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null)
  const [logSavedToast, setLogSavedToast] = useState(false)

  // Butunlesik zincir karsilastirmasi
  const [chainMode, setChainMode] = useState<'polling' | 'per_sample' | 'dma_block'>('dma_block')
  const [chainRateHz, setChainRateHz] = useState(272_727)

  // Alistirma durumlari
  const orderingEx = EMB0013_EXERCISES.find((e) => e.kind === 'ordering')!
  const [orderList, setOrderList] = useState<string[]>(() => {
    const src = orderingEx.orderItems ?? []
    return src.length >= 5 ? [src[2], src[0], src[4], src[1], src[3]] : [...src]
  })
  const [orderChecked, setOrderChecked] = useState<boolean | null>(null)
  const [numericAnswer, setNumericAnswer] = useState('')
  const [numericResult, setNumericResult] = useState<'ok' | 'wrong' | null>(null)
  const [pickedExerciseOpts, setPickedExerciseOpts] = useState<Record<string, string>>({})
  const [freeTextDraft, setFreeTextDraft] = useState('')
  const [showModelAnswer, setShowModelAnswer] = useState(false)
  const [rubricChecked, setRubricChecked] = useState<Record<number, boolean>>({})

  // Otomatik adim oynatici
  useEffect(() => {
    if (!playing || subTab !== 'lifecycle') return
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= INTERRUPT_LIFECYCLE_STEPS.length - 1) {
          setPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, 2400)
    return () => window.clearInterval(timer)
  }, [playing, subTab])

  const activeStep = INTERRUPT_LIFECYCLE_STEPS[stepIdx] ?? INTERRUPT_LIFECYCLE_STEPS[0]

  useEffect(() => {
    if (subTab === 'lifecycle') {
      onStepChange(activeStep.id, activeStep.title)
    } else if (subTab === 'priority') {
      onStepChange(`priority-${scenarioId}`, `Öncelik Deneyi: ${scenarioId}`)
    } else if (subTab === 'chain') {
      onStepChange('chain-integrated', 'Bütünleşik Timer→ADC→DMA→IRQ→CPU Zinciri')
    } else if (subTab === 'exercises') {
      onStepChange('exercises', 'Alıştırmalar ve 5 Seviyeli İpucu')
    } else {
      onStepChange('notebook', '10 Neden, Mülakat ve Mühendislik Defteri')
    }
  }, [subTab, activeStep.id, activeStep.title, scenarioId, onStepChange])

  const pollingMetrics = useMemo(() => computePollingComparison(chainRateHz, 2727), [chainRateHz])
  const prioResult = useMemo(() => simulatePriorityScenario(prioConfig), [prioConfig])
  const activeChallenge = useMemo(
    () => EMB0013_PREDICTIONS.find((p) => p.scenarioId === scenarioId) ?? EMB0013_PREDICTIONS[0],
    [scenarioId],
  )
  const activeSegment =
    prioResult.segments.find((s) => s.id === selectedSegId) ?? prioResult.segments[1] ?? prioResult.segments[0]

  function switchScenario(next: PriorityScenarioId) {
    setScenarioId(next)
    setPrioConfig(DEFAULT_PRIORITY_CONFIGS[next])
    setSelectedSegId(null)
  }

  function handleRunPriorityExperiment() {
    setRunMap((m) => ({ ...m, [scenarioId]: true }))
    sfx.enabled()
  }

  function handleSaveExperimentLog() {
    const pred = progress.predictions[activeChallenge.id]
    const entryLog: ExperimentLogEntry = {
      id: `exp-${Date.now()}`,
      lessonId: entry.id,
      experimentId: `nvic-${scenarioId}`,
      title: prioResult.title,
      verificationMode: 'conceptual',
      parameters: {
        dmaPriority: prioConfig.dmaPriority,
        extiPriority: prioConfig.extiPriority,
        basepri: prioConfig.basepri,
        dmaEnabled: prioConfig.dmaEnabled,
        dmaIsrUs: prioConfig.dmaIsrUs,
      },
      predictionSummary: pred ? pred.selectedLabel : 'Tahmin kaydedilmedi',
      actualResult: prioResult.outcomeSummary,
      note: prioResult.bmsWarning ?? '',
      timestamp: new Date().toISOString(),
    }
    onAppendExperimentLog(entryLog)
    setLogSavedToast(true)
    window.setTimeout(() => setLogSavedToast(false), 2200)
  }

  function moveOrderItem(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= orderList.length) return
    setOrderList((prev) => {
      const next = [...prev]
      const tmp = next[index]
      next[index] = next[target]
      next[target] = tmp
      return next
    })
    setOrderChecked(null)
  }

  function checkOrdering() {
    const expected = orderingEx.orderItems ?? []
    const ok = expected.length === orderList.length && expected.every((item, i) => orderList[i] === item)
    setOrderChecked(ok)
    if (ok) {
      onMarkExercise(orderingEx.id)
      sfx.enabled()
    }
  }

  function checkNumeric() {
    const numEx = EMB0013_EXERCISES.find((e) => e.kind === 'numeric')!
    const val = Number(numericAnswer.replace(',', '.'))
    const expected = numEx.numericExpected ?? 100
    const tol = numEx.numericTolerance ?? 0.5
    if (Number.isFinite(val) && Math.abs(val - expected) <= tol) {
      setNumericResult('ok')
      onMarkExercise(numEx.id)
      sfx.enabled()
    } else {
      setNumericResult('wrong')
    }
  }

  const lessonMisconceptions = storeState.misconceptions.filter((m) => m.lessonId === entry.id)
  const lessonLogs = storeState.experimentLog.filter((l) => l.lessonId === entry.id)

  return (
    <div className="edu-lesson-view">
      {/* Ders basligi ve gerceklik siniri etiketi */}
      <header className="edu-lesson-header">
        <div className="edu-lesson-title-row">
          <div className="edu-badges-row">
            <span className="edu-id-chip">{entry.id}</span>
            <span className="edu-pill-tag edu-pill-blue">Kavramsal Model · Gerçek donanım ölçümü değildir</span>
            <span className="edu-pill-tag edu-pill-muted">Hedef: STM32F446RE · Masa: NUCLEO-F401RE</span>
          </div>
          <h1>
            {EMB0013_META.title} <span className="edu-title-en">{EMB0013_META.titleEn}</span>
          </h1>
          <p className="edu-lead">{entry.summary}</p>
        </div>

        {externalInstruction && (
          <div className="edu-import-banner">
            <strong>ChatGPT Talimatı:</strong> {externalInstruction}
          </div>
        )}

        {/* Ders ici 5 bolum sekmesi */}
        <nav className="edu-subtabs" role="tablist" aria-label="EMB-00.13 ders bölümleri">
          {(
            [
              ['lifecycle', '1. Problem & Yaşam Döngüsü'],
              ['priority', '2. Öncelik & Hata Deneyleri'],
              ['chain', '3. Timer→ADC→DMA→IRQ Zinciri'],
              ['exercises', '4. Alıştırmalar & İpucu'],
              ['notebook', '5. 10 Neden, Mülakat & Defter'],
            ] as Array<[Emb0013SubTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              className={`map-mode-btn ${subTab === id ? 'active' : ''}`}
              onClick={() => setSubTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* ==================== SEKME 1: PROBLEM & 9 ADIMLI YASAM DONGUSU ==================== */}
      {subTab === 'lifecycle' && (
        <div className="edu-stack">
          {/* Once Problem: Polling ile CPU ne kadar bekler? */}
          <section className="edu-card edu-problem-first-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-warn">Önce Problem · Bu Olmasaydı Ne Olurdu?</span>
                <h2>{EMB0013_META.problemIntro.title}</h2>
              </div>
              <span className="edu-pill-tag edu-pill-muted">272 727 Hz · 2727 örnek / ~10 ms blok</span>
            </div>
            <p className="edu-body-text">{EMB0013_META.problemIntro.withoutInterrupt}</p>

            {/* Sayisal karsilastirma cubuklari */}
            <div className="edu-compare-grid">
              <div className="edu-compare-item bad">
                <div className="edu-compare-top">
                  <strong>1. Kesmesiz Polling (while bekleme)</strong>
                  <span className="edu-num">%{pollingMetrics.pollingBusyWaitPct.toFixed(0)} CPU bekleme</span>
                </div>
                <div className="edu-bar-track">
                  <div className="edu-bar-fill bad" style={{ width: `${pollingMetrics.pollingBusyWaitPct}%` }} />
                </div>
                <p className="edu-muted-line">
                  10 ms blokta BMS görevlerine kalan süre: <strong>{pollingMetrics.pollingFreeForBmsMs.toFixed(2)} ms</strong>{' '}
                  (koruma/SOC kilitlenir).
                </p>
              </div>

              <div className="edu-compare-item warn">
                <div className="edu-compare-top">
                  <strong>2. Her Örnekte Interrupt (DMA yok)</strong>
                  <span className="edu-num">
                    {pollingMetrics.perSampleIrqCountPerSec.toLocaleString('tr-TR')} IRQ/s (~%
                    {Math.min(100, pollingMetrics.perSampleIrqPct).toFixed(0)} yük)
                  </span>
                </div>
                <div className="edu-bar-track">
                  <div
                    className="edu-bar-fill warn"
                    style={{ width: `${Math.min(100, pollingMetrics.perSampleIrqPct)}%` }}
                  />
                </div>
                <p className="edu-muted-line">
                  Her 3,67 µs’de bir Stack push/pop yapmak CPU’yu kesme giriş/çıkışıyla boğar (kavramsal 2,2 µs/ISR).
                </p>
              </div>

              <div className="edu-compare-item ok">
                <div className="edu-compare-top">
                  <strong>3. DMA + Blok Sonu Interrupt (BMS Tasarımı)</strong>
                  <span className="edu-num">
                    {pollingMetrics.dmaIrqCountPerSec} IRQ/s (~%{pollingMetrics.dmaBlockIrqPct.toFixed(1)} yük)
                  </span>
                </div>
                <div className="edu-bar-track">
                  <div
                    className="edu-bar-fill ok"
                    style={{ width: `${Math.max(4, pollingMetrics.dmaBlockIrqPct)}%` }}
                  />
                </div>
                <p className="edu-muted-line">
                  10 ms blokta BMS görevlerine kalan süre: <strong>{pollingMetrics.cpuFreeForBmsMs.toFixed(2)} ms</strong>{' '}
                  (kavramsal ~180 µs/blok; gerçek WCET kartta DWT ile ölçülecektir).
                </p>
              </div>
            </div>

            <div className="edu-solution-strip">
              <strong>Çözümün özü:</strong> {EMB0013_META.problemIntro.solutionSummary}
            </div>
          </section>

          {/* 9 Adimli Interaktif CPU / NVIC / Stack Sahnesi */}
          <section className="edu-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-blue">İnteraktif 9 Adım</span>
                <h2>Kesme Yaşam Döngüsü: Olay → IRQ → NVIC → Stack → ISR → Dönüş</h2>
              </div>
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill"
                  disabled={stepIdx === 0}
                  onClick={() => {
                    setPlaying(false)
                    setStepIdx((i) => Math.max(0, i - 1))
                  }}
                >
                  ← Önceki
                </button>
                <button
                  type="button"
                  className={`pack-pill ${playing ? 'active-violet' : 'active'}`}
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? '⏸ Duraklat' : '▶ Oynat'}
                </button>
                <button
                  type="button"
                  className="pack-pill"
                  disabled={stepIdx === INTERRUPT_LIFECYCLE_STEPS.length - 1}
                  onClick={() => {
                    setPlaying(false)
                    setStepIdx((i) => Math.min(INTERRUPT_LIFECYCLE_STEPS.length - 1, i + 1))
                  }}
                >
                  Sonraki →
                </button>
              </div>
            </div>

            {/* Adim secici numaralar */}
            <div className="edu-step-dots" role="tablist" aria-label="Kesme adımları">
              {INTERRUPT_LIFECYCLE_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === stepIdx}
                  className={`edu-step-dot ${idx === stepIdx ? 'active' : idx < stepIdx ? 'visited' : ''}`}
                  onClick={() => {
                    setPlaying(false)
                    setStepIdx(idx)
                  }}
                  title={st.title}
                >
                  {idx + 1}
                </button>
              ))}
            </div>

            <h3 className="edu-active-step-title">{activeStep.title}</h3>

            {/* HER ADIMDA ONCE "BU OLMASAYDI NE OLURDU?" KARTI, SONRA COZUM */}
            <div className="edu-problem-solution-grid">
              <div className="edu-callout-problem">
                <div className="edu-callout-label">Bu adım / mekanizma olmasaydı ne olurdu?</div>
                <p>{activeStep.withoutThisProblem}</p>
              </div>
              <div className="edu-callout-solution">
                <div className="edu-callout-label">
                  Çözüm ({depth === 'basic' ? 'Temel' : depth === 'engineering' ? 'Mühendislik' : 'Register'} düzeyi)
                </div>
                <p>{activeStep.solutionExplanation}</p>
                <p className="edu-depth-detail">{activeStep.depthText[depth]}</p>
              </div>
            </div>

            {/* Gorsel Donanim / NVIC / CPU / Stack Semasi */}
            <div className="edu-nvic-diagram" aria-label="CPU, NVIC, Çevre Birimi ve Stack akış şeması">
              <div className={`edu-node ${activeStep.activeBlocks.includes('peripheral') ? 'lit' : ''}`}>
                <span className="edu-node-kicker">Çevre Birimi</span>
                <strong>TIM2 → ADC → DMA2</strong>
                <small>2727 örnek → s_dma (RAM)</small>
              </div>
              <div className={`edu-arrow ${activeStep.activeBlocks.includes('irq_line') ? 'lit' : ''}`}>
                <span>IRQ56</span>
                <span className="edu-arrow-line">→</span>
              </div>
              <div className={`edu-node ${activeStep.activeBlocks.includes('nvic') ? 'lit' : ''}`}>
                <span className="edu-node-kicker">
                  <InfoTip termKey="NVIC" label="NVIC" /> Hakemi
                </span>
                <strong>Prio 5 · {activeStep.nvic.iabrHex.includes('ACTIVE') ? 'ACTIVE' : activeStep.nvic.isprHex.includes('PENDING') ? 'PENDING' : 'HAZIR'}</strong>
                <small>{activeStep.nvic.note}</small>
              </div>
              <div className={`edu-arrow ${activeStep.activeBlocks.includes('cpu') ? 'lit' : ''}`}>
                <span>Exception</span>
                <span className="edu-arrow-line">→</span>
              </div>
              <div className={`edu-node ${activeStep.activeBlocks.includes('cpu') ? 'lit' : ''}`}>
                <span className="edu-node-kicker">Cortex-M4 CPU</span>
                <strong>{activeStep.cpu.mode}</strong>
                <small className="edu-mono">PC: {activeStep.cpu.pc}</small>
              </div>
              <div className={`edu-arrow ${activeStep.activeBlocks.includes('stack') || activeStep.activeBlocks.includes('isr') ? 'lit' : ''}`}>
                <span>Bağlam</span>
                <span className="edu-arrow-line">↔</span>
              </div>
              <div className={`edu-node ${activeStep.activeBlocks.includes('stack') || activeStep.activeBlocks.includes('isr') ? 'lit' : ''}`}>
                <span className="edu-node-kicker">RAM Stack &amp; <InfoTip termKey="ISR" label="ISR" /></span>
                <strong>{activeStep.stack.length} çerçeve</strong>
                <small className="edu-mono">SP: {activeStep.cpu.sp}</small>
              </div>
            </div>

            {/* 3 Kolonlu Canli CPU / NVIC / Stack Inceleme Kartlari */}
            <div className="edu-inspect-grid">
              <div className="edu-inspect-card">
                <div className="edu-inspect-head">
                  <h4>CPU Register’ları</h4>
                  <span className="edu-mini-tag">Sanal adres</span>
                </div>
                <dl className="edu-kv">
                  <dt>Mod</dt>
                  <dd>{activeStep.cpu.mode}</dd>
                  <dt>PC</dt>
                  <dd className="edu-mono">{activeStep.cpu.pc}</dd>
                  <dt>SP</dt>
                  <dd className="edu-mono">{activeStep.cpu.sp}</dd>
                  <dt>LR</dt>
                  <dd className="edu-mono">{activeStep.cpu.lr}</dd>
                  <dt>xPSR</dt>
                  <dd className="edu-mono">{activeStep.cpu.xpsr}</dd>
                </dl>
                <p className="edu-code-inline">{activeStep.cpu.currentInstruction}</p>
              </div>

              <div className="edu-inspect-card">
                <div className="edu-inspect-head">
                  <h4>NVIC Register’ları</h4>
                  <span className="edu-mini-tag">Kavramsal</span>
                </div>
                <dl className="edu-kv">
                  <dt>ISER[1] (Etkin)</dt>
                  <dd className="edu-mono">{activeStep.nvic.iserHex}</dd>
                  <dt>ISPR[1] (Pending)</dt>
                  <dd className="edu-mono">{activeStep.nvic.isprHex}</dd>
                  <dt>IABR[1] (Active)</dt>
                  <dd className="edu-mono">{activeStep.nvic.iabrHex}</dd>
                  <dt>IPR[56] (Öncelik)</dt>
                  <dd className="edu-mono">{activeStep.nvic.dmaPriority} (0=en yüksek)</dd>
                  <dt>BASEPRI</dt>
                  <dd className="edu-mono">{activeStep.nvic.basepri}</dd>
                </dl>
              </div>

              <div className="edu-inspect-card">
                <div className="edu-inspect-head">
                  <h4>Stack Görünümü</h4>
                  <span className="edu-mini-tag">Aşağı büyür ↓</span>
                </div>
                <ul className="edu-stack-list">
                  {activeStep.stack.map((st, idx) => (
                    <li key={idx} className={`edu-stack-row ${st.kind}`}>
                      <span className="edu-mono edu-stack-addr">{st.address}</span>
                      <span className="edu-stack-lbl">{st.label}</span>
                      <span className="edu-mono edu-stack-val">{st.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Sebep / Sonuc ve gercek C kodu baglantisi */}
            <div className="edu-cause-effect">
              <div>
                <strong>Olayın sebebi:</strong> {activeStep.cause}
              </div>
              <div>
                <strong>Olayın sonucu:</strong> {activeStep.effect}
              </div>
              <div className="edu-code-ref-row">
                <code>{activeStep.codeRef.snippet}</code>
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => fw.openCodeFile(activeStep.codeRef.file)}
                >
                  {'</>'} {activeStep.codeRef.file} ({activeStep.codeRef.lineHint})
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== SEKME 2: ONCELIK VE HATA DENEYLERI ==================== */}
      {subTab === 'priority' && (
        <div className="edu-stack">
          {/* NVIC vs FreeRTOS Oncelik Yonu Ayirimi */}
          <section className="edu-card edu-distinction-card">
            <div className="edu-distinction-grid">
              <div>
                <span className="edu-pill-tag edu-pill-blue">Donanım: Cortex-M4 NVIC Önceliği</span>
                <p>
                  <strong>Küçük sayı = Yüksek kesme önceliği</strong> (<code>0</code> en acil, <code>15</code> en düşük).
                  Ör. EXTI hata = <strong>2</strong>, DMA2_Stream0 = <strong>5</strong> → EXTI, DMA’yı böler.
                </p>
              </div>
              <div>
                <span className="edu-pill-tag edu-pill-violet">Yazılım: FreeRTOS Görev Önceliği</span>
                <p>
                  <strong>Büyük sayı = Yüksek görev önceliği</strong> (<code>protect = 5</code> &gt;{' '}
                  <code>measure = 4</code> &gt; <code>soc = 3</code>). Ayrıca <em>tüm</em> aktif ISR’ler FreeRTOS
                  görevlerinden üstündür.
                </p>
              </div>
            </div>
          </section>

          {/* Senaryo secimi */}
          <section className="edu-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-blue">4 Öncelik &amp; Hata Deneyi</span>
                <h2>{prioResult.title}</h2>
              </div>
              <div className="pack-pills" role="tablist" aria-label="Öncelik deney senaryoları">
                {SCENARIO_TABS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={scenarioId === s.id}
                    className={`pack-pill ${scenarioId === s.id ? 'active' : ''}`}
                    onClick={() => switchScenario(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Once "Bu olmasaydi ne olurdu?" */}
            <div className="edu-callout-problem">
              <div className="edu-callout-label">Bu mekanizma olmasaydı / yanlış ayarlansaydı ne olurdu?</div>
              <p>{prioResult.withoutThisProblem}</p>
            </div>

            {/* Deney oncesi tahmin kutusu */}
            <PredictionBox
              key={activeChallenge.id}
              challenge={activeChallenge}
              savedRecord={progress.predictions[activeChallenge.id]}
              experimentRun={runMap[scenarioId]}
              observedSummary={prioResult.outcomeSummary}
              onSavePrediction={(opt) => onSavePrediction(activeChallenge.id, scenarioId, opt, prioResult.outcomeSummary)}
              onRunExperiment={handleRunPriorityExperiment}
            />

            {/* Parametre kontrolleri */}
            <div className="edu-controls-grid">
              <label className="edu-slider-field">
                <span>
                  DMA2 NVIC Önceliği: <strong>{prioConfig.dmaPriority}</strong>{' '}
                  <small>(0=en yüksek, 15=en düşük)</small>
                </span>
                <input
                  type="range"
                  min={0}
                  max={15}
                  value={prioConfig.dmaPriority}
                  onChange={(e) => {
                    setPrioConfig((c) => ({ ...c, dmaPriority: Number(e.target.value) }))
                    setRunMap((m) => ({ ...m, [scenarioId]: true }))
                  }}
                />
              </label>

              {(scenarioId === 'preempt' || scenarioId === 'pending') && (
                <label className="edu-slider-field">
                  <span>
                    EXTI Hata NVIC Önceliği: <strong>{prioConfig.extiPriority}</strong>{' '}
                    <small>(0=en yüksek, 15=en düşük)</small>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={prioConfig.extiPriority}
                    onChange={(e) => {
                      setPrioConfig((c) => ({ ...c, extiPriority: Number(e.target.value) }))
                      setRunMap((m) => ({ ...m, [scenarioId]: true }))
                    }}
                  />
                </label>
              )}

              {scenarioId === 'masked' && (
                <>
                  <label className="edu-slider-field">
                    <span>
                      BASEPRI (Kritik Bölge Eşiği): <strong>{prioConfig.basepri}</strong>{' '}
                      <small>(0=maske kapalı; prio ≥ BASEPRI durur)</small>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={15}
                      value={prioConfig.basepri}
                      onChange={(e) => {
                        setPrioConfig((c) => ({ ...c, basepri: Number(e.target.value) }))
                        setRunMap((m) => ({ ...m, [scenarioId]: true }))
                      }}
                    />
                  </label>
                  <label className="edu-check-field">
                    <input
                      type="checkbox"
                      checked={prioConfig.dmaEnabled}
                      onChange={(e) => {
                        setPrioConfig((c) => ({ ...c, dmaEnabled: e.target.checked }))
                        setRunMap((m) => ({ ...m, [scenarioId]: true }))
                      }}
                    />
                    <span>NVIC ISER: DMA2_Stream0 kesmesi etkin</span>
                  </label>
                </>
              )}

              {scenarioId === 'long_isr' && (
                <label className="edu-slider-field">
                  <span>
                    DMA ISR Çalışma Süresi: <strong>{(prioConfig.dmaIsrUs / 1000).toFixed(2)} ms</strong>{' '}
                    <small>(Blok periyodu ~10,00 ms)</small>
                  </span>
                  <input
                    type="range"
                    min={100}
                    max={13500}
                    step={100}
                    value={prioConfig.dmaIsrUs}
                    onChange={(e) => {
                      setPrioConfig((c) => ({ ...c, dmaIsrUs: Number(e.target.value) }))
                      setRunMap((m) => ({ ...m, [scenarioId]: true }))
                    }}
                  />
                </label>
              )}
            </div>

            {/* Deney Sonucu & Interaktif Zaman Cizelgesi */}
            {runMap[scenarioId] ? (
              <div className="edu-timeline-panel">
                <div className="edu-timeline-summary">
                  <p>
                    <strong>Deney sonucu:</strong> {prioResult.outcomeSummary}
                  </p>
                  {prioResult.bmsWarning && <p className="edu-err-line">{prioResult.bmsWarning}</p>}
                  <div className="edu-kpi-row">
                    <span>
                      Preemption: <strong>{prioResult.didPreempt ? 'Evet' : 'Hayır'}</strong>
                    </span>
                    <span>
                      Pending bekleme: <strong>{prioResult.wasPending ? 'Evet' : 'Hayır'}</strong>
                    </span>
                    <span>
                      Maks Stack çerçevesi: <strong>{prioResult.maxStackDepthFrames} ({prioResult.maxStackDepthFrames * 32} B donanım)</strong>
                    </span>
                    <span>
                      DMA gecikmesi: <strong>{prioResult.dmaLatencyUs} µs</strong>
                    </span>
                  </div>
                </div>

                {/* SVG Zaman Cizelgesi */}
                <div className="edu-gantt-wrap">
                  <svg
                    viewBox="0 0 860 120"
                    className="edu-gantt-svg"
                    role="img"
                    aria-label="Interrupt öncelik zaman çizelgesi"
                  >
                    <line x1="20" y1="88" x2="840" y2="88" className="edu-gantt-axis" />
                    {prioResult.segments.map((seg) => {
                      const x = 20 + (seg.startUs / prioResult.totalHorizonUs) * 820
                      const w = Math.max(8, ((seg.endUs - seg.startUs) / prioResult.totalHorizonUs) * 820)
                      const isSel = activeSegment?.id === seg.id
                      return (
                        <g
                          key={seg.id}
                          className={`edu-gantt-seg actor-${seg.actor} ${isSel ? 'selected' : ''}`}
                          onClick={() => setSelectedSegId(seg.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setSelectedSegId(seg.id)
                          }}
                        >
                          <rect x={x} y={24} width={w} height={46} rx={6} />
                          {w > 54 && (
                            <text x={x + w / 2} y={51} textAnchor="middle" className="edu-gantt-lbl">
                              {seg.label}
                            </text>
                          )}
                        </g>
                      )
                    })}
                    {prioResult.events.map((ev, i) => {
                      const x = 20 + (ev.tUs / prioResult.totalHorizonUs) * 820
                      return (
                        <g key={i} className={`edu-gantt-ev kind-${ev.kind}`}>
                          <line x1={x} y1={14} x2={x} y2={92} strokeDasharray="3 3" />
                          <circle cx={x} cy={88} r={4} />
                          <text x={x} y={108} textAnchor="middle" className="edu-gantt-tick">
                            {ev.tUs >= 1000 ? `${(ev.tUs / 1000).toFixed(1)} ms` : `${ev.tUs} µs`}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                {activeSegment && (
                  <div className="edu-seg-detail">
                    <strong>
                      Seçili aralık ({activeSegment.label} · {activeSegment.startUs}–{activeSegment.endUs} µs):
                    </strong>{' '}
                    {activeSegment.detail}
                  </div>
                )}

                <ul className="edu-event-list">
                  {prioResult.events.map((ev, idx) => (
                    <li key={idx}>
                      <span className="edu-mono edu-ev-time">
                        t = {ev.tUs >= 1000 ? `${(ev.tUs / 1000).toFixed(2)} ms` : `${ev.tUs} µs`}
                      </span>
                      <strong>{ev.title}:</strong> {ev.detail}
                    </li>
                  ))}
                </ul>

                <div className="edu-action-row">
                  <button type="button" className="pack-pill active" onClick={handleSaveExperimentLog}>
                    {logSavedToast ? 'Deney Defterine Kaydedildi ✓' : 'Bu Deneyi Deftere Kaydet'}
                  </button>
                  <button type="button" className="pack-pill" onClick={() => fw.openCodeFile('target/bms_freertos.c')}>
                    {'</>'} target/bms_freertos.c:107 İncele
                  </button>
                </div>
              </div>
            ) : (
              <div className="edu-locked-hint">
                Önce yukarıdan tahminini kaydet, sonra <strong>“Deneyi Çalıştır ve Karşılaştır”</strong> düğmesine bas.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== SEKME 3: BUTUNLESIK TIMER -> ADC -> DMA -> IRQ -> CPU ZINCIRI ==================== */}
      {subTab === 'chain' && (
        <div className="edu-stack">
          <section className="edu-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-blue">Son Bütünleşik Deney</span>
                <h2>Timer → ADC → DMA → RAM → Interrupt (NVIC) → CPU → FreeRTOS</h2>
              </div>
              <div className="pack-pills">
                <button
                  type="button"
                  className={`pack-pill ${chainMode === 'polling' ? 'active' : ''}`}
                  onClick={() => setChainMode('polling')}
                >
                  Polling (Kesmesiz)
                </button>
                <button
                  type="button"
                  className={`pack-pill ${chainMode === 'per_sample' ? 'active' : ''}`}
                  onClick={() => setChainMode('per_sample')}
                >
                  Örnek-Başı IRQ
                </button>
                <button
                  type="button"
                  className={`pack-pill ${chainMode === 'dma_block' ? 'active' : ''}`}
                  onClick={() => setChainMode('dma_block')}
                >
                  DMA Ping-Pong + NVIC (BMS)
                </button>
              </div>
            </div>

            <div className="edu-callout-problem">
              <div className="edu-callout-label">Bu zincirde her halka olmasaydı ne olurdu?</div>
              <p>
                {chainMode === 'polling'
                  ? 'Polling kipinde DMA ve Interrupt devrede değildir: CPU her 3,67 µs’de bir ADC dönüşümünü bekleyerek %96’ya yakın zamanını boşa harcar.'
                  : chainMode === 'per_sample'
                    ? 'DMA olmadan her örnekte kesme kullanılırsa saniyede 272 727 kez Stack push/pop yapılır; CPU kesme yükünde boğulur ve BMS koruma/SOC görevlerine yer kalmaz.'
                    : 'TIM2 sabit aralıkla ADC’yi tetikler (jitter yok), DMA 2727 örneği RAM’deki s_dma yarım tamponuna taşır (CPU yükü yok), blok bitince NVIC tek kesme ile bms_adc_on_block() çağırır (100 IRQ/s).'}
              </p>
            </div>

            <div className="edu-chain-flow">
              {[
                {
                  kicker: '1. Timer (TIM2)',
                  title: `${chainRateHz.toLocaleString('tr-TR')} Hz TRGO`,
                  sub: 'F446: 90 MHz / (ARR 329+1) · F401: 84 MHz / (ARR 307+1)',
                  active: true,
                },
                {
                  kicker: '2. ADC1 / ADC2',
                  title: '12-bit SAR',
                  sub: 'Akım (şönt×41) + Paket Gerilimi → ADC_DR',
                  active: true,
                },
                {
                  kicker: '3. DMA2 Stream0',
                  title: chainMode === 'dma_block' ? 's_dma Ping-Pong' : 'DEVRE DIŞI',
                  sub: chainMode === 'dma_block' ? '2727 örnek/yarı → RAM (CPU’suz)' : 'Veriyi CPU tek tek taşıyor!',
                  active: chainMode === 'dma_block',
                },
                {
                  kicker: '4. NVIC (IRQ56)',
                  title:
                    chainMode === 'polling'
                      ? 'KESME YOK'
                      : chainMode === 'per_sample'
                        ? `${pollingMetrics.perSampleIrqCountPerSec.toLocaleString('tr-TR')} IRQ/s`
                        : `${pollingMetrics.dmaIrqCountPerSec} IRQ/s (Prio 5)`,
                  sub: chainMode === 'dma_block' ? 'Yarım/Tam transferde 1 kez' : 'Yüksek yük veya polling',
                  active: chainMode !== 'polling',
                },
                {
                  kicker: '5. CPU & ISR',
                  title: chainMode === 'dma_block' ? 'on_half() → bms_adc_on_block' : 'CPU meşgul / kilitli',
                  sub:
                    chainMode === 'dma_block'
                      ? `~${pollingMetrics.cpuFreeForBmsMs.toFixed(2)} ms / ${pollingMetrics.blockPeriodMs.toFixed(2)} ms serbest`
                      : 'BMS görevleri aç kalır',
                  active: chainMode === 'dma_block',
                },
                {
                  kicker: '6. FreeRTOS',
                  title: 'protect (20 ms) · measure (10 ms)',
                  sub: 'Yük (As) kesmede birikir → ~100 s kayma patlamasında bile kayıp yok',
                  active: chainMode === 'dma_block',
                },
              ].map((node, i) => (
                <div key={i} className={`edu-chain-node ${node.active ? 'lit' : 'dim'}`}>
                  <span className="edu-node-kicker">{node.kicker}</span>
                  <strong>{node.title}</strong>
                  <small>{node.sub}</small>
                </div>
              ))}
            </div>

            <label className="edu-slider-field">
              <span>
                Örnekleme Hızı (TIM2 TRGO): <strong>{chainRateHz.toLocaleString('tr-TR')} Hz</strong>{' '}
                <small>
                  (Blok süresi: {pollingMetrics.blockPeriodMs.toFixed(3)} ms · Ara rapor hedefi: 272 700 Hz, TIM2
                  bölümü: 272 727 Hz → 9,999 ms)
                </small>
              </span>
              <input
                type="range"
                min={50_000}
                max={300_000}
                step={1000}
                value={chainRateHz}
                onChange={(e) => setChainRateHz(Number(e.target.value))}
              />
            </label>

            <div className="edu-action-row">
              <button
                type="button"
                className="pack-pill active"
                onClick={() => onOpenSystemMapFocus(['shunt', 'iso_analog', 'adc_dma', 'mcu', 'rtos'])}
              >
                Sistem Haritasında Bu Zinciri Vurgula →
              </button>
              <button type="button" className="pack-pill" onClick={onOpenMyRole}>
                Benim Rolümde (Görev Haritası) Gör
              </button>
              <button type="button" className="pack-pill" onClick={onOpenSandboxTiming}>
                RTOS Zamanlama (Sandbox)’ta Aç
              </button>
              <button type="button" className="pack-pill" onClick={() => fw.openCodeFile('target/bms_target.c')}>
                {'</>'} target/bms_target.c
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================== SEKME 4: ALISTIRMALAR & 5 SEVIYELI IPUCU ==================== */}
      {subTab === 'exercises' && (
        <div className="edu-stack">
          {/* 1. Siralama */}
          <section className="edu-card">
            <div className="edu-card-head">
              <h3>{orderingEx.title}</h3>
              {progress.completedExercises.includes(orderingEx.id) && (
                <span className="edu-pill-tag edu-pill-ok">Doğrulandı ✓</span>
              )}
            </div>
            <p className="edu-body-text">{orderingEx.prompt}</p>
            <ol className="edu-order-list">
              {orderList.map((item, idx) => (
                <li key={item} className="edu-order-row">
                  <span className="edu-order-num">{idx + 1}.</span>
                  <span className="edu-order-text">{item}</span>
                  <div className="edu-order-btns">
                    <button
                      type="button"
                      className="pack-pill"
                      disabled={idx === 0}
                      onClick={() => moveOrderItem(idx, -1)}
                      aria-label="Yukarı taşı"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="pack-pill"
                      disabled={idx === orderList.length - 1}
                      onClick={() => moveOrderItem(idx, 1)}
                      aria-label="Aşağı taşı"
                    >
                      ↓
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="edu-action-row">
              <button type="button" className="pack-pill active" onClick={checkOrdering}>
                Sıralamayı Kontrol Et
              </button>
            </div>
            {orderChecked !== null && (
              <div className={`edu-feedback-card ${orderChecked ? 'ok' : 'warn'}`}>
                <strong>{orderChecked ? 'Doğru sıralama.' : 'Henüz doğru sırada değil.'}</strong>
                <p>{orderingEx.orderExplanation}</p>
              </div>
            )}
          </section>

          {/* 2. Sayisal Hesaplama */}
          {(() => {
            const numEx = EMB0013_EXERCISES.find((e) => e.kind === 'numeric')!
            return (
              <section className="edu-card">
                <div className="edu-card-head">
                  <h3>{numEx.title}</h3>
                  {progress.completedExercises.includes(numEx.id) && (
                    <span className="edu-pill-tag edu-pill-ok">Doğrulandı ✓</span>
                  )}
                </div>
                <p className="edu-body-text">{numEx.prompt}</p>
                <div className="edu-numeric-row">
                  <input
                    type="text"
                    inputMode="decimal"
                    className="edu-input edu-numeric-input"
                    value={numericAnswer}
                    onChange={(e) => {
                      setNumericAnswer(e.target.value)
                      setNumericResult(null)
                    }}
                    placeholder="Ör. 100"
                    aria-label="DMA kesme frekansı (Hz)"
                  />
                  <span className="edu-muted-line">{numEx.numericUnit}</span>
                  <button type="button" className="pack-pill active" onClick={checkNumeric}>
                    Kontrol Et
                  </button>
                </div>
                {numericResult && (
                  <div className={`edu-feedback-card ${numericResult === 'ok' ? 'ok' : 'warn'}`}>
                    <strong>
                      {numericResult === 'ok'
                        ? 'Doğru hesaplama (100 Hz).'
                        : 'Tekrar hesapla: örnekleme hızını bir bloktaki örnek sayısına böl.'}
                    </strong>
                    <p>{numEx.numericExplanation}</p>
                  </div>
                )}
              </section>
            )
          })()}

          {/* 3 & 4. Kod Okuma & Hata Ayiklama */}
          {EMB0013_EXERCISES.filter((e) => e.kind === 'code_reading' || e.kind === 'debug').map((ex) => {
            const pickedId = pickedExerciseOpts[ex.id]
            const pickedOpt = ex.options?.find((o) => o.id === pickedId)
            return (
              <section key={ex.id} className="edu-card">
                <div className="edu-card-head">
                  <h3>{ex.title}</h3>
                  {progress.completedExercises.includes(ex.id) && (
                    <span className="edu-pill-tag edu-pill-ok">Doğrulandı ✓</span>
                  )}
                </div>
                <p className="edu-body-text">{ex.prompt}</p>
                {ex.codeSnippet && <pre className="edu-code-block">{ex.codeSnippet}</pre>}
                <div className="edu-option-list">
                  {ex.options?.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`edu-option-btn ${pickedId === opt.id ? (opt.isCorrect ? 'correct' : 'wrong') : ''}`}
                      onClick={() => {
                        setPickedExerciseOpts((m) => ({ ...m, [ex.id]: opt.id }))
                        if (opt.isCorrect) {
                          onMarkExercise(ex.id)
                          sfx.enabled()
                        }
                      }}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
                {pickedOpt && (
                  <div className={`edu-feedback-card ${pickedOpt.isCorrect ? 'ok' : 'warn'}`}>
                    <p>
                      <strong>Doğru kısım:</strong> {pickedOpt.correctPart}
                    </p>
                    {!pickedOpt.isCorrect && (
                      <p>
                        <strong>Hatalı varsayım:</strong> {pickedOpt.wrongPart}
                      </p>
                    )}
                    <p>
                      <strong>Açıklama:</strong> {pickedOpt.explanation}
                    </p>
                  </div>
                )}
              </section>
            )
          })}

          {/* 5. Serbest Metin + Yerel Rubrik */}
          {(() => {
            const ft = EMB0013_EXERCISES.find((e) => e.kind === 'free_text')!
            return (
              <section className="edu-card">
                <h3>{ft.title}</h3>
                <p className="edu-body-text">{ft.prompt}</p>
                <textarea
                  className="edu-textarea"
                  rows={4}
                  value={freeTextDraft}
                  onChange={(e) => setFreeTextDraft(e.target.value)}
                  placeholder="Kendi cümlelerinle yaz (yerel değerlendirme; API gerektirmez)..."
                />
                <div className="edu-action-row">
                  <button
                    type="button"
                    className="pack-pill active"
                    onClick={() => setShowModelAnswer((s) => !s)}
                  >
                    {showModelAnswer ? 'Örnek Cevabı Gizle' : 'Örnek Cevap ve Değerlendirme Ölçütlerini Göster'}
                  </button>
                </div>
                {showModelAnswer && (
                  <div className="edu-rubric-box">
                    <h4>Öz-Değerlendirme Ölçütleri</h4>
                    <ul>
                      {ft.rubricCriteria?.map((c, idx) => (
                        <li key={idx}>
                          <label className="edu-check-field">
                            <input
                              type="checkbox"
                              checked={Boolean(rubricChecked[idx])}
                              onChange={(e) => {
                                const next = { ...rubricChecked, [idx]: e.target.checked }
                                setRubricChecked(next)
                                if (ft.rubricCriteria?.every((_, j) => next[j])) {
                                  onMarkExercise(ft.id)
                                }
                              }}
                            />
                            <span>{c}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                    <h4>Örnek Doğru Açıklama</h4>
                    <p className="edu-body-text">{ft.modelAnswer}</p>
                  </div>
                )}
              </section>
            )
          })()}

          {/* 5 Seviyeli Asamali Ipucu */}
          <HintLadder ladder={EMB0013_HINT_LADDER} />
        </div>
      )}

      {/* ==================== SEKME 5: 10 NEDEN, MULAKAT & MUHENDISLIK DEFTERI ==================== */}
      {subTab === 'notebook' && (
        <div className="edu-stack">
          {/* Cok boyutlu ilerleme kontrolu (@REQ-EMB-003: yalniz kullanici degistirir) */}
          <section className="edu-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-blue">Çok Boyutlu İlerleme</span>
                <h2>EMB-00.13 Doğrulama Aşamaları (Yalnız Sen Değiştirirsin)</h2>
              </div>
              <label className="edu-inline-select">
                <span>Öz değerlendirme:</span>
                <select
                  value={progress.competency}
                  onChange={(e) => onSetCompetency(e.target.value as CompetencyLevel)}
                >
                  {(Object.keys(COMPETENCY_LABELS) as CompetencyLevel[]).map((k) => (
                    <option key={k} value={k}>
                      {COMPETENCY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="edu-muted-line">
              Kavramsal simülasyonu bitirmek gerçek NUCLEO donanım doğrulaması yerine geçmez; her aşamayı kendin
              işaretlersin.
            </p>
            <div className="edu-stages-grid">
              {entry.applicableStages.map((stageKey) => (
                <label key={stageKey} className="edu-stage-row">
                  <span>{STAGE_LABELS[stageKey]}</span>
                  <select
                    value={progress.stages[stageKey]}
                    onChange={(e) => onSetStage(stageKey, e.target.value as StageState)}
                  >
                    {STAGE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {STAGE_STATE_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>

          {/* Yanilgi Gunlugu */}
          <section className="edu-card">
            <h3>Yanılgı Günlüğü (Misconception Log)</h3>
            {lessonMisconceptions.length === 0 ? (
              <p className="edu-muted-line">
                Bu derste henüz kaydedilmiş bir kavram yanılgısı yok. Öncelik deneylerinde yanlış bir tahmin
                yaptığında otomatik olarak buraya kaydedilir.
              </p>
            ) : (
              <ul className="edu-misc-list">
                {lessonMisconceptions.map((m) => (
                  <li key={m.id} className={`edu-misc-item ${m.resolved ? 'resolved' : ''}`}>
                    <div className="edu-misc-head">
                      <strong>
                        [{m.id}] {m.title}
                      </strong>
                      <button
                        type="button"
                        className={`pack-pill ${m.resolved ? 'active' : ''}`}
                        onClick={() => onResolveMisconception(m.id, !m.resolved)}
                      >
                        {m.resolved ? 'Tekrar test edildi ✓' : 'Tekrar test ettim, düzelttim'}
                      </button>
                    </div>
                    <p>
                      <strong>Eski varsayım:</strong> {m.wrongBelief}
                    </p>
                    <p>
                      <strong>Doğru mekanizma:</strong> {m.correction}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Ogrenci Notlari & Deney Defteri */}
          <section className="edu-card">
            <h3>Kişisel Mühendislik Notlarım (Kalıcı)</h3>
            <textarea
              className="edu-textarea"
              rows={4}
              value={progress.notes}
              onChange={(e) => onUpdateNotes(e.target.value)}
              placeholder="Öğrendiklerini, açık kalan sorularını ve NUCLEO kartında deneyeceğin noktaları buraya yaz (tarayıcıda otomatik saklanır)..."
            />
            {lessonLogs.length > 0 && (
              <>
                <h4 className="edu-subhead">Kaydedilen Deneyler ({lessonLogs.length})</h4>
                <ul className="edu-log-list">
                  {lessonLogs.map((l) => (
                    <li key={l.id}>
                      <span className="edu-pill-tag edu-pill-muted">{l.verificationMode.toUpperCase()}</span>{' '}
                      <strong>{l.title}</strong> — {l.actualResult}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {/* 10 Neden Sorusu */}
          <section className="edu-card">
            <h3>10 Temel “Neden?” ve “Olmasaydı Ne Olurdu?” Sorusu</h3>
            <div className="edu-why-list">
              {EMB0013_WHY_QUESTIONS.map((wq) => (
                <details key={wq.index} className="edu-why-item">
                  <summary>
                    <strong>{wq.index}.</strong> {wq.question}
                  </summary>
                  <p>{wq.answer}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Mulakat Sorulari */}
          <section className="edu-card">
            <h3>Deneyle Bağlantılı Teknik Mülakat Soruları</h3>
            <div className="edu-why-list">
              {EMB0013_INTERVIEW_QUESTIONS.map((iq) => (
                <details key={iq.id} className="edu-why-item">
                  <summary>
                    <span className="edu-mini-tag">{iq.category}</span> {iq.question}
                  </summary>
                  <p>{iq.guidance}</p>
                  <p className="edu-muted-line">İlgili deney: {iq.experimentLink}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Kaynaklar ve Dogrulama Siniri */}
          <section className="edu-card">
            <h3>Kaynaklar ve Doğrulama Sınırı</h3>
            <ul className="edu-source-list">
              {EMB0013_META.sources.map((s) => (
                <li key={s.label}>
                  <span
                    className={`detail-mini-tag ${
                      s.provenance === 'report'
                        ? 'tag-report'
                        : s.provenance === 'assumption'
                          ? 'tag-assumption'
                          : 'tag-uncertain'
                    }`}
                  >
                    {s.provenance === 'report'
                      ? 'Ara Rapor'
                      : s.provenance === 'assumption'
                        ? 'Lab Önerisi'
                        : 'Kavramsal'}
                  </span>{' '}
                  <strong>{s.label}</strong>
                  {s.note && <span className="edu-muted-line"> — {s.note}</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}
