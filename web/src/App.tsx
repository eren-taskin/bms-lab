import { useEffect, useState } from 'react'
import { labSections, statusLabel } from './labs'

interface Health {
  status: string
  schemaVersion: string
}

function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setHealth)
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main>
      <h1>BMS Engineering Laboratory</h1>
      <p className="muted">
        Faz 0 iskeleti. Aşağıdaki bölümler henüz geliştirilmedi.
      </p>
      <p>
        Sunucu:{' '}
        {health
          ? `${health.status} (veri sözleşmesi ${health.schemaVersion})`
          : error
            ? `bağlanılamadı: ${error}`
            : 'kontrol ediliyor…'}
      </p>
      <ul className="labs">
        {labSections.map((s) => (
          <li key={s.id}>
            <strong>{s.title}</strong>
            <span className="muted">
              {' '}
              · {statusLabel(s.status)} · hedef {s.targetRelease}
            </span>
          </li>
        ))}
      </ul>
    </main>
  )
}

export default App
