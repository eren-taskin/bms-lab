import { useEffect, useState } from 'react'
import { CodePanel } from './code/CodePanel'
import { FirmwareProvider } from './code/FirmwareContext'
import { labSections, statusLabel } from './labs'
import { LiveRunPage } from './live/LiveRunPage'
import { PackPanel } from './pack/PackPanel'
import { RunsPanel } from './runs/RunsPanel'

interface Health {
  status: string
  schemaVersion: string
}

/**
 * Üç bölmeli çalışma tezgâhı: solda fiziksel paket, ortada koşu ve kayıtlar,
 * sağda her zaman açık kod paneli (firmware, dersler, SIL konsolu).
 */
function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [runsVersion, setRunsVersion] = useState(0)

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
          <LiveRunPage onRunEnded={() => setRunsVersion((v) => v + 1)} />
          <RunsPanel refreshKey={runsVersion} />
        </main>

        <aside className="pane pane-right" aria-label="Kod paneli">
          <CodePanel />
        </aside>
      </div>
    </FirmwareProvider>
  )
}

export default App
