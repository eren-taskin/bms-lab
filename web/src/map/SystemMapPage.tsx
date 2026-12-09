import { useEffect, useMemo, useState } from 'react'
import { useFirmware } from '../code/firmwareStore'
import type { TelemetryFrame } from '../contracts/generated'
import { buildCommFrames } from './commFrames'
import { FrameInspector } from './FrameInspector'
import { MyRoleView } from './MyRoleView'
import { SignalTraceBar } from './SignalTraceBar'
import {
  buildSignalTrace,
  computeSignalSnapshot,
  inputsFromLiveFrame,
  type SignalInputs,
  type SignalPathKind,
} from './signalMath'
import { ALL_ROLE_TASKS } from './systemBlocks'
import { SystemMapSvg, type MapViewMode } from './SystemMapSvg'

interface Props {
  liveFrame: TelemetryFrame | null
  viewMode: MapViewMode
  onChangeViewMode: (m: MapViewMode) => void
  signalPath: SignalPathKind
  onChangeSignalPath: (p: SignalPathKind) => void
  inputs: SignalInputs
  onChangeInputs: (next: SignalInputs) => void
  selectedCommFrameId: string
  onSelectCommFrameId: (id: string) => void
  highlightedBlockIds?: readonly string[]
}

const ROLE_STORAGE_KEY = 'bms-lab.role-checklist.v1'

function loadCompletedTasks(): Set<string> {
  try {
    const raw = window.localStorage.getItem(ROLE_STORAGE_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

/**
 * Ana ekran: BMS Sistem Haritasi.
 * 4 gorunum kipi: Fiziksel, Sinyal Yolu, Benim Rolum ve Haberlesme (Slave->Master & CAN cerceve cozucu).
 */
export function SystemMapPage({
  liveFrame,
  viewMode,
  onChangeViewMode,
  signalPath,
  onChangeSignalPath,
  inputs,
  onChangeInputs,
  selectedCommFrameId,
  onSelectCommFrameId,
  highlightedBlockIds,
}: Props) {
  const fw = useFirmware()
  const [useLiveSource, setUseLiveSource] = useState(false)
  const [activeStepIndex, setActiveStepIndex] = useState(0)
  const [playingSignal, setPlayingSignal] = useState(false)
  const [playingComm, setPlayingComm] = useState(true)
  const [aliveCounter, setAliveCounter] = useState(0)
  const [completedRoleTasks, setCompletedRoleTasks] = useState<Set<string>>(() => loadCompletedTasks())

  const effectiveInputs = useMemo(
    () => (useLiveSource && liveFrame ? inputsFromLiveFrame(liveFrame, inputs) : inputs),
    [useLiveSource, liveFrame, inputs],
  )
  const snapshot = useMemo(() => computeSignalSnapshot(effectiveInputs), [effectiveInputs])
  const trace = useMemo(() => buildSignalTrace(signalPath, snapshot), [signalPath, snapshot])
  const commFrames = useMemo(() => buildCommFrames(snapshot, aliveCounter), [snapshot, aliveCounter])

  const clampedStep = activeStepIndex < trace.length ? activeStepIndex : 0
  const activeCommFrame = commFrames.find((f) => f.id === selectedCommFrameId) ?? commFrames[2]

  useEffect(() => {
    if (!playingSignal || viewMode !== 'signal') return
    const timer = window.setInterval(() => {
      setActiveStepIndex((idx) => (idx + 1) % trace.length)
    }, 1450)
    return () => window.clearInterval(timer)
  }, [playingSignal, viewMode, trace.length])

  useEffect(() => {
    if (!playingComm || viewMode !== 'comm') return
    const timer = window.setInterval(() => {
      setAliveCounter((n) => (n + 1) & 0x0f)
    }, 900)
    return () => window.clearInterval(timer)
  }, [playingComm, viewMode])

  function selectStep(idx: number) {
    setActiveStepIndex(idx)
    const step = trace[idx]
    if (step) fw.selectBlock(step.blockId, false)
  }

  function toggleRoleTask(taskId: string) {
    setCompletedRoleTasks((prev) => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      try {
        window.localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify([...next]))
      } catch {
        // yalniz bellek ici
      }
      return next
    })
  }

  const taskCountsByBlock = useMemo(() => {
    const map: Record<string, { done: number; total: number }> = {}
    for (const t of ALL_ROLE_TASKS) {
      const cur = map[t.blockId] ?? { done: 0, total: 0 }
      cur.total += 1
      if (completedRoleTasks.has(t.id)) cur.done += 1
      map[t.blockId] = cur
    }
    return map
  }, [completedRoleTasks])

  const statusTone =
    snapshot.fuseBlown || !snapshot.contactorClosed || snapshot.blindSpotMissedOt
      ? 'fault'
      : Math.abs(snapshot.currentError_A) >= 0.8 || snapshot.amc3311Saturated || snapshot.currentSaturated
        ? 'warn'
        : 'ok'

  const statusText = snapshot.fuseBlown
    ? '100 A DONANIM SİGORTASI ATTI!'
    : !snapshot.contactorClosed
      ? `Kontaktör AÇIK · ${snapshot.faultLabel}`
      : snapshot.blindSpotMissedOt
        ? `Kör nokta uyarısı! Gerçek ${snapshot.inputs.trueMaxTemp_C.toFixed(1)} °C, NTC ${snapshot.ntcMeasured_C.toFixed(1)} °C`
        : snapshot.amc3311Saturated
          ? 'AMC3311 doyumda (> 2,00 V)!'
          : `Normal · ${snapshot.packVoltage_V.toFixed(1)} V · ${snapshot.inputs.packCurrent_A.toFixed(1)} A · Kontaktör KAPALI`

  return (
    <div className="sysmap-page">
      {/* Ust kontrol cubugu: 4 gorunum kipi + canli durum cipi */}
      <div className="sysmap-toolbar">
        <div className="pack-pills" role="tablist" aria-label="Sistem Haritası görünüm kipleri">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'physical'}
            className={`pack-pill ${viewMode === 'physical' ? 'active' : ''}`}
            onClick={() => {
              onChangeViewMode('physical')
              setPlayingSignal(false)
            }}
          >
            1. Fiziksel
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'signal'}
            className={`pack-pill ${viewMode === 'signal' ? 'active' : ''}`}
            onClick={() => {
              onChangeViewMode('signal')
              setActiveStepIndex(0)
              fw.selectBlock(trace[0]?.blockId ?? 'shunt', false)
            }}
          >
            2. Sinyal Yolu
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'comm'}
            className={`pack-pill ${viewMode === 'comm' ? 'active' : ''}`}
            onClick={() => {
              onChangeViewMode('comm')
              setPlayingSignal(false)
            }}
          >
            3. Haberleşme (CAN)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'role'}
            className={`pack-pill ${viewMode === 'role' ? 'active' : ''}`}
            onClick={() => {
              onChangeViewMode('role')
              setPlayingSignal(false)
            }}
          >
            4. Benim Rolüm
          </button>
        </div>

        <span className={`pack-chip pack-chip-${statusTone}`} role="status">
          <span className="pack-chip-dot" />
          <span>{statusText}</span>
        </span>
      </div>

      {/* Tam genislikte interaktif SVG Sistem Haritasi */}
      <SystemMapSvg
        viewMode={viewMode}
        signalPath={signalPath}
        snapshot={snapshot}
        trace={trace}
        activeStepIndex={clampedStep}
        selectedBlockId={fw.selectedBlockId}
        highlightedBlockIds={highlightedBlockIds}
        onSelectBlock={(id) => fw.selectBlock(id, true)}
        onSelectStep={selectStep}
        taskCountsByBlock={taskCountsByBlock}
        activeCommFrameId={activeCommFrame?.id}
        activeCommLabel={activeCommFrame ? `${activeCommFrame.frameIdHex} · ${activeCommFrame.name}` : undefined}
        onSelectCommLink={(link) => {
          onSelectCommFrameId(link === 'slave_to_master' ? 'slv-m1' : 'can-180')
        }}
      />

      {/* Gorunum kipine gore alt bolumler */}
      {viewMode === 'comm' && (
        <FrameInspector
          frames={commFrames}
          selectedFrameId={activeCommFrame?.id ?? 'can-180'}
          onSelectFrame={onSelectCommFrameId}
          playing={playingComm}
          onTogglePlay={() => setPlayingComm((p) => !p)}
          aliveCounter={aliveCounter}
        />
      )}

      {viewMode === 'role' ? (
        <MyRoleView
          completedIds={completedRoleTasks}
          onToggleTask={toggleRoleTask}
          onSelectBlock={(id) => fw.selectBlock(id, true)}
          selectedBlockId={fw.selectedBlockId}
        />
      ) : (
        <SignalTraceBar
          path={signalPath}
          onChangePath={(p) => {
            onChangeSignalPath(p)
            setActiveStepIndex(0)
          }}
          inputs={effectiveInputs}
          onChangeInputs={onChangeInputs}
          snapshot={snapshot}
          trace={trace}
          activeStepIndex={clampedStep}
          onSelectStep={selectStep}
          playing={playingSignal}
          onTogglePlay={() => setPlayingSignal((p) => !p)}
          liveSource={useLiveSource && liveFrame !== null}
          hasLiveFrame={liveFrame !== null}
          onToggleLiveSource={setUseLiveSource}
          showStepStrip={viewMode === 'signal'}
        />
      )}
    </div>
  )
}
