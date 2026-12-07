import type { TelemetryFrame } from '../contracts/generated'
import { series } from '../live/frameBuffer'
import { LineChart } from './LineChart'

interface Props {
  frames: readonly TelemetryFrame[]
  xMax: number
  /** Verilirse her grafikte PNG indirme dugmesi cikar. */
  exportName?: string
}

/** Paket gerilimi, akimi ve SOC grafikleri ile son 20 cercevenin tablosu. */
export function RunCharts({ frames, xMax, exportName }: Props) {
  return (
    <>
      <LineChart title="Paket gerilimi" unit="V" points={series(frames, (f) => f.packVoltage_V)} xMax={xMax} digits={2} exportName={exportName} />
      <LineChart title="Paket akımı (+ deşarj)" unit="A" points={series(frames, (f) => f.packCurrent_A)} xMax={xMax} digits={1} exportName={exportName} />
      <LineChart title="Paket SOC" unit="%" points={series(frames, (f) => f.packSoc * 100)} xMax={xMax} digits={3} exportName={exportName} />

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
    </>
  )
}
