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
  EMB0014_EXERCISES,
  EMB0014_HINT_LADDER,
  EMB0014_INTERVIEW_QUESTIONS,
  EMB0014_META,
  EMB0014_PREDICTIONS,
  EMB0014_WHY_QUESTIONS,
} from './emb0014Data'
import { evaluateStackBudget, STACK_SCENARIOS, type StackScenarioId } from './stackSim'

type Emb0014SubTab = 'scenarios' | 'budget' | 'exercises' | 'notebook'

interface Props {
  entry: LessonCatalogEntry
  progress: LessonProgress
  storeState: EducationStoreState
  depth: ExplanationDepth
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
  onOpenSandboxTiming: () => void
}

const STAGE_OPTIONS: StageState[] = ['not_started', 'in_progress', 'done', 'needs_review']

export function Emb0014View({
  entry,
  progress,
  storeState,
  depth,
  onStepChange,
  onSavePrediction,
  onMarkExercise,
  onSetStage,
  onSetCompetency,
  onUpdateNotes,
  onAppendExperimentLog,
  onResolveMisconception,
  onOpenSystemMapFocus,
  onOpenSandboxTiming,
}: Props) {
  const fw = useFirmware()
  const [subTab, setSubTab] = useState<Emb0014SubTab>('scenarios')
  const [scenarioId, setScenarioId] = useState<StackScenarioId>('func_call')
  const [stepIdx, setStepIdx] = useState(0)

  // Stack butcesi / tasma deneyi
  const [stackWords, setStackWords] = useState(256)
  const [localArrayLen, setLocalArrayLen] = useState(512)
  const [callDepth, setCallDepth] = useState(3)
  const [includeIrq, setIncludeIrq] = useState(true)
  const [budgetRun, setBudgetRun] = useState(false)
  const [rtosPredRun, setRtosPredRun] = useState(false)
  const [savedToast, setSavedToast] = useState(false)

  // Alistirma durumlari
  const [numVal, setNumVal] = useState('')
  const [numRes, setNumRes] = useState<'ok' | 'wrong' | null>(null)
  const [pickedOpt, setPickedOpt] = useState<string>('')
  const [freeDraft, setFreeDraft] = useState('')
  const [showModel, setShowModel] = useState(false)
  const [rubric, setRubric] = useState<Record<number, boolean>>({})

  const scenario = STACK_SCENARIOS[scenarioId]
  const activeStep = scenario.steps[stepIdx] ?? scenario.steps[0]
  const budget = useMemo(
    () => evaluateStackBudget(stackWords, localArrayLen, callDepth, includeIrq),
    [stackWords, localArrayLen, callDepth, includeIrq],
  )

  useEffect(() => {
    if (subTab === 'scenarios') {
      onStepChange(activeStep.id, `${scenario.title} — ${activeStep.title}`)
    } else if (subTab === 'budget') {
      onStepChange('stack-budget', 'Stack Bütçesi ve Taşma Deneyi')
    } else if (subTab === 'exercises') {
      onStepChange('exercises', 'Alıştırmalar ve 5 Seviyeli İpucu')
    } else {
      onStepChange('notebook', '10 Neden, Mülakat ve Defter')
    }
  }, [subTab, activeStep.id, activeStep.title, scenario.title, onStepChange])

  const overflowChallenge = EMB0014_PREDICTIONS[0]
  const rtosChallenge = EMB0014_PREDICTIONS[1]
  const lessonMisconceptions = storeState.misconceptions.filter((m) => m.lessonId === entry.id)
  const lessonLogs = storeState.experimentLog.filter((l) => l.lessonId === entry.id)

  function handleSaveLog() {
    onAppendExperimentLog({
      id: `exp-${Date.now()}`,
      lessonId: entry.id,
      experimentId: 'stack-budget',
      title: `Stack Bütçesi (${stackWords} kelime, yerel uint16_t[${localArrayLen}])`,
      verificationMode: 'conceptual',
      parameters: { stackWords, localArrayLen, callDepth, includeIrq },
      predictionSummary: progress.predictions[overflowChallenge.id]?.selectedLabel ?? 'Tahmin yok',
      actualResult: budget.verdict,
      note: '',
      timestamp: new Date().toISOString(),
    })
    setSavedToast(true)
    window.setTimeout(() => setSavedToast(false), 2000)
  }

  return (
    <div className="edu-lesson-view">
      <header className="edu-lesson-header">
        <div className="edu-lesson-title-row">
          <div className="edu-badges-row">
            <span className="edu-id-chip">{entry.id}</span>
            <span className="edu-pill-tag edu-pill-blue">Kavramsal Model · Gerçek ELF bellek haritası değildir</span>
            <span className="edu-pill-tag edu-pill-muted">bms_freertos.c: 256 kelime (1 KB) / görev</span>
          </div>
          <h1>
            {EMB0014_META.title} <span className="edu-title-en">{EMB0014_META.titleEn}</span>
          </h1>
          <p className="edu-lead">{entry.summary}</p>
        </div>

        <nav className="edu-subtabs" role="tablist" aria-label="EMB-00.14 ders bölümleri">
          {(
            [
              ['scenarios', '1. Problem, Stack & Context Switch'],
              ['budget', '2. Stack Bütçesi & Taşma Deneyi'],
              ['exercises', '3. Alıştırmalar & İpucu'],
              ['notebook', '4. 10 Neden, Mülakat & Defter'],
            ] as Array<[Emb0014SubTab, string]>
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

      {/* ==================== SEKME 1: PROBLEM & 3 STACK SENARYOSU ==================== */}
      {subTab === 'scenarios' && (
        <div className="edu-stack">
          <section className="edu-card">
            <span className="edu-pill-tag edu-pill-warn">Önce Problem · Bu Olmasaydı Ne Olurdu?</span>
            <h2>{EMB0014_META.problemIntro.title}</h2>
            <p className="edu-body-text">{EMB0014_META.problemIntro.withoutStack}</p>
            <div className="edu-solution-strip">
              <strong>Çözümün özü:</strong> {EMB0014_META.problemIntro.solutionSummary}
            </div>
          </section>

          <section className="edu-card">
            <div className="edu-card-head">
              <div>
                <span className="edu-pill-tag edu-pill-blue">3 İnteraktif Bağlam Senaryosu</span>
                <h2>{scenario.title}</h2>
                <p className="edu-muted-line">{scenario.subtitle}</p>
              </div>
              <div className="pack-pills" role="tablist">
                {(Object.keys(STACK_SCENARIOS) as StackScenarioId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={scenarioId === id}
                    className={`pack-pill ${scenarioId === id ? 'active' : ''}`}
                    onClick={() => {
                      setScenarioId(id)
                      setStepIdx(0)
                    }}
                  >
                    {id === 'func_call' ? '1. Fonksiyon Çağrısı' : id === 'irq_stack' ? '2. Kesme (MSP/PSP)' : '3. FreeRTOS Switch'}
                  </button>
                ))}
              </div>
            </div>

            {scenarioId === 'rtos_switch' && (
              <PredictionBox
                key={rtosChallenge.id}
                challenge={rtosChallenge}
                savedRecord={progress.predictions[rtosChallenge.id]}
                experimentRun={rtosPredRun}
                observedSummary="Yerel değişkenler kopyalanmadı; yalnız R4–R11 + 8-kelime çerçeve itilip PSP işaretçisi protect yığınına çevrildi."
                onSavePrediction={(opt) => onSavePrediction(rtosChallenge.id, 'rtos_switch', opt)}
                onRunExperiment={() => {
                  setRtosPredRun(true)
                  setStepIdx(2)
                  sfx.enabled()
                }}
              />
            )}

            <div className="edu-step-dots">
              {scenario.steps.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  className={`edu-step-dot ${idx === stepIdx ? 'active' : idx < stepIdx ? 'visited' : ''}`}
                  onClick={() => setStepIdx(idx)}
                >
                  {idx + 1}
                </button>
              ))}
              <button
                type="button"
                className="pack-pill"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                ← Önceki
              </button>
              <button
                type="button"
                className="pack-pill active"
                disabled={stepIdx === scenario.steps.length - 1}
                onClick={() => setStepIdx((i) => Math.min(scenario.steps.length - 1, i + 1))}
              >
                Sonraki →
              </button>
            </div>

            <h3 className="edu-active-step-title">{activeStep.title}</h3>

            <div className="edu-problem-solution-grid">
              <div className="edu-callout-problem">
                <div className="edu-callout-label">Bu mekanizma olmasaydı ne olurdu?</div>
                <p>{activeStep.withoutThisProblem}</p>
              </div>
              <div className="edu-callout-solution">
                <div className="edu-callout-label">
                  Çözüm ({depth === 'basic' ? 'Temel' : depth === 'engineering' ? 'Mühendislik' : 'Register'})
                </div>
                <p>{activeStep.solutionExplanation}</p>
                <p className="edu-depth-detail">{activeStep.depthText[depth]}</p>
              </div>
            </div>

            <div className="edu-inspect-grid">
              <div className="edu-inspect-card">
                <div className="edu-inspect-head">
                  <h4>Aktif CPU Bağlamı</h4>
                  <span className="edu-mini-tag">
                    <InfoTip termKey="PSP" label={activeStep.activePointer} />
                  </span>
                </div>
                <dl className="edu-kv">
                  <dt>Aktif SP Türü</dt>
                  <dd>{activeStep.activePointer}</dd>
                  <dt>PC</dt>
                  <dd className="edu-mono">{activeStep.pc}</dd>
                  <dt>SP</dt>
                  <dd className="edu-mono">{activeStep.sp}</dd>
                  <dt>LR</dt>
                  <dd className="edu-mono">{activeStep.lr}</dd>
                  <dt>Yığın Kullanımı</dt>
                  <dd className="edu-mono">
                    {activeStep.stackUsedBytes} / {activeStep.stackLimitBytes} B
                  </dd>
                </dl>
              </div>

              <div className="edu-inspect-card" style={{ gridColumn: 'span 2' }}>
                <div className="edu-inspect-head">
                  <h4>RAM Stack Çerçeveleri (Aşağı büyür ↓)</h4>
                  <span className="edu-mini-tag">Sanal adres · Kavramsal</span>
                </div>
                <ul className="edu-stack-list">
                  {activeStep.slots.map((slot, idx) => (
                    <li
                      key={idx}
                      className={`edu-stack-row ${
                        slot.kind === 'hw_frame' ? 'hw_frame' : slot.kind === 'sw_frame' || slot.kind === 'callee' ? 'isr_local' : ''
                      }`}
                    >
                      <span className="edu-mono edu-stack-addr">{slot.address}</span>
                      <span className="edu-stack-lbl">{slot.label}</span>
                      <span className="edu-mono edu-stack-val">
                        {slot.value} ({slot.bytes} B)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="edu-cause-effect">
              <div className="edu-code-ref-row">
                <code>{activeStep.codeRef.snippet}</code>
                <div className="pack-pills">
                  <button
                    type="button"
                    className="pack-pill active"
                    onClick={() => fw.openCodeFile(activeStep.codeRef.file)}
                  >
                    {'</>'} {activeStep.codeRef.file} ({activeStep.codeRef.lineHint})
                  </button>
                  <button type="button" className="pack-pill" onClick={() => onOpenSystemMapFocus(['mcu', 'rtos'])}>
                    Sistem Haritasında Gör
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== SEKME 2: STACK BUTCESI & TASMA DENEYI ==================== */}
      {subTab === 'budget' && (
        <div className="edu-stack">
          <section className="edu-card">
            <span className="edu-pill-tag edu-pill-warn">Önce Problem · Stack Taşması Neden Sessiz Bir Felakettir?</span>
            <h2>FreeRTOS Görev Yığını (1 KB) ve High-Water Mark Deneyi</h2>
            <p className="edu-body-text">
              Mikrodenetleyicide MMU (sanal bellek koruması) olmadığı için, bir görevin yerel dizisi ayrılan 1024 baytlık
              Stack’i aşarsa CPU anında durmaz; yanındaki değişkenlerin üzerine sessizce yazar.
            </p>

            <PredictionBox
              key={overflowChallenge.id}
              challenge={overflowChallenge}
              savedRecord={progress.predictions[overflowChallenge.id]}
              experimentRun={budgetRun}
              observedSummary={budget.verdict}
              onSavePrediction={(opt) => onSavePrediction(overflowChallenge.id, 'overflow', opt, budget.verdict)}
              onRunExperiment={() => {
                setBudgetRun(true)
                sfx.enabled()
              }}
            />

            <div className="edu-controls-grid">
              <label className="edu-slider-field">
                <span>
                  Görev Stack Boyutu: <strong>{stackWords} kelime ({stackWords * 4} B)</strong>{' '}
                  <small>(bms_freertos.c varsayılan: 256)</small>
                </span>
                <input
                  type="range"
                  min={64}
                  max={512}
                  step={32}
                  value={stackWords}
                  onChange={(e) => {
                    setStackWords(Number(e.target.value))
                    setBudgetRun(true)
                  }}
                />
              </label>

              <label className="edu-slider-field">
                <span>
                  Yerel Dizi: <code>uint16_t temp[{localArrayLen}]</code>{' '}
                  <strong>({localArrayLen * 2} B)</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={640}
                  step={32}
                  value={localArrayLen}
                  onChange={(e) => {
                    setLocalArrayLen(Number(e.target.value))
                    setBudgetRun(true)
                  }}
                />
              </label>

              <label className="edu-slider-field">
                <span>
                  İç İçe Fonksiyon Çağrı Derinliği: <strong>{callDepth}</strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={callDepth}
                  onChange={(e) => {
                    setCallDepth(Number(e.target.value))
                    setBudgetRun(true)
                  }}
                />
              </label>

              <label className="edu-check-field">
                <input
                  type="checkbox"
                  checked={includeIrq}
                  onChange={(e) => {
                    setIncludeIrq(e.target.checked)
                    setBudgetRun(true)
                  }}
                />
                <span>Kesme giriş donanım çerçevesi (+32 B PSP)</span>
              </label>
            </div>

            {budgetRun && (
              <div className="edu-timeline-panel">
                <div className={`edu-feedback-card ${budget.overflowed ? 'warn' : 'ok'}`}>
                  <h4>{budget.overflowed ? 'STACK TAŞMASI!' : 'Yığın Sınır İçinde (Kavramsal)'}</h4>
                  <p>{budget.verdict}</p>
                </div>

                <div className="edu-bar-track" style={{ height: '14px' }}>
                  <div
                    className={`edu-bar-fill ${budget.overflowed ? 'bad' : budget.highWaterMarkBytes < 128 ? 'warn' : 'ok'}`}
                    style={{ width: `${Math.min(100, (budget.totalUsedBytes / budget.stackLimitBytes) * 100)}%` }}
                  />
                </div>

                <div className="edu-kpi-row">
                  <span>
                    Toplam kullanım: <strong>{budget.totalUsedBytes} / {budget.stackLimitBytes} B</strong>
                  </span>
                  <span>
                    <InfoTip termKey="HIGH_WATER_MARK" label="High-Water Mark" />:{' '}
                    <strong>{budget.highWaterMarkWords} kelime ({budget.highWaterMarkBytes} B)</strong>
                  </span>
                  <span>
                    Çerçeve + Çağrı: <strong>{budget.baseOverheadBytes + budget.isrNestingBytes} B</strong>
                  </span>
                  <span>
                    Yerel dizi: <strong>{budget.localArrayBytes} B</strong>
                  </span>
                </div>

                <div className="edu-action-row">
                  <button type="button" className="pack-pill active" onClick={handleSaveLog}>
                    {savedToast ? 'Deney Defterine Kaydedildi ✓' : 'Bu Deneyi Deftere Kaydet'}
                  </button>
                  <button type="button" className="pack-pill" onClick={() => fw.openCodeFile('target/bms_freertos.c')}>
                    {'</>'} target/bms_freertos.c:44
                  </button>
                  <button type="button" className="pack-pill" onClick={onOpenSandboxTiming}>
                    RTOS Zamanlama (Sandbox)’ta Aç
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== SEKME 3: ALISTIRMALAR & 5 SEVIYELI IPUCU ==================== */}
      {subTab === 'exercises' && (
        <div className="edu-stack">
          {(() => {
            const numEx = EMB0014_EXERCISES.find((e) => e.kind === 'numeric')!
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
                    inputMode="numeric"
                    className="edu-input edu-numeric-input"
                    value={numVal}
                    onChange={(e) => {
                      setNumVal(e.target.value)
                      setNumRes(null)
                    }}
                    placeholder="Ör. 1024"
                  />
                  <span className="edu-muted-line">{numEx.numericUnit}</span>
                  <button
                    type="button"
                    className="pack-pill active"
                    onClick={() => {
                      if (Number(numVal) === numEx.numericExpected) {
                        setNumRes('ok')
                        onMarkExercise(numEx.id)
                        sfx.enabled()
                      } else {
                        setNumRes('wrong')
                      }
                    }}
                  >
                    Kontrol Et
                  </button>
                </div>
                {numRes && (
                  <div className={`edu-feedback-card ${numRes === 'ok' ? 'ok' : 'warn'}`}>
                    <p>{numEx.numericExplanation}</p>
                  </div>
                )}
              </section>
            )
          })()}

          {(() => {
            const cr = EMB0014_EXERCISES.find((e) => e.kind === 'code_reading')!
            const picked = cr.options?.find((o) => o.id === pickedOpt)
            return (
              <section className="edu-card">
                <div className="edu-card-head">
                  <h3>{cr.title}</h3>
                  {progress.completedExercises.includes(cr.id) && (
                    <span className="edu-pill-tag edu-pill-ok">Doğrulandı ✓</span>
                  )}
                </div>
                <p className="edu-body-text">{cr.prompt}</p>
                {cr.codeSnippet && <pre className="edu-code-block">{cr.codeSnippet}</pre>}
                <div className="edu-option-list">
                  {cr.options?.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className={`edu-option-btn ${pickedOpt === o.id ? (o.isCorrect ? 'correct' : 'wrong') : ''}`}
                      onClick={() => {
                        setPickedOpt(o.id)
                        if (o.isCorrect) {
                          onMarkExercise(cr.id)
                          sfx.enabled()
                        }
                      }}
                    >
                      <span>{o.label}</span>
                    </button>
                  ))}
                </div>
                {picked && (
                  <div className={`edu-feedback-card ${picked.isCorrect ? 'ok' : 'warn'}`}>
                    <p>
                      <strong>Doğru kısım:</strong> {picked.correctPart}
                    </p>
                    {!picked.isCorrect && (
                      <p>
                        <strong>Hatalı varsayım:</strong> {picked.wrongPart}
                      </p>
                    )}
                    <p>{picked.explanation}</p>
                  </div>
                )}
              </section>
            )
          })()}

          {(() => {
            const ft = EMB0014_EXERCISES.find((e) => e.kind === 'free_text')!
            return (
              <section className="edu-card">
                <h3>{ft.title}</h3>
                <p className="edu-body-text">{ft.prompt}</p>
                <textarea
                  className="edu-textarea"
                  rows={4}
                  value={freeDraft}
                  onChange={(e) => setFreeDraft(e.target.value)}
                  placeholder="Kendi cümlelerinle yaz..."
                />
                <div className="edu-action-row">
                  <button type="button" className="pack-pill active" onClick={() => setShowModel((s) => !s)}>
                    {showModel ? 'Örnek Cevabı Gizle' : 'Örnek Cevap ve Ölçütleri Göster'}
                  </button>
                </div>
                {showModel && (
                  <div className="edu-rubric-box">
                    <ul>
                      {ft.rubricCriteria?.map((c, i) => (
                        <li key={i}>
                          <label className="edu-check-field">
                            <input
                              type="checkbox"
                              checked={Boolean(rubric[i])}
                              onChange={(e) => {
                                const next = { ...rubric, [i]: e.target.checked }
                                setRubric(next)
                                if (ft.rubricCriteria?.every((_, j) => next[j])) onMarkExercise(ft.id)
                              }}
                            />
                            <span>{c}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                    <p className="edu-body-text">{ft.modelAnswer}</p>
                  </div>
                )}
              </section>
            )
          })()}

          <HintLadder ladder={EMB0014_HINT_LADDER} />
        </div>
      )}

      {/* ==================== SEKME 4: 10 NEDEN, MULAKAT & DEFTER ==================== */}
      {subTab === 'notebook' && (
        <div className="edu-stack">
          <section className="edu-card">
            <div className="edu-card-head">
              <h2>EMB-00.14 Doğrulama Aşamaları (Yalnız Sen Değiştirirsin)</h2>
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

          {lessonMisconceptions.length > 0 && (
            <section className="edu-card">
              <h3>Yanılgı Günlüğü</h3>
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
                        {m.resolved ? 'Tekrar test edildi ✓' : 'Tekrar test ettim'}
                      </button>
                    </div>
                    <p>{m.correction}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="edu-card">
            <h3>Notlarım &amp; Deney Kayıtları</h3>
            <textarea
              className="edu-textarea"
              rows={3}
              value={progress.notes}
              onChange={(e) => onUpdateNotes(e.target.value)}
              placeholder="Stack ve Context üzerine kendi notların..."
            />
            {lessonLogs.length > 0 && (
              <ul className="edu-log-list">
                {lessonLogs.map((l) => (
                  <li key={l.id}>
                    <strong>{l.title}</strong> — {l.actualResult}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="edu-card">
            <h3>10 “Neden?” Sorusu</h3>
            <div className="edu-why-list">
              {EMB0014_WHY_QUESTIONS.map((wq) => (
                <details key={wq.index} className="edu-why-item">
                  <summary>
                    <strong>{wq.index}.</strong> {wq.question}
                  </summary>
                  <p>{wq.answer}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="edu-card">
            <h3>Mülakat Soruları</h3>
            <div className="edu-why-list">
              {EMB0014_INTERVIEW_QUESTIONS.map((iq) => (
                <details key={iq.id} className="edu-why-item">
                  <summary>
                    <span className="edu-mini-tag">{iq.category}</span> {iq.question}
                  </summary>
                  <p>{iq.guidance}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
