import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CodePanel } from './code/CodePanel'
import { FirmwareProvider } from './code/FirmwareContext'
import { useFirmware } from './code/firmwareStore'
import type { NtcPlacement, PackLayout, TelemetryFrame } from './contracts/generated'
import { getLessonById } from './education/catalog'
import { EducationLayout } from './education/EducationLayout'
import {
  DEFAULT_ACTIVE_LESSON_ID,
  loadEducationState,
  saveEducationState,
  updateLessonVisit,
} from './education/progressStore'
import type { EducationStoreState, WorkMode } from './education/types'
import { GUIDED_STEPS } from './guided/curriculum'
import { GuidedDrawer } from './guided/GuidedDrawer'
import {
  countCompletedSteps,
  emptyProgress,
  loadGuidedProgress,
  markExperimentDone,
  recordQuizAnswer,
  saveGuidedProgress,
  type GuidedProgress,
} from './guided/progressStore'
import { GlossaryModal } from './help/GlossaryModal'
import { InfoTip } from './help/InfoTip'
import { labSections, statusLabel } from './labs'
import { LiveRunPage } from './live/LiveRunPage'
import { BlockDetailPanel } from './map/BlockDetailPanel'
import {
  computeSignalSnapshot,
  DEFAULT_SIGNAL_INPUTS,
  type SignalInputs,
  type SignalPathKind,
} from './map/signalMath'
import { getBlockById, SYSTEM_BLOCKS } from './map/systemBlocks'
import { SystemMapPage } from './map/SystemMapPage'
import type { MapViewMode } from './map/SystemMapSvg'
import { fetchPackLayout } from './pack/packClient'
import { PackPanel } from './pack/PackPanel'
import { RunsPanel } from './runs/RunsPanel'
import { sfx } from './sound'
import { SoundToggle } from './SoundToggle'
import { ThemeSwitch } from './ThemeSwitch'
import { TimingLabPage } from './timing/TimingLabPage'

type MainView = 'map' | 'live' | 'timing' | 'pack'

interface Health {
  status: string
  schemaVersion: string
}

function parseLessonIdFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/learn\/([^/]+)\/?$/i)
  if (!m) return null
  const decoded = decodeURIComponent(m[1])
  return getLessonById(decoded)?.id ?? null
}

function WorkbenchShell() {
  const fw = useFirmware()
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [packLayout, setPackLayout] = useState<PackLayout | null>(null)
  const [packError, setPackError] = useState<string | null>(null)
  const [ntcPlacements, setNtcPlacements] = useState<NtcPlacement[]>([])
  const [liveFrame, setLiveFrame] = useState<TelemetryFrame | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [ntcDirtyAfterRun, setNtcDirtyAfterRun] = useState(false)
  const [runsVersion, setRunsVersion] = useState(0)
  const [view, setView] = useState<MainView>('map')
  const [glossaryOpen, setGlossaryOpen] = useState(false)

  // Guided Learning vs Engineering Sandbox modu ve kalici egitim durumu
  const [workMode, setWorkMode] = useState<WorkMode>(() =>
    parseLessonIdFromPath(window.location.pathname) ? 'learning' : 'learning',
  )
  const [eduState, setEduState] = useState<EducationStoreState>(() => {
    const loaded = loadEducationState()
    const fromUrl = parseLessonIdFromPath(window.location.pathname)
    if (fromUrl) {
      return { ...loaded, activeLessonId: fromUrl }
    }
    return loaded
  })

  const updateEduState = useCallback((updater: (prev: EducationStoreState) => EducationStoreState) => {
    setEduState((prev) => {
      const next = updater(prev)
      if (next !== prev) saveEducationState(next)
      return next
    })
  }, [])

  const navigateToLesson = useCallback(
    (lessonId: string) => {
      const target = getLessonById(lessonId)?.id ?? DEFAULT_ACTIVE_LESSON_ID
      setWorkMode('learning')
      updateEduState((prev) =>
        updateLessonVisit(prev, target, prev.lessons[target]?.lastVisitedStep ?? 'problem'),
      )
      const targetUrl = `/learn/${encodeURIComponent(target)}`
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({ workMode: 'learning', lessonId: target }, '', targetUrl)
      }
    },
    [updateEduState],
  )

  const switchToSandbox = useCallback((targetView: MainView = 'map') => {
    setWorkMode('sandbox')
    setView(targetView)
    if (window.location.pathname !== '/') {
      window.history.pushState({ workMode: 'sandbox' }, '', '/')
    }
  }, [])

  // Tarayici geri/ileri dugmeleriyle /learn/:lessonId eslemesi
  useEffect(() => {
    const onPop = () => {
      const fromUrl = parseLessonIdFromPath(window.location.pathname)
      if (fromUrl) {
        setWorkMode('learning')
        setEduState((prev) => ({ ...prev, activeLessonId: fromUrl }))
      } else if (window.location.pathname === '/') {
        const st = window.history.state as { workMode?: WorkMode } | null
        if (st?.workMode === 'sandbox') setWorkMode('sandbox')
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Harita + Basla rehberi ortak canli durumu
  const [mapViewMode, setMapViewMode] = useState<MapViewMode>('physical')
  const [signalPath, setSignalPath] = useState<SignalPathKind>('current')
  const [signalInputs, setSignalInputs] = useState<SignalInputs>(DEFAULT_SIGNAL_INPUTS)
  const [selectedCommFrameId, setSelectedCommFrameId] = useState<string>('can-180')
  const [guidedProgress, setGuidedProgress] = useState<GuidedProgress>(() => loadGuidedProgress())

  const prevContactorClosed = useRef<boolean | null>(null)
  const guidedSnapshot = useMemo(() => computeSignalSnapshot(signalInputs), [signalInputs])
  const activeGuidedStep = GUIDED_STEPS[guidedProgress.currentStepIndex] ?? GUIDED_STEPS[0]
  const guidedDoneCount = useMemo(() => countCompletedSteps(guidedProgress), [guidedProgress])

  const updateGuidedProgress = useCallback((updater: (prev: GuidedProgress) => GuidedProgress) => {
    setGuidedProgress((prev) => {
      const next = updater(prev)
      if (next !== prev) saveGuidedProgress(next)
      return next
    })
  }, [])

  // Basla modu acikken "Bunu Dene" kosulu saglanirsa aninda isaretle.
  const checkAndMarkExperiment = useCallback(
    (
      nextInputs: SignalInputs,
      nextViewMode: MapViewMode,
      nextPath: SignalPathKind,
      nextCommId: string,
      visitedAction = false,
    ) => {
      if (fw.rightDrawer !== 'guided') return
      const step = GUIDED_STEPS[guidedProgress.currentStepIndex]
      if (!step || guidedProgress.completedExperiments.includes(step.id)) return
      const snap = computeSignalSnapshot(nextInputs)
      const ok = step.tryThis.check({
        snapshot: snap,
        viewMode: nextViewMode,
        signalPath: nextPath,
        selectedCommFrameId: nextCommId,
        visitedCodeOrAdvanced: visitedAction,
      })
      if (ok) {
        updateGuidedProgress((p) => markExperimentDone(p, step.id))
        sfx.enabled()
      }
    },
    [fw.rightDrawer, guidedProgress.currentStepIndex, guidedProgress.completedExperiments, updateGuidedProgress],
  )

  function handleChangeSignalInputs(next: SignalInputs) {
    setSignalInputs(next)
    checkAndMarkExperiment(next, mapViewMode, signalPath, selectedCommFrameId)
  }

  function handleChangeMapViewMode(nextMode: MapViewMode) {
    setMapViewMode(nextMode)
    checkAndMarkExperiment(signalInputs, nextMode, signalPath, selectedCommFrameId)
  }

  function handleSelectCommFrame(nextId: string) {
    setSelectedCommFrameId(nextId)
    checkAndMarkExperiment(signalInputs, mapViewMode, signalPath, nextId)
  }

  function openGuidedMode() {
    if (fw.rightDrawer === 'guided') {
      fw.setRightDrawer('none')
      return
    }
    setView('map')
    fw.setRightDrawer('guided')
    const step = GUIDED_STEPS[guidedProgress.currentStepIndex] ?? GUIDED_STEPS[0]
    setMapViewMode(step.suggestedView)
    if (step.suggestedPath) setSignalPath(step.suggestedPath)
  }

  // Global dugme / blok tiklama sesleri.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return
      const target = e.target.closest('button, [role="button"], summary, input[type="checkbox"]')
      if (!target) return
      if (target instanceof HTMLButtonElement && target.disabled) return
      if (target instanceof HTMLInputElement && target.disabled) return
      if (target.getAttribute('data-sound-toggle') === 'true') return
      sfx.click()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [])

  // Escape ile acik sag cekmeceyi kapat (sozluk acik degilse).
  useEffect(() => {
    if (fw.rightDrawer === 'none' || glossaryOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fw.setRightDrawer('none')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [fw, glossaryOpen])

  // Canli kosuda kontaktor hata nedeniyle acildiginda kisa uyari sesi.
  useEffect(() => {
    const closed = liveFrame?.protection?.contactorClosed ?? null
    if (prevContactorClosed.current === true && closed === false) {
      sfx.fault()
    }
    prevContactorClosed.current = closed
  }, [liveFrame])

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setHealth)
      .catch((e: Error) => setError(e.message))

    fetchPackLayout()
      .then((layout) => {
        setPackLayout(layout)
        setNtcPlacements([...layout.defaultNtcPlacements])
      })
      .catch((e: Error) => setPackError(e.message))
  }, [])

  function handleChangeNtc(next: NtcPlacement[]) {
    setNtcPlacements(next)
    if (liveFrame !== null) {
      setNtcDirtyAfterRun(true)
    }
  }

  const selectedBlock = getBlockById(fw.selectedBlockId) ?? SYSTEM_BLOCKS[0]
  const drawerOpen = fw.rightDrawer !== 'none'
  const guidedFocusBlocks = fw.rightDrawer === 'guided' && view === 'map' ? activeGuidedStep.focusBlocks : undefined

  return (
    <div className="app-shell">
      {/* Sade, tek satira sigan Apple tarzi ust cubuk */}
      <header className="topbar">
        <div className="topbar-brand">
          <button
            type="button"
            className="brand-btn"
            onClick={() => (workMode === 'learning' ? navigateToLesson(eduState.activeLessonId) : setView('map'))}
          >
            <span className="brand-dot" aria-hidden="true" />
            <span>
              <strong>BMS Lab</strong>
              <small>35S8P · STM32F446RE</small>
            </span>
          </button>
        </div>

        <nav className="topbar-nav" aria-label="Ana gezinme">
          <div className="mode-switch" role="group" aria-label="Çalışma modu">
            <button
              type="button"
              className={`mode-switch-btn ${workMode === 'learning' ? 'active' : ''}`}
              onClick={() => navigateToLesson(eduState.activeLessonId)}
              title="Guided Learning: Müfredat, tahmin-deney akışı ve EMB-00.13"
            >
              Eğitim Modu
            </button>
            <button
              type="button"
              className={`mode-switch-btn ${workMode === 'sandbox' ? 'active' : ''}`}
              onClick={() => switchToSandbox(view)}
              title="Engineering Sandbox: Serbest simülasyon, SIL, RTOS ve 280 hücre"
            >
              Serbest Lab
            </button>
          </div>

          {workMode === 'sandbox' && (
            <>
              <span className="nav-divider" aria-hidden="true" />
              <button
                type="button"
                className={`nav-tab nav-tab-primary ${view === 'map' && fw.rightDrawer !== 'guided' ? 'active' : ''}`}
                onClick={() => setView('map')}
              >
                Harita
              </button>
              <button
                type="button"
                className={`nav-tab ${fw.rightDrawer === 'guided' ? 'active' : ''}`}
                onClick={openGuidedMode}
                title="12 adımlı hızlı BMS harita turunu aç/kapat"
              >
                Harita Turu ({guidedDoneCount}/12)
              </button>
              <button
                type="button"
                className={`nav-tab ${view === 'live' ? 'active' : ''}`}
                onClick={() => setView('live')}
              >
                Canlı Koşu
              </button>
              <button
                type="button"
                className={`nav-tab ${view === 'timing' ? 'active' : ''}`}
                onClick={() => setView('timing')}
              >
                RTOS
              </button>
              <button
                type="button"
                className={`nav-tab ${view === 'pack' ? 'active' : ''}`}
                onClick={() => setView('pack')}
              >
                280 Hücre
              </button>
            </>
          )}
        </nav>

        <div className="topbar-actions">
          <ThemeSwitch />
          <SoundToggle />
          <span
            className={`health-pill ${health ? 'ok' : error ? 'err' : ''}`}
            title={
              health
                ? `Sunucu aktif · veri sözleşmesi ${health.schemaVersion}`
                : error
                  ? `Sunucu hatası: ${error}`
                  : 'Sunucu kontrol ediliyor'
            }
          >
            {health ? `● v${health.schemaVersion}` : error ? '● Kapalı' : '…'}
          </span>
          <button type="button" className="pack-pill" onClick={() => setGlossaryOpen(true)}>
            ? Sözlük
          </button>
          <button
            type="button"
            className={`pack-pill ${fw.rightDrawer === 'detail' ? 'active' : ''}`}
            onClick={() => fw.setRightDrawer(fw.rightDrawer === 'detail' ? 'none' : 'detail')}
          >
            Detay
          </button>
          <button
            type="button"
            className={`pack-pill ${fw.rightDrawer === 'code' ? 'active' : ''}`}
            onClick={() => fw.setRightDrawer(fw.rightDrawer === 'code' ? 'none' : 'code')}
          >
            {'</>'} Kod{fw.dirty.size > 0 ? ' •' : ''}
          </button>
        </div>
      </header>

      {/* Ana calisma alani + tek birlesik acilir-kapanir sag cekmece */}
      <div className={`workspace-body ${drawerOpen ? 'with-right-drawer' : ''}`}>
        <div className="workspace-main">
          {workMode === 'learning' && (
            <EducationLayout
              state={eduState}
              onChangeState={updateEduState}
              onSelectLessonRoute={navigateToLesson}
              onSwitchToSandbox={switchToSandbox}
              liveFrame={liveFrame}
              mapViewMode={mapViewMode}
              onChangeMapViewMode={handleChangeMapViewMode}
              signalPath={signalPath}
              onChangeSignalPath={setSignalPath}
              signalInputs={signalInputs}
              onChangeSignalInputs={handleChangeSignalInputs}
              selectedCommFrameId={selectedCommFrameId}
              onSelectCommFrameId={handleSelectCommFrame}
            />
          )}

          {workMode === 'sandbox' && view === 'map' && (
            <SystemMapPage
              liveFrame={liveFrame}
              viewMode={mapViewMode}
              onChangeViewMode={handleChangeMapViewMode}
              signalPath={signalPath}
              onChangeSignalPath={setSignalPath}
              inputs={signalInputs}
              onChangeInputs={handleChangeSignalInputs}
              selectedCommFrameId={selectedCommFrameId}
              onSelectCommFrameId={handleSelectCommFrame}
              highlightedBlockIds={guidedFocusBlocks}
            />
          )}

          {workMode === 'sandbox' && view === 'live' && (
            <div className="advanced-split">
              <aside className="advanced-pack-col" aria-label="Fiziksel paket">
                <PackPanel
                  layout={packLayout}
                  error={packError}
                  placements={ntcPlacements}
                  frame={liveFrame}
                  disabled={isRunning}
                  dirtyAfterRun={ntcDirtyAfterRun}
                  onChangePlacements={handleChangeNtc}
                />
              </aside>
              <main className="advanced-center-col">
                <div className="advanced-banner">
                  <div>
                    <h2>Canlı Koşu Laboratuvarı (SIM / SIL)</h2>
                    <p className="pack-sub">
                      <InfoTip termKey="SIM" label="SIM" /> ve <InfoTip termKey="SIL" label="SIL" /> kipleri çalışır. Donanım
                      bağlantısı (<InfoTip termKey="PIL" label="PIL" />) ve gerçek ölçüm (MEAS) henüz yok.
                    </p>
                  </div>
                  <button type="button" className="pack-pill" onClick={() => setView('map')}>
                    ← Sistem Haritası
                  </button>
                </div>
                <LiveRunPage
                  ntcPlacements={ntcPlacements.length > 0 ? ntcPlacements : null}
                  onFrame={setLiveFrame}
                  onRunningChange={(running) => {
                    setIsRunning(running)
                    if (running) setNtcDirtyAfterRun(false)
                  }}
                  onRunEnded={() => setRunsVersion((v) => v + 1)}
                />
                <RunsPanel refreshKey={runsVersion} />
              </main>
            </div>
          )}

          {workMode === 'sandbox' && view === 'timing' && (
            <main className="advanced-single-col">
              <div className="advanced-banner">
                <div>
                  <h2>RTOS Zamanlama Laboratuvarı</h2>
                  <p className="pack-sub">
                    5 FreeRTOS görevinin <InfoTip termKey="RTA" label="RTA" />, <InfoTip termKey="WCET" label="WCET" /> ve{' '}
                    <InfoTip termKey="LIU_LAYLAND" label="Liu-Layland" /> analizi.
                  </p>
                </div>
                <button type="button" className="pack-pill" onClick={() => setView('map')}>
                  ← Sistem Haritası
                </button>
              </div>
              <TimingLabPage />
            </main>
          )}

          {workMode === 'sandbox' && view === 'pack' && (
            <main className="advanced-pack-full">
              <div className="advanced-banner">
                <div>
                  <h2>Fiziksel Paket &amp; Termal Ağ (280 Hücre)</h2>
                  <p className="pack-sub">
                    4×8S8P + 1×3S8P yerleşimi, sürüklenebilir <InfoTip termKey="NTC" label="NTC" /> sensörleri ve{' '}
                    <InfoTip termKey="DELTA_T" label="kör nokta ΔT" /> analizi.
                  </p>
                </div>
                <div className="pack-pills">
                  <button type="button" className="pack-pill active" onClick={() => setView('live')}>
                    Canlı koşuda dene →
                  </button>
                  <button type="button" className="pack-pill" onClick={() => setView('map')}>
                    ← Sistem Haritası
                  </button>
                </div>
              </div>
              <div className="advanced-pack-wide">
                <PackPanel
                  layout={packLayout}
                  error={packError}
                  placements={ntcPlacements}
                  frame={liveFrame}
                  disabled={isRunning}
                  dirtyAfterRun={ntcDirtyAfterRun}
                  onChangePlacements={handleChangeNtc}
                  layoutMode="wide"
                />
                <details className="pack-footer-card">
                  <summary>Laboratuvar bölümleri &amp; sunucu durumu</summary>
                  <ul className="pack-labs">
                    {labSections.map((s) => (
                      <li key={s.id}>
                        <strong>{s.title}</strong>
                        <span className="pack-muted">
                          {' '}
                          · {statusLabel(s.status)} · hedef {s.targetRelease}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="pack-muted pack-health">
                    Sunucu:{' '}
                    {health
                      ? `${health.status} (veri sözleşmesi ${health.schemaVersion})`
                      : error
                        ? `bağlanılamadı: ${error}`
                        : 'kontrol ediliyor…'}
                  </p>
                </details>
              </div>
            </main>
          )}
        </div>

        {/* Dar pencerede arka plan tiklayinca cekmeceyi kapat */}
        {drawerOpen && <div className="drawer-scrim" aria-hidden="true" onClick={() => fw.setRightDrawer('none')} />}

        {/* Tek birlesik sag cekmece: Basla | Detay | Kod & Ders */}
        {drawerOpen && (
          <aside
            className="right-drawer"
            aria-label={
              fw.rightDrawer === 'guided' ? 'Başla rehberli öğrenme' : fw.rightDrawer === 'detail' ? 'Blok detayı' : 'Kod ve ders paneli'
            }
          >
            <div className="right-drawer-head">
              <div className="pack-pills" role="tablist" aria-label="Sağ çekmece sekmeleri">
                <button
                  type="button"
                  role="tab"
                  aria-selected={fw.rightDrawer === 'guided'}
                  className={`pack-pill ${fw.rightDrawer === 'guided' ? 'active' : ''}`}
                  onClick={() => fw.setRightDrawer('guided')}
                >
                  Başla ({guidedDoneCount}/12)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={fw.rightDrawer === 'detail'}
                  className={`pack-pill ${fw.rightDrawer === 'detail' ? 'active' : ''}`}
                  onClick={() => fw.setRightDrawer('detail')}
                >
                  Detay
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={fw.rightDrawer === 'code'}
                  className={`pack-pill ${fw.rightDrawer === 'code' ? 'active' : ''}`}
                  onClick={() => fw.setRightDrawer('code')}
                >
                  {'</>'} Kod{fw.dirty.size > 0 ? ' •' : ''}
                </button>
              </div>
              <button
                type="button"
                className="pack-pill"
                onClick={() => fw.setRightDrawer('none')}
                aria-label="Sağ paneli kapat"
              >
                ✕
              </button>
            </div>
            <div className="right-drawer-body">
              {fw.rightDrawer === 'guided' && (
                <GuidedDrawer
                  progress={guidedProgress}
                  onSelectStep={(idx) => updateGuidedProgress((p) => ({ ...p, currentStepIndex: idx }))}
                  onAnswerQuiz={(qId, optIdx) => updateGuidedProgress((p) => recordQuizAnswer(p, qId, optIdx))}
                  onResetProgress={() => updateGuidedProgress(() => emptyProgress())}
                  onNavigateAdvanced={(v) => {
                    setView(v)
                    fw.setRightDrawer('none')
                  }}
                  onMarkActionDone={() =>
                    checkAndMarkExperiment(signalInputs, mapViewMode, signalPath, selectedCommFrameId, true)
                  }
                  inputs={signalInputs}
                  snapshot={guidedSnapshot}
                  onChangeInputs={handleChangeSignalInputs}
                  onApplyMapFocus={(m, path) => {
                    setView('map')
                    handleChangeMapViewMode(m)
                    if (path) setSignalPath(path)
                  }}
                />
              )}
              {fw.rightDrawer === 'detail' && (
                <BlockDetailPanel block={selectedBlock} onOpenEducationLesson={navigateToLesson} />
              )}
              {fw.rightDrawer === 'code' && <CodePanel />}
            </div>
          </aside>
        )}
      </div>

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  )
}

function App() {
  return (
    <FirmwareProvider>
      <WorkbenchShell />
    </FirmwareProvider>
  )
}

export default App
