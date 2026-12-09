import { useEffect, useMemo, useState } from 'react'
import { useFirmware } from '../../code/firmwareStore'
import { InfoTip } from '../../help/InfoTip'
import { sfx } from '../../sound'
import { PredictionBox } from '../PredictionBox'
import {
  COMPETENCY_LABELS,
  STAGE_LABELS,
  STAGE_STATE_LABELS,
  type CompetencyLevel,
  type LessonCatalogEntry,
  type LessonProgress,
  type PredictionChallenge,
  type PredictionOption,
  type ProgressStageKey,
  type StageState,
} from '../types'
import {
  computeAdcQuantization,
  computeTimerFrequency,
  createRingBuffer,
  getRingIndices,
  pushRingSample,
  runSarAdc,
  simulateGpioAtomicity,
} from './foundationsSim'
import { computePollingComparison } from './nvicSim'

export const FOUNDATION_LAB_IDS = new Set([
  'EMB-00.04',
  'EMB-00.05',
  'EMB-00.07',
  'EMB-00.08',
  'EMB-00.11',
  'EMB-00.12',
])

interface Props {
  entry: LessonCatalogEntry
  progress: LessonProgress
  onStepChange: (stepId: string, stepTitle: string) => void
  onSavePrediction: (
    challengeId: string,
    scenarioId: string,
    option: PredictionOption,
    observedSummary?: string,
  ) => void
  onSetStage: (stage: ProgressStageKey, next: StageState) => void
  onSetCompetency: (level: CompetencyLevel) => void
  onUpdateNotes: (notes: string) => void
  onOpenSystemMapFocus: (blocks: string[]) => void
  onOpenSandboxTiming: () => void
  onSelectLesson: (id: string) => void
}

const STAGE_OPTIONS: StageState[] = ['not_started', 'in_progress', 'done', 'needs_review']

const CHALLENGES: Record<string, PredictionChallenge> = {
  'EMB-00.04': {
    id: 'pred-adc-res',
    scenarioId: 'adc-quant',
    prompt: 'BMS akım ölçümünde ADC çözünürlüğü 12 bitten 8 bite düşürülürse hangi bilgi kaybolur?',
    contextHint: 'İpucu: 12 bit = 4096 adım (~60 mA/LSB); 8 bit = 256 adım.',
    recheckPrompt: 'Aşağıda çözünürlüğü 12 bit ile 8 bit arasında değiştirip BMS akım LSB değerini incele.',
    options: [
      {
        id: 'opt-lsb-coarse',
        label: 'Adım aralığı 16 kat kabalaşır (~953 mA/LSB); 1 A altındaki küçük akım değişimleri ve ofset kayması ayırt edilemez.',
        isCorrect: true,
        correctPart: 'Nicemleme adımının 2^(12−8) = 16 kat büyüdüğünü doğru hesapladın.',
        wrongPart: 'Hata yok.',
        explanation:
          '8 bitte aynı binary kod ~12,9 mV (~0,95 A) genişliğinde bir aralığı temsil eder; Coulomb sayımında hassasiyet kaybolur.',
      },
      {
        id: 'opt-cpu-analog',
        label: 'CPU analog gerilimi doğrudan okuduğu için çözünürlük değişse de doğruluk etkilenmez.',
        isCorrect: false,
        correctPart: 'Sonucun yazılımda işleneceğini biliyorsun.',
        wrongPart: 'CPU analog gerilimi doğrudan okuyamaz; yalnız ADC_DR’deki tam sayı kodu görür.',
        explanation:
          'CPU tamamen dijitaldir (0/1). ADC nicemleme sırasında kaybolan bilgi yazılımla geri getirilemez.',
        misconceptionId: 'M-ADC-01',
        misconceptionTitle: 'CPU’nun analog gerilimi doğrudan okuyabildiğinin sanılması',
      },
    ],
  },
  'EMB-00.05': {
    id: 'pred-sar-3bit',
    scenarioId: 'sar-3bit',
    prompt: '3 bitlik ideal SAR ADC (Vref = 3,30 V) girişine 2,50 V uygulandığında ilk karşılaştırma (MSB) kaç volt ile yapılır ve sonuç ne olur?',
    contextHint: 'İpucu: İlk adım Vref / 2 = 1,65 V denemesidir.',
    recheckPrompt: 'Aşağıdaki 3 bit SAR tablosunda 2,50 V girişini adım adım izle.',
    options: [
      {
        id: 'opt-sar-110',
        label: 'Önce 1,65 V (100) denenir, 2,50 ≥ 1,65 olduğu için MSB=1 olur; 3 adım sonunda kod 110 (6) bulunur.',
        isCorrect: true,
        correctPart: 'İkili arama mantığını (1,65 V → 2,475 V → 2,888 V) doğru uyguladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Adım 1: 2,50 ≥ 1,65 → 1; Adım 2: 2,50 ≥ 2,475 → 1; Adım 3: 2,50 < 2,8875 → 0. Sonuç: 110 (6). Bu işi CPU değil ADC içindeki karşılaştırıcı ve dahili DAC yapar.',
      },
      {
        id: 'opt-sar-cpu',
        label: 'CPU her biti bir if-else döngüsüyle tek tek hesaplar.',
        isCorrect: false,
        correctPart: 'İkili karar ağacı yapısını doğru sezdin.',
        wrongPart: 'Dönüşümü CPU değil, ADC’nin içindeki donanımsal SAR devresi (karşılaştırıcı + dahili DAC) gerçekleştirir.',
        explanation: 'CPU yalnızca dönüşüm bitince ADC_DR register’ındaki (veya DMA’nın RAM’e taşıdığı) hazır binary sonucu okur.',
        misconceptionId: 'M-ADC-02',
        misconceptionTitle: 'SAR dönüşümünün CPU tarafından hesaplandığının sanılması',
      },
    ],
  },
  'EMB-00.07': {
    id: 'pred-dma-target',
    scenarioId: 'dma-path',
    prompt: 'STM32’de ADC dönüşümü bittiğinde DMA ölçüm sonucunu fiziksel olarak nereden alıp nereye yazar?',
    contextHint: 'İpucu: DMA’nın açılımı "Direct Memory Access"tir.',
    recheckPrompt: 'Aşağıdaki veri yolunda DMA açık ve kapalı durumları karşılaştır.',
    options: [
      {
        id: 'opt-dma-ram',
        label: 'ADC_DR register’ından okuyup doğrudan RAM’deki diziye (s_dma) yazar; CPU daha sonra RAM’den okur.',
        isCorrect: true,
        correctPart: 'DMA’nın CPU’yu aradan çıkararak çevre birimi → RAM aktarımı yaptığını doğru bildin.',
        wrongPart: 'Hata yok.',
        explanation: 'Doğru yol: ADC → ADC_DR → DMA → RAM (s_dma) → CPU. Bu sayede 2727 örnek toplanırken CPU serbest kalır.',
      },
      {
        id: 'opt-dma-cpu',
        label: 'ADC_DR’den okuyup doğrudan CPU register’larına yazar.',
        isCorrect: false,
        correctPart: 'Verinin ADC_DR’den çıktığını doğru bildin.',
        wrongPart: 'DMA veriyi CPU’ya değil RAM’e yazar; CPU’ya yazsaydı CPU her örnekte kesilmek zorunda kalırdı.',
        explanation: 'DMA yalnızca bellek (RAM) ve çevre birimleri arasında taşır; blok tamamlanınca NVIC üzerinden CPU’ya haber verir.',
        misconceptionId: 'M-DMA-01',
        misconceptionTitle: 'DMA’nın veriyi doğrudan CPU’ya yazdığının sanılması',
      },
    ],
  },
  'EMB-00.08': {
    id: 'pred-ring-full',
    scenarioId: 'ring-5',
    prompt: '5 elemanlı bir dairesel tampon (currentSamples[5]) tamamen dolduktan sonra 6. ölçüm geldiğinde ne olur?',
    contextHint: 'İpucu: writeIdx = (writeIdx + 1) % 5.',
    recheckPrompt: 'Aşağıdaki 5 elemanlı tampona 6 kez "Örnek Ekle" diyerek üzerine yazılan indeksi gör.',
    options: [
      {
        id: 'opt-wrap',
        label: 'Yazma indeksi modulo (%) ile 0’a döner ve en eski ölçümün üzerine yazar; RAM sonsuza kadar büyümez.',
        isCorrect: true,
        correctPart: 'Sabit RAM maliyeti ve dairesel indeks dönüşünü doğru anladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Sürekli BMS ölçümünde bellek sınırlıdır. Dairesel tampon ve ping-pong (çift tampon) sayesinde RAM hiç dolmaz; yeter ki CPU eski yarıyı DMA dönmeden işlesin.',
      },
      {
        id: 'opt-grow',
        label: 'Dizi RAM içinde otomatik genişleyerek 6., 7., ... elemanları ekler.',
        isCorrect: false,
        correctPart: 'Yeni ölçümlerin sürekli geldiğini doğru gördün.',
        wrongPart: 'C dizileri sabit boyutludur; sürekli ölçümde dizi büyümez, en eski verinin üzerine yazılır.',
        explanation: '272,7 kSPS hızında dizi büyüseydi STM32’nin 128 KB RAM’i saniyenin dörtte birinde dolardı.',
        misconceptionId: 'M-BUFFER-01',
        misconceptionTitle: 'Sürekli ADC ölçümünde dizinin sonsuza kadar büyüdüğünün sanılması',
      },
    ],
  },
  'EMB-00.11': {
    id: 'pred-timer-arr',
    scenarioId: 'timer-arr',
    prompt: 'Yukarı sayan bir STM32 Timer’da f_TIM sabitken ARR değeri iki katına çıkarılırsa (yaklaşık olarak) olay/tetikleme frekansı nasıl değişir?',
    contextHint: 'İpucu: f_update = f_TIM / ((PSC + 1) × (ARR + 1)).',
    recheckPrompt: 'Aşağıdaki ARR kaydırıcısını artırıp olay frekansı ve periyodunu gözlemle.',
    options: [
      {
        id: 'opt-half',
        label: 'Sayıcı taşmak için iki kat daha uzun sayar; olay frekansı yaklaşık yarıya düşer, periyot iki katına çıkar.',
        isCorrect: true,
        correctPart: 'ARR ile frekans arasındaki ters orantıyı doğru kurdun.',
        wrongPart: 'Hata yok.',
        explanation: 'CNT 0’dan ARR’ye kadar donanım saatiyle (CPU müdahalesi olmadan) sayar. Büyük ARR = daha seyrek Update Event.',
      },
      {
        id: 'opt-cpu-cnt',
        label: 'CPU her saat darbesinde CNT++ yaptığı için ARR büyüyünce CPU yavaşlar.',
        isCorrect: false,
        correctPart: 'ARR’nin sayma üst sınırı olduğunu doğru bildin.',
        wrongPart: 'Timer’ın sayımını CPU yazılımla değil, donanımsal sayıcı devresi saat darbesiyle bağımsız yapar.',
        explanation: 'TIM2 arka planda donanımla sayar ve TRGO üzerinden ADC’yi CPU’yu hiç uyandırmadan tetikler.',
        misconceptionId: 'M-TIMER-01',
        misconceptionTitle: 'Timer sayımının CPU tarafından yazılımla yapıldığının sanılması',
      },
    ],
  },
  'EMB-00.12': {
    id: 'pred-gpio-bsrr',
    scenarioId: 'gpio-race',
    prompt: 'Ana program `GPIOA->ODR |= (1U << 5)` ile LED’i açarken, tam o sırada bir kesme (ISR) aynı porttaki Pin 6’yı (kontaktör/çıkış) 0 yapıyor. ODR |= ile BSRR arasındaki fark nedir?',
    contextHint: 'İpucu: ODR |= üç adımdır (Oku → Değiştir → Yaz); BSRR tek yazma komutudur.',
    recheckPrompt: 'Aşağıdaki yarış durumu deneyinde iki yöntemi yan yana çalıştır.',
    options: [
      {
        id: 'opt-bsrr-safe',
        label: 'ODR |= eski okuduğu değeri geri yazarak ISR’nin Pin 6=0 komutunu ezebilir; BSRR tek atomik yazmayla yalnız hedef biti değiştirir.',
        isCorrect: true,
        correctPart: 'Read-Modify-Write yarış riskini ve BSRR’nin donanımsal atomikliğini doğru ayırt ettin.',
        wrongPart: 'Hata yok.',
        explanation: 'HAL_GPIO_WritePin arka planda ODR |= değil BSRR kullanır; böylece aynı porttaki başka pinleri değiştiren ISR ile çakışmaz.',
      },
      {
        id: 'opt-same',
        label: 'İkisi de aynı GPIOA portuna yazdığı için eşzamanlılık açısından tamamen eşdeğerdir.',
        isCorrect: false,
        correctPart: 'İkisinin de sonunda Pin 5’i 1 yaptığını doğru gördün.',
        wrongPart: 'ODR |= kesilebilen 3 komutlu oku-değiştir-yaz işlemidir; araya giren ISR’nin yazdığı biti silebilir.',
        explanation: 'BSRR register’ında 0 yazılan bitlere donanım hiç dokunmaz; tek komutla atomik set/reset sağlar.',
        misconceptionId: 'M-REG-01',
        misconceptionTitle: 'ODR |= ile BSRR / HAL_GPIO_WritePin’in atomiklikte eşdeğer sanılması',
      },
    ],
  },
}

const PROBLEMS: Record<string, { title: string; without: string; solution: string }> = {
  'EMB-00.04': {
    title: 'Önce Problem: ADC olmasaydı CPU şönt gerilimini nasıl okurdu?',
    without:
      'CPU yalnızca 0 ve 1 (dijital) anlar. ADC olmasaydı AMC3302 çıkışındaki 1,65 V (0 A) ile 2,33 V (50 A) arasındaki farkı işlemci hiç algılayamaz, BMS akımı ölçemezdi.',
    solution:
      '12 bit ADC, 0–3,3 V aralığını 4096 basamağa böler (LSB ≈ 0,806 mV → akımda ≈ 60 mA). Aynı binary kodun dar bir analog aralığı temsil ettiğini aşağıda dene.',
  },
  'EMB-00.05': {
    title: 'Önce Problem: ADC analog gerilimi tek adımda mı yoksa karşılaştırarak mı bulur?',
    without:
      '4096 adet ayrı fiziksel karşılaştırıcı (Flash ADC) koymak çip alanını ve güç tüketimini aşırı büyütürdü; 0’dan 4095’e tek tek saymak ise çok yavaş kalırdı.',
    solution:
      'SAR ADC ikili arama (binary search) yapar: 12 bitlik sonucu yalnız 12 karşılaştırma adımında, CPU’yu hiç yormadan dahili DAC + tek karşılaştırıcı ile bulur.',
  },
  'EMB-00.07': {
    title: 'Önce Problem: DMA olmasaydı 272 727 örnek/s veriyi RAM’e kim taşırdı?',
    without:
      'DMA olmadan her 3,67 µs’de bir CPU’nun kendisi ADC_DR’yi okuyup RAM’e yazmak zorunda kalırdı. CPU veri hamallığı yaparken koruma ve SOC algoritmaları çalışamazdı.',
    solution:
      'DMA, ADC_DR → RAM veri yolunu donanım seviyesinde devralır. CPU’ya değil RAM’e (s_dma) yazar; 2727 örnek dolunca tek kesme ile CPU’ya haber verir.',
  },
  'EMB-00.08': {
    title: 'Önce Problem: Sürekli 272,7 kSPS ölçüm alınırken RAM neden dolmuyor?',
    without:
      'Her yeni ölçümü yeni bir RAM adresine yazsaydın STM32’nin 128 KB RAM’i ~0,23 saniyede taşardı. Tek tampon kullansaydın da CPU okurken DMA üzerine yazıp bloğu bozardı.',
    solution:
      'Dairesel tampon modulo (%) ile başa döner; Double Buffering (ping-pong) ise DMA bir yarıya yazarken CPU’nun diğer tamamlanmış yarıyı güvenle işlemesini sağlar.',
  },
  'EMB-00.11': {
    title: 'Önce Problem: ADC’yi Timer yerine yazılımla (while/delay) tetikleseydik ne olurdu?',
    without:
      'Yazılım gecikmesi kesmeler ve görev geçişleriyle kayar (jitter); örnekleme aralığı düzensizleşir, Coulomb yük integrali ve akım dalgalanma (RMS) ölçümü bozulur.',
    solution:
      'TIM2 donanım sayıcısı PSC ve ARR ile sabit saat darbesinden tam aralıklı TRGO tetiği üretir (F446: 90 MHz / 330 = 272 727 Hz; F401: 84 MHz / 308 = 272 727 Hz).',
  },
  'EMB-00.12': {
    title: 'Önce Problem: Register ve HAL neden var; doğrudan ODR |= yazmak neden riskli?',
    without:
      'Bellek eşlemeli register’lar olmasaydı C kodu silikon pinlere hiç hükmedemezdi. BSRR atomikliği olmasaydı da aynı porttaki pinleri yöneten ana kod ile ISR birbirinin bitini ezerdi.',
    solution:
      'HAL fonksiyonları arka planda donanım register’larına (ör. atomik GPIOA->BSRR) yazar; yazılımı hem okunabilir hem kesme-güvenli kılar.',
  },
}

export function FoundationsLabView({
  entry,
  progress,
  onStepChange,
  onSavePrediction,
  onSetStage,
  onSetCompetency,
  onUpdateNotes,
  onOpenSystemMapFocus,
  onOpenSandboxTiming,
  onSelectLesson,
}: Props) {
  const fw = useFirmware()
  const [expRun, setExpRun] = useState(false)

  // EMB-00.04 ADC state
  const [adcVin, setAdcVin] = useState(2.33)
  const [adcBits, setAdcBits] = useState<number>(12)

  // EMB-00.05 SAR state
  const [sarVin, setSarVin] = useState(2.5)
  const [sarBits, setSarBits] = useState<3 | 12>(3)

  // EMB-00.07 DMA state
  const [dmaRateHz, setDmaRateHz] = useState(272_727)
  const [dmaBlockLen, setDmaBlockLen] = useState(2727)

  // EMB-00.08 Ring & Ping-pong state
  const [ring, setRing] = useState(() => createRingBuffer(5))
  const [nextSampleVal, setNextSampleVal] = useState(2048)
  const [pingPongHalf, setPingPongHalf] = useState<0 | 1>(0)
  const [pingPongOverrun, setPingPongOverrun] = useState(false)

  // EMB-00.11 Timer state
  const [timClkHz, setTimClkHz] = useState(90_000_000)
  const [timPsc, setTimPsc] = useState(0)
  const [timArr, setTimArr] = useState(329)
  const [demoCnt, setDemoCnt] = useState(0)
  const [demoUpdateCount, setDemoUpdateCount] = useState(0)

  // EMB-00.12 Register state
  const [odrMask, setOdrMask] = useState(0x0040) // Pin 6 = 1, Pin 5 = 0
  const [raceMethod, setRaceMethod] = useState<'odr_rmw' | 'bsrr_atomic'>('odr_rmw')

  useEffect(() => {
    onStepChange(`lab-${entry.id}`, entry.title)
  }, [entry.id, entry.title, onStepChange])

  const challenge = CHALLENGES[entry.id]
  const problem = PROBLEMS[entry.id]

  const adcRes = useMemo(() => computeAdcQuantization(adcVin, adcBits, 3.3), [adcVin, adcBits])
  const sarRes = useMemo(() => runSarAdc(sarVin, sarBits, 3.3), [sarVin, sarBits])
  const dmaMetrics = useMemo(() => computePollingComparison(dmaRateHz, dmaBlockLen), [dmaRateHz, dmaBlockLen])
  const ringIdx = useMemo(() => getRingIndices(ring), [ring])
  const timRes = useMemo(() => computeTimerFrequency(timClkHz, timPsc, timArr), [timClkHz, timPsc, timArr])
  const raceRes = useMemo(() => simulateGpioAtomicity(raceMethod), [raceMethod])

  const observedSummary =
    entry.id === 'EMB-00.04'
      ? `${adcRes.bits} bit: LSB = ${(adcRes.lsbV * 1000).toFixed(2)} mV (~${adcRes.bmsCurrentLsbMa.toFixed(0)} mA), kod = ${adcRes.code} (${adcRes.binary}).`
      : entry.id === 'EMB-00.05'
        ? `${sarRes.bits} bit SAR (${sarRes.vin.toFixed(2)} V): kod ${sarRes.finalBinary} (${sarRes.finalCode}), DAC=${sarRes.finalDacV.toFixed(3)} V.`
        : entry.id === 'EMB-00.07'
          ? `DMA yolu: ADC → ADC_DR → DMA → RAM (s_dma) → CPU (${dmaMetrics.dmaIrqCountPerSec} IRQ/s, ~%${dmaMetrics.dmaBlockIrqPct.toFixed(1)} yük).`
          : entry.id === 'EMB-00.08'
            ? `Toplam yazılan: ${ring.totalWritten}, writeIdx=${ring.writeIdx}, son indeks=${ringIdx.latestIdx ?? 'yok'}.`
            : entry.id === 'EMB-00.11'
              ? `f_update = ${timRes.updateHz.toFixed(1)} Hz, 2727 örnek bloğu = ${timRes.block2727Ms.toFixed(3)} ms.`
              : raceRes.explanation

  return (
    <div className="edu-lesson-view">
      <header className="edu-lesson-header">
        <div className="edu-badges-row">
          <span className="edu-id-chip">{entry.id}</span>
          <span className="edu-pill-tag edu-pill-blue">İdeal / Kavramsal Laboratuvar · Gerçek kart ölçümü değildir</span>
          <span className="edu-pill-tag edu-pill-muted">{entry.module}</span>
        </div>
        <h1>
          {entry.title} <span className="edu-title-en">{entry.titleEn}</span>
        </h1>
        <p className="edu-lead">{entry.summary}</p>
      </header>

      {/* Once Problem */}
      {problem && (
        <section className="edu-card">
          <span className="edu-pill-tag edu-pill-warn">Önce Problem · Bu Olmasaydı Ne Olurdu?</span>
          <h2>{problem.title}</h2>
          <p className="edu-body-text">{problem.without}</p>
          <div className="edu-solution-strip">
            <strong>Çözümün özü:</strong> {problem.solution}
          </div>
        </section>
      )}

      {/* Deney oncesi tahmin */}
      {challenge && (
        <section className="edu-card">
          <PredictionBox
            key={challenge.id}
            challenge={challenge}
            savedRecord={progress.predictions[challenge.id]}
            experimentRun={expRun}
            observedSummary={observedSummary}
            onSavePrediction={(opt) => onSavePrediction(challenge.id, challenge.scenarioId, opt, observedSummary)}
            onRunExperiment={() => {
              setExpRun(true)
              sfx.enabled()
            }}
          />
        </section>
      )}

      {/* ==================== DERS OZEL INTERAKTIF DENEY ==================== */}
      <section className="edu-card">
        {/* EMB-00.04: ADC ve Nicemleme */}
        {entry.id === 'EMB-00.04' && (
          <>
            <div className="edu-card-head">
              <h2>İnteraktif ADC ve Nicemleme Deneyi (0–3,30 V)</h2>
              <div className="pack-pills">
                {[3, 6, 8, 10, 12].map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={`pack-pill ${adcBits === b ? 'active' : ''}`}
                    onClick={() => {
                      setAdcBits(b)
                      setExpRun(true)
                    }}
                  >
                    {b} bit
                  </button>
                ))}
              </div>
            </div>
            <label className="edu-slider-field">
              <span>
                Analog Giriş Gerilimi (AMC3302 çıkışı): <strong>{adcVin.toFixed(3)} V</strong>{' '}
                <small>(0 A = 1,650 V · +50 A = 2,327 V)</small>
              </span>
              <input
                type="range"
                min={0}
                max={3.3}
                step={0.005}
                value={adcVin}
                onChange={(e) => {
                  setAdcVin(Number(e.target.value))
                  setExpRun(true)
                }}
              />
            </label>
            <div className="edu-inspect-grid">
              <div className="edu-inspect-card">
                <h4>ADC_DR &amp; Binary</h4>
                <dl className="edu-kv">
                  <dt>Ham ADC kodu</dt>
                  <dd className="edu-mono">{adcRes.code} / {adcRes.maxCode}</dd>
                  <dt>Binary</dt>
                  <dd className="edu-mono">0b{adcRes.binary}</dd>
                  <dt>LSB adımı</dt>
                  <dd className="edu-mono">{(adcRes.lsbV * 1000).toFixed(3)} mV</dd>
                </dl>
              </div>
              <div className="edu-inspect-card">
                <h4>Nicemleme Hatası</h4>
                <dl className="edu-kv">
                  <dt>Hesaplanan gerilim</dt>
                  <dd className="edu-mono">{adcRes.reconstructedV.toFixed(4)} V</dd>
                  <dt>Nicemleme hatası</dt>
                  <dd className="edu-mono">{adcRes.errorMv.toFixed(2)} mV</dd>
                  <dt>Aynı koda düşen aralık</dt>
                  <dd className="edu-mono">
                    {adcRes.sameCodeRangeV[0].toFixed(3)}–{adcRes.sameCodeRangeV[1].toFixed(3)} V
                  </dd>
                </dl>
              </div>
              <div className="edu-inspect-card">
                <h4>BMS Akım Karşılığı (13,53 mV/A)</h4>
                <dl className="edu-kv">
                  <dt>1 LSB akım adımı</dt>
                  <dd className="edu-mono">~{adcRes.bmsCurrentLsbMa.toFixed(1)} mA</dd>
                  <dt>Kademe sayısı</dt>
                  <dd className="edu-mono">{adcRes.levels}</dd>
                </dl>
                <p className="edu-muted-line">
                  8 bite düşürdüğünde 1 LSB’nin ~953 mA’e sıçradığını, 12 bitte ~60 mA olduğunu gör.
                </p>
              </div>
            </div>
          </>
        )}

        {/* EMB-00.05: SAR ADC */}
        {entry.id === 'EMB-00.05' && (
          <>
            <div className="edu-card-head">
              <h2>Adım Adım SAR ADC İkili Arama (Karşılaştırıcı + Dahili DAC)</h2>
              <div className="pack-pills">
                <button
                  type="button"
                  className={`pack-pill ${sarBits === 3 ? 'active' : ''}`}
                  onClick={() => {
                    setSarBits(3)
                    setExpRun(true)
                  }}
                >
                  3 bit (Öğretim)
                </button>
                <button
                  type="button"
                  className={`pack-pill ${sarBits === 12 ? 'active' : ''}`}
                  onClick={() => {
                    setSarBits(12)
                    setExpRun(true)
                  }}
                >
                  12 bit (STM32)
                </button>
              </div>
            </div>
            <label className="edu-slider-field">
              <span>
                Giriş Gerilimi (Vin): <strong>{sarVin.toFixed(2)} V</strong> <small>(Vref = 3,30 V)</small>
              </span>
              <input
                type="range"
                min={0}
                max={3.3}
                step={0.05}
                value={sarVin}
                onChange={(e) => {
                  setSarVin(Number(e.target.value))
                  setExpRun(true)
                }}
              />
            </label>
            <div className="edu-kpi-row">
              <span>
                Sonuç Binary: <strong className="edu-mono">0b{sarRes.finalBinary}</strong>
              </span>
              <span>
                Ondalık Kod: <strong className="edu-mono">{sarRes.finalCode}</strong>
              </span>
              <span>
                Son DAC Gerilimi: <strong className="edu-mono">{sarRes.finalDacV.toFixed(4)} V</strong>
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="timing-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Adım</th>
                    <th>Bit</th>
                    <th>Denenen Kod</th>
                    <th>Dahili DAC (V)</th>
                    <th>Karşılaştırıcı (Vin ≥ DAC)</th>
                    <th>Karar</th>
                    <th>Kalan Aralık (V)</th>
                  </tr>
                </thead>
                <tbody>
                  {sarRes.steps.map((st) => (
                    <tr key={st.step}>
                      <td>{st.step}</td>
                      <td>B{st.bitIndex}</td>
                      <td className="edu-mono">{st.trialBinary}</td>
                      <td className="edu-mono">{st.dacV.toFixed(4)}</td>
                      <td>{st.comparatorHigh ? 'EVET (Vin ≥ DAC)' : 'HAYIR (Vin < DAC)'}</td>
                      <td className="edu-mono">
                        <strong>{st.decidedBit}</strong>
                      </td>
                      <td className="edu-mono">
                        [{st.rangeLowV.toFixed(3)}, {st.rangeHighV.toFixed(3)}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* EMB-00.07: DMA */}
        {entry.id === 'EMB-00.07' && (
          <>
            <h2>Veri Yolu Karşılaştırması: DMA Yok vs DMA Var</h2>
            <div className="edu-problem-solution-grid">
              <div className="edu-callout-problem">
                <div className="edu-callout-label">DMA Yok (CPU taşıyor)</div>
                <p className="edu-mono">ADC → ADC_DR → CPU → RAM</p>
                <p>CPU her 3,67 µs’de bir durup tek bir 16-bit veriyi taşımak zorunda kalır.</p>
              </div>
              <div className="edu-callout-solution">
                <div className="edu-callout-label">DMA Var (Doğru BMS Yolu)</div>
                <p className="edu-mono">ADC → ADC_DR → DMA → RAM (s_dma) → CPU</p>
                <p>DMA veriyi CPU’ya değil RAM’e yazar; CPU blok bitince (10 ms) toplu işler.</p>
              </div>
            </div>
            <div className="edu-controls-grid">
              <label className="edu-slider-field">
                <span>
                  Örnekleme Hızı: <strong>{dmaRateHz.toLocaleString('tr-TR')} Hz</strong>
                </span>
                <input
                  type="range"
                  min={20_000}
                  max={300_000}
                  step={5000}
                  value={dmaRateHz}
                  onChange={(e) => {
                    setDmaRateHz(Number(e.target.value))
                    setExpRun(true)
                  }}
                />
              </label>
              <label className="edu-slider-field">
                <span>
                  Tampon Uzunluğu: <strong>{dmaBlockLen} örnek</strong>{' '}
                  <small>({(dmaBlockLen * 2).toLocaleString('tr-TR')} B / kanal)</small>
                </span>
                <input
                  type="range"
                  min={100}
                  max={4000}
                  step={100}
                  value={dmaBlockLen}
                  onChange={(e) => {
                    setDmaBlockLen(Number(e.target.value))
                    setExpRun(true)
                  }}
                />
              </label>
            </div>
            <div className="edu-compare-grid">
              <div className="edu-compare-item bad">
                <strong>Polling</strong>
                <span className="edu-num">~%{dmaMetrics.pollingBusyWaitPct.toFixed(0)} CPU bekleme</span>
                <p className="edu-muted-line">BMS algoritmalarına kalan: {dmaMetrics.pollingFreeForBmsMs.toFixed(2)} ms</p>
              </div>
              <div className="edu-compare-item warn">
                <strong>Örnek-Başı ISR</strong>
                <span className="edu-num">
                  {dmaMetrics.perSampleIrqCountPerSec.toLocaleString('tr-TR')} IRQ/s (~%
                  {Math.min(100, dmaMetrics.perSampleIrqPct).toFixed(0)})
                </span>
                <p className="edu-muted-line">Kavramsal 2,2 µs/ISR yükü</p>
              </div>
              <div className="edu-compare-item ok">
                <strong>DMA Blok Aktarımı</strong>
                <span className="edu-num">
                  {dmaMetrics.dmaIrqCountPerSec} IRQ/s (~%{dmaMetrics.dmaBlockIrqPct.toFixed(1)})
                </span>
                <p className="edu-muted-line">Serbest CPU: {dmaMetrics.cpuFreeForBmsMs.toFixed(2)} ms / blok</p>
              </div>
            </div>
          </>
        )}

        {/* EMB-00.08: Circular Buffer & Ping-Pong */}
        {entry.id === 'EMB-00.08' && (
          <>
            <div className="edu-card-head">
              <h2>A. 5 Elemanlı Dairesel Tampon: <code>uint16_t currentSamples[5]</code></h2>
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => {
                    setRing((r) => pushRingSample(r, nextSampleVal))
                    setNextSampleVal((v) => (v + 137) % 4096)
                    setExpRun(true)
                  }}
                >
                  + Örnek Ekle ({nextSampleVal})
                </button>
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => {
                    setRing(createRingBuffer(5))
                    setNextSampleVal(2048)
                  }}
                >
                  Sıfırla
                </button>
              </div>
            </div>

            {!ringIdx.hasData && (
              <p className="edu-err-line">
                Tampon boş (count = 0): En az bir ölçüm alınmadan son ölçüm indeksi okunamaz!
              </p>
            )}

            <div className="edu-chain-flow">
              {ring.slots.map((val, i) => {
                const isWrite = i === ring.writeIdx
                const isLatest = i === ringIdx.latestIdx
                const isOldest = i === ringIdx.oldestIdx
                return (
                  <div key={i} className={`edu-chain-node ${isLatest ? 'lit' : ''}`}>
                    <span className="edu-node-kicker">İndeks [{i}]</span>
                    <strong className="edu-mono">{val === null ? '— (boş)' : val}</strong>
                    <small>
                      {isWrite ? '← Yazma (writeIdx) ' : ''}
                      {isLatest ? '★ En yeni ' : ''}
                      {isOldest ? 'En eski' : ''}
                    </small>
                  </div>
                )
              })}
            </div>

            <div className="edu-kpi-row">
              <span>
                writeIdx: <strong className="edu-mono">{ring.writeIdx}</strong>
              </span>
              <span>
                En yeni indeks <code>(writeIdx + 4) % 5</code>:{' '}
                <strong className="edu-mono">{ringIdx.latestIdx ?? 'geçersiz'}</strong>
              </span>
              <span>
                Üzerine yazılan son değer:{' '}
                <strong className="edu-mono">{ring.lastOverwritten ?? 'henüz yok'}</strong>
              </span>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--hair)', width: '100%' }} />
            <div className="edu-card-head">
              <h3>B. BMS Ping-Pong Tamponu (2 × 2727 örnek = s_dma)</h3>
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => setPingPongHalf((h) => (h === 0 ? 1 : 0))}
                >
                  {pingPongHalf === 0 ? 'HT Kesmesi → 2. Yarıya Geç' : 'TC Kesmesi → 1. Yarıya Dön'}
                </button>
                <label className="edu-check-field">
                  <input
                    type="checkbox"
                    checked={pingPongOverrun}
                    onChange={(e) => setPingPongOverrun(e.target.checked)}
                  />
                  <span>CPU gecikmesi / taşma simüle et</span>
                </label>
              </div>
            </div>
            <div className="edu-problem-solution-grid">
              <div className={pingPongHalf === 0 ? 'edu-callout-solution' : pingPongOverrun ? 'edu-callout-problem' : 'edu-callout-solution'}>
                <div className="edu-callout-label">Yarı 0: &amp;s_dma[0 .. 5453]</div>
                <p>
                  {pingPongHalf === 0
                    ? 'DMA ŞU AN YAZIYOR (2727 örnek çifti)...'
                    : pingPongOverrun
                      ? 'ÇAKIŞMA! CPU hâlâ okurken DMA başa dönüp üzerine yazmaya başladı!'
                      : 'CPU GÜVENLE İŞLİYOR (bms_adc_on_block).'}
                </p>
              </div>
              <div className={pingPongHalf === 1 ? 'edu-callout-solution' : pingPongOverrun ? 'edu-callout-problem' : 'edu-callout-solution'}>
                <div className="edu-callout-label">Yarı 1: &amp;s_dma[5454 .. 10907]</div>
                <p>
                  {pingPongHalf === 1
                    ? 'DMA ŞU AN YAZIYOR (2727 örnek çifti)...'
                    : pingPongOverrun
                      ? 'ÇAKIŞMA! CPU geciktiği için bu yarı kaçırıldı!'
                      : 'CPU GÜVENLE İŞLİYOR (bms_adc_on_block).'}
                </p>
              </div>
            </div>
          </>
        )}

        {/* EMB-00.11: Timer PSC/ARR/CNT */}
        {entry.id === 'EMB-00.11' && (
          <>
            <div className="edu-card-head">
              <h2>TIM2 Hesaplayıcı: <code>f_update = f_TIM / ((PSC + 1) × (ARR + 1))</code></h2>
              <div className="pack-pills">
                <button
                  type="button"
                  className="pack-pill active"
                  onClick={() => {
                    setTimClkHz(90_000_000)
                    setTimPsc(0)
                    setTimArr(329)
                    setExpRun(true)
                  }}
                >
                  F446RE (90 MHz, ARR 329)
                </button>
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => {
                    setTimClkHz(84_000_000)
                    setTimPsc(0)
                    setTimArr(307)
                    setExpRun(true)
                  }}
                >
                  F401RE (84 MHz, ARR 307)
                </button>
              </div>
            </div>
            <div className="edu-controls-grid">
              <label className="edu-slider-field">
                <span>
                  PSC (Prescaler): <strong>{timPsc}</strong> <small>(bölücü: {timPsc + 1})</small>
                </span>
                <input
                  type="range"
                  min={0}
                  max={15}
                  value={timPsc}
                  onChange={(e) => {
                    setTimPsc(Number(e.target.value))
                    setExpRun(true)
                  }}
                />
              </label>
              <label className="edu-slider-field">
                <span>
                  ARR (Auto-Reload): <strong>{timArr}</strong> <small>(adım: {timArr + 1})</small>
                </span>
                <input
                  type="range"
                  min={50}
                  max={1000}
                  value={timArr}
                  onChange={(e) => {
                    setTimArr(Number(e.target.value))
                    setExpRun(true)
                  }}
                />
              </label>
            </div>
            <div className="edu-kpi-row">
              <span>
                Sayaç hızı: <strong className="edu-mono">{(timRes.counterHz / 1e6).toFixed(2)} MHz</strong>
              </span>
              <span>
                TRGO / Olay frekansı: <strong className="edu-mono">{timRes.updateHz.toFixed(2)} Hz</strong>
              </span>
              <span>
                Örnek periyodu: <strong className="edu-mono">{timRes.periodUs.toFixed(3)} µs</strong>
              </span>
              <span>
                2727 örnek bloğu: <strong className="edu-mono">{timRes.block2727Ms.toFixed(4)} ms</strong>
              </span>
            </div>
            {timRes.driftBurstPeriodS && (
              <div className="edu-callout-problem">
                <div className="edu-callout-label">BMS Kayma Bulgusu (Ders 06)</div>
                <p>
                  2727 örneklik blok <strong>{timRes.block2727Ms.toFixed(4)} ms</strong> sürerken <code>measure</code>{' '}
                  görevi 10,000 ms periyotludur. Bu küçük fark yaklaşık her{' '}
                  <strong>{timRes.driftBurstPeriodS.toFixed(0)} saniyede</strong> bir blok kaybı patlamasına yol açar;
                  yük bu yüzden kesmede biriktirilir!
                </p>
              </div>
            )}
            <div className="edu-action-row">
              <button
                type="button"
                className="pack-pill active"
                onClick={() => {
                  if (demoCnt >= 4) {
                    setDemoCnt(0)
                    setDemoUpdateCount((u) => u + 1)
                  } else {
                    setDemoCnt((c) => c + 1)
                  }
                }}
              >
                +1 Saat Darbesi (Mini Sayaç: CNT={demoCnt}/4 → TRGO sayısı: {demoUpdateCount})
              </button>
              <button type="button" className="pack-pill" onClick={onOpenSandboxTiming}>
                RTOS Zamanlama Labında Blok Kaybını Gör →
              </button>
            </div>
          </>
        )}

        {/* EMB-00.12: Register ve HAL */}
        {entry.id === 'EMB-00.12' && (
          <>
            <div className="edu-card-head">
              <h2>
                İnteraktif <code>GPIOA-&gt;ODR</code> Bitleri &amp; <InfoTip termKey="BSRR" label="BSRR" /> Atomikliği
              </h2>
              <span className={`edu-pill-tag ${(odrMask & (1 << 5)) ? 'edu-pill-ok' : 'edu-pill-muted'}`}>
                NUCLEO PA5 LD2 LED: {(odrMask & (1 << 5)) ? 'AÇIK (1)' : 'KAPALI (0)'}
              </span>
            </div>
            <div className="edu-step-dots">
              {Array.from({ length: 8 }, (_, idx) => {
                const bit = 7 - idx
                const isSet = Boolean(odrMask & (1 << bit))
                return (
                  <button
                    key={bit}
                    type="button"
                    className={`pack-pill ${isSet ? 'active' : ''}`}
                    onClick={() => setOdrMask((m) => m ^ (1 << bit))}
                    title={`GPIOA->ODR Bit ${bit}`}
                  >
                    PA{bit}: {isSet ? '1' : '0'}
                  </button>
                )
              })}
              <span className="edu-mono edu-muted-line" style={{ alignSelf: 'center', marginLeft: 8 }}>
                ODR = 0x{odrMask.toString(16).toUpperCase().padStart(4, '0')} (0b{odrMask.toString(2).padStart(8, '0')})
              </span>
            </div>

            <div className="edu-action-row">
              <button
                type="button"
                className={`pack-pill ${raceMethod === 'odr_rmw' ? 'active' : ''}`}
                onClick={() => {
                  setRaceMethod('odr_rmw')
                  setExpRun(true)
                }}
              >
                1. GPIOA-&gt;ODR |= (1U &lt;&lt; 5) (Kesilebilir RMW)
              </button>
              <button
                type="button"
                className={`pack-pill ${raceMethod === 'bsrr_atomic' ? 'active' : ''}`}
                onClick={() => {
                  setRaceMethod('bsrr_atomic')
                  setExpRun(true)
                }}
              >
                2. GPIOA-&gt;BSRR = (1U &lt;&lt; 5) / HAL_GPIO_WritePin (Atomik)
              </button>
            </div>

            <div className={`edu-feedback-card ${raceRes.isrWriteLost ? 'warn' : 'ok'}`}>
              <h4>{raceRes.isrWriteLost ? 'ISR Yazması Ezildi (Yarış Durumu!)' : 'Atomik Yazma (Güvenli)'}</h4>
              <p>{raceRes.explanation}</p>
              <p className="edu-mono">
                Başlangıç ODR: 0x{raceRes.initialOdr.toString(16).padStart(4, '0')} → Sonuç ODR: 0x
                {raceRes.finalOdr.toString(16).padStart(4, '0')} (Pin 5 = {(raceRes.finalOdr >> 5) & 1}, Pin 6 ={' '}
                {(raceRes.finalOdr >> 6) & 1})
              </p>
            </div>
          </>
        )}

        {/* Ortak BMS harita ve C kodu baglantilari */}
        <div className="edu-action-row" style={{ paddingTop: 8, borderTop: '1px solid var(--hair)' }}>
          {entry.relatedSystemComponents.length > 0 && (
            <button
              type="button"
              className="pack-pill active"
              onClick={() => onOpenSystemMapFocus(entry.relatedSystemComponents)}
            >
              Sistem Haritasında İlgili Blokları Vurgula →
            </button>
          )}
          {entry.relatedFirmwareFiles.map((f) => (
            <button key={f} type="button" className="pack-pill" onClick={() => fw.openCodeFile(f)}>
              {'</>'} {f}
            </button>
          ))}
          <button type="button" className="pack-pill active-violet" onClick={() => onSelectLesson('EMB-00.13')}>
            Sıradaki Ders: EMB-00.13 Interrupt ve NVIC →
          </button>
        </div>
      </section>

      {/* Cok boyutlu ilerleme & notlar */}
      <section className="edu-card">
        <div className="edu-card-head">
          <h3>{entry.id} Aşama Durumu ve Notlar (Yalnız Sen Değiştirirsin)</h3>
          <label className="edu-inline-select">
            <span>Öz değerlendirme:</span>
            <select
              value={progress.competency}
              onChange={(e) => onSetCompetency(e.target.value as CompetencyLevel)}
            >
              {(Object.keys(COMPETENCY_LABELS) as CompetencyLevel[]).map((k) => (
                <option key={k} value={k}>
                  {COMPETENCY_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="edu-stages-grid">
          {entry.applicableStages.map((stageKey) => (
            <label key={stageKey} className="edu-stage-row">
              <span>{STAGE_LABELS[stageKey]}</span>
              <select
                value={progress.stages[stageKey]}
                onChange={(e) => onSetStage(stageKey, e.target.value as StageState)}
              >
                {STAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {STAGE_STATE_LABELS[opt]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <textarea
          className="edu-textarea"
          rows={3}
          value={progress.notes}
          onChange={(e) => onUpdateNotes(e.target.value)}
          placeholder={`${entry.id} ile ilgili kendi notların...`}
        />
      </section>
    </div>
  )
}
