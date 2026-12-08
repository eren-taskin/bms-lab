import { useEffect, useState } from 'react'
import type { BmsSettings, MeasurementChainSummary } from '../contracts/generated'
import { InfoTip } from '../help/InfoTip'
import { changedSettings, fetchChain, formatSi } from './bmsClient'

interface Props {
  report: BmsSettings
  value: BmsSettings
  onChange: (s: BmsSettings) => void
  disabled: boolean
}

interface Field {
  key: Exclude<keyof BmsSettings, 'protectionEnabled'>
  label: string
  unit: string
  /** Arayuz birimi = deger * scale */
  scale: number
  step: number
  tipKey?: string
}

const FIELDS: Field[] = [
  { key: 'dividerBottom_Ohm', label: 'Bölücü alt direnci', unit: 'kΩ', scale: 1e-3, step: 1, tipKey: 'DIVIDER' },
  { key: 'cellOvTrip_V', label: 'OV (aşırı gerilim) açma eşiği', unit: 'V', scale: 1, step: 0.01, tipKey: 'OV' },
  { key: 'cellUvTrip_V', label: 'UV (düşük gerilim) açma eşiği', unit: 'V', scale: 1, step: 0.01, tipKey: 'UV' },
  { key: 'chargeOcTrip_A', label: 'OC (şarj aşırı akım) sınırı', unit: 'A', scale: 1, step: 1, tipKey: 'OC' },
  { key: 'measurementPeriod_s', label: 'Ölçüm periyodu', unit: 'ms', scale: 1e3, step: 10, tipKey: 'DMA' },
  { key: 'protectionPeriod_s', label: 'Koruma periyodu', unit: 'ms', scale: 1e3, step: 10, tipKey: 'AIR' },
]

const round = (v: number) => Number(v.toPrecision(10))

/** Olcum zinciri ve koruma ayarlari ile secilen ayarlarin hesaplanmis sonuclari. */
export function BmsSettingsPanel({ report, value, onChange, disabled }: Props) {
  const [chain, setChain] = useState<MeasurementChainSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const changed = changedSettings(value, report)

  useEffect(() => {
    let live = true
    fetchChain(value)
      .then((c) => {
        if (!live) return
        setChain(c)
        setError(null)
      })
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [value])

  return (
    <details className="bms-settings" open>
      <summary>
        Ölçüm zinciri ve koruma ayarları{' '}
        <span className="muted small">
          {changed.length === 0 ? '· ara rapordaki değerler' : `· ${changed.length} ayar denemede`}
        </span>
      </summary>

      <div className="settings-grid">
        {FIELDS.map((f) => (
          <label key={f.key} className={changed.includes(f.key) ? 'trial' : undefined}>
            <span>
              {f.label} {f.tipKey && <InfoTip termKey={f.tipKey} />}
            </span>
            <span className="input-unit">
              <input
                type="number"
                step={f.step}
                value={round(value[f.key] * f.scale)}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, [f.key]: Number(e.target.value) / f.scale })}
              />
              {f.unit}
            </span>
            <span className="muted small">rapor: {round(report[f.key] * f.scale)} {f.unit}</span>
          </label>
        ))}
        <label className={changed.includes('protectionEnabled') ? 'trial' : undefined}>
          <span>Yazılım koruması</span>
          <span>
            <input
              type="checkbox"
              checked={value.protectionEnabled}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, protectionEnabled: e.target.checked })}
            />{' '}
            {value.protectionEnabled ? 'açık' : 'kapalı'}
          </span>
        </label>
      </div>
      <p>
        <button type="button" onClick={() => onChange(report)} disabled={disabled || changed.length === 0}>
          Rapordaki değerlere dön
        </button>
      </p>
      {error && <p className="error">{error}</p>}

      {chain && (
        <div className="chain">
          <table>
            <caption>Ölçüm zinciri (ara rapor Denklem 1 ve Tablo 5 hesapları, seçili ayarlarla)</caption>
            <tbody>
              <tr>
                <th>
                  Bölücü oranı k <InfoTip termKey="DIVIDER" />
                </th>
                <td>{chain.dividerRatio.toLocaleString('tr-TR', { maximumSignificantDigits: 5 })}</td>
              </tr>
              <tr>
                <th>
                  ADC adımı (12 bit, 3,3 V) <InfoTip termKey="LSB" />
                </th>
                <td>{formatSi(chain.adcLsb_V, 'V')}</td>
              </tr>
              <tr>
                <th>
                  Paket gerilimi çözünürlüğü <InfoTip termKey="LSB" />
                </th>
                <td>
                  {formatSi(chain.packLsb_V, 'V')} (hücre başına {formatSi(chain.cellLsb_V, 'V', 2)})
                </td>
              </tr>
              <tr>
                <th>
                  Paket gerilimi ölçüm sınırı <InfoTip termKey="AMC3311" />
                </th>
                <td>{formatSi(chain.packFullScale_V, 'V', 4)} (AMC3311 girişi {formatSi(chain.isoAmpInputMax_V, 'V')})</td>
              </tr>
              <tr>
                <th>
                  Akım duyarlılığı <InfoTip termKey="AMC3302" />
                </th>
                <td>{formatSi(chain.currentSensitivity_VperA, 'V/A', 4)}, sıfır akımda {formatSi(chain.currentOffset_V, 'V')}</td>
              </tr>
              <tr>
                <th>
                  Akım çözünürlüğü / aralık <InfoTip termKey="SHUNT" />
                </th>
                <td>
                  {formatSi(chain.currentLsb_A, 'A', 2)} / ±{formatSi(chain.currentRange_A, 'A')}
                </td>
              </tr>
              <tr>
                <th>Tablo 2 doğruluk hedefleri</th>
                <td>
                  hücre ±{formatSi(chain.cellAccuracyTarget_V, 'V')}, akım ±{formatSi(chain.currentAccuracyTarget_A, 'A')}
                </td>
              </tr>
            </tbody>
          </table>
          <table>
            <caption>Paket gerilimine karşılık ADC girişi</caption>
            <thead>
              <tr>
                <th>Durum</th>
                <th>Paket</th>
                <th>ADC girişi</th>
              </tr>
            </thead>
            <tbody>
              {chain.voltageTable.map((p) => (
                <tr key={p.label}>
                  <td>{p.label}</td>
                  <td>{formatSi(p.pack_V, 'V', 4)}</td>
                  <td>
                    {formatSi(p.adc_V, 'V')}
                    {p.saturated && ' (doyumda)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Hücre/grup gerilimi ölçüm entegresi raporda henüz seçilmedi; koruma grup gerilimini ideal okur. Akım koruması ADC'den
            geri hesaplanan akımı kullanır.
          </p>
        </div>
      )}
    </details>
  )
}
