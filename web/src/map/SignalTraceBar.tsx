import { CollapsibleBar } from '../components/CollapsibleBar'
import { InfoTip } from '../help/InfoTip'
import {
  DEFAULT_SIGNAL_INPUTS,
  type SignalInputs,
  type SignalPathKind,
  type SignalSnapshot,
  type SignalTraceStep,
} from './signalMath'

interface Props {
  path: SignalPathKind
  onChangePath: (p: SignalPathKind) => void
  inputs: SignalInputs
  onChangeInputs: (next: SignalInputs) => void
  snapshot: SignalSnapshot
  trace: readonly SignalTraceStep[]
  activeStepIndex: number
  onSelectStep: (idx: number) => void
  playing: boolean
  onTogglePlay: () => void
  liveSource: boolean
  hasLiveFrame: boolean
  onToggleLiveSource: (useLive: boolean) => void
  showStepStrip: boolean
}

const PATH_OPTIONS: { id: SignalPathKind; label: string; sub: string }[] = [
  { id: 'current', label: 'Akım yolu', sub: 'Şönt → AMC3302 → ADC → Koruma' },
  { id: 'voltage', label: 'Gerilim yolu', sub: 'Bölücü → AMC3311 → ADC → Koruma' },
  { id: 'temperature', label: 'Sıcaklık yolu', sub: 'Hücre → NTC → Slave → Koruma' },
]

interface QuickExperiment {
  label: string
  path: SignalPathKind
  patch: Partial<SignalInputs>
}

const EXPERIMENTS: readonly QuickExperiment[] = [
  {
    label: 'Normal 50 A deşarj',
    path: 'current',
    patch: { ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: 50, cellVoltage_V: 3.7, trueMaxTemp_C: 34, ntcBlindSpot_C: 1.5 },
  },
  {
    label: 'Şarj OC (−80 A > 72 A)',
    path: 'current',
    patch: { ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: -80, cellVoltage_V: 4.05 },
  },
  {
    label: 'VDDA 3,20 V ofset hatası',
    path: 'current',
    patch: { ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: 0, vdda_V: 3.2, useWrongVoltOffset: true },
  },
  {
    label: 'AMC3311 doyumu (80 kΩ)',
    path: 'voltage',
    patch: { ...DEFAULT_SIGNAL_INPUTS, cellVoltage_V: 4.2, dividerBottom_Ohm: 80_000 },
  },
  {
    label: 'NTC kör nokta (63 °C)',
    path: 'temperature',
    patch: { ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: 55, trueMaxTemp_C: 63, ntcBlindSpot_C: 6 },
  },
  {
    label: '100 A sigorta (donanım)',
    path: 'current',
    patch: { ...DEFAULT_SIGNAL_INPUTS, packCurrent_A: 108, cellVoltage_V: 3.5 },
  },
]

/**
 * Sinyal yolu adim oynaticisi ve canli etkilesimli deney kaydiricilari.
 * Kullanici bir degeri degistirince tum bloklardaki fiziksel -> analog -> ADC -> yazilim degerleri aninda guncellenir.
 */
export function SignalTraceBar({
  path,
  onChangePath,
  inputs,
  onChangeInputs,
  snapshot,
  trace,
  activeStepIndex,
  onSelectStep,
  playing,
  onTogglePlay,
  liveSource,
  hasLiveFrame,
  onToggleLiveSource,
  showStepStrip,
}: Props) {
  const activeStep = trace[activeStepIndex] ?? trace[0]

  return (
    <div className="trace-panel">
      {/* Adim adim sinyal akis seridi (Sinyal Yolu kipinde acik) */}
      {showStepStrip && (
        <div className="trace-card">
          <div className="trace-head">
            <div className="pack-pills" role="tablist" aria-label="Sinyal yolu seçimi">
              {PATH_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={path === opt.id}
                  className={`pack-pill ${path === opt.id ? 'active' : ''}`}
                  onClick={() => onChangePath(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="trace-player">
              <button
                type="button"
                className="pack-pill"
                onClick={() => onSelectStep((activeStepIndex - 1 + trace.length) % trace.length)}
              >
                ◀ Önceki
              </button>
              <button type="button" className={`pack-pill ${playing ? 'active-violet' : 'active'}`} onClick={onTogglePlay}>
                {playing ? '⏸ Duraklat' : '▶ Animasyonu oynat'}
              </button>
              <button
                type="button"
                className="pack-pill"
                onClick={() => onSelectStep((activeStepIndex + 1) % trace.length)}
              >
                Sonraki ▶
              </button>
            </div>
          </div>

          <ol className="trace-steps">
            {trace.map((step) => {
              const isCurrent = step.index === activeStepIndex
              return (
                <li key={`${step.blockId}-${step.index}`}>
                  <button
                    type="button"
                    className={`trace-step tone-${step.status} ${isCurrent ? 'current' : ''}`}
                    onClick={() => onSelectStep(step.index)}
                  >
                    <span className="trace-step-num">{step.index + 1}</span>
                    <span className="trace-step-title">{step.title}</span>
                    <strong className="trace-step-val">{step.valueText}</strong>
                  </button>
                </li>
              )
            })}
          </ol>

          {activeStep && (
            <div className={`trace-active-note tone-${activeStep.status}`}>
              <div className="trace-active-head">
                <strong>
                  Adım {activeStep.index + 1}/{trace.length}: {activeStep.title}
                </strong>
                <code className="trace-formula">{activeStep.formula}</code>
              </div>
              <p>{activeStep.note}</p>
            </div>
          )}
        </div>
      )}

      {/* Etkilesimli canli deger kaydiricilari: acilir-kapanir duzenli bar */}
      <CollapsibleBar
        title="Canlı Değerleri Dene"
        summary={`${inputs.packCurrent_A.toFixed(0)} A · ${inputs.cellVoltage_V.toFixed(2)} V · ${inputs.trueMaxTemp_C.toFixed(0)} °C · VDDA ${inputs.vdda_V.toFixed(2)} V`}
        defaultOpen={false}
        actions={
          <div className="pack-pills">
            <InfoTip
              title="Canlı sinyal simülatörü"
              text="Kaydırıcıları oynatınca ara rapordaki gerçek Denklem 1, şönt, bölücü, 12-bit ADC ve Tablo 2 koruma formülleri anlık hesaplanır."
              provenanceLabel="Ara rapor formülleri"
            />
            <button
              type="button"
              className={`pack-pill ${!liveSource ? 'active' : ''}`}
              onClick={() => onToggleLiveSource(false)}
            >
              Kaydırıcılar
            </button>
            <button
              type="button"
              className={`pack-pill ${liveSource ? 'active' : ''}`}
              disabled={!hasLiveFrame}
              title={hasLiveFrame ? 'İleri Düzey → Canlı Koşu verisini haritaya bağla' : 'Önce İleri Düzey → Canlı Koşu başlat'}
              onClick={() => onToggleLiveSource(true)}
            >
              {hasLiveFrame ? 'Canlı koşu' : 'Canlı (yok)'}
            </button>
          </div>
        }
      >
        <div className="trace-inner-stack">
          {/* Hazir tek tiklik deney senaryolari */}
          <div className="trace-presets">
            <span className="pack-muted">Hızlı dene:</span>
            {EXPERIMENTS.map((exp) => (
              <button
                key={exp.label}
                type="button"
                className="pack-pill"
                onClick={() => {
                  onToggleLiveSource(false)
                  onChangePath(exp.path)
                  onChangeInputs({ ...inputs, ...exp.patch, useWrongVoltOffset: exp.patch.useWrongVoltOffset ?? false })
                }}
              >
                {exp.label}
              </button>
            ))}
          </div>

          <div className="trace-sliders">
            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  Paket akımı <InfoTip termKey="OC" />
                </span>
                <strong>
                  {inputs.packCurrent_A.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} A{' '}
                  <small>{inputs.packCurrent_A < -0.5 ? '(şarj)' : inputs.packCurrent_A > 0.5 ? '(deşarj)' : '(boşta)'}</small>
                </strong>
              </span>
              <input
                type="range"
                min={-110}
                max={115}
                step={1}
                disabled={liveSource}
                value={inputs.packCurrent_A}
                onChange={(e) => onChangeInputs({ ...inputs, packCurrent_A: Number(e.target.value) })}
              />
            </label>

            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  Hücre gerilimi <InfoTip termKey="OV" />
                </span>
                <strong>
                  {inputs.cellVoltage_V.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} V{' '}
                  <small>({snapshot.packVoltage_V.toFixed(1)} V paket)</small>
                </strong>
              </span>
              <input
                type="range"
                min={2.35}
                max={4.3}
                step={0.01}
                disabled={liveSource}
                value={inputs.cellVoltage_V}
                onChange={(e) =>
                  onChangeInputs({ ...inputs, cellVoltage_V: Number(e.target.value), cellMax_V: undefined, cellMin_V: undefined })
                }
              />
            </label>

            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  En sıcak hücre <InfoTip termKey="OT" />
                </span>
                <strong>{inputs.trueMaxTemp_C.toFixed(1)} °C</strong>
              </span>
              <input
                type="range"
                min={-5}
                max={70}
                step={0.5}
                disabled={liveSource}
                value={inputs.trueMaxTemp_C}
                onChange={(e) => onChangeInputs({ ...inputs, trueMaxTemp_C: Number(e.target.value) })}
              />
            </label>

            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  NTC kör nokta ΔT <InfoTip termKey="DELTA_T" />
                </span>
                <strong>
                  +{inputs.ntcBlindSpot_C.toFixed(1)} °C <small>(NTC: {snapshot.ntcMeasured_C.toFixed(1)} °C)</small>
                </strong>
              </span>
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                disabled={liveSource}
                value={inputs.ntcBlindSpot_C}
                onChange={(e) => onChangeInputs({ ...inputs, ntcBlindSpot_C: Number(e.target.value) })}
              />
            </label>

            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  Gerçek VDDA <InfoTip termKey="VDDA" />
                </span>
                <strong>{inputs.vdda_V.toFixed(2)} V</strong>
              </span>
              <input
                type="range"
                min={3.05}
                max={3.4}
                step={0.01}
                disabled={liveSource}
                value={inputs.vdda_V}
                onChange={(e) => onChangeInputs({ ...inputs, vdda_V: Number(e.target.value) })}
              />
            </label>

            <label className="trace-slider">
              <span className="trace-slider-top">
                <span>
                  Bölücü R_alt <InfoTip termKey="DIVIDER" />
                </span>
                <strong>{(inputs.dividerBottom_Ohm / 1000).toFixed(0)} kΩ</strong>
              </span>
              <input
                type="range"
                min={40_000}
                max={90_000}
                step={1000}
                disabled={liveSource}
                value={inputs.dividerBottom_Ohm}
                onChange={(e) => onChangeInputs({ ...inputs, dividerBottom_Ohm: Number(e.target.value) })}
              />
            </label>
          </div>

          <label className="trace-checkbox">
            <input
              type="checkbox"
              checked={inputs.useWrongVoltOffset}
              onChange={(e) => onChangeInputs({ ...inputs, useWrongVoltOffset: e.target.checked })}
            />
            <span>
              Eğitim deneyi: Ofseti kod (2048) yerine sabit <strong>1,65 V</strong> olarak çıkar{' '}
              <span className="pack-muted">(VDDA 3,20 V iken −3,7 A sahte akım hatasını gösterir)</span>
            </span>
          </label>
        </div>
      </CollapsibleBar>
    </div>
  )
}
