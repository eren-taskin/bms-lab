import { marked } from 'marked'
import { useEffect, useMemo, useState } from 'react'
import type { FirmwareFile, Lesson, LessonSummary } from '../contracts/generated'
import { CodeEditor } from './CodeEditor'
import { diagnosticsFor, getLesson, groupFiles, listFiles, listLessons, readFile, saveFile } from './firmwareClient'
import { useFirmware } from './firmwareStore'

type Tab = 'code' | 'lesson' | 'console'

/** Sağdaki sabit panel: firmware dosyaları, C editörü, derleme, dersler ve SIL konsolu. */
export function CodePanel() {
  const fw = useFirmware()
  const [tab, setTab] = useState<Tab>('code')
  const [files, setFiles] = useState<FirmwareFile[]>([])
  const [path, setPath] = useState<string>('core/bms_adc.c')
  const [fetched, setFetched] = useState<{ path: string; text: string } | null>(null)
  const [jump, setJump] = useState<{ line: number; column: number; nonce: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [lessons, setLessons] = useState<LessonSummary[]>([])
  const [lesson, setLesson] = useState<Lesson | null>(null)

  useEffect(() => {
    listFiles()
      .then(setFiles)
      .catch((e: Error) => setMessage(`Dosyalar alınamadı: ${e.message}`))
    listLessons()
      .then((l) => {
        setLessons(l)
        if (l[0]) void getLesson(l[0].id).then(setLesson)
      })
      .catch(() => setLessons([]))
  }, [])

  useEffect(() => {
    readFile(path)
      .then((c) => setFetched({ path: c.path, text: c.text }))
      .catch((e: Error) => setMessage(`${path} açılamadı: ${e.message}`))
  }, [path])

  // Kaydedilmemiş metin varsa editör onunla açılır; yoksa diskteki metinle.
  const initialText = fw.dirty.get(path) ?? (fetched?.path === path ? fetched.text : undefined)

  const current = files.find((f) => f.path === path)
  const diags = useMemo(() => diagnosticsFor(fw.lastBuild, path), [fw.lastBuild, path])
  const allDiags = fw.lastBuild?.diagnostics ?? []
  const related = lessons.filter((l) => l.files.includes(path))

  async function save() {
    const text = fw.dirty.get(path)
    if (text === undefined || current?.readOnly) return
    try {
      await saveFile(path, text)
      fw.setDirty(path, null)
      setFetched({ path, text })
      setMessage(`${path} kaydedildi.`)
    } catch (e) {
      setMessage(`Kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function build() {
    setBusy(true)
    setMessage(null)
    try {
      const r = await fw.build()
      const errors = r.diagnostics.filter((d) => d.severity === 'error').length
      const warnings = r.diagnostics.filter((d) => d.severity === 'warning').length
      setMessage(r.ok ? `Derleme başarılı${warnings ? `, ${warnings} uyarı` : ''}.` : `Derleme başarısız: ${errors} hata, ${warnings} uyarı.`)
      if (!r.ok && r.diagnostics.length === 0) setMessage(r.output)
    } catch (e) {
      setMessage(`Derlenemedi: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  function open(file: string, line?: number, column?: number) {
    setTab('code')
    setPath(file)
    if (line) setJump({ line, column: column ?? 1, nonce: Date.now() })
  }

  return (
    <div className="code-panel">
      <nav className="tabs" role="tablist">
        {(
          [
            ['code', 'Kod'],
            ['lesson', 'Ders'],
            ['console', 'SIL konsolu'],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'code' && (
        <>
          <div className="code-toolbar">
            <select value={path} onChange={(e) => setPath(e.target.value)} aria-label="Dosya">
              {groupFiles(files).map(([group, list]) => (
                <optgroup key={group} label={group}>
                  {list.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path.split('/')[1]}
                      {fw.dirty.has(f.path) ? ' •' : ''}
                      {f.readOnly ? ' (salt okunur)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button type="button" onClick={() => void save()} disabled={!fw.dirty.has(path) || current?.readOnly}>
              Kaydet
            </button>
            <button type="button" onClick={() => void build()} disabled={busy}>
              {busy ? 'Derleniyor…' : 'Derle (SIL)'}
            </button>
          </div>
          {current && <p className="muted small file-role">{current.role}</p>}
          {related.length > 0 && (
            <p className="small">
              Bu dosyanın dersi:{' '}
              {related.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="link-button"
                  onClick={() => {
                    void getLesson(l.id).then(setLesson)
                    setTab('lesson')
                  }}
                >
                  {l.title}
                </button>
              ))}
            </p>
          )}
          {initialText !== undefined && (
            <CodeEditor
              key={path}
              path={path}
              initialText={initialText}
              readOnly={current?.readOnly ?? true}
              diagnostics={diags}
              jump={jump}
              onChange={(text) => fw.setDirty(path, text)}
              onSave={() => void save()}
            />
          )}
          {message && <p className="small build-message">{message}</p>}
          {allDiags.length > 0 && (
            <ul className="diagnostics">
              {allDiags.map((d, i) => (
                <li key={i} className={d.severity}>
                  <button type="button" className="link-button" onClick={() => open(d.file, d.line, d.column)}>
                    {d.file}:{d.line}:{d.column}
                  </button>{' '}
                  <strong>{d.severity === 'error' ? 'hata' : d.severity === 'warning' ? 'uyarı' : 'not'}</strong> {d.message}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'lesson' && (
        <div className="lesson">
          <select value={lesson?.id ?? ''} onChange={(e) => void getLesson(e.target.value).then(setLesson)} aria-label="Ders">
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
          {lesson && (
            <>
              <p className="small">
                {lesson.files.map((f) => (
                  <button key={f} type="button" className="link-button" onClick={() => open(f)}>
                    {f}
                  </button>
                ))}
              </p>
              <article className="markdown" dangerouslySetInnerHTML={{ __html: marked.parse(lesson.markdown, { async: false }) }} />
            </>
          )}
        </div>
      )}

      {tab === 'console' && (
        <div className="console">
          <button type="button" onClick={() => void fw.refreshRunLog()}>
            Yenile
          </button>
          {fw.runLog?.error && <p className="error">{fw.runLog.error}</p>}
          {fw.runLog && fw.runLog.tasks.length > 0 && (
            <table className="task-table">
              <caption>Görev tablosu (bms_tasks[], SIL'deki çalışma sırası)</caption>
              <thead>
                <tr>
                  <th>Görev</th>
                  <th>Periyot</th>
                  <th>Öncelik</th>
                </tr>
              </thead>
              <tbody>
                {fw.runLog.tasks.map((t) => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    <td>{t.period_ms} ms</td>
                    <td>{t.priority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <pre>{fw.runLog ? fw.runLog.console.join('\n') || '(printf çıktısı yok)' : 'Henüz SIL koşusu yok.'}</pre>
        </div>
      )}
    </div>
  )
}
