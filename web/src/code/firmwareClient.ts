import type {
  FirmwareBuildResult,
  FirmwareFile,
  FirmwareFileContent,
  FirmwareRunLog,
  Lesson,
  LessonSummary,
  SilOptions,
} from '../contracts/generated'

async function json<T>(r: Response): Promise<T> {
  if (!r.ok) {
    let detail = ''
    try {
      detail = ((await r.json()) as { detail?: string }).detail ?? ''
    } catch {
      /* gövde JSON değil */
    }
    throw new Error(detail || `HTTP ${r.status}`)
  }
  return (await r.json()) as T
}

export const listFiles = () => fetch('/api/firmware/files').then((r) => json<FirmwareFile[]>(r))

export const readFile = (path: string) =>
  fetch(`/api/firmware/file?path=${encodeURIComponent(path)}`).then((r) => json<FirmwareFileContent>(r))

export async function saveFile(path: string, text: string): Promise<void> {
  const body: FirmwareFileContent = { path, text }
  const r = await fetch('/api/firmware/file', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) await json(r)
}

export const buildFirmware = () => fetch('/api/firmware/build', { method: 'POST' }).then((r) => json<FirmwareBuildResult>(r))

export const lastRun = () => fetch('/api/firmware/last-run').then((r) => json<FirmwareRunLog>(r))

export const silDefaults = () => fetch('/api/sil/defaults').then((r) => json<SilOptions>(r))

export const listLessons = () => fetch('/api/lessons').then((r) => json<LessonSummary[]>(r))

export const getLesson = (id: string) => fetch(`/api/lessons/${encodeURIComponent(id)}`).then((r) => json<Lesson>(r))

/** Dosyaları panelde gruplamak için: core, target, sil. */
export function groupFiles(files: readonly FirmwareFile[]): [string, FirmwareFile[]][] {
  const order = ['core', 'target', 'sil']
  const groups = new Map<string, FirmwareFile[]>()
  for (const f of files) {
    const g = f.path.split('/')[0]
    groups.set(g, [...(groups.get(g) ?? []), f])
  }
  return order.filter((g) => groups.has(g)).map((g) => [g, groups.get(g)!])
}

/** Derleme tanılarını bir dosyaya süzer. */
export function diagnosticsFor(result: FirmwareBuildResult | null, path: string) {
  return (result?.diagnostics ?? []).filter((d) => d.file === path)
}
