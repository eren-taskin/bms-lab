import { useState } from 'react'
import type { PredictionChallenge, PredictionOption, PredictionRecord } from './types'

interface Props {
  challenge: PredictionChallenge
  savedRecord?: PredictionRecord
  experimentRun: boolean
  observedSummary?: string
  onSavePrediction: (option: PredictionOption) => void
  onRunExperiment: () => void
}

/**
 * Deney oncesi tahmin kaydetme ve deney sonucuyla karsilastirma bileseni (Bolum 5.9 & 5.6).
 * Yanlis cevaba yalniz kirmizi isaret degil; dogru kisim + hatali kisim + dogru mekanizma gosterir.
 */
export function PredictionBox({
  challenge,
  savedRecord,
  experimentRun,
  observedSummary,
  onSavePrediction,
  onRunExperiment,
}: Props) {
  const [draftOptionId, setDraftOptionId] = useState<string>(savedRecord?.selectedOptionId ?? '')

  const selectedOption = challenge.options.find(
    (o) => o.id === (savedRecord?.selectedOptionId ?? draftOptionId),
  )

  return (
    <div className="edu-prediction-box">
      <div className="edu-prediction-head">
        <span className="edu-pill-tag edu-pill-blue">1. Deney Öncesi Tahmin</span>
        {savedRecord && (
          <span className={`edu-pill-tag ${experimentRun ? (savedRecord.isCorrect ? 'edu-pill-ok' : 'edu-pill-warn') : 'edu-pill-muted'}`}>
            {experimentRun
              ? savedRecord.isCorrect
                ? 'Tahmin deneyle uyuştu'
                : 'Tahmin deneyle çelişti — düzeltmeyi incele'
              : 'Tahmin kaydedildi · Deneyi çalıştır'}
          </span>
        )}
      </div>

      <p className="edu-prediction-prompt">{challenge.prompt}</p>
      <p className="edu-muted-line">{challenge.contextHint}</p>

      <div className="edu-option-list" role="radiogroup" aria-label={challenge.prompt}>
        {challenge.options.map((opt) => {
          const isPicked = (savedRecord?.selectedOptionId ?? draftOptionId) === opt.id
          const showVerdict = Boolean(savedRecord && experimentRun)
          let cls = 'edu-option-btn'
          if (isPicked) cls += ' selected'
          if (showVerdict && opt.isCorrect) cls += ' correct'
          if (showVerdict && isPicked && !opt.isCorrect) cls += ' wrong'

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isPicked}
              className={cls}
              onClick={() => setDraftOptionId(opt.id)}
            >
              <span className="edu-option-radio" aria-hidden="true">
                {isPicked ? '●' : '○'}
              </span>
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>

      <div className="edu-prediction-actions">
        <button
          type="button"
          className="pack-pill active"
          disabled={!draftOptionId}
          onClick={() => {
            const opt = challenge.options.find((o) => o.id === draftOptionId)
            if (opt) onSavePrediction(opt)
          }}
        >
          {savedRecord ? 'Tahminimi Güncelle' : 'Tahminimi Kaydet'}
        </button>

        <button
          type="button"
          className={`pack-pill ${savedRecord ? 'active-violet' : ''}`}
          onClick={onRunExperiment}
        >
          {experimentRun ? 'Deneyi Yeniden Çalıştır' : '2. Deneyi Çalıştır ve Karşılaştır →'}
        </button>
      </div>

      {savedRecord && experimentRun && selectedOption && (
        <div className={`edu-feedback-card ${selectedOption.isCorrect ? 'ok' : 'warn'}`}>
          <h4>{selectedOption.isCorrect ? 'Tahmin doğrulandı' : 'Tahmin ile deney sonucu farklı'}</h4>
          {observedSummary && (
            <p>
              <strong>Gözlenen sonuç:</strong> {observedSummary}
            </p>
          )}
          <p>
            <strong>Doğru kısım:</strong> {selectedOption.correctPart}
          </p>
          {!selectedOption.isCorrect && (
            <p>
              <strong>Eksik / hatalı varsayım:</strong> {selectedOption.wrongPart}
            </p>
          )}
          <p>
            <strong>Doğru mekanizma:</strong> {selectedOption.explanation}
          </p>
          {!selectedOption.isCorrect && selectedOption.misconceptionId && (
            <p className="edu-muted-line">
              Bu nokta <strong>Yanılgı Günlüğü ({selectedOption.misconceptionId})</strong> içine kaydedildi; daha sonra
              tekrar test edebilirsin.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
