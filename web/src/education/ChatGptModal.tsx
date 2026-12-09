import { useMemo, useState } from 'react'
import { buildChatGptContext, parseChatGptInstruction } from './contextBridge'
import { exportLearningStateJson, importLearningStateJson } from './progressStore'
import type { ChatGptInstruction, EducationStoreState } from './types'

interface Props {
  open: boolean
  onClose: () => void
  state: EducationStoreState
  lessonId: string
  stepTitle?: string
  experimentSummary?: string
  simulationSettings?: Record<string, string | number | boolean>
  onApplyInstruction: (inst: ChatGptInstruction) => void
  onImportState: (next: EducationStoreState) => void
}

type ModalTab = 'export' | 'import' | 'state'

export function ChatGptModal({
  open,
  onClose,
  state,
  lessonId,
  stepTitle,
  experimentSummary,
  simulationSettings,
  onApplyInstruction,
  onImportState,
}: Props) {
  const [tab, setTab] = useState<ModalTab>('export')
  const [question, setQuestion] = useState('')
  const [copied, setCopied] = useState(false)
  const [importText, setImportText] = useState('')
  const [importFeedback, setImportFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null)
  const [stateJsonInput, setStateJsonInput] = useState('')
  const [stateFeedback, setStateFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null)

  const contextText = useMemo(
    () =>
      buildChatGptContext(state, {
        lessonId,
        stepTitle,
        experimentSummary,
        activeQuestion: question,
        simulationSettings,
      }),
    [state, lessonId, stepTitle, experimentSummary, question, simulationSettings],
  )

  if (!open) return null

  async function copyContext() {
    try {
      await navigator.clipboard.writeText(contextText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function handleApplyImport() {
    const parsed = parseChatGptInstruction(importText)
    if (!parsed.ok) {
      setImportFeedback({ kind: 'err', msg: parsed.error })
      return
    }
    onApplyInstruction(parsed.value)
    setImportFeedback({ kind: 'ok', msg: `${parsed.value.lessonId} dersine yönlendirildi.` })
    onClose()
  }

  function handleDownloadState() {
    const blob = new Blob([exportLearningStateJson(state)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'LEARNING_STATE.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleImportStateJson() {
    const res = importLearningStateJson(stateJsonInput)
    if (!res.ok) {
      setStateFeedback({ kind: 'err', msg: res.error })
      return
    }
    onImportState(res.state)
    setStateFeedback({ kind: 'ok', msg: 'İlerleme durumu yüklendi ve kaydedildi.' })
  }

  return (
    <div className="glossary-backdrop" role="presentation" onClick={onClose}>
      <div
        className="glossary-modal edu-bridge-modal"
        role="dialog"
        aria-modal="true"
        aria-label="ChatGPT paralel çalışma ve ilerleme aktarımı"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glossary-head">
          <div>
            <h2>ChatGPT Paralel Çalışma Köprüsü</h2>
            <p className="pack-sub">
              Otomatik sohbet senkronizasyonu yoktur; bağlam metni, ders kimlikleri ve LEARNING_STATE.json ile güvenli
              biçimde aynı noktadan devam edilir.
            </p>
          </div>
          <button type="button" className="pack-pill" onClick={onClose} aria-label="Pencereyi kapat">
            ✕
          </button>
        </div>

        <div className="pack-pills edu-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'export'}
            className={`pack-pill ${tab === 'export' ? 'active' : ''}`}
            onClick={() => setTab('export')}
          >
            1. Bağlamı Kopyala
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'import'}
            className={`pack-pill ${tab === 'import' ? 'active' : ''}`}
            onClick={() => setTab('import')}
          >
            2. Talimat / Derse Git
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'state'}
            className={`pack-pill ${tab === 'state' ? 'active' : ''}`}
            onClick={() => setTab('state')}
          >
            3. LEARNING_STATE.json
          </button>
        </div>

        <div className="edu-modal-body">
          {tab === 'export' && (
            <>
              <label className="edu-field">
                <span>Anlamadığın veya ChatGPT’ye sormak istediğin nokta (isteğe bağlı):</span>
                <input
                  type="text"
                  className="edu-input"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ör. BASEPRI=5 iken DMA önceliği 3 olunca neden kritik bölgeyi deldi?"
                />
              </label>
              <pre className="edu-context-preview">{contextText}</pre>
              <div className="edu-modal-actions">
                <button type="button" className="pack-pill active" onClick={copyContext}>
                  {copied ? 'Panoya Kopyalandı ✓' : 'Çalışma Bağlamını Kopyala'}
                </button>
                <span className="edu-muted-line">Doğrudan bağlantı: /learn/{lessonId}</span>
              </div>
            </>
          )}

          {tab === 'import' && (
            <>
              <p className="edu-body-text">
                Bir ders kimliği (ör. <code>EMB-00.13</code>) veya ChatGPT’nin verdiği yapılandırılmış JSON talimatını
                yapıştır. Yalnız izinli ders kimliği ve sınırlı sayısal parametreler kabul edilir; kod çalıştırılmaz.
              </p>
              <textarea
                className="edu-textarea"
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={`{\n  "lessonId": "EMB-00.13",\n  "experimentId": "masked",\n  "parameterOverrides": { "dmaPriority": 3, "basepri": 5 },\n  "instruction": "BASEPRI sınırının delinmesini incele."\n}`}
              />
              {importFeedback && (
                <p className={importFeedback.kind === 'err' ? 'edu-err-line' : 'edu-ok-line'}>{importFeedback.msg}</p>
              )}
              <div className="edu-modal-actions">
                <button type="button" className="pack-pill active" onClick={handleApplyImport}>
                  Doğrula ve Derse Git →
                </button>
              </div>
            </>
          )}

          {tab === 'state' && (
            <>
              <p className="edu-body-text">
                Tüm ders aşamalarını, tahmin kayıtlarını, yanılgı günlüğünü ve notlarını tek dosyada yedekleyebilir veya
                başka bir tarayıcıya aktarabilirsin.
              </p>
              <div className="edu-modal-actions">
                <button type="button" className="pack-pill active" onClick={handleDownloadState}>
                  LEARNING_STATE.json İndir
                </button>
              </div>
              <label className="edu-field">
                <span>Kaydedilmiş LEARNING_STATE.json içe aktar:</span>
                <textarea
                  className="edu-textarea"
                  rows={5}
                  value={stateJsonInput}
                  onChange={(e) => setStateJsonInput(e.target.value)}
                  placeholder="LEARNING_STATE.json içeriğini buraya yapıştır..."
                />
              </label>
              {stateFeedback && (
                <p className={stateFeedback.kind === 'err' ? 'edu-err-line' : 'edu-ok-line'}>{stateFeedback.msg}</p>
              )}
              <div className="edu-modal-actions">
                <button type="button" className="pack-pill" onClick={handleImportStateJson}>
                  JSON Durumunu Yükle
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
