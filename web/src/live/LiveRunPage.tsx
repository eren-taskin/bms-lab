import { useEffect, useRef, useState } from 'react'
import type { ScenarioSummary } from '../contracts/generated'
import { LineChart } from '../charts/LineChart'
import { appendFrame, emptyBuffer, series, type FrameBuffer } from './frameBuffer'
import { fetchScenarios, startRun } from './simulationClient'

type RunState = 'idle' | 'running' | 'done' | 'error'

const SPEEDS = [1, 5, 20]

/** Saf simulasyon (SIM) kipinde canli kosu: paket gerilimi, akimi ve SOC. */
export function LiveRunPage() {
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
          onComplete: () => setState('done'),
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

      <LineChart title="Paket gerilimi" unit="V" points={series(frames, (f) => f.packVoltage_V)} xMax={xMax} digits={2} />
      <LineChart title="Paket akımı (+ deşarj)" unit="A" points={series(frames, (f) => f.packCurrent_A)} xMax={xMax} digits={1} />
      <LineChart title="Paket SOC" unit="%" points={series(frames, (f) => f.packSoc * 100)} xMax={xMax} digits={3} />

      <details className="table-view">
        <summary>Tablo görünümü (son 20 çerçeve)</summary>
        <table>
          <thead>
            <tr>
              <th>seq</th>
              <th>t (s)</th>
              <th>V (V)</th>
              <th>I (A)</th>
              <th>SOC (%)</th>
            </tr>
          </thead>
          <tbody>
            {frames.slice(-20).map((f) => (
              <tr key={f.seq}>
                <td>{f.seq}</td>
                <td>{f.t_s.toFixed(2)}</td>
                <td>{f.packVoltage_V.toFixed(3)}</td>
                <td>{f.packCurrent_A.toFixed(1)}</td>
                <td>{(f.packSoc * 100).toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
