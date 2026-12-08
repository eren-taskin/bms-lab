import type { TimingDefaults, TimingRequest, TimingResult, TimingTask } from '../contracts/generated'

export async function fetchTimingDefaults(): Promise<TimingDefaults> {
  const r = await fetch('/api/timing/defaults')
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as TimingDefaults
}

export async function analyzeTiming(request: TimingRequest): Promise<TimingResult> {
  const r = await fetch('/api/timing/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (r.status === 400) {
    const problem = (await r.json()) as { detail?: string; title?: string }
    throw new Error(problem.detail ?? problem.title ?? 'Geçersiz zamanlama isteği')
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as TimingResult
}

/** Mikrosaniyeyi okunur bicimde yazar: 30 -> "30 µs", 1250 -> "1,25 ms". */
export function formatUs(us: number): string {
  if (Math.abs(us) >= 1000) {
    return `${(us / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 3 })} ms`
  }
  return `${us.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} µs`
}

/** Orani yuzdeye cevirir: 0.7435 -> "%74,4". */
export function formatPercent(ratio: number, digits = 1): string {
  return `%${(ratio * 100).toLocaleString('tr-TR', { maximumFractionDigits: digits })}`
}

/** Gantt penceresinin baslangicini simulasyon suresi icinde tutar. */
export function clampWindowStart(start_ms: number, length_ms: number, simDuration_s: number): number {
  const maxStart = Math.max(0, simDuration_s * 1000 - length_ms)
  if (!Number.isFinite(start_ms)) return 0
  return Math.max(0, Math.min(maxStart, start_ms))
}

/** Ilk blok kaybinin gorunecegi pencere baslangici (kayip pencerenin ~%35'ine gelir). */
export function windowAroundOverwrite(firstOverwrite_ms: number, length_ms: number, simDuration_s: number): number {
  return clampWindowStart(firstOverwrite_ms - length_ms * 0.35, length_ms, simDuration_s)
}

/**
 * Firmware'den yeni okunan gorev tablosunu mevcut kullanici WCET/kilit girdileriyle birlestirir:
 * ayni adli gorevin periyodu ve onceligi firmware'den alinir, kullanicinin WCET ve kilit suresi korunur.
 */
export function mergeFirmwareTasks(current: readonly TimingTask[], incoming: readonly TimingTask[]): TimingTask[] {
  const byName = new Map(current.map((t) => [t.name, t]))
  return incoming.map((t) => {
    const prev = byName.get(t.name)
    return prev ? { ...t, wcet_us: prev.wcet_us, lockHold_us: prev.lockHold_us } : t
  })
}
