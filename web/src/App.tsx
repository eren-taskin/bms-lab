import { useEffect, useState } from 'react'
import { CodePanel } from './code/CodePanel'
import { FirmwareProvider } from './code/FirmwareContext'
import type { NtcPlacement, PackLayout, TelemetryFrame } from './contracts/generated'
import { labSections, statusLabel } from './labs'
import { LiveRunPage } from './live/LiveRunPage'
import { fetchPackLayout } from './pack/packClient'
import { PackPanel } from './pack/PackPanel'
import { RunsPanel } from './runs/RunsPanel'
import { TimingLabPage } from './timing/TimingLabPage'

type CenterTab = 'live' | 'timing'

interface Health {
  status: string
  schemaVersion: string
}

/**
 * Üç bölmeli çalışma tezgâhı: solda fiziksel paket (280 hücre, canlı sıcaklık haritası, sürüklenebilir NTC),
 * ortada canlı koşu / RTOS zamanlama, sağda her zaman açık kod paneli (firmware, dersler, SIL konsolu).
 */
function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [packLayout, setPackLayout] = useState<PackLayout | null>(null)
  const [packError, setPackError] = useState<string | null>(null)
  const [ntcPlacements, setNtcPlacements] = useState<NtcPlacement[]>([])
  const [liveFrame, setLiveFrame] = useState<TelemetryFrame | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [ntcDirtyAfterRun, setNtcDirtyAfterRun] = useState(false)
  const [runsVersion, setRunsVersion] = useState(0)
  const [centerTab, setCenterTab] = useState<CenterTab>('live')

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

  return (
    <FirmwareProvider>
      <div className="workbench">
        <aside className="pane pane-left" aria-label="Fiziksel paket">
          <PackPanel
            layout={packLayout}
            error={packError}
            placements={ntcPlacements}
            frame={liveFrame}
            disabled={isRunning}
            dirtyAfterRun={ntcDirtyAfterRun}
            onChangePlacements={handleChangeNtc}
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
        </aside>

        <main className="pane pane-center">
          <h1>BMS Engineering Laboratory</h1>
          <p className="muted">
            SIM ve SIL kipleri var. Donanım bağlantısı (PIL) ve gerçek ölçüm (MEAS) henüz yok.
          </p>
          <nav className="center-tabs" role="tablist" aria-label="Çalışma sekmeleri">
            {(
              [
                ['live', 'Canlı koşu'],
                ['timing', 'RTOS zamanlama'],
              ] as [CenterTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={centerTab === id}
                className={centerTab === id ? 'active' : ''}
                onClick={() => setCenterTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          {centerTab === 'live' ? (
            <>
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
            </>
          ) : (
            <TimingLabPage />
          )}
        </main>

        <aside className="pane pane-right" aria-label="Kod paneli">
          <CodePanel />
        </aside>
      </div>
    </FirmwareProvider>
  )
}

export default App
