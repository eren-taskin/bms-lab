import { useEffect, useRef, useState } from 'react'
import type { ScenarioSummary } from '../contracts/generated'
import { RunCharts } from '../charts/RunCharts'
import { appendFrame, emptyBuffer, type FrameBuffer } from './frameBuffer'
import { fetchScenarios, startRun } from './simulationClient'

type RunState = 'idle' | 'running' | 'done' | 'error'

const SPEEDS = [1, 5, 20]

/** Saf simulasyon (SIM) kipinde canli kosu: paket gerilimi, akimi ve SOC. */
interface Props {
  /** Kosu bitince ya da durdurulunca cagrilir; sunucu kosuyu gunluge yazmistir. */
  onRunEnded?: () => void
}

export function LiveRunPage({ onRunEnded }: Props) {
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([])
  const [presetId, setPresetId] = useState('')
  const [speed, setSpeed] = useState(5)
  const [buffer, setBuffer] = useState<FrameBuffer>(emptyBuffer)
  const [state, setState] = useState<RunState>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const stopRef = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    fetchScenarios()
      .then((list) => {
        setScenarios(list)
        setPresetId(list[0]?.id ?? '')
      })
      .catch((e: Error) => setMessage(`Senaryolar alınamadı: ${e.message}`))
    return () => {
      void stopRef.current?.()
    }
  }, [])

  const selected = scenarios.find((s) => s.id === presetId)

  async function run() {
    await stopRef.current?.()
    setBuffer(emptyBuffer())
    setMessage(null)
    setState('running')
    try {
      stopRef.current = await startRun(
        { presetId, speed },
        {
          onFrame: (f) => setBuffer((b) => appendFrame(b, f)),
          onComplete: () => {
            setState('done')
            onRunEnded?.()
          },
          onError: (m) => {
            setState('error')
            setMessage(m)
          },
        },
      )
    } catch (e) {
      setState('error')
      setMessage(e instanceof Error ? e.message : String(e))
    }
  }

  async function stop() {
    await stopRef.current?.()
    stopRef.current = null
    setState('idle')
    // Sunucu durdurulan kosuyu baglanti kapaninca yazar; listeyi biraz sonra yenile.
    setTimeout(() => onRunEnded?.(), 300)
  }

  const xMax = selected?.duration_s ?? 1
  const frames = buffer.frames

  return (
    <section>
      <div className="toolbar">
        <span className="badge badge-sim" title="Saf simülasyon: batarya, ölçüm ve algoritma .NET'te">
          SIM
        </span>
        <label>
          Senaryo{' '}
          <select value={presetId} onChange={(e) => setPresetId(e.target.value)} disabled={state === 'running'}>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hız{' '}
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={state === 'running'}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
        {state === 'running' ? (
          <button type="button" onClick={() => void stop()}>
            Durdur
          </button>
        ) : (
          <button type="button" onClick={() => void run()} disabled={!presetId}>
            Başlat
          </button>
        )}
        <span className="muted">
          {frames.length} çerçeve · kayıp {buffer.gaps}
          {state === 'done' && ' · tamamlandı'}
        </span>
      </div>
      {selected && <p className="muted">{selected.description}</p>}
      {message && <p className="error">{message}</p>}
      <p className="muted small">
        Model: 35 seri grup, Rint + Coulomb SOC. OCV eğrisi ve R0 eğitim varsayımıdır, P30B ölçümü değildir.
      </p>

      <RunCharts frames={frames} xMax={xMax} />
    </section>
  )
}
