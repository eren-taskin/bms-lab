import type { TelemetryFrame } from '../contracts/generated'
import { series } from '../live/frameBuffer'
import { LineChart } from './LineChart'

interface Props {
  frames: readonly TelemetryFrame[]
  xMax: number
  /** Verilirse her grafikte PNG indirme dugmesi cikar. */
  exportName?: string
  /** Koruma esikleri; grup gerilimi grafiklerinde referans cizgisi olarak gosterilir. */
  limits?: { cellOv_V: number; cellUv_V: number }
}

const max = (xs: readonly number[]) => xs.reduce((a, b) => Math.max(a, b), -Infinity)
const min = (xs: readonly number[]) => xs.reduce((a, b) => Math.min(a, b), Infinity)

/**
 * Kosu grafikleri: paket gerilimi, akimi, SOC; en yuksek/en dusuk grup gerilimi;
 * olcum zinciri hatasi (olculen - gercek). Her grafik tek seri, tek eksendir.
 */
export function RunCharts({ frames, xMax, exportName, limits }: Props) {
  const hasMeasurement = frames.some((f) => f.measured)
  const thermalFrames = frames.filter((f) => f.thermal)
  const tripAt = frames.at(-1)?.protection?.tripAt_s ?? null
  const marker = tripAt === null ? undefined : { t: tripAt, label: 'kontaktör açıldı' }
  const measured = frames.filter((f) => f.measured)
  const chargingRun = frames.some((f) => f.packCurrent_A < -0.5)
  const tempRef = chargingRun ? { value: 45, label: 'Şarj OT 45 °C' } : { value: 60, label: 'Deşarj OT 60 °C' }

  return (
    <>
      <LineChart title="Paket gerilimi" unit="V" points={series(frames, (f) => f.packVoltage_V)} xMax={xMax} digits={2} exportName={exportName} marker={marker} />
      <LineChart title="Paket akımı (+ deşarj)" unit="A" points={series(frames, (f) => f.packCurrent_A)} xMax={xMax} digits={1} exportName={exportName} marker={marker} />
      <LineChart title="Paket SOC" unit="%" points={series(frames, (f) => f.packSoc * 100)} xMax={xMax} digits={3} exportName={exportName} />
      <LineChart
        title="En yüksek grup gerilimi"
        unit="V"
        points={series(frames, (f) => max(f.groupVoltages_V))}
        xMax={xMax}
        digits={4}
        exportName={exportName}
        reference={limits && { value: limits.cellOv_V, label: `OV ${limits.cellOv_V} V` }}
      />
      <LineChart
        title="En düşük grup gerilimi"
        unit="V"
        points={series(frames, (f) => min(f.groupVoltages_V))}
        xMax={xMax}
        digits={4}
        exportName={exportName}
        reference={limits && { value: limits.cellUv_V, label: `UV ${limits.cellUv_V} V` }}
      />
      {hasMeasurement && (
        <>
          <LineChart
            title="Paket gerilimi ölçüm hatası (ölçülen − gerçek)"
            unit="mV"
            points={series(measured, (f) => (f.measured!.packVoltage_V - f.packVoltage_V) * 1000)}
            xMax={xMax}
            digits={1}
            exportName={exportName}
          />
          <LineChart
            title="Paket akımı ölçüm hatası (ölçülen − gerçek)"
            unit="mA"
            points={series(measured, (f) => (f.measured!.packCurrent_A - f.packCurrent_A) * 1000)}
            xMax={xMax}
            digits={1}
            exportName={exportName}
          />
          <p className="muted small">
            Hata, ADC kuantalaması ile ölçümün en fazla bir ölçüm periyodu eski olmasından gelir. Akım basamaklarında görülen
            sıçramalar örnekleme gecikmesidir.
          </p>
        </>
      )}

      {thermalFrames.length > 0 && (
        <>
          <LineChart
            title="En yüksek gerçek hücre sıcaklığı (lab varsayımı termal ağ)"
            unit="°C"
            points={series(thermalFrames, (f) => f.thermal!.trueMax_C)}
            xMax={xMax}
            digits={2}
            exportName={exportName}
            reference={tempRef}
            marker={marker}
          />
          <LineChart
            title="En yüksek NTC ölçüm sıcaklığı (kontrolcüye gider)"
            unit="°C"
            points={series(thermalFrames, (f) => f.thermal!.ntcMax_C)}
            xMax={xMax}
            digits={2}
            exportName={exportName}
            reference={tempRef}
            marker={marker}
          />
          <LineChart
            title="Sıcaklık kör nokta farkı (gerçek maks − NTC maks)"
            unit="°C"
            points={series(thermalFrames, (f) => f.thermal!.maxDelta_C)}
            xMax={xMax}
            digits={2}
            exportName={exportName}
            marker={marker}
          />
        </>
      )}

      {frames.some((f) => f.firmware) && (
        <>
          <LineChart
            title="Akım dalgalanması RMS (firmware blok istatistiği)"
            unit="A"
            points={series(
              frames.filter((f) => f.firmware && f.firmware.blockSeq > 0),
              (f) => f.firmware!.currentRippleRms_A,
            )}
            xMax={xMax}
            digits={3}
            exportName={exportName}
          />
          <LineChart
            title="SOC farkı (firmware − model)"
            unit="% puan"
            points={series(
              frames.filter((f) => f.firmware),
              (f) => (f.firmware!.soc - f.packSoc) * 100,
            )}
            xMax={xMax}
            digits={4}
            exportName={exportName}
          />
        </>
      )}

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
              <th>V ölçülen</th>
              <th>I ölçülen</th>
              <th>T gerçek</th>
              <th>T NTC</th>
              <th>Kontaktör</th>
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
                <td>{f.measured ? f.measured.packVoltage_V.toFixed(3) : '—'}</td>
                <td>{f.measured ? f.measured.packCurrent_A.toFixed(3) : '—'}</td>
                <td>{f.thermal ? `${f.thermal.trueMax_C.toFixed(1)} °C` : '—'}</td>
                <td>{f.thermal ? `${f.thermal.ntcMax_C.toFixed(1)} °C` : '—'}</td>
                <td>{f.protection ? (f.protection.contactorClosed ? 'kapalı' : 'açık') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
