import { useCallback, useMemo, useState } from 'react'
import { useFirmware } from '../code/firmwareStore'
import type { TelemetryFrame } from '../contracts/generated'
import { MyRoleView } from '../map/MyRoleView'
import type { SignalInputs, SignalPathKind } from '../map/signalMath'
import { getBlockById } from '../map/systemBlocks'
import { SystemMapPage } from '../map/SystemMapPage'
import type { MapViewMode } from '../map/SystemMapSvg'
import { getLessonById, LESSON_CATALOG, searchLessons } from './catalog'
import { ChatGptModal } from './ChatGptModal'
import { Emb0013View } from './lessons/Emb0013View'
import { Emb0014View } from './lessons/Emb0014View'
import { FOUNDATION_LAB_IDS, FoundationsLabView } from './lessons/FoundationsLabView'
import type { PriorityScenarioId } from './lessons/nvicSim'
import {
  appendExperimentLog,
  getLessonProgress,
  getLessonStatusBadge,
  markExerciseCompleted,
  markMisconceptionResolved,
  recordPrediction,
  setLessonCompetency,
  setLessonStage,
  updateLessonNotes,
  updateLessonVisit,
} from './progressStore'
import {
  COMPETENCY_LABELS,
  STAGE_LABELS,
  STAGE_STATE_LABELS,
  TRACK_LABELS,
  type ChatGptInstruction,
  type CompetencyLevel,
  type EducationStoreState,
  type ExplanationDepth,
  type LessonCatalogEntry,
  type PredictionOption,
  type ProgressStageKey,
  type StageState,
  type TrackId,
} from './types'

type LearningWorkspaceTab = 'lesson' | 'map' | 'role'

interface Props {
  state: EducationStoreState
  onChangeState: (updater: (prev: EducationStoreState) => EducationStoreState) => void
  onSelectLessonRoute: (lessonId: string) => void
  onSwitchToSandbox: (targetView?: 'map' | 'live' | 'timing' | 'pack') => void
  // Sistem Haritasi ortak durumu (egitim icinde dogrudan kullanilir)
  liveFrame: TelemetryFrame | null
  mapViewMode: MapViewMode
  onChangeMapViewMode: (m: MapViewMode) => void
  signalPath: SignalPathKind
  onChangeSignalPath: (p: SignalPathKind) => void
  signalInputs: SignalInputs
  onChangeSignalInputs: (n: SignalInputs) => void
  selectedCommFrameId: string
  onSelectCommFrameId: (id: string) => void
}

const TRACK_ORDER: TrackId[] = ['embedded', 'battery', 'control']
const STAGE_OPTIONS: StageState[] = ['not_started', 'in_progress', 'done', 'needs_review']
const ROLE_STORAGE_KEY = 'bms-lab.role-checklist.v1'

function loadCompletedRoleTasks(): Set<string> {
  try {
    const raw = window.localStorage.getItem(ROLE_STORAGE_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

export function EducationLayout({
  state,
  onChangeState,
  onSelectLessonRoute,
  onSwitchToSandbox,
  liveFrame,
  mapViewMode,
  onChangeMapViewMode,
  signalPath,
  onChangeSignalPath,
  signalInputs,
  onChangeSignalInputs,
  selectedCommFrameId,
  onSelectCommFrameId,
}: Props) {
  const fw = useFirmware()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [workspaceTab, setWorkspaceTab] = useState<LearningWorkspaceTab>('lesson')
  const [depth, setDepth] = useState<ExplanationDepth>('basic')
  const [bridgeOpen, setBridgeOpen] = useState(false)
  const [activeStepTitle, setActiveStepTitle] = useState<string>('')
  const [mapFocusBlocks, setMapFocusBlocks] = useState<string[] | undefined>(undefined)
  const [completedRoleTasks, setCompletedRoleTasks] = useState<Set<string>>(() => loadCompletedRoleTasks())

  function handleToggleRoleTask(taskId: string) {
    setCompletedRoleTasks((prev) => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      try {
        window.localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify([...next]))
      } catch {
        // sessizce devam et
      }
      return next
    })
  }

  // ChatGPT'den ice aktarilan talimat durumu
  const [importNonce, setImportNonce] = useState(0)
  const [importedScenario, setImportedScenario] = useState<PriorityScenarioId | undefined>(undefined)
  const [importedOverrides, setImportedOverrides] = useState<Record<string, number | boolean | string> | undefined>(
    undefined,
  )
  const [importedInstruction, setImportedInstruction] = useState<string | undefined>(undefined)

  const activeEntry = getLessonById(state.activeLessonId) ?? LESSON_CATALOG.find((l) => l.id === 'EMB-00.13')!
  const activeProgress = getLessonProgress(state, activeEntry.id)
  const filteredLessons = useMemo(() => searchLessons(searchQuery), [searchQuery])

  const handleSelectLesson = useCallback(
    (id: string) => {
      const found = getLessonById(id)
      if (!found) return
      onChangeState((prev) => updateLessonVisit(prev, found.id, getLessonProgress(prev, found.id).lastVisitedStep))
      onSelectLessonRoute(found.id)
      setWorkspaceTab('lesson')
    },
    [onChangeState, onSelectLessonRoute],
  )

  const handleStepChange = useCallback(
    (stepId: string, stepTitle: string) => {
      setActiveStepTitle(stepTitle)
      onChangeState((prev) => {
        const cur = getLessonProgress(prev, activeEntry.id)
        if (cur.lastVisitedStep === stepId) return prev
        return updateLessonVisit(prev, activeEntry.id, stepId)
      })
    },
    [activeEntry.id, onChangeState],
  )

  const handleSavePrediction = useCallback(
    (challengeId: string, scenarioId: string, option: PredictionOption, observedSummary?: string) => {
      const now = new Date().toISOString()
      onChangeState((prev) =>
        recordPrediction(
          prev,
          activeEntry.id,
          {
            challengeId,
            scenarioId,
            selectedOptionId: option.id,
            selectedLabel: option.label,
            isCorrect: option.isCorrect,
            observedSummary,
            timestamp: now,
          },
          !option.isCorrect && option.misconceptionId
            ? {
                id: option.misconceptionId,
                title: option.misconceptionTitle ?? option.label,
                wrongBelief: option.label,
                correction: option.explanation,
              }
            : undefined,
        ),
      )
    },
    [activeEntry.id, onChangeState],
  )

  const handleApplyChatGptInstruction = useCallback(
    (inst: ChatGptInstruction) => {
      handleSelectLesson(inst.lessonId)
      if (
        inst.experimentId === 'preempt' ||
        inst.experimentId === 'pending' ||
        inst.experimentId === 'masked' ||
        inst.experimentId === 'long_isr'
      ) {
        setImportedScenario(inst.experimentId)
      }
      if (inst.parameterOverrides) {
        setImportedOverrides(inst.parameterOverrides)
      }
      if (inst.instruction) {
        setImportedInstruction(inst.instruction)
      }
      setImportNonce((n) => n + 1)
    },
    [handleSelectLesson],
  )

  function openMapWithBlocks(blocks: string[]) {
    setMapFocusBlocks(blocks)
    setWorkspaceTab('map')
    if (blocks.length > 0) {
      fw.selectBlock(blocks[0], false)
    }
  }

  return (
    <div className={`edu-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      {/* Sol acilir-kapanir ogrenme yol haritasi */}
      {sidebarOpen && (
        <aside className="edu-sidebar" aria-label="Öğrenme yol haritası">
          <div className="edu-sidebar-head">
            <div>
              <strong>Öğrenme Yol Haritası</strong>
              <small>OGRETIM-PLANI.md · Sabit kimlikler</small>
            </div>
            <button
              type="button"
              className="pack-pill"
              onClick={() => setSidebarOpen(false)}
              aria-label="Yol haritasını gizle"
            >
              ‹
            </button>
          </div>

          <div className="edu-search-wrap">
            <input
              type="search"
              className="edu-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ders ara (EMB-00.13, DMA, NVIC, SOC)…"
              aria-label="Ders kimliği veya konu ara"
            />
          </div>

          <div className="edu-roadmap-scroll">
            {TRACK_ORDER.map((track) => {
              const items = filteredLessons.filter((l) => l.track === track)
              if (items.length === 0) return null
              return (
                <div key={track} className="edu-track-group">
                  <div className="edu-track-title">{TRACK_LABELS[track].title}</div>
                  <ul className="edu-lesson-list">
                    {items.map((item) => {
                      const prog = getLessonProgress(state, item.id)
                      const badge = getLessonStatusBadge(item, prog)
                      const isActive = item.id === activeEntry.id && workspaceTab === 'lesson'
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={`edu-lesson-item ${isActive ? 'active' : ''}`}
                            onClick={() => handleSelectLesson(item.id)}
                          >
                            <div className="edu-lesson-item-top">
                              <span className="edu-item-id">{item.id}</span>
                              <span className={`edu-status-dot tone-${badge.tone}`}>{badge.label}</span>
                            </div>
                            <span className="edu-item-title">{item.title}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
            {filteredLessons.length === 0 && (
              <p className="edu-muted-line edu-empty-search">“{searchQuery}” ile eşleşen ders bulunamadı.</p>
            )}
          </div>
        </aside>
      )}

      {/* Orta ana alan: ders + butunlesik Sistem Haritasi + Benim Rolum */}
      <main className="edu-main">
        <div className="edu-context-bar">
          <div className="edu-context-left">
            {!sidebarOpen && (
              <button type="button" className="pack-pill" onClick={() => setSidebarOpen(true)}>
                ☰ Yol Haritası
              </button>
            )}
            <div className="pack-pills" role="tablist" aria-label="Eğitim çalışma alanı görünümü">
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'lesson'}
                className={`pack-pill ${workspaceTab === 'lesson' ? 'active' : ''}`}
                onClick={() => setWorkspaceTab('lesson')}
              >
                Aktif Ders ({activeEntry.id})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'map'}
                className={`pack-pill ${workspaceTab === 'map' ? 'active' : ''}`}
                onClick={() => {
                  setMapFocusBlocks(activeEntry.relatedSystemComponents)
                  setWorkspaceTab('map')
                }}
              >
                Sistem Haritası
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'role'}
                className={`pack-pill ${workspaceTab === 'role' ? 'active' : ''}`}
                onClick={() => setWorkspaceTab('role')}
              >
                Benim Rolüm
              </button>
            </div>
          </div>

          <div className="edu-context-right">
            {workspaceTab === 'lesson' && activeEntry.ready && (
              <div className="edu-depth-switch" role="group" aria-label="Açıklama derinliği">
                {(
                  [
                    ['basic', 'Temel'],
                    ['engineering', 'Mühendislik'],
                    ['register', 'Register'],
                  ] as Array<[ExplanationDepth, string]>
                ).map(([d, lbl]) => (
                  <button
                    key={d}
                    type="button"
                    className={`edu-depth-btn ${depth === d ? 'active' : ''}`}
                    onClick={() => setDepth(d)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="pack-pill active-violet" onClick={() => setBridgeOpen(true)}>
              ChatGPT Bağlamı
            </button>
            <button type="button" className="pack-pill" onClick={() => onSwitchToSandbox('map')}>
              Serbest Lab →
            </button>
          </div>
        </div>

        {/* Gorunum 1: Aktif Ders */}
        {workspaceTab === 'lesson' &&
          (activeEntry.id === 'EMB-00.13' ? (
            <Emb0013View
              key={`emb0013-${importNonce}`}
              entry={activeEntry}
              progress={activeProgress}
              storeState={state}
              depth={depth}
              externalScenario={importedScenario}
              externalOverrides={importedOverrides}
              externalInstruction={importedInstruction}
              onStepChange={handleStepChange}
              onSavePrediction={handleSavePrediction}
              onMarkExercise={(exId) => onChangeState((p) => markExerciseCompleted(p, activeEntry.id, exId))}
              onSetStage={(st, next) => onChangeState((p) => setLessonStage(p, activeEntry.id, st, next))}
              onSetCompetency={(lvl) => onChangeState((p) => setLessonCompetency(p, activeEntry.id, lvl))}
              onUpdateNotes={(notes) => onChangeState((p) => updateLessonNotes(p, activeEntry.id, notes))}
              onAppendExperimentLog={(log) => onChangeState((p) => appendExperimentLog(p, log))}
              onResolveMisconception={(id, res) => onChangeState((p) => markMisconceptionResolved(p, id, res))}
              onOpenSystemMapFocus={openMapWithBlocks}
              onOpenMyRole={() => setWorkspaceTab('role')}
              onOpenSandboxTiming={() => onSwitchToSandbox('timing')}
            />
          ) : activeEntry.id === 'EMB-00.14' ? (
            <Emb0014View
              entry={activeEntry}
              progress={activeProgress}
              storeState={state}
              depth={depth}
              onStepChange={handleStepChange}
              onSavePrediction={handleSavePrediction}
              onMarkExercise={(exId) => onChangeState((p) => markExerciseCompleted(p, activeEntry.id, exId))}
              onSetStage={(st, next) => onChangeState((p) => setLessonStage(p, activeEntry.id, st, next))}
              onSetCompetency={(lvl) => onChangeState((p) => setLessonCompetency(p, activeEntry.id, lvl))}
              onUpdateNotes={(notes) => onChangeState((p) => updateLessonNotes(p, activeEntry.id, notes))}
              onAppendExperimentLog={(log) => onChangeState((p) => appendExperimentLog(p, log))}
              onResolveMisconception={(id, res) => onChangeState((p) => markMisconceptionResolved(p, id, res))}
              onOpenSystemMapFocus={openMapWithBlocks}
              onOpenSandboxTiming={() => onSwitchToSandbox('timing')}
            />
          ) : FOUNDATION_LAB_IDS.has(activeEntry.id) ? (
            <FoundationsLabView
              key={activeEntry.id}
              entry={activeEntry}
              progress={activeProgress}
              onStepChange={handleStepChange}
              onSavePrediction={handleSavePrediction}
              onSetStage={(st, next) => onChangeState((p) => setLessonStage(p, activeEntry.id, st, next))}
              onSetCompetency={(lvl) => onChangeState((p) => setLessonCompetency(p, activeEntry.id, lvl))}
              onUpdateNotes={(notes) => onChangeState((p) => updateLessonNotes(p, activeEntry.id, notes))}
              onOpenSystemMapFocus={openMapWithBlocks}
              onOpenSandboxTiming={() => onSwitchToSandbox('timing')}
              onSelectLesson={handleSelectLesson}
            />
          ) : (
            <PlannedLessonCard
              entry={activeEntry}
              state={state}
              onSelectLesson={handleSelectLesson}
              onOpenMapBlocks={openMapWithBlocks}
              onSetStage={(st, next) => onChangeState((p) => setLessonStage(p, activeEntry.id, st, next))}
              onSetCompetency={(lvl) => onChangeState((p) => setLessonCompetency(p, activeEntry.id, lvl))}
              onUpdateNotes={(notes) => onChangeState((p) => updateLessonNotes(p, activeEntry.id, notes))}
              onOpenSandbox={onSwitchToSandbox}
            />
          ))}

        {/* Gorunum 2: Sistem Haritasi (Egitim sisteminin ayrilmaz parcasi) */}
        {workspaceTab === 'map' && (
          <div className="edu-integrated-map">
            <div className="edu-integrated-banner">
              <div>
                <strong>{activeEntry.id} ile Bağlantılı Sistem Haritası</strong>
                <p className="edu-muted-line">
                  Bu dersle ilişkili bileşenler haritada vurgulanır. Herhangi bir bloğa tıklayarak sağdaki Detay
                  çekmecesinden ilgili derse ve C dosyasına geçebilirsin.
                </p>
              </div>
              <button type="button" className="pack-pill active" onClick={() => setWorkspaceTab('lesson')}>
                ← {activeEntry.id} Dersine Dön
              </button>
            </div>
            <SystemMapPage
              liveFrame={liveFrame}
              viewMode={mapViewMode}
              onChangeViewMode={onChangeMapViewMode}
              signalPath={signalPath}
              onChangeSignalPath={onChangeSignalPath}
              inputs={signalInputs}
              onChangeInputs={onChangeSignalInputs}
              selectedCommFrameId={selectedCommFrameId}
              onSelectCommFrameId={onSelectCommFrameId}
              highlightedBlockIds={mapFocusBlocks}
            />
          </div>
        )}

        {/* Gorunum 3: Benim Rolum (Egitim sisteminin ayrilmaz parcasi) */}
        {workspaceTab === 'role' && (
          <div className="edu-integrated-map">
            <div className="edu-integrated-banner">
              <div>
                <strong>Benim Rolüm — Kontrol &amp; Gömülü Mühendisi Görev Haritası</strong>
                <p className="edu-muted-line">
                  Öğrendiğin her konu bu görev haritasındaki gerçek bir BMS sorumluluğuna bağlanır.
                </p>
              </div>
              <button type="button" className="pack-pill active" onClick={() => setWorkspaceTab('lesson')}>
                ← {activeEntry.id} Dersine Dön
              </button>
            </div>
            <MyRoleView
              completedIds={completedRoleTasks}
              onToggleTask={handleToggleRoleTask}
              selectedBlockId={fw.selectedBlockId}
              onSelectBlock={(blockId) => fw.selectBlock(blockId, true)}
            />
          </div>
        )}
      </main>

      <ChatGptModal
        open={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        state={state}
        lessonId={activeEntry.id}
        stepTitle={activeStepTitle}
        onApplyInstruction={handleApplyChatGptInstruction}
        onImportState={(next) => onChangeState(() => next)}
      />
    </div>
  )
}

function PlannedLessonCard({
  entry,
  state,
  onSelectLesson,
  onOpenMapBlocks,
  onSetStage,
  onSetCompetency,
  onUpdateNotes,
  onOpenSandbox,
}: {
  entry: LessonCatalogEntry
  state: EducationStoreState
  onSelectLesson: (id: string) => void
  onOpenMapBlocks: (blocks: string[]) => void
  onSetStage: (stage: ProgressStageKey, next: StageState) => void
  onSetCompetency: (level: CompetencyLevel) => void
  onUpdateNotes: (notes: string) => void
  onOpenSandbox: (targetView?: 'map' | 'live' | 'timing' | 'pack') => void
}) {
  const fw = useFirmware()
  const progress = getLessonProgress(state, entry.id)
  const badge = getLessonStatusBadge(entry, progress)

  return (
    <div className="edu-lesson-view">
      <section className="edu-card">
        <div className="edu-badges-row">
          <span className="edu-id-chip">{entry.id}</span>
          <span className={`edu-status-dot tone-${badge.tone}`}>{badge.label}</span>
          <span className="edu-pill-tag edu-pill-muted">{entry.module}</span>
        </div>
        <h1>
          {entry.title} <span className="edu-title-en">{entry.titleEn}</span>
        </h1>
        <p className="edu-lead">{entry.summary}</p>

        <div className="edu-callout-solution">
          <div className="edu-callout-label">Modül Hazırlık Durumu</div>
          <p>
            Bu dersin tam etkileşimli deney ekranı <strong>sonraki teslimatlar için planlandı</strong> (şu an{' '}
            <strong>EMB-00.04, 00.05, 00.07, 00.08, 00.11, 00.12, 00.13 ve 00.14</strong> tam etkileşimlidir).
            Ancak aşağıdan bu dersle ilişkili Sistem Haritası bloklarına, gerçek C dosyalarına, referans derslere ve
            kendi ilerleme notlarına ulaşabilirsin.
          </p>
        </div>

        {entry.archiveNote && (
          <div className="edu-callout-problem">
            <div className="edu-callout-label">Arşiv / Önceki Donanım Deneyi (Varsayılan gerçek parametre değildir)</div>
            <p>{entry.archiveNote}</p>
          </div>
        )}

        {entry.prerequisites.length > 0 && (
          <div className="edu-prereq-row">
            <strong>Önkoşullar:</strong>
            <div className="pack-pills">
              {entry.prerequisites.map((pid) => (
                <button key={pid} type="button" className="pack-pill" onClick={() => onSelectLesson(pid)}>
                  {pid}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="edu-action-row">
          <button type="button" className="pack-pill active" onClick={() => onSelectLesson('EMB-00.13')}>
            Sıradaki Aktif Derse Git: EMB-00.13 Interrupt ve NVIC →
          </button>
          {entry.relatedSystemComponents.length > 0 && (
            <button
              type="button"
              className="pack-pill"
              onClick={() => onOpenMapBlocks(entry.relatedSystemComponents)}
            >
              Haritada İlgili Blokları Gör (
              {entry.relatedSystemComponents.map((id) => getBlockById(id)?.title ?? id).join(', ')})
            </button>
          )}
          {entry.track === 'battery' && (
            <button type="button" className="pack-pill" onClick={() => onOpenSandbox('pack')}>
              280 Hücreli Pakette İncele →
            </button>
          )}
          {entry.id.startsWith('EMB-01') || entry.id === 'EMB-12' ? (
            <button type="button" className="pack-pill" onClick={() => onOpenSandbox('timing')}>
              RTOS Zamanlama Labında Dene →
            </button>
          ) : null}
        </div>

        {(entry.relatedFirmwareFiles.length > 0 || (entry.relatedLegacyLessonIds?.length ?? 0) > 0) && (
          <div className="edu-links-block">
            <h4>İlgili C Firmware Dosyaları ve Referans Dersler</h4>
            <div className="pack-pills">
              {entry.relatedFirmwareFiles.map((file) => (
                <button key={file} type="button" className="pack-pill active" onClick={() => fw.openCodeFile(file)}>
                  {'</>'} {file}
                </button>
              ))}
              {entry.relatedLegacyLessonIds?.map((lid) => (
                <button key={lid} type="button" className="pack-pill active-violet" onClick={() => fw.openLesson(lid)}>
                  Referans Ders: {lid}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="edu-card">
        <div className="edu-card-head">
          <h3>Aşama Durumu ve Notlar ({entry.id})</h3>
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
        <textarea
          className="edu-textarea"
          rows={3}
          value={progress.notes}
          onChange={(e) => onUpdateNotes(e.target.value)}
          placeholder="Bu dersle ilgili kendi notların..."
        />
      </section>
    </div>
  )
}
