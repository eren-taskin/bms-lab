import { useEffect, useState, type ChangeEvent } from 'react'
import type { RunNote, RunRecord, TelemetryFrame } from '../contracts/generated'
import { RunCharts } from '../charts/RunCharts'
import { ProtectionLine } from '../live/LiveRunPage'
import { addNote, csvUrl, getFrames, listNotes, listRuns, parametersUrl, runFileBase } from './journalClient'
import { parseTelemetryCsv } from './telemetryCsv'

interface Props {
  /** Degisince liste yeniden alinir (yeni kosu yazildi). */
  refreshKey: number
}

interface Imported {
  fileName: string
  frames: TelemetryFrame[]
}

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'medium' })

const endLabel = (r: RunRecord) => (r.endReason === 'Completed' ? 'tamamlandı' : 'durduruldu')

/** Deney gunlugu: kayitli kosular, notlar, disa aktarma ve CSV ice aktarma. */
export function RunsPanel({ refreshKey }: Props) {
  const [runs, setRuns] = useState<RunRecord[]>([])
  const [selected, setSelected] = useState<RunRecord | null>(null)
  const [frames, setFrames] = useState<TelemetryFrame[]>([])
  const [notes, setNotes] = useState<RunNote[]>([])
  const [draft, setDraft] = useState('')
  const [imported, setImported] = useState<Imported | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    listRuns()
      .then(setRuns)
      .catch((e: Error) => setMessage(`Kayıtlar alınamadı: ${e.message}`))
  }, [refreshKey])

  async function open(run: RunRecord) {
    setImported(null)
    setSelected(run)
    setMessage(null)
    try {
      const [f, n] = await Promise.all([getFrames(run.id), listNotes(run.id)])
      setFrames(f)
      setNotes(n)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e))
    }
  }

  async function saveNote() {
    if (!selected || draft.trim() === '') return
    try {
      const note = await addNote(selected.id, draft)
      setNotes((n) => [...n, note])
      setDraft('')
    } catch (e) {
      setMessage(`Not kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function importCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMessage(null)
    try {
      const parsed = parseTelemetryCsv(await file.text(), `dosya:${file.name}`)
      setSelected(null)
      setImported({ fileName: file.name, frames: parsed })
    } catch (err) {
      setMessage(`${file.name} okunamadı: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <section className="runs">
      <h2>Deney kayıtları</h2>
      <p className="muted small">
        Her koşu bitince ya da durdurulunca bu bilgisayardaki günlüğe yazılır. Uygulama kapanınca kayıtlar silinmez.
      </p>
      {message && <p className="error">{message}</p>}

      {runs.length === 0 ? (
        <p className="muted">Henüz kayıt yok. Yukarıdan bir koşu başlat.</p>
      ) : (
        <table className="run-list">
          <thead>
            <tr>
              <th>Başlangıç</th>
              <th>Senaryo</th>
              <th>Kip</th>
              <th>Çerçeve</th>
              <th>Süre (s)</th>
              <th>Bitiş</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr
                key={r.id}
                className={r.id === selected?.id ? 'selected' : undefined}
                onClick={() => void open(r)}
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && void open(r)}
              >
                <td>{dateFormat.format(new Date(r.startedAt))}</td>
                <td>{r.scenarioName}</td>
                <td>{r.source.toUpperCase()}</td>
                <td>{r.frameCount}</td>
                <td>{r.lastT_s.toFixed(2)}</td>
                <td>{endLabel(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="toolbar">
        <label className="file-input">
          CSV içe aktar <input type="file" accept=".csv,text/csv" onChange={(e) => void importCsv(e)} />
        </label>
      </div>

      {selected && (
        <article className="run-detail">
          <h3>
            {selected.scenarioName} · {dateFormat.format(new Date(selected.startedAt))}
          </h3>
          <div className="toolbar">
            <span className="badge">{selected.source.toUpperCase()}</span>
            <span className="muted">
              {selected.frameCount} çerçeve · {endLabel(selected)} · hız {selected.speed}×
            </span>
            <a href={csvUrl(selected.id)} download>
              Ham veri (CSV)
            </a>
            <a href={parametersUrl(selected.id)} download>
              Parametreler (JSON)
            </a>
          </div>
          <ProtectionLine status={frames.at(-1)?.protection ?? null} />
          <RunCharts frames={frames} xMax={frames.at(-1)?.t_s ?? 1} exportName={runFileBase(selected)} />

          <h4>Notlar</h4>
          {notes.length === 0 && <p className="muted small">Bu koşuya not eklenmemiş.</p>}
          <ul className="notes">
            {notes.map((n) => (
              <li key={n.id}>
                <span className="muted small">{dateFormat.format(new Date(n.createdAt))}</span> {n.text}
              </li>
            ))}
          </ul>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="Gözlem, varsayım ya da sonraki adım…"
            aria-label="Yeni not"
          />
          <div>
            <button type="button" onClick={() => void saveNote()} disabled={draft.trim() === ''}>
              Notu kaydet
            </button>
          </div>
        </article>
      )}

      {imported && (
        <article className="run-detail">
          <h3>İçe aktarılan dosya: {imported.fileName}</h3>
          <div className="toolbar">
            <span className="badge" title="Dosyadan yeniden oynatma; canlı veri değil">
              REPLAY
            </span>
            <span className="muted">
              {imported.frames.length} çerçeve · dosyadaki kip {imported.frames[0].source.toUpperCase()}
            </span>
          </div>
          <ProtectionLine status={imported.frames.at(-1)?.protection ?? null} />
          <RunCharts
            frames={imported.frames}
            xMax={imported.frames.at(-1)?.t_s ?? 1}
            exportName={imported.fileName.replace(/\.csv$/i, '')}
          />
        </article>
      )}
    </section>
  )
}
