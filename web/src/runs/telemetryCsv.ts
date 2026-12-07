import { DataSourceValues, SCHEMA_VERSION, type DataSource, type TelemetryFrame } from '../contracts/generated'

const FIXED_HEADER = ['seq', 't_s', 'source', 'pack_voltage_V', 'pack_current_A', 'pack_soc']

/**
 * Sunucunun disa aktardigi telemetri CSV'sini okur (C# TelemetryCsv ile ayni bicim).
 * Kipler karisik, seq ardisik degil ya da zaman artmiyorsa satir numarasiyla hata verir
 * (gereksinim UI-001, DATA-003).
 */
export function parseTelemetryCsv(text: string, sessionId: string): TelemetryFrame[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const header = lines[0].split(',')
  if (header.length < FIXED_HEADER.length || FIXED_HEADER.some((h, i) => header[i] !== h)) {
    throw new Error(`CSV başlığı beklenen biçimde değil: ${FIXED_HEADER.join(',')},vNN_V…`)
  }
  const groupCount = header.length - FIXED_HEADER.length
  const frames: TelemetryFrame[] = []

  for (let row = 1; row < lines.length; row++) {
    if (lines[row] === '') continue
    const line = row + 1
    const cells = lines[row].split(',')
    if (cells.length !== header.length) {
      throw new Error(`Satır ${line}: ${header.length} sütun bekleniyordu, ${cells.length} var.`)
    }
    const source = cells[2] as DataSource
    if (!DataSourceValues.includes(source)) throw new Error(`Satır ${line}: bilinmeyen kip '${cells[2]}'.`)
    const num = (cell: string) => {
      const v = Number(cell)
      if (cell.trim() === '' || !Number.isFinite(v)) throw new Error(`Satır ${line}: sayı okunamadı '${cell}'.`)
      return v
    }
    const frame: TelemetryFrame = {
      schemaVersion: SCHEMA_VERSION,
      sessionId,
      source,
      seq: num(cells[0]),
      t_s: num(cells[1]),
      packVoltage_V: num(cells[3]),
      packCurrent_A: num(cells[4]),
      packSoc: num(cells[5]),
      groupVoltages_V: cells.slice(FIXED_HEADER.length, FIXED_HEADER.length + groupCount).map(num),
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
