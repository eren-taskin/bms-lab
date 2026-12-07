import type { NoteRequest, RunNote, RunRecord, TelemetryFrame } from '../contracts/generated'

async function json<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as T
}

export const listRuns = () => fetch('/api/runs').then((r) => json<RunRecord[]>(r))

export const getFrames = (id: string) => fetch(`/api/runs/${id}/frames`).then((r) => json<TelemetryFrame[]>(r))

export const listNotes = (id: string) => fetch(`/api/runs/${id}/notes`).then((r) => json<RunNote[]>(r))

export function addNote(id: string, text: string): Promise<RunNote> {
  const body: NoteRequest = { text }
  return fetch(`/api/runs/${id}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => json<RunNote>(r))
}

export const csvUrl = (id: string) => `/api/runs/${id}/export/csv`
export const parametersUrl = (id: string) => `/api/runs/${id}/export/parameters`

/** Sunucudaki RunEndpoints.FileName ile ayni on ek: kosu-<senaryo>-<yyyyMMdd-HHmmss UTC>. */
export function runFileBase(run: Pick<RunRecord, 'presetId' | 'startedAt'>): string {
  const d = new Date(run.startedAt)
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
  return `kosu-${run.presetId}-${stamp}`
}
