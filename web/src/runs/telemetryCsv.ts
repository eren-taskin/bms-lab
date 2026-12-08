import {
  DataSourceValues,
  FirmwareStateValues,
  type FirmwareState,
  type FirmwareValues,
  ProtectionFaultValues,
  SCHEMA_VERSION,
  type DataSource,
  type MeasuredValues,
  type ProtectionFault,
  type ProtectionStatus,
  type TelemetryFrame,
} from '../contracts/generated'

const FIXED = ['seq', 't_s', 'source', 'pack_voltage_V', 'pack_current_A', 'pack_soc']
const EXTENDED = [
  'meas_t_s',
  'pack_voltage_meas_V',
  'adc_v_code',
  'v_saturated',
  'pack_current_meas_A',
  'adc_i_code',
  'i_saturated',
  'protection_enabled',
  'contactor_closed',
  'fault',
  'condition_t_s',
  'trip_t_s',
]

const FIRMWARE = ['fw_state', 'fw_block_seq', 'fw_i_min_A', 'fw_i_max_A', 'fw_i_ripple_rms_A', 'fw_soc']

/**
 * Sunucunun disa aktardigi telemetri CSV'sini okur (C# TelemetryCsv ile ayni bicim).
 * Olcum/koruma sutunlari olan ve olmayan (Faz 1c) iki bicimi de tanir. Kipler karisik,
 * seq ardisik degil ya da zaman artmiyorsa satir numarasiyla hata verir (UI-001, DATA-003).
 */
export function parseTelemetryCsv(text: string, sessionId: string): TelemetryFrame[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const header = lines[0].split(',')
  if (header.length < FIXED.length || FIXED.some((h, i) => header[i] !== h)) {
    throw new Error(`CSV başlığı beklenen biçimde değil: ${FIXED.join(',')},…`)
  }
  const extended = EXTENDED.every((h, i) => header[FIXED.length + i] === h)
  const fwStart = FIXED.length + EXTENDED.length
  const hasFirmware = extended && FIRMWARE.every((h, i) => header[fwStart + i] === h)
  const groupStart = FIXED.length + (extended ? EXTENDED.length : 0) + (hasFirmware ? FIRMWARE.length : 0)
  const frames: TelemetryFrame[] = []

  for (let row = 1; row < lines.length; row++) {
    if (lines[row] === '') continue
    const line = row + 1
    const c = lines[row].split(',')
    if (c.length !== header.length) {
      throw new Error(`Satır ${line}: ${header.length} sütun bekleniyordu, ${c.length} var.`)
    }
    const source = c[2] as DataSource
    if (!DataSourceValues.includes(source)) throw new Error(`Satır ${line}: bilinmeyen kip '${c[2]}'.`)
    const num = (cell: string) => {
      const v = Number(cell)
      if (cell.trim() === '' || !Number.isFinite(v)) throw new Error(`Satır ${line}: sayı okunamadı '${cell}'.`)
      return v
    }
    const bit = (cell: string) => {
      if (cell !== '0' && cell !== '1') throw new Error(`Satır ${line}: 0/1 bekleniyordu '${cell}'.`)
      return cell === '1'
    }
    const optional = (cell: string) => (cell === '' ? null : num(cell))

    let measured: MeasuredValues | null = null
    let protection: ProtectionStatus | null = null
    if (extended) {
      const e = FIXED.length
      if (c[e] !== '') {
        measured = {
          sampledAt_s: num(c[e]),
          packVoltage_V: num(c[e + 1]),
          voltageCode: num(c[e + 2]),
          voltageSaturated: bit(c[e + 3]),
          packCurrent_A: num(c[e + 4]),
          currentCode: num(c[e + 5]),
          currentSaturated: bit(c[e + 6]),
        }
      }
      if (c[e + 7] !== '') {
        const fault = c[e + 9] as ProtectionFault
        if (!ProtectionFaultValues.includes(fault)) throw new Error(`Satır ${line}: bilinmeyen koruma hatası '${c[e + 9]}'.`)
        protection = {
          enabled: bit(c[e + 7]),
          contactorClosed: bit(c[e + 8]),
          fault,
          conditionAt_s: optional(c[e + 10]),
          tripAt_s: optional(c[e + 11]),
        }
      }
    }

    let firmware: FirmwareValues | null = null
    if (hasFirmware && c[fwStart] !== '') {
      const state = c[fwStart] as FirmwareState
      if (!FirmwareStateValues.includes(state)) throw new Error(`Satır ${line}: bilinmeyen firmware durumu '${c[fwStart]}'.`)
      firmware = {
        state,
        blockSeq: num(c[fwStart + 1]),
        currentMin_A: num(c[fwStart + 2]),
        currentMax_A: num(c[fwStart + 3]),
        currentRippleRms_A: num(c[fwStart + 4]),
        soc: num(c[fwStart + 5]),
      }
    }

    const frame: TelemetryFrame = {
      schemaVersion: SCHEMA_VERSION,
      sessionId,
      source,
      seq: num(c[0]),
      t_s: num(c[1]),
      packVoltage_V: num(c[3]),
      packCurrent_A: num(c[4]),
      packSoc: num(c[5]),
      groupVoltages_V: c.slice(groupStart).map(num),
      measured,
      protection,
      firmware,
    }
    const prev = frames.at(-1)
    if (prev) {
      if (frame.source !== prev.source) throw new Error(`Satır ${line}: kipler karıştırılamaz (${prev.source}, ${frame.source}).`)
      if (frame.seq !== prev.seq + 1) throw new Error(`Satır ${line}: seq ardışık değil.`)
      if (!(frame.t_s > prev.t_s)) throw new Error(`Satır ${line}: zaman artmıyor.`)
    }
    frames.push(frame)
  }

  if (frames.length === 0) throw new Error("CSV'de veri satırı yok.")
  return frames
}
