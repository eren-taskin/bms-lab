import { useEffect, useState } from 'react'
import { CodePanel } from './code/CodePanel'
import { FirmwareProvider } from './code/FirmwareContext'
import { labSections, statusLabel } from './labs'
import { LiveRunPage } from './live/LiveRunPage'
import { PackPanel } from './pack/PackPanel'
import { RunsPanel } from './runs/RunsPanel'
import { TimingLabPage } from './timing/TimingLabPage'

type CenterTab = 'live' | 'timing'

interface Health {
  status: string
  schemaVersion: string
}

/**
 * Üç bölmeli çalışma tezgâhı: solda fiziksel paket, ortada canlı koşu / RTOS zamanlama,
 * sağda her zaman açık kod paneli (firmware, dersler, SIL konsolu).
 */
function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [runsVersion, setRunsVersion] = useState(0)
  const [centerTab, setCenterTab] = useState<CenterTab>('live')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setHealth)
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <FirmwareProvider>
      <div className="workbench">
        <aside className="pane pane-left" aria-label="Fiziksel paket">
          <PackPanel />
          <h3>Laboratuvar bölümleri</h3>
          <ul className="labs">
            {labSections.map((s) => (
              <li key={s.id}>
                <strong>{s.title}</strong>
                <span className="muted small">
                  {' '}
                  · {statusLabel(s.status)} · hedef {s.targetRelease}
                </span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Sunucu:{' '}
            {health
              ? `${health.status} (veri sözleşmesi ${health.schemaVersion})`
              : error
                ? `bağlanılamadı: ${error}`
                : 'kontrol ediliyor…'}
          </p>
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
              <LiveRunPage onRunEnded={() => setRunsVersion((v) => v + 1)} />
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
