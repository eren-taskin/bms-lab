import type { BmsSettings, MeasurementChainSummary } from '../contracts/generated'

export async function fetchDefaults(): Promise<BmsSettings> {
  const r = await fetch('/api/bms/defaults')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as BmsSettings
}

export async function fetchChain(settings: BmsSettings): Promise<MeasurementChainSummary> {
  const r = await fetch('/api/bms/measurement-chain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  })
  if (r.status === 400) {
    const problem = (await r.json()) as { errors?: Record<string, string[]> }
    throw new Error(Object.values(problem.errors ?? {}).flat().join(' ') || 'Geçersiz ayar')
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as MeasurementChainSummary
}

/** Rapordaki degerden farkli ayarlarin adlari (arayuzde "deneme" olarak isaretlenir). */
export function changedSettings(current: BmsSettings, report: BmsSettings): (keyof BmsSettings)[] {
  return (Object.keys(report) as (keyof BmsSettings)[]).filter((k) => current[k] !== report[k])
}

/** Ornek: 0.0123 V -> "12,3 mV". Turkce ondalik virgul. */
export function formatSi(value: number, unit: string, digits = 3): string {
  const abs = Math.abs(value)
  const [scale, prefix] = abs !== 0 && abs < 1 ? (abs < 1e-3 ? [1e6, 'µ'] : [1e3, 'm']) : [1, '']
  return `${(value * scale).toLocaleString('tr-TR', { maximumSignificantDigits: digits })} ${prefix}${unit}`
}
