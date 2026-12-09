import { useFirmware } from '../code/firmwareStore'
import { getBlockById } from '../map/systemBlocks'
import type { SignalInputs, SignalPathKind, SignalSnapshot } from '../map/signalMath'
import type { MapViewMode } from '../map/SystemMapSvg'
import { GUIDED_STEPS, type GuidedStep } from './curriculum'
import {
  countCompletedSteps,
  isExperimentDone,
  isQuizPassed,
  isStepComplete,
  type GuidedProgress,
} from './progressStore'

interface Props {
  progress: GuidedProgress
  onSelectStep: (index: number) => void
  onAnswerQuiz: (questionId: string, optionIndex: number) => void
  onResetProgress: () => void
  onNavigateAdvanced: (view: 'live' | 'timing' | 'pack') => void
  onMarkActionDone: () => void
  /** Haritanin canli girdileri (dogrudan adim icinden "Bunu Dene" oynatabilmek icin). */
  inputs: SignalInputs
  snapshot: SignalSnapshot
  onChangeInputs: (next: SignalInputs) => void
  onApplyMapFocus: (view: MapViewMode, path?: SignalPathKind) => void
}

/**
 * "Basla" modu (12 adimli rehberli ogrenme yolu) — tek birlesik sag cekmecenin "Basla" sekmesinde calisir.
 * Her adimda: sade anlatim, haritada vurgulanan bloklar, canli "Bunu Dene" etkinligi ve 2-3 soruluk mini sinav.
 */
export function GuidedDrawer({
  progress,
  onSelectStep,
  onAnswerQuiz,
  onResetProgress,
  onNavigateAdvanced,
  onMarkActionDone,
  inputs,
  snapshot,
  onChangeInputs,
  onApplyMapFocus,
}: Props) {
  const fw = useFirmware()
  const stepIndex = Math.min(GUIDED_STEPS.length - 1, Math.max(0, progress.currentStepIndex))
  const step: GuidedStep = GUIDED_STEPS[stepIndex]
  const doneCount = countCompletedSteps(progress)
  const expDone = isExperimentDone(step, progress)
  const quizDone = isQuizPassed(step, progress)
  const stepDone = expDone && quizDone

  function goTo(nextIdx: number) {
    const clamped = Math.min(GUIDED_STEPS.length - 1, Math.max(0, nextIdx))
    onSelectStep(clamped)
    const target = GUIDED_STEPS[clamped]
    if (target) {
      onApplyMapFocus(target.suggestedView, target.suggestedPath)
    }
  }

  return (
    <div className="guided-drawer">
      {/* Ust ilerleme ozeti ve 12 adimlik kompakt secici */}
      <header className="guided-head">
        <div className="guided-progress-row">
          <strong>Rehberli BMS Yolu</strong>
          <span className="guided-progress-count">
            {doneCount} / {GUIDED_STEPS.length} adım
          </span>
        </div>
        <div className="guided-progress-track" aria-hidden="true">
          <div className="guided-progress-fill" style={{ width: `${(doneCount / GUIDED_STEPS.length) * 100}%` }} />
        </div>
        <div className="guided-step-pills" role="tablist" aria-label="12 öğrenme adımı">
          {GUIDED_STEPS.map((s, idx) => {
            const complete = isStepComplete(s, progress)
            const active = idx === stepIndex
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={`Adım ${s.number}: ${s.title}`}
                className={`guided-step-dot ${active ? 'active' : ''} ${complete ? 'done' : ''}`}
                onClick={() => goTo(idx)}
              >
                {complete ? '✓' : s.number}
              </button>
            )
          })}
        </div>
      </header>

      {/* Aktif adim icerigi */}
      <div className="guided-body">
        <div className="guided-step-header">
          <span className="guided-kicker">
            ADIM {step.number} / {GUIDED_STEPS.length} · {step.shortTitle}
          </span>
          <h2>{step.title}</h2>
          <p className="guided-goal">{step.goal}</p>
        </div>

        {/* Sade anlatim */}
        <section className="guided-section">
          {step.explanation.map((para, i) => (
            <p key={i} className="guided-para">
              {para}
            </p>
          ))}
          <p className="guided-provenance">{step.provenanceNote}</p>
        </section>

        {/* Haritada vurgulanan bloklar */}
        <section className="guided-section">
          <div className="guided-label-row">
            <span className="guided-mini-label">Haritada Vurgulanan Bloklar</span>
            <button
              type="button"
              className="role-mini-link"
              onClick={() => onApplyMapFocus(step.suggestedView, step.suggestedPath)}
            >
              Haritayı odakla
            </button>
          </div>
          <div className="guided-focus-chips">
            {step.focusBlocks.map((bid) => {
              const b = getBlockById(bid)
              return (
                <button
                  key={bid}
                  type="button"
                  className="role-mini-link"
                  onClick={() => fw.selectBlock(bid, true)}
                  title="Bu bloğun detay kartını aç"
                >
                  {b?.shortName ?? bid}
                </button>
              )
            })}
          </div>
        </section>

        {/* Bunu Dene canli etkinligi */}
        <section className={`guided-try-box ${expDone ? 'done' : ''}`}>
          <div className="guided-label-row">
            <strong>Bunu Dene</strong>
            <span className={`guided-status-pill ${expDone ? 'done' : ''}`}>
              {expDone ? '✓ Tamamlandı' : 'Dene'}
            </span>
          </div>
          <p className="guided-try-text">{step.tryThis.instruction}</p>

          {/* Adima ozel dogrudan etkilesimli kontrol */}
          <div className="guided-try-control">
            {step.tryThis.control === 'cellVoltage' && (
              <label className="trace-slider">
                <span className="trace-slider-top">
                  <span>Hücre gerilimi</span>
                  <strong>
                    {inputs.cellVoltage_V.toFixed(2)} V ({snapshot.packVoltage_V.toFixed(1)} V paket)
                  </strong>
                </span>
                <input
                  type="range"
                  min={2.35}
                  max={4.3}
                  step={0.01}
                  value={inputs.cellVoltage_V}
                  onChange={(e) =>
                    onChangeInputs({ ...inputs, cellVoltage_V: Number(e.target.value), cellMax_V: undefined, cellMin_V: undefined })
                  }
                />
              </label>
            )}

            {step.tryThis.control === 'packCurrent' && (
              <label className="trace-slider">
                <span className="trace-slider-top">
                  <span>Paket akımı</span>
                  <strong>
                    {inputs.packCurrent_A.toFixed(0)} A{' '}
                    <small>{inputs.packCurrent_A < -0.5 ? '(şarj)' : inputs.packCurrent_A > 0.5 ? '(deşarj)' : '(boşta)'}</small>
                  </strong>
                </span>
                <input
                  type="range"
                  min={-110}
                  max={115}
                  step={1}
                  value={inputs.packCurrent_A}
                  onChange={(e) => onChangeInputs({ ...inputs, packCurrent_A: Number(e.target.value) })}
                />
              </label>
            )}

            {step.tryThis.control === 'dividerBottom' && (
              <div className="guided-control-stack">
                <label className="trace-slider">
                  <span className="trace-slider-top">
                    <span>Hücre gerilimi</span>
                    <strong>{inputs.cellVoltage_V.toFixed(2)} V</strong>
                  </span>
                  <input
                    type="range"
                    min={3.5}
                    max={4.25}
                    step={0.01}
                    value={inputs.cellVoltage_V}
                    onChange={(e) =>
                      onChangeInputs({ ...inputs, cellVoltage_V: Number(e.target.value), cellMax_V: undefined, cellMin_V: undefined })
                    }
                  />
                </label>
                <label className="trace-slider">
                  <span className="trace-slider-top">
                    <span>Bölücü R_alt (rapor: 62 kΩ)</span>
                    <strong>{(inputs.dividerBottom_Ohm / 1000).toFixed(0)} kΩ → {snapshot.dividerOut_V.toFixed(2)} V</strong>
                  </span>
                  <input
                    type="range"
                    min={45_000}
                    max={90_000}
                    step={1000}
                    value={inputs.dividerBottom_Ohm}
                    onChange={(e) => onChangeInputs({ ...inputs, dividerBottom_Ohm: Number(e.target.value) })}
                  />
                </label>
              </div>
            )}

            {step.tryThis.control === 'vddaAndOffset' && (
              <div className="guided-control-stack">
                <label className="trace-slider">
                  <span className="trace-slider-top">
                    <span>Gerçek VDDA</span>
                    <strong>{inputs.vdda_V.toFixed(2)} V</strong>
                  </span>
                  <input
                    type="range"
                    min={3.05}
                    max={3.35}
                    step={0.01}
                    value={inputs.vdda_V}
                    onChange={(e) => onChangeInputs({ ...inputs, packCurrent_A: 0, vdda_V: Number(e.target.value) })}
                  />
                </label>
                <label className="trace-checkbox">
                  <input
                    type="checkbox"
                    checked={inputs.useWrongVoltOffset}
                    onChange={(e) =>
                      onChangeInputs({ ...inputs, packCurrent_A: 0, useWrongVoltOffset: e.target.checked })
                    }
                  />
                  <span>Sabit 1,65 V ofset hatasını dene (Hata: {snapshot.currentError_A.toFixed(2)} A)</span>
                </label>
              </div>
            )}

            {step.tryThis.control === 'tempAndBlindSpot' && (
              <div className="guided-control-stack">
                <label className="trace-slider">
                  <span className="trace-slider-top">
                    <span>En sıcak hücre</span>
                    <strong>{inputs.trueMaxTemp_C.toFixed(1)} °C</strong>
                  </span>
                  <input
                    type="range"
                    min={25}
                    max={68}
                    step={0.5}
                    value={inputs.trueMaxTemp_C}
                    onChange={(e) => onChangeInputs({ ...inputs, packCurrent_A: 45, trueMaxTemp_C: Number(e.target.value) })}
                  />
                </label>
                <label className="trace-slider">
                  <span className="trace-slider-top">
                    <span>NTC kör nokta ΔT</span>
                    <strong>+{inputs.ntcBlindSpot_C.toFixed(1)} °C (NTC: {snapshot.ntcMeasured_C.toFixed(1)} °C)</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={inputs.ntcBlindSpot_C}
                    onChange={(e) => onChangeInputs({ ...inputs, ntcBlindSpot_C: Number(e.target.value) })}
                  />
                </label>
              </div>
            )}

            {step.tryThis.control === 'openComm' && (
              <button type="button" className="pack-pill active" onClick={() => onApplyMapFocus('comm')}>
                4. Haberleşme görünümünü aç
              </button>
            )}

            {step.tryThis.control === 'openTiming' && (
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => {
                    onMarkActionDone()
                    fw.openCodeFile('core/bms_tasks.c')
                  }}
                >
                  {'</>'} bms_tasks.c dosyasını aç
                </button>
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => {
                    onMarkActionDone()
                    onNavigateAdvanced('timing')
                  }}
                >
                  RTOS Zamanlama labına git →
                </button>
              </div>
            )}

            {step.tryThis.control === 'openFirmware' && (
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => {
                    onMarkActionDone()
                    fw.openCodeFile('core/bms_protect.c')
                  }}
                >
                  {'</>'} bms_protect.c aç
                </button>
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => {
                    onMarkActionDone()
                    onNavigateAdvanced('live')
                  }}
                >
                  Canlı Koşu (SIL) ekranına git →
                </button>
              </div>
            )}
          </div>

          {expDone && <p className="guided-success-note">{step.tryThis.successNote}</p>}
        </section>

        {/* 2-3 soruluk mini sinav */}
        <section className="guided-section">
          <div className="guided-label-row">
            <span className="guided-mini-label">Mini Sınav ({step.quiz.length} soru)</span>
            {quizDone && <span className="guided-status-pill done">✓ Hepsi doğru</span>}
          </div>

          <div className="guided-quiz-list">
            {step.quiz.map((q, qi) => {
              const chosen = progress.answeredQuiz[q.id]
              const answered = chosen !== undefined
              const isCorrect = chosen === q.correctIndex
              return (
                <div key={q.id} className="guided-quiz-card">
                  <p className="guided-quiz-q">
                    <strong>{qi + 1}.</strong> {q.prompt}
                  </p>
                  <div className="guided-quiz-opts">
                    {q.options.map((opt, oi) => {
                      const picked = chosen === oi
                      let cls = 'guided-opt'
                      if (picked && oi === q.correctIndex) cls += ' correct'
                      else if (picked && oi !== q.correctIndex) cls += ' wrong'
                      else if (answered && oi === q.correctIndex) cls += ' reveal-correct'
                      return (
                        <button
                          key={oi}
                          type="button"
                          className={cls}
                          onClick={() => onAnswerQuiz(q.id, oi)}
                        >
                          {opt}
                        </button>
                      )
                    })}
                  </div>
                  {answered && (
                    <p className={`guided-quiz-fb ${isCorrect ? 'ok' : 'err'}`}>
                      {isCorrect ? '✓ ' : '✕ '}
                      {q.explanation}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Ilgili kod / ders / ileri duzey linkleri */}
        {(step.codeFile || step.lesson || step.advancedView) && (
          <section className="guided-section">
            <span className="guided-mini-label">Derinleş: Kod &amp; Ders</span>
            <div className="detail-link-group">
              {step.codeFile && (
                <button type="button" className="pack-pill" onClick={() => fw.openCodeFile(step.codeFile!.path)}>
                  {'</>'} {step.codeFile.label}
                </button>
              )}
              {step.lesson && (
                <button type="button" className="pack-pill" onClick={() => fw.openLesson(step.lesson!.id)}>
                  📖 {step.lesson.label}
                </button>
              )}
              {step.advancedView && (
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => onNavigateAdvanced(step.advancedView!.view)}
                >
                  {step.advancedView.label} →
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Alt gezinme cubugu */}
      <footer className="guided-footer">
        <button type="button" className="pack-pill" disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          ← Önceki
        </button>
        <button
          type="button"
          className="role-mini-link"
          onClick={onResetProgress}
          title="Tüm adım ilerlemesini sıfırla"
        >
          Sıfırla
        </button>
        <button
          type="button"
          className={`pack-pill ${stepDone ? 'active' : ''}`}
          disabled={stepIndex >= GUIDED_STEPS.length - 1}
          onClick={() => goTo(stepIndex + 1)}
        >
          Sonraki →
        </button>
      </footer>
    </div>
  )
}
