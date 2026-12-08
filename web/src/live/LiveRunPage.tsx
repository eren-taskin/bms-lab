import { useEffect, useRef, useState } from 'react'
import type { BmsSettings, ControllerKind, ProtectionStatus, ScenarioSummary, SilOptions } from '../contracts/generated'
import { silDefaults } from '../code/firmwareClient'
import { useFirmware } from '../code/firmwareStore'
import { BmsSettingsPanel } from '../bms/BmsSettingsPanel'
import { fetchDefaults } from '../bms/bmsClient'
import { RunCharts } from '../charts/RunCharts'
import { appendFrame, emptyBuffer, type FrameBuffer } from './frameBuffer'
import { fetchScenarios, startRun } from './simulationClient'

type RunState = 'idle' | 'running' | 'done' | 'error'

const SPEEDS = [1, 5, 20]

interface Props {
  /** Kosu bitince ya da durdurulunca cagrilir; sunucu kosuyu gunluge yazmistir. */
  onRunEnded?: () => void
}

/**
 * Canli kosu. Kontrolcu: C# referans (SIM) ya da kullanicinin firmware'i (SIL); SIL'de kod panelindeki
 * C kodu derlenir ve kontaktoru o yonetir.
 */
export function LiveRunPage({ onRunEnded }: Props) {
  const fw = useFirmware()
  const [controller, setController] = useState<ControllerKind>('Reference')
  const [sil, setSil] = useState<SilOptions | null>(null)
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([])
  const [presetId, setPresetId] = useState('')
  const [speed, setSpeed] = useState(5)
  const [buffer, setBuffer] = useState<FrameBuffer>(emptyBuffer)
  const [state, setState] = useState<RunState>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const stopRef = useRef<(() => Promise<void>) | null>(null)
  const [report, setReport] = useState<BmsSettings | null>(null)
  const [settings, setSettings] = useState<BmsSettings | null>(null)
  const [runLimits, setRunLimits] = useState<{ cellOv_V: number; cellUv_V: number } | undefined>()

  useEffect(() => {
    fetchDefaults()
      .then((d) => {
        setReport(d)
        setSettings(d)
      })
      .catch((e: Error) => setMessage(`BMS ayarları alınamadı: ${e.message}`))
    silDefaults()
      .then(setSil)
      .catch(() => setSil(null))
  }, [])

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
    if (settings) setRunLimits({ cellOv_V: settings.cellOvTrip_V, cellUv_V: settings.cellUvTrip_V })
    setState('running')
    try {
      if (controller === 'Firmware') {
        const build = await fw.build()
        if (!build.ok) {
          setState('error')
          setMessage('Firmware derlenemedi; hatalar sağdaki kod panelinde.')
          return
        }
      }
      stopRef.current = await startRun(
        { presetId, speed, settings, controller, sil },
        {
          onFrame: (f) => setBuffer((b) => appendFrame(b, f)),
          onComplete: () => {
            setState('done')
            onRunEnded?.()
            if (controller === 'Firmware') void fw.refreshRunLog()
          },
          onError: (m) => {
            setState('error')
            setMessage(m)
            if (controller === 'Firmware') void fw.refreshRunLog()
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
        <span
          className="badge badge-sim"
          title={
            controller === 'Firmware'
              ? 'Yazılım döngüde: sanal paket .NET\'te, kontaktörü senin C kodun yönetiyor'
              : 'Saf simülasyon: batarya, ölçüm ve koruma .NET\'te'
          }
        >
          {controller === 'Firmware' ? 'SIL' : 'SIM'}
        </span>
        <label>
          Kontrolcü{' '}
          <select value={controller} onChange={(e) => setController(e.target.value as ControllerKind)} disabled={state === 'running'}>
            <option value="Reference">C# referans (SIM)</option>
            <option value="Firmware">Benim firmware'im (SIL)</option>
          </select>
        </label>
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

      {controller === 'Firmware' && sil && (
        <SilOptionsPanel value={sil} onChange={setSil} disabled={state === 'running'} dirty={fw.dirty.size} />
      )}
      {report && settings && (
        <BmsSettingsPanel report={report} value={settings} onChange={setSettings} disabled={state === 'running'} />
      )}
      <ProtectionLine status={frames.at(-1)?.protection ?? null} />
      <RunCharts frames={frames} xMax={xMax} limits={runLimits} />
    </section>
  )
}

const FAULT_LABEL: Record<string, string> = {
  None: 'yok',
  CellOv: 'aşırı gerilim (OV)',
  CellUv: 'düşük gerilim (UV)',
  ChargeOc: 'şarjda aşırı akım',
}

const ms = (s: number) => `${Math.round(s * 1000)} ms`

/** Yazilim korumasinin anlik durumu ve algilama gecikmesi (Tablo 2 hedefi <= 100 ms). */
export function ProtectionLine({ status }: { status: ProtectionStatus | null }) {
  if (!status) return null
  const latency = status.tripAt_s !== null && status.conditionAt_s !== null ? status.tripAt_s - status.conditionAt_s : null
  return (
    <p className="protection-line" role="status">
      <span className={`badge ${status.contactorClosed ? '' : 'badge-open'}`}>
        Kontaktör {status.contactorClosed ? 'kapalı' : 'açık'}
      </span>{' '}
      Yazılım koruması {status.enabled ? 'açık' : 'kapalı'} · hata: {FAULT_LABEL[status.fault]}
      {status.conditionAt_s !== null && ` · eşik aşıldı t = ${status.conditionAt_s.toFixed(2)} s`}
      {status.tripAt_s !== null && ` · açma t = ${status.tripAt_s.toFixed(2)} s`}
      {latency !== null && ` · algılama gecikmesi ${ms(latency)} (Tablo 2 hedefi: hata → güvenli durum ≤ 100 ms)`}
      {!status.enabled && status.conditionAt_s !== null && ' · koruma kapalı olduğu için kontaktör açılmadı'}
    </p>
  )
}

/** SIL sanal ADC bozucuları. Genlik, gürültü ve gerçek besleme eğitim varsayımıdır. */
function SilOptionsPanel({
  value,
  onChange,
  disabled,
  dirty,
}: {
  value: SilOptions
  onChange: (v: SilOptions) => void
  disabled: boolean
  dirty: number
}) {
  const field = (key: keyof SilOptions, label: string, unit: string, step: number) => (
    <label>
      <span>{label}</span>
      <span className="input-unit">
        <input
          type="number"
          step={step}
          value={value[key]}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })}
        />
        {unit}
      </span>
    </label>
  )
  return (
    <div className="bms-settings">
      <strong>SIL: sanal ADC ve ortam</strong>
      <p className="muted small">
        Başlat'a basınca kod panelindeki dosyalar kaydedilir ({dirty} kaydedilmemiş), firmware derlenir ve her 10 ms'de bir
        blok (2727 örnek) DMA kesmesiyle senin koduna verilir. Eşikleri burada değil <code>core/bms_config.h</code> içinde
        değiştirirsin. Dalgalanma frekansı rapordan (8 kHz ve üstü); genlik, gürültü ve VDDA eğitim varsayımıdır.
      </p>
      <div className="settings-grid">
        {field('rippleAmp_A', 'Motor dalgalanması (tepe)', 'A', 0.5)}
        {field('rippleHz', 'Dalgalanma frekansı', 'Hz', 500)}
        {field('vdda_V', 'Gerçek VDDA', 'V', 0.01)}
        {field('noiseLsb', 'ADC gürültüsü (σ)', 'LSB', 0.1)}
        {field('seed', 'Tohum', '', 1)}
      </div>
    </div>
  )
}
