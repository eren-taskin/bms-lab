import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { TimingDefaults, TimingIsr, TimingRequest, TimingResult, TimingTask } from '../contracts/generated'
import { useFirmware } from '../code/firmwareStore'
import { InfoTip } from '../help/InfoTip'
import { GanttChart } from './GanttChart'
import {
  analyzeTiming,
  clampWindowStart,
  fetchTimingDefaults,
  formatPercent,
  formatUs,
  mergeFirmwareTasks,
  windowAroundOverwrite,
} from './timingClient'

/**
 * RTOS zamanlama laboratuvari: kullanicinin bms_tasks.c gorev kumesiyle yanit suresi analizi (RTA),
 * islemci kullanimi (%70 hedefi + Liu-Layland), blok kaybi sayaci ve SVG Gantt cizelgesi.
 */
export function TimingLabPage() {
  const fw = useFirmware()
  const [defaults, setDefaults] = useState<TimingDefaults | null>(null)
  const [request, setRequest] = useState<TimingRequest | null>(null)
  const [result, setResult] = useState<TimingResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runAnalysis = useCallback(async (req: TimingRequest) => {
    setBusy(true)
    setError(null)
    try {
      const res = await analyzeTiming(req)
      setResult(res)
      setStale(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [])

  const loadDefaults = useCallback(
    async (preserveEdits: boolean) => {
      setBusy(true)
      setError(null)
      try {
        if (preserveEdits && fw.dirty.size > 0) {
          await fw.saveAll()
        }
        const d = await fetchTimingDefaults()
        setDefaults(d)
        const nextReq: TimingRequest =
          preserveEdits && request
            ? {
                ...request,
                tasks: mergeFirmwareTasks(request.tasks, d.request.tasks),
                blockConsumer: d.request.tasks.some((t) => t.name === request.blockConsumer)
                  ? request.blockConsumer
                  : d.request.blockConsumer,
              }
            : d.request
        setRequest(nextReq)
        const res = await analyzeTiming(nextReq)
        setResult(res)
        setStale(false)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
    },
    [fw, request],
  )

  useEffect(() => {
    void (async () => {
      setBusy(true)
      try {
        const d = await fetchTimingDefaults()
        setDefaults(d)
        setRequest(d.request)
        setResult(await analyzeTiming(d.request))
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
    })()
  }, [])

  function updateTask(index: number, patch: Partial<TimingTask>) {
    setRequest((prev) => {
      if (!prev) return prev
      const tasks = prev.tasks.map((t, i) => (i === index ? { ...t, ...patch } : t))
      return { ...prev, tasks }
    })
    setStale(true)
  }

  function updateIsr(index: number, patch: Partial<TimingIsr>) {
    setRequest((prev) => {
      if (!prev) return prev
      const isrs = prev.isrs.map((isr, i) => {
        if (i === index) return { ...isr, ...patch }
        // Yalniz bir kesme ADC blogu yayinlayabilir.
        if (patch.publishesBlock) return { ...isr, publishesBlock: false }
        return isr
      })
      return { ...prev, isrs }
    })
    setStale(true)
  }

  function updateGlobal(patch: Partial<TimingRequest>) {
    setRequest((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      return {
        ...next,
        windowStart_ms: clampWindowStart(next.windowStart_ms, next.windowLength_ms, next.simDuration_s),
      }
    })
    setStale(true)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (request) void runAnalysis(request)
  }

  function onWindowChange(start_ms: number, length_ms: number) {
    if (!request) return
    const next = { ...request, windowStart_ms: start_ms, windowLength_ms: length_ms }
    setRequest(next)
    void runAnalysis(next)
  }

  return (
    <section className="timing-lab">
      <div className="timing-warning" role="note">
        <strong>WCET ölçülmedi.</strong>{' '}
        {defaults?.note ?? 'WCET ve kilit süreleri örnektir, ölçülmedi. Kartta DWT çevrim sayacıyla ölç (ders 06) ve buraya gir.'}
      </div>

      <div className="toolbar">
        <button type="button" onClick={() => void loadDefaults(true)} disabled={busy}>
          Firmware&apos;den görevleri yenile
        </button>
        <button type="button" onClick={() => void loadDefaults(false)} disabled={busy}>
          Örnek değerlere dön
        </button>
        {defaults && (
          <span className="muted small">
            Görev kaynağı: <code>{defaults.taskSource}</code>
          </span>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      {request && (
        <form onSubmit={onSubmit}>
          <h3>
            Görevler (WCET ve kilit) <InfoTip termKey="WCET" /> <InfoTip termKey="LOCK" />
          </h3>
          <p className="muted small">
            Periyot ve öncelik <code>core/bms_tasks.c</code> tablosundan gelir; burada geçici deneme yapabilir ya da kod panelinde
            değiştirip yukarıdan yenileyebilirsin. Büyük sayı = yüksek öncelik (FreeRTOS kuralı).
          </p>
          <table className="timing-table">
            <thead>
              <tr>
                <th>Görev</th>
                <th>Periyot (ms)</th>
                <th>Öncelik</th>
                <th>
                  WCET (µs) <InfoTip termKey="WCET" />
                </th>
                <th>
                  Kilit (µs) <InfoTip termKey="LOCK" />
                </th>
              </tr>
            </thead>
            <tbody>
              {request.tasks.map((t, i) => (
                <tr key={t.name}>
                  <td>
                    <code>{t.name}</code>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      step={1}
                      value={t.period_ms}
                      aria-label={`${t.name} periyot (ms)`}
                      onChange={(e) => updateTask(i, { period_ms: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={31}
                      step={1}
                      value={t.priority}
                      aria-label={`${t.name} öncelik`}
                      onChange={(e) => updateTask(i, { priority: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={t.wcet_us}
                      aria-label={`${t.name} WCET (µs)`}
                      onChange={(e) => updateTask(i, { wcet_us: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={t.lockHold_us}
                      aria-label={`${t.name} kilit (µs)`}
                      onChange={(e) => updateTask(i, { lockHold_us: Number(e.target.value) })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>
            Kesmeler (ISR) <InfoTip termKey="ISR" />
          </h3>
          <table className="timing-table">
            <thead>
              <tr>
                <th>Kesme</th>
                <th>Periyot (µs)</th>
                <th>WCET (µs)</th>
                <th>ADC bloğu yayınlar</th>
              </tr>
            </thead>
            <tbody>
              {request.isrs.map((isr, i) => (
                <tr key={isr.name}>
                  <td>
                    <code>{isr.name}</code>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={10}
                      max={10000000}
                      step={1}
                      value={isr.period_us}
                      aria-label={`${isr.name} periyot (µs)`}
                      onChange={(e) => updateIsr(i, { period_us: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={isr.wcet_us}
                      aria-label={`${isr.name} WCET (µs)`}
                      onChange={(e) => updateIsr(i, { wcet_us: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={isr.publishesBlock}
                      aria-label={`${isr.name} ADC bloğu yayınlar`}
                      onChange={(e) => updateIsr(i, { publishesBlock: e.target.checked })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="toolbar timing-params">
            <label className="small">
              Kritik bölge (µs){' '}
              <input
                type="number"
                min={0}
                max={10000}
                step={0.5}
                value={request.criticalSection_us}
                onChange={(e) => updateGlobal({ criticalSection_us: Number(e.target.value) })}
              />
            </label>
            <label className="small">
              Blok tüketicisi{' '}
              <select value={request.blockConsumer} onChange={(e) => updateGlobal({ blockConsumer: e.target.value })}>
                <option value="">(yok)</option>
                {request.tasks.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="small">
              Simülasyon (s){' '}
              <input
                type="number"
                min={0.05}
                max={300}
                step={10}
                value={request.simDuration_s}
                onChange={(e) => updateGlobal({ simDuration_s: Number(e.target.value) })}
              />
            </label>
            <button type="submit" disabled={busy}>
              {busy ? 'Hesaplanıyor…' : stale ? 'Analiz et •' : 'Analiz et'}
            </button>
          </div>
        </form>
      )}

      {result && request && (
        <>
          <UtilizationBar
            utilization={result.utilization}
            target={result.utilizationTarget}
            liuLayland={result.liuLaylandBound}
            taskCount={result.tasks.length}
          />

          <div className="block-drop-box" role="status">
            <div>
              <strong>
                ADC blok kaybı sayacı <InfoTip termKey="BLOCK_DROP" />:
              </strong>{' '}
              <span className={result.blocksOverwritten > 0 ? 'badge badge-open' : 'badge'}>
                {result.blocksOverwritten} kayıp / {result.blocksPublished} blok
              </span>{' '}
              <span className="muted small">
                {result.simDuration_s} s boyunca
                {result.overwriteInterval_s !== null &&
                  ` · beklenen kayma aralığı ${result.overwriteInterval_s.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} s`}
                {result.firstOverwrite_ms !== null &&
                  ` · ilk kayıp t = ${result.firstOverwrite_ms.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ms`}
              </span>
            </div>
            {result.firstOverwrite_ms !== null && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const nextStart = windowAroundOverwrite(
                    result.firstOverwrite_ms!,
                    request.windowLength_ms,
                    request.simDuration_s,
                  )
                  onWindowChange(Math.round(nextStart * 10) / 10, request.windowLength_ms)
                }}
              >
                İlk blok kaybına git
              </button>
            )}
          </div>

          <h3>
            Yanıt süresi analizi (RTA) ve simülasyon sonuçları <InfoTip termKey="RTA" />
          </h3>
          <table className="timing-table timing-results">
            <thead>
              <tr>
                <th>Görev</th>
                <th>Önc.</th>
                <th>Termin</th>
                <th>
                  WCET <InfoTip termKey="WCET" />
                </th>
                <th>
                  Bloklama <InfoTip termKey="LOCK" />
                </th>
                <th>
                  R (RTA) <InfoTip termKey="RTA" />
                </th>
                <th>Sim. en kötü</th>
                <th>İş</th>
                <th>Kaçırma</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {result.tasks.map((t) => (
                <tr key={t.name} className={t.schedulable && t.simDeadlineMisses === 0 ? '' : 'row-miss'}>
                  <td>
                    <code>{t.name}</code>
                  </td>
                  <td>{t.priority}</td>
                  <td>{t.period_ms} ms</td>
                  <td>{formatUs(t.wcet_us)}</td>
                  <td>{formatUs(t.blocking_us)}</td>
                  <td>{t.response_us === null ? 'yakınsamadı' : formatUs(t.response_us)}</td>
                  <td>{formatUs(t.simMaxResponse_us)}</td>
                  <td>{t.simJobs.toLocaleString('tr-TR')}</td>
                  <td>{t.simDeadlineMisses}</td>
                  <td>
                    <span className={t.schedulable ? 'badge' : 'badge badge-open'}>
                      {t.schedulable ? 'Zamanlanabilir' : 'Termin aşımı'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {result.isrs.length > 0 && (
            <table className="timing-table timing-results">
              <caption>Kesmeler (ISR)</caption>
              <thead>
                <tr>
                  <th>Kesme</th>
                  <th>Termin (periyot)</th>
                  <th>WCET</th>
                  <th>R (RTA)</th>
                  <th>Sim. en kötü</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {result.isrs.map((isr) => (
                  <tr key={isr.name} className={isr.schedulable ? '' : 'row-miss'}>
                    <td>
                      <code>{isr.name}</code>
                    </td>
                    <td>{formatUs(isr.period_us)}</td>
                    <td>{formatUs(isr.wcet_us)}</td>
                    <td>{isr.response_us === null ? 'yakınsamadı' : formatUs(isr.response_us)}</td>
                    <td>{formatUs(isr.simMaxResponse_us)}</td>
                    <td>
                      <span className={isr.schedulable ? 'badge' : 'badge badge-open'}>
                        {isr.schedulable ? 'Zamanlanabilir' : 'Termin aşımı'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h3>Zaman çizelgesi (Gantt)</h3>
          <GanttChart
            isrs={result.isrs}
            tasks={result.tasks}
            segments={result.segments}
            marks={result.marks}
            windowStart_ms={request.windowStart_ms}
            windowLength_ms={request.windowLength_ms}
            simDuration_s={request.simDuration_s}
            firstOverwrite_ms={result.firstOverwrite_ms}
            busy={busy}
            onWindowChange={onWindowChange}
          />
        </>
      )}
    </section>
  )
}

function UtilizationBar({
  utilization,
  target,
  liuLayland,
  taskCount,
}: {
  utilization: number
  target: number
  liuLayland: number
  taskCount: number
}) {
  const fillPct = Math.min(100, Math.max(0, utilization * 100))
  const targetPct = Math.min(100, target * 100)
  const llPct = Math.min(100, liuLayland * 100)
  const overCapacity = utilization > 1
  const overTarget = utilization > target

  return (
    <div className="util-box">
      <div className="util-header">
        <span>
          <strong>İşlemci kullanımı: {formatPercent(utilization, 2)}</strong>{' '}
          <span className={overCapacity || overTarget ? 'badge badge-open' : 'badge'}>
            {overCapacity ? 'Aşırı yük (> %100)' : overTarget ? `Hedefi aşıyor (> ${formatPercent(target, 0)})` : `Hedefin altında (≤ ${formatPercent(target, 0)})`}
          </span>
        </span>
        <span className="muted small">
          Rapor hedefi: {formatPercent(target, 0)} · Liu-Layland <InfoTip termKey="LIU_LAYLAND" /> (n={taskCount}):{' '}
          {formatPercent(liuLayland, 1)}
        </span>
      </div>
      <div className="util-track" role="meter" aria-label="İşlemci kullanımı" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(utilization * 1000) / 10}>
        <div
          className={`util-fill ${overCapacity ? 'util-over' : overTarget ? 'util-warn' : ''}`}
          style={{ width: `${fillPct}%` }}
        />
        <div className="util-marker util-marker-target" style={{ left: `${targetPct}%` }} title={`Rapor hedefi: ${formatPercent(target, 0)}`}>
          <span>{formatPercent(target, 0)}</span>
        </div>
        <div className="util-marker util-marker-ll" style={{ left: `${llPct}%` }} title={`Liu-Layland sınırı: ${formatPercent(liuLayland, 1)}`}>
          <span>LL {formatPercent(liuLayland, 1)}</span>
        </div>
      </div>
    </div>
  )
}
