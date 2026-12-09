import type { SignalPathKind, SignalSnapshot } from '../map/signalMath'
import type { MapViewMode } from '../map/SystemMapSvg'

export interface QuizQuestion {
  id: string
  prompt: string
  options: [string, string, string]
  correctIndex: 0 | 1 | 2
  explanation: string
}

export interface GuidedCheckContext {
  snapshot: SignalSnapshot
  viewMode: MapViewMode
  signalPath: SignalPathKind
  selectedCommFrameId: string
  visitedCodeOrAdvanced: boolean
}

export type QuickControlKind =
  | 'cellVoltage'
  | 'packCurrent'
  | 'dividerBottom'
  | 'vddaAndOffset'
  | 'tempAndBlindSpot'
  | 'openComm'
  | 'openTiming'
  | 'openFirmware'

export interface GuidedStep {
  id: string
  number: number
  title: string
  shortTitle: string
  goal: string
  explanation: string[]
  provenanceNote: string
  focusBlocks: string[]
  suggestedView: MapViewMode
  suggestedPath?: SignalPathKind
  tryThis: {
    instruction: string
    control: QuickControlKind
    successNote: string
    check: (ctx: GuidedCheckContext) => boolean
  }
  quiz: QuizQuestion[]
  codeFile?: { path: string; label: string }
  lesson?: { id: string; label: string }
  advancedView?: { view: 'live' | 'timing' | 'pack'; label: string }
}

/**
 * 12 adimli sifirdan BMS ogrenme yolu ("Basla" modu).
 * Tum sayisal degerler ara rapordan (30.11.2026) gelir; olmayanlar acikca "lab varsayimi" etiketlidir.
 */
export const GUIDED_STEPS: readonly GuidedStep[] = [
  {
    id: 'step-01-cell',
    number: 1,
    title: 'Hücre nedir? OCV ve SOC',
    shortTitle: 'Hücre, OCV/SOC',
    goal: 'Bir lityum-iyon hücrenin gerilim sınırlarını, açık devre gerilimini (OCV) ve şarj durumunu (SOC) sezmek.',
    explanation: [
      'Batarya paketinin en küçük yapı taşı tek bir hücredir. Bizim projede Molicel P30B (18650) hücresi kullanılıyor: kapasitesi 3,0 Ah, nominal gerilimi 3,6 V, güvenli penceresi 2,50 V – 4,20 V.',
      'Hücreden hiç akım geçmezken ölçülen gerilime OCV (Açık Devre Gerilimi) denir. Akım çektiğinde hücrenin iç direnci R0 yüzünden uç gerilimi V = OCV − I·R0 kadar çöker. SOC ise depodaki yakıt göstergesi gibi kalan şarj yüzdesidir (%0–%100).',
    ],
    provenanceNote: 'Ara rapor Tablo 1: P30B (3,0 Ah, 2,5–4,2 V). Doğrusal OCV eğrisi ve R0 = 8,5 mΩ eğitim varsayımıdır.',
    focusBlocks: ['cells'],
    suggestedView: 'physical',
    tryThis: {
      instruction: 'Hücre gerilimini 4,20 V\'a (tam dolu) ya da 2,50 V\'a (boş/UV sınırı) çekerek paket gerilimi ve tahmini SOC\'nin nasıl değiştiğini gör.',
      control: 'cellVoltage',
      successNote: 'Harika! Tek bir hücre 2,50 V → 4,20 V arasında oynarken 35 seri grup yüzünden paket gerilimi 87,5 V → 147,0 V aralığında hareket eder.',
      check: ({ snapshot }) => snapshot.inputs.cellVoltage_V >= 4.18 || snapshot.inputs.cellVoltage_V <= 2.55,
    },
    quiz: [
      {
        id: 'q1-1',
        prompt: 'Hücreden yüksek deşarj akımı çekilirken uç gerilimi neden OCV\'den düşük ölçülür?',
        options: [
          'Hücrenin iç direnci R0 üzerinde I·R0 kadar gerilim düşümü olur',
          'SOC anında sıfıra düşer',
          'Şönt direnci gerilimi ters çevirir',
        ],
        correctIndex: 0,
        explanation: 'Doğru: yük altında V = OCV − I·R0 olur; akım kesilince uç gerilimi tekrar OCV\'ye doğru toparlanır.',
      },
      {
        id: 'q1-2',
        prompt: 'Ara rapordaki Molicel P30B hücresinin üretici şarj üst sınırı ve yazılım OV açma eşiği nedir?',
        options: ['3,60 V ve 3,80 V', '4,20 V ve 4,22 V', '4,50 V ve 4,60 V'],
        correctIndex: 1,
        explanation: 'Ara rapor Tablo 2: üretici şarj gerilimi 4,20 V, BMS yazılım aşırı gerilim (OV) açma eşiği 4,22 V\'tur.',
      },
    ],
    codeFile: { path: 'core/bms_params.h', label: 'bms_params.h' },
  },
  {
    id: 'step-02-pack',
    number: 2,
    title: 'Paket neden seri-paralel? (35S8P)',
    shortTitle: 'Seri-Paralel 35S8P',
    goal: 'Seri bağlantının gerilimi, paralel bağlantının kapasite ve akımı nasıl büyüttüğünü görmek.',
    explanation: [
      'Tek hücre 3,6 V ve 3,0 Ah verir — bir elektrikli aracı sürmeye yetmez. 8 hücreyi paralel bağlayınca (8P) kapasite 8 × 3,0 = 24 Ah ve maks. şarj akımı 8 × 9 = 72 A olur.',
      'Bu 8\'li gruplardan 35 tanesini seri bağlayınca (35S) gerilim 35 × 3,6 = 126 V nominal (4,2 V\'ta 147 V) olur. Bakım güvenliği için 280 hücre 4×8S8P + 1×3S8P olmak üzere 5 modüle bölünür.',
    ],
    provenanceNote: 'Ara rapor Tablo 1: 35S8P = 280 hücre, 24 Ah, 147 V maks., 4×8S8P + 1×3S8P (5 modül).',
    focusBlocks: ['cells', 'modules', 'busbar'],
    suggestedView: 'physical',
    tryThis: {
      instruction: 'Paket akımını 80 A deşarja çıkar ve 8 paralel hücrenin akımı nasıl paylaştığını (hücre başı 10 A) ve paket gücünü gör.',
      control: 'packCurrent',
      successNote: '80 A paket akımı 8 paralel kola bölünerek hücre başına 10 A düşer; 129,5 V\'ta ~10,4 kW güç aktarılır.',
      check: ({ snapshot }) => snapshot.inputs.packCurrent_A >= 75,
    },
    quiz: [
      {
        id: 'q2-1',
        prompt: '35S8P paketinde 8P (paralel) bağlantı neyi artırır?',
        options: ['Paket gerilimini (V)', 'Kapasiteyi (Ah) ve akım taşıma kabiliyetini (A)', 'Yalnız hücre sıcaklığını'],
        correctIndex: 1,
        explanation: 'Paralel kollar gerilimi değiştirmez; kapasiteyi (8×3 = 24 Ah) ve akım sınırını (8×9 = 72 A şarj) 8 katına çıkarır.',
      },
      {
        id: 'q2-2',
        prompt: '280 hücre neden tek blok değil de 4×8S8P + 1×3S8P şeklinde 5 modüle ayrılır?',
        options: [
          'Her modüle 1 slave kartı koyup bakım, izolasyon ve mekanik yerleşimi yönetilebilir kılmak için',
          'STM32\'nin 5 adet USB portu olduğu için',
          'Hücrelerin voltajını 5\'e bölmek için',
        ],
        correctIndex: 0,
        explanation: 'Modüler yapı hem 147 V\'u montaj sırasında daha güvenli parçalara böler hem de 5 slave kartıyla temiz ölçüm sağlar.',
      },
    ],
    advancedView: { view: 'pack', label: '280 Hücre görünümünü aç' },
  },
  {
    id: 'step-03-why-measure',
    number: 3,
    title: 'Neden ölçüyoruz? Gözlem vs Koruma',
    shortTitle: 'Neden Ölçüyoruz?',
    goal: 'Gerilim, akım ve sıcaklık ölçümünün hangi tehlikeyi önlediğini ve donanım güvenliği ayrımını kavramak.',
    explanation: [
      'Bir lityum-iyon paket dışarıdan bakınca hep aynı görünür; ama tek bir seri grup 4,22 V\'u geçerse veya 0 °C altında şarj edilirse kalıcı hasar ve yangın riski doğar. BMS\'in gözleri gerilim, akım ve NTC sensörleridir.',
      'Unutma: Yazılım koruması (MCU + kontaktör) ile donanım güvenliği (100 A sigorta) iki ayrı katmandır. Yazılım donarsa bile 100 A sigorta devreyi fiziksel olarak keser.',
    ],
    provenanceNote: 'GEMINI.md Kural 6 & Ara rapor Tablo 1–2: 100 A sigorta donanım katmanı, OV/UV/OC/OT/UT yazılım korumasıdır.',
    focusBlocks: ['shunt', 'divider', 'ntc', 'fuse', 'contactor'],
    suggestedView: 'physical',
    tryThis: {
      instruction: 'Paket akımını 100 A üstüne çıkar ve yazılımdan bağımsız 100 A donanım sigortasının attığını haritada gör.',
      control: 'packCurrent',
      successNote: '100 A üstünde donanım sigortası eriyerek devreyi kesti! Yazılım koruması kapansa bile bu donanım katmanı devrededir.',
      check: ({ snapshot }) => snapshot.fuseBlown,
    },
    quiz: [
      {
        id: 'q3-1',
        prompt: '100 A ana sigorta neden yazılım korumasının yerine geçmez (veya yazılım sigortanın yerine geçmez)?',
        options: [
          'Ayrı güvenlik katmanlarıdır: yazılım hassas eşiklerde hızlı/tekrarlı açar, sigorta MCU donarsa son çare eriyip keser',
          'Sigorta yalnız sıcaklık ölçer',
          'Yazılım 100 A üstünü hiç okuyamaz',
        ],
        correctIndex: 0,
        explanation: 'İki katman birbirini tamamlar: yazılım 72 A şarj OC gibi eşikleri korur; sigorta kısa devre veya MCU kilitlenmesinde son çaredir.',
      },
      {
        id: 'q3-2',
        prompt: 'Yalnız toplam paket gerilimini ölçmek neden tekil 35 grup ölçümünün yerine geçmez?',
        options: [
          'Toplam normal görünürken bir grup 4,25 V (tehlikeli), diğeri 3,90 V olabilir',
          'Toplam gerilim hiçbir zaman değişmez',
          'ADC toplam gerilimi ölçemez',
        ],
        correctIndex: 0,
        explanation: 'Ortalama gerilim dengesizliği gizler; bu yüzden 5 slave kartı 35 seri grubun her birini ayrı ayrı (±5 mV hedefle) ölçer.',
      },
    ],
    lesson: { id: '03-koruma-gecikme', label: 'Ders 03 · Koruma ve gecikme' },
  },
  {
    id: 'step-04-current',
    number: 4,
    title: 'Akım ölçümü: Şönt + AMC3302 + ADC',
    shortTitle: 'Akım Ölçümü',
    goal: 'Amperin milivolta, izole gerilime ve 12-bit ADC koduna nasıl dönüştüğünü adım adım görmek.',
    explanation: [
      'Ana hatta seri bağlanan 0,33 mΩ dört uçlu (Kelvin) şönt üzerinden 50 A geçince Ohm yasasıyla V = 50 × 0,00033 = 16,5 mV oluşur. Bu çok küçük ve 147 V potansiyelindeki bir sinyaldir.',
      'AMC3302 hem yüksek gerilimi izole eder hem sinyali 41 kat büyütür (duyarlılık 13,53 mV/A). Çıkışına VDDA/2 = 1,65 V ofset eklenir ki hem deşarj (+A) hem şarj (−A) 0–3,3 V ADC aralığına sığsın (±122 A tam ölçek, ~60 mA/LSB).',
    ],
    provenanceNote: 'Ara rapor Paket akımı ölçümü: 0,33 mΩ Kelvin şönt, AMC3302 (×41), VDDA/2 ofset, 12-bit ADC.',
    focusBlocks: ['shunt', 'analog_iso', 'adc_dma', 'rtos_tasks'],
    suggestedView: 'signal',
    suggestedPath: 'current',
    tryThis: {
      instruction: 'Akım yolunda paket akımını −80 A (şarj) yap; şönt geriliminin negatifleştiğini, AMC3302 çıkışının 1,65 V altına indiğini ve Şarj OC (> 72 A) açmasını gör.',
      control: 'packCurrent',
      successNote: '−80 A şarjda şönt −26,4 mV, AMC3302 ~0,57 V, ADC kodu ~705 oldu ve koruma Şarj OC (> 72 A) ile kontaktörü açtı!',
      check: ({ snapshot }) => snapshot.fault === 'ChargeOc',
    },
    quiz: [
      {
        id: 'q4-1',
        prompt: 'Akım ölçüm zincirinde sıfır akımda (0 A) ADC girişi neden 0 V değil de 1,65 V (VDDA/2) yapılır?',
        options: [
          'Hem pozitif (deşarj) hem negatif (şarj) akımı tek kutuplu 0–3,3 V ADC ile ölçebilmek için',
          'ADC 0 V okuyamadığı için',
          'Şöntü ısıtmak için',
        ],
        correctIndex: 0,
        explanation: 'STM32 ADC\'si negatif gerilim okuyamaz; 1,65 V merkez ofseti sayesinde −122 A → 0 V, 0 A → 1,65 V, +122 A → 3,3 V haritalanır.',
      },
      {
        id: 'q4-2',
        prompt: '0,33 mΩ şönt ve ×41 kazançlı AMC3302\'nin toplam akım duyarlılığı nedir?',
        options: ['0,33 mV/A', '13,53 mV/A', '41,0 mV/A'],
        correctIndex: 1,
        explanation: '0,33 mΩ × 41 = 13,53 mV/A (100 A\'de 1,353 V değişim; 12-bit ADC\'de 1 LSB ≈ 59,6 mA).',
      },
    ],
    codeFile: { path: 'core/bms_adc.c', label: 'bms_adc.c' },
    lesson: { id: '02-denklem1-kalibrasyon', label: 'Ders 02 · Denklem 1' },
  },
  {
    id: 'step-05-voltage',
    number: 5,
    title: 'Gerilim ölçümü: Bölücü + AMC3311',
    shortTitle: 'Gerilim Ölçümü',
    goal: '147 V yüksek gerilimin 0–2 V bandına nasıl indirildiğini ve yanlış alt dirençte doyum tehlikesini görmek.',
    explanation: [
      '147 V paket gerilimini doğrudan mikrodenetleyiciye veremezsin. Üstte 5 adet seri 1 MΩ (toplam 5 MΩ) ve altta 62 kΩ dirençten oluşan bölücü, gerilimi k = 62 / 5062 ≈ 0,012248 oranında küçültür.',
      '147 V iken bölücü çıkışı 1,80 V olur — bu değer izole AMC3311 yükseltecinin 2,00 V üst giriş sınırının güvenle altındadır. 12-bit ADC\'de 1 LSB ≈ 65,8 mV paket çözünürlüğü verir.',
    ],
    provenanceNote: 'Ara rapor Paket gerilimi ölçümü: 5×1 MΩ / 62 kΩ, k = 0,012248, AMC3311 (0–2 V).',
    focusBlocks: ['divider', 'analog_iso', 'adc_dma'],
    suggestedView: 'signal',
    suggestedPath: 'voltage',
    tryThis: {
      instruction: 'Hücre gerilimini 4,20 V (147 V paket) yapıp Bölücü R_alt direncini 72 kΩ veya üstüne çıkar; AMC3311\'in 2,00 V sınırında doymasını (DOYUM!) gör.',
      control: 'dividerBottom',
      successNote: 'Bölücü çıkışı 2,00 V\'u aşınca AMC3311 kırpıldı (doyum)! Bu yüzden 62 kΩ seçimi 147 V için güvenli pay bırakır.',
      check: ({ snapshot }) => snapshot.amc3311Saturated,
    },
    quiz: [
      {
        id: 'q5-1',
        prompt: 'Gerilim bölücünün üst kolunda tek bir 5 MΩ direnç yerine neden 5 adet seri 1 MΩ direnç kullanılır?',
        options: [
          'Yüksek gerilim dayanımını ve tek direnç kısa devre arızasına karşı güvenliği artırmak için',
          'Dirençleri daha ucuz yapmak için',
          'Akımı 5 kat artırmak için',
        ],
        correctIndex: 0,
        explanation: '147 V gerilim 5 dirence bölünür; hem PCB yüzey atlama mesafesi büyür hem de tek direnç arızasında felaket önlenir.',
      },
      {
        id: 'q5-2',
        prompt: 'Bölücü alt direnci gereğinden büyük seçilirse (ör. 80 kΩ) 147 V\'ta ne olur?',
        options: [
          'Ölçüm daha doğru olur',
          'AMC3311 2,0 V giriş sınırında doyar; BMS daha yüksek gerilimi göremez',
          'Paket gerilimi düşer',
        ],
        correctIndex: 1,
        explanation: '147 V × (80 / 5080) = 2,31 V > 2,00 V: AMC3311 çıkışı 2,00 V\'ta sabitlenir ve aşırı gerilim körleşir.',
      },
    ],
    codeFile: { path: 'core/bms_config.h', label: 'bms_config.h' },
    lesson: { id: '02-denklem1-kalibrasyon', label: 'Ders 02 · Kalibrasyon' },
  },
  {
    id: 'step-06-adc-dma',
    number: 6,
    title: 'ADC + Timer + DMA (10 ms\'lik blok)',
    shortTitle: 'ADC + Timer + DMA',
    goal: 'CPU\'yu boğmadan 272,7 kSPS hızında nasıl örnek toplandığını ve 2727 örneklik bloğun anlamını kavramak.',
    explanation: [
      'Motor sürücüsü ≥ 8 kHz PWM ile akımda dalgalanma (ripple) üretir. Tek bir rastgele ADC örneği alırsan dalganın tepesine veya çukuruna denk gelip yanlış akım okursun.',
      'Çözüm: Donanım Timer\'ı ADC\'yi 272,7 kSPS hızında tetikler; DMA 2727 örneği (≈ 9,999 ms) CPU\'ya hiç sormadan RAM\'e dizer ve blok dolunca tek kesme (ISR) üretir. Yazılım bu bloğun ortalamasını ve dalgalanma RMS\'ini hesaplar.',
    ],
    provenanceNote: 'Ara rapor Gömülü yazılım: 272,7 kSPS Timer tetiklemeli ADC, 2727 örneklik 10 ms DMA bloğu.',
    focusBlocks: ['adc_dma', 'rtos_tasks', 'load_charger'],
    suggestedView: 'signal',
    suggestedPath: 'current',
    tryThis: {
      instruction: 'Akım sinyal yolunda 4. adım olan "12-bit ADC + DMA" bloğuna tıkla ya da akımı değiştirip 12-bit kodun (0–4095) ve 2727 örneklik bloğun canlı güncellendiğini gör.',
      control: 'packCurrent',
      successNote: 'ADC kodu 0–4095 arasında canlı değişti; DMA bu örneklerden 2727 tanesini 10 ms\'de toplayıp measure görevine aktarır.',
      check: ({ snapshot, viewMode }) => viewMode === 'signal' && Math.abs(snapshot.inputs.packCurrent_A - 50) >= 5,
    },
    quiz: [
      {
        id: 'q6-1',
        prompt: '272,7 kSPS hızında örnek toplarken neden her örnekte CPU kesmesi yerine DMA kullanılır?',
        options: [
          'Her 3,67 µs\'de CPU kesmesi işlemciyi boğar; DMA 2727 örneği sessizce RAM\'e yazıp 10 ms\'de tek kesme üretir',
          'DMA 12-bit ADC\'yi 24-bit yapar',
          'STM32\'de CPU ADC kaydını okuyamaz',
        ],
        correctIndex: 0,
        explanation: 'DMA sayesinde saniyede 272.700 kesme yerine yalnız 100 blok kesmesi oluşur ve CPU koruma/SOC/CAN işlerine kalır.',
      },
      {
        id: 'q6-2',
        prompt: '2727 örnek / 272,7 kSPS = 9,999 ms iken measure görevi 10,000 ms\'de çalışırsa ~100 saniyede bir ne olur?',
        options: [
          'Hiçbir şey olmaz',
          'Faz kaymasıyla bir DMA bloğu okunamadan üstüne yazılır; bu yüzden Coulomb yükü kesmede biriktirilir',
          'STM32 kendini sıfırlar',
        ],
        correctIndex: 1,
        explanation: 'Laboratuvarımızın kritik bulgularından biri: ~100 s\'de bir blok kaybı olur, bu yüzden yük ISR içinde toplanır.',
      },
    ],
    codeFile: { path: 'core/bms_adc.c', label: 'bms_adc.c' },
    lesson: { id: '01-adc-timer-dma', label: 'Ders 01 · ADC, Timer ve DMA' },
  },
  {
    id: 'step-07-protection',
    number: 7,
    title: 'Koruma (OV/UV/OC/OT/UT) ve Kontaktör',
    shortTitle: 'Koruma & Kontaktör',
    goal: 'INIT → READY → FAULT durum makinesini ve tüm yazılım koruma eşiklerini (Tablo 2) tanımak.',
    explanation: [
      'BMS açıldığında kontaktör AÇIK (INIT) başlar. İlk geçerli ölçüm ve hücre verisi gelip hata yoksa READY durumuna geçip AIR+ kontaktörünü kapatır.',
      'Herhangi bir eşik aşılırsa (OV ≥ 4,22 V, UV ≤ 2,50 V, Şarj OC > 72 A, Şarj OT ≥ 45 °C veya UT < 0 °C, Deşarj OT ≥ 60 °C) 100 ms hedefi içinde FAULT durumuna kilitlenir ve kontaktör bobinini keser.',
    ],
    provenanceNote: 'Ara rapor Tablo 2: OV 4,22 V, UV 2,50 V, Şarj OC 72 A, Şarj 0–45 °C, Deşarj ≤ 60 °C, hata → güvenli ≤ 100 ms.',
    focusBlocks: ['mcu_master', 'contactor', 'fuse'],
    suggestedView: 'physical',
    tryThis: {
      instruction: 'Hücre gerilimini 4,22 V üstüne (OV) veya 2,50 V altına (UV) çek; STM32 Master\'ın FAULT durumuna geçip kontaktör anahtarını fiziksel olarak açtığını gör.',
      control: 'cellVoltage',
      successNote: 'Koruma tetiklendi ve AIR+ kontaktör anahtarı açıldı! Güç akışı anında durdu.',
      check: ({ snapshot }) => snapshot.fault === 'CellOv' || snapshot.fault === 'CellUv',
    },
    quiz: [
      {
        id: 'q7-1',
        prompt: 'Firmware açıldığında (INIT durumunda) kontaktör neden kapalı değil AÇIK başlar?',
        options: [
          'Ölçümlerin geçerli ve hücrelerin güvenli olduğu doğrulanmadan yüksek gerilim dışarı verilmez (fail-safe)',
          'Kontaktör ilk 10 saniye ısınmak zorundadır',
          'ADC yalnız kontaktör açıkken çalışır',
        ],
        correctIndex: 0,
        explanation: 'bms_protect.c: valid ölçüm ve hücre verisi gelip hata olmadığı görülmeden READY\'ye geçilmez.',
      },
      {
        id: 'q7-2',
        prompt: 'Ara rapor Tablo 2\'ye göre hata algılamadan güvenli duruma (kontaktör açma) geçme süresi hedefi nedir?',
        options: ['≤ 100 ms', '≤ 5 s', '≤ 1 µs'],
        correctIndex: 0,
        explanation: 'Tablo 2 hedefi ≤ 100 ms\'dir. Ölçüm (10 ms) + koruma (20 ms) + kontaktör açma bu bütçeye sığmalıdır.',
      },
    ],
    codeFile: { path: 'core/bms_protect.c', label: 'bms_protect.c' },
    lesson: { id: '03-koruma-gecikme', label: 'Ders 03 · Koruma durum makinesi' },
  },
  {
    id: 'step-08-soc',
    number: 8,
    title: 'SOC kestirimi ve VDDA ofset tuzağı',
    shortTitle: 'SOC & Ofset Kayması',
    goal: 'Coulomb sayımının küçük bir akım ofset hatasıyla zamanla nasıl kaydığını (VDDA 3,20 V → −3,7 A) görmek.',
    explanation: [
      'Coulomb sayımı SOC(t) = SOC(0) − (1 / Q) ∫ I(t) dt formülüyle paket akımını zamanla toplar. Kısa vadede çok pürüzsüzdür ama akımda ufak bir sıfır ofset hatası varsa saatler içinde birikip SOC\'yi kaydırır.',
      'Önemli gömülü bulgusu: Akım ofseti VDDA\'dan 47k/47k bölücüyle üretilir (VDDA/2). Bu yüzden ofset yazılımda sabit 1,65 V yerine oranlı kod (2048) olarak çıkarılmalıdır; volt olarak çıkarılırsa VDDA 3,20 V\'a düşünce −3,7 A sahte akım doğar!',
    ],
    provenanceNote: 'Ara rapor: VDDA/2 ofset. Doğrusal OCV eğrisi eğitim varsayımıdır; P30B OCV testiyle değiştirilecektir.',
    focusBlocks: ['analog_iso', 'adc_dma', 'rtos_tasks'],
    suggestedView: 'signal',
    suggestedPath: 'current',
    tryThis: {
      instruction: 'VDDA\'yı 3,20 V yap ve "Sabit 1,65 V ofset hatasını dene" kutusunu işaretle; akım 0 A olsa bile yazılımda ~−3,7 A sahte akım oluştuğunu gör!',
      control: 'vddaAndOffset',
      successNote: 'Gördün! VDDA 3,20 V\'ta sabit 1,65 V çıkarınca ~−3,7 A sahte akım doğdu; 1 saatte 3,7 Ah (%15 SOC) kayma demektir! Kutuyu kaldırınca oranlı 2048 kodu hatayı sıfırlar.',
      check: ({ snapshot }) => snapshot.inputs.useWrongVoltOffset && Math.abs(snapshot.currentError_A) >= 2.0,
    },
    quiz: [
      {
        id: 'q8-1',
        prompt: 'VDDA 3,30 V yerine 3,20 V\'a düştüğünde sıfır akımda (0 A) ADC kodu neden hâlâ 2048\'de kalır?',
        options: [
          'Hem ofset (VDDA/2) hem ADC referansı (VDDA) aynı oranda düştüğü için oran (1/2) sabit kalır (oranlı ölçüm)',
          'ADC donduğu için',
          'AMC3302 VDDA\'yı 3,30 V\'a sabitler',
        ],
        correctIndex: 0,
        explanation: 'Ratiometric (oranlı) tasarımın güzelliği budur: kod biriminde 2048 çıkarmak VDDA kaymasını tamamen iptal eder.',
      },
      {
        id: 'q8-2',
        prompt: 'Akım ölçümünde −3,7 A sabit ofset hatası varsa 24 Ah pakette 1 saat boşta bekleyince Coulomb SOC ne kadar kayar?',
        options: ['Hiç kaymaz', 'Yaklaşık %15,4 yanlışlıkla artmış görünür', 'Yalnız %0,1 kayar'],
        correctIndex: 1,
        explanation: '3,7 A × 1 saat = 3,7 Ah; 3,7 / 24 Ah ≈ %15,4 sahte şarj birikimi!',
      },
    ],
    codeFile: { path: 'core/bms_adc.c', label: 'bms_adc.c' },
    lesson: { id: '02-denklem1-kalibrasyon', label: 'Ders 02 · VDDA ve oranlı ofset' },
  },
  {
    id: 'step-09-thermal',
    number: 9,
    title: 'Sıcaklık ve NTC yerleşimi (kör nokta ΔT)',
    shortTitle: 'Sıcaklık & NTC',
    goal: 'BMS\'in yalnız NTC noktalarını görebildiğini ve yanlış NTC yerleşiminin OT korumasını kör ettiğini görmek.',
    explanation: [
      'Bir modülün kenarındaki hücreler dış havaya yakın olduğu için daha hızlı soğur; merkezdeki hücreler ise komşularının ısısıyla çevrilidir ve en sıcak noktayı oluşturur.',
      'Ara rapor Tablo 2 her modülde biri merkezde biri kenarda en az 2 NTC ister. Eğer NTC\'ler yalnız kenara konursa gerçek en sıcak hücre ile NTC arasında kör nokta ΔT oluşur ve deşarjda 60 °C (şarjda 45 °C) aşımı kaçırılabilir!',
    ],
    provenanceNote: 'Ara rapor Tablo 2: ≥ 2 NTC/modül, şarj 0–45 °C, deşarj ≤ 60 °C. 280 hücreli termal ağ lab varsayımıdır.',
    focusBlocks: ['cells', 'ntc', 'slave_afe', 'mcu_master', 'contactor'],
    suggestedView: 'signal',
    suggestedPath: 'temperature',
    tryThis: {
      instruction: 'En sıcak hücreyi 62 °C veya üstüne, NTC kör nokta ΔT değerini 5 °C veya üstüne çıkar; gerçek hücre 60 °C\'yi aşsa bile NTC\'nin 60 °C altında kalıp kontaktörü AÇMADIĞINI gör!',
      control: 'tempAndBlindSpot',
      successNote: 'Kör nokta tehlikesini yakaladın! Gerçek hücre ≥ 60 °C ama NTC uzakta kaldığı için koruma tetiklenmedi. NTC\'yi merkeze koymak (ΔT → 0) bu riski ortadan kaldırır.',
      check: ({ snapshot }) => snapshot.blindSpotMissedOt,
    },
    quiz: [
      {
        id: 'q9-1',
        prompt: 'Ara rapor Tablo 2\'ye göre şarj ve deşarj için izin verilen sıcaklık sınırları nedir?',
        options: ['Şarj 0–45 °C, deşarj ≤ 60 °C', 'Şarj ve deşarj ikisi de ≤ 85 °C', 'Şarj −20–60 °C, deşarj ≤ 45 °C'],
        correctIndex: 0,
        explanation: 'Lityum-iyon hücreler şarjda çok daha hassastır: 0 °C altında ve 45 °C üstünde şarj yasaktır; deşarjda ≤ 60 °C.',
      },
      {
        id: 'q9-2',
        prompt: 'NTC sensörleri yalnız modül kenarına yapıştırılırsa ne olur?',
        options: [
          'Merkez hücreler daha sıcak olduğu için büyük ΔT kör noktası oluşur ve OT koruması gecikir ya da hiç açmaz',
          'NTC\'ler daha doğru ölçüm verir',
          'Hücreler daha hızlı soğur',
        ],
        correctIndex: 0,
        explanation: 'Kontrolcü yalnız fiziksel NTC noktalarını görür; merkezde NTC yoksa gerçek en sıcak hücreyi kaçırır.',
      },
    ],
    lesson: { id: '07-ntc-yerlesimi', label: 'Ders 07 · NTC yerleşimi' },
    advancedView: { view: 'pack', label: '280 Hücre NTC deneyine git' },
  },
  {
    id: 'step-10-rtos',
    number: 10,
    title: 'RTOS görevleri ve zamanlama analizi',
    shortTitle: 'RTOS Görevleri',
    goal: '5 FreeRTOS görevini, öncelik sırasının +10 ms etkisini ve WCET/RTA kavramlarını anlamak.',
    explanation: [
      'BMS yazılımı FreeRTOS üzerinde 5 periyodik göreve bölünür: measure (10 ms), protect (20 ms), soc (100 ms), can (100 ms) ve balance/kayıt (1 s). Hedef toplam CPU kullanımı ≤ %70.',
      'İlginç bulgu: Ara raporda protect en yüksek önceliktedir (5 > 4). Aynı tick\'te (ör. t = 20 ms) protect, measure\'dan önce çalışır ve 10 ms eski ölçümü okur — bu da korumaya +10 ms ek gecikme ekler!',
    ],
    provenanceNote: 'Ara rapor IP12: 5 görev periyodu ve öncelik kararı. Zamanlama labındaki WCET süreleri örnektir (ölçülmedi).',
    focusBlocks: ['adc_dma', 'rtos_tasks', 'mcu_master'],
    suggestedView: 'role',
    tryThis: {
      instruction: 'Aşağıdaki düğmeyle core/bms_tasks.c görev tablosunu veya RTOS Zamanlama laboratuvarını açıp 5 görevin periyot ve önceliklerini incele.',
      control: 'openTiming',
      successNote: 'Görev tablosu incelendi! Kart geldiğinde DWT->CYCCNT ile gerçek WCET değerlerini ölçüp RTA tablosunu güncelleyeceksin.',
      check: ({ visitedCodeOrAdvanced }) => visitedCodeOrAdvanced,
    },
    quiz: [
      {
        id: 'q10-1',
        prompt: 'protect görevi (20 ms) measure görevinden (10 ms) daha yüksek öncelikte olunca aynı tick\'te ne olur?',
        options: [
          'protect önce çalışıp bir önceki 10 ms\'lik ölçümü kullanır; en kötü durumda korumaya +10 ms gecikme eklenir',
          'measure hiç çalışmaz',
          'CPU kullanımı %0\'a düşer',
        ],
        correctIndex: 0,
        explanation: 'SIL simülasyonunda doğrulanan bulgu: öncelik sırası yüzünden taze veri bir sonraki koruma adımına kalabilir.',
      },
      {
        id: 'q10-2',
        prompt: 'RTOS Zamanlama sekmesindeki WCET (En Kötü Durum Çalışma Süresi) değerleri nereden gelir?',
        options: [
          'Henüz kartta ölçülmemiş örnek değerlerdir; STM32\'de DWT->CYCCNT sayacıyla ölçülüp girilmelidir',
          'Molicel P30B veri sayfasından gelir',
          'SIL simülasyonu gerçek STM32 saat çevrimini ölçer',
        ],
        correctIndex: 0,
        explanation: 'Kural: SIL bilgisayarda çalışır, STM32 WCET vermez. Gerçek WCET hedefte DWT çevrim sayacıyla ölçülür.',
      },
    ],
    codeFile: { path: 'core/bms_tasks.c', label: 'bms_tasks.c' },
    lesson: { id: '06-zamanlama-analizi', label: 'Ders 06 · RTA ve WCET' },
    advancedView: { view: 'timing', label: 'RTOS Zamanlama labını aç' },
  },
  {
    id: 'step-11-can',
    number: 11,
    title: 'CAN haberleşmesi: Slave → Master → Araç',
    shortTitle: 'CAN Haberleşmesi',
    goal: 'Slave kartlardan gelen hücre/sıcaklık verisinin ve araca giden 100 ms CAN çerçevelerinin yapısını görmek.',
    explanation: [
      'BMS yalnız kendi içinde koruma yapmaz; araç beyni (VCU), motor sürücüsü ve şarj cihazıyla konuşmak zorundadır. Her 100 ms\'de paket gerilimi, akımı, SOC, hata bayrakları ve izin verilen şarj/deşarj akım limitleri CAN hattına basılır.',
      'Not: Ara raporda 5 slave kartı ve 100 ms CAN periyodu tanımlı, ama CAN ID\'leri ve bayt yerleşimi henüz tanımlanmadı (bms_task_can_step boş). Haberleşme görünümündeki çerçeveler senin tasarlayacağın DBC için "Lab önerisi" taslağıdır.',
    ],
    provenanceNote: 'Ara rapor IP12: CAN periyodu 100 ms, 5 slave kart. CAN ID (0x180–0x183) ve bayt düzeni lab önerisidir.',
    focusBlocks: ['slave_afe', 'comm_iso', 'mcu_master', 'can_vehicle'],
    suggestedView: 'comm',
    tryThis: {
      instruction: 'Haritayı "4. Haberleşme" görünümüne geçir ve Master → Araç CAN çerçevelerinden birine (ör. 0x180 veya 0x181) tıklayıp 8 baytlık hex içeriğini incele.',
      control: 'openComm',
      successNote: 'Çerçeve çözücü açıldı! Canlı kaydırıcıyı oynatırsan CAN baytlarının (ör. akım, limitler, hata bitleri) anında nasıl değiştiğini görebilirsin.',
      check: ({ viewMode, selectedCommFrameId }) => viewMode === 'comm' && selectedCommFrameId.startsWith('can-'),
    },
    quiz: [
      {
        id: 'q11-1',
        prompt: 'CAN çerçevelerinde "Alive counter" (canlılık sayacı) ve CRC neden kullanılır?',
        options: [
          'Alıcı (VCU/şarj cihazı) hattın donmadığını ve baytların gürültüyle bozulmadığını anlayabilsin diye',
          'CAN hızını iki katına çıkarmak için',
          'Hücreleri dengelemek için',
        ],
        correctIndex: 0,
        explanation: 'BMS kilitlenip aynı paketi sürekli tekrarlasa bile canlılık sayacının durması alıcıyı uyarır.',
      },
      {
        id: 'q11-2',
        prompt: 'Bir koruma hatası (ör. Şarj OC) oluşunca BMS_Limits (0x181) mesajında izin verilen şarj akımı (CCL) ne olmalıdır?',
        options: ['72 A kalmalıdır', '0 A\'e düşürülerek şarj cihazının akımı kesmesi istenmelidir', '100 A yapılmalıdır'],
        correctIndex: 1,
        explanation: 'BMS hem kontaktörü açar hem de CAN limitlerini 0 A bildirerek şarj cihazı/sürücüyü bilgilendirir.',
      },
    ],
    codeFile: { path: 'core/bms_app.c', label: 'bms_app.c (bms_task_can_step)' },
  },
  {
    id: 'step-12-firmware',
    number: 12,
    title: 'Kendi firmware\'imi yaz (SIL döngüsü)',
    shortTitle: 'Firmware Yaz (SIL)',
    goal: 'Portatif C çekirdeğini düzenleyip derlemeyi ve SIL kipinde sanal 35S8P paketle kapalı döngüde koşturmayı öğrenmek.',
    explanation: [
      'Artık tüm büyük resmi biliyorsun! Bu laboratuvarda sağdaki "</> Kod & Ders" çekmecesinden firmware/core altındaki gerçek C dosyalarını (bms_config.h, bms_adc.c, bms_protect.c, bms_tasks.c) düzenleyip derleyebilirsin.',
      'İleri → Canlı Koşu sekmesinde Kontrolcüyü "Benim firmware\'im (SIL)" seçip Başlat dediğinde sanal batarya .NET\'te, koruma ve kontaktör kararı ise senin C kodunda çalışır. Unutma: Cortex-M4 tek hassasiyetli FPU kullanır, firmware/core içinde double yasaktır (-Wdouble-promotion -Werror).',
    ],
    provenanceNote: 'GEMINI.md Kural 5 & 7: SIL\'de geçen kod kartta kesin çalışır denmez (PIL/MEAS ayrı); firmware/core\'da double yok.',
    focusBlocks: ['mcu_master', 'rtos_tasks', 'adc_dma', 'contactor'],
    suggestedView: 'role',
    tryThis: {
      instruction: 'Sağ çekmeceden core/bms_protect.c dosyasını aç veya "Canlı Koşu (SIL)" ekranına gidip kendi firmware\'ini derleyip koşturmaya hazır ol.',
      control: 'openFirmware',
      successNote: 'Tebrikler! 12 adımlık BMS temel yolunu tamamladın. Artık kendi C firmware\'ini değiştirip SIL senaryolarında güvenle deneyebilirsin.',
      check: ({ visitedCodeOrAdvanced }) => visitedCodeOrAdvanced,
    },
    quiz: [
      {
        id: 'q12-1',
        prompt: 'firmware/core içindeki C kodunda neden double yerine float (ör. 4.22f) kullanmak zorunludur?',
        options: [
          'STM32F446RE Cortex-M4 FPU tek hassasiyetlidir (float); double yavaş yazılım emülasyonu tetikler ve CI bunu -Werror ile engeller',
          'C dilinde double yoktur',
          'float daha fazla bellek tüketir',
        ],
        correctIndex: 0,
        explanation: 'Tek hassasiyetli donanım FPU sayesinde float işlemleri birkaç saat çevriminde biter; double ise WCET\'i şişirir.',
      },
      {
        id: 'q12-2',
        prompt: 'Yazdığın C firmware\'i SIL kipinde tüm testlerden geçerse STM32 kartında da kesin sorunsuz çalışır diyebilir miyiz?',
        options: [
          'Evet, SIL donanımla birebir aynıdır',
          'Hayır: SIL mantığı doğrular; gerçek ADC gürültüsü, DMA zamanlaması ve WCET hedefte PIL/MEAS ile ayrıca doğrulanmalıdır',
          'SIL yalnız CSS test eder',
        ],
        correctIndex: 1,
        explanation: 'Kural 5: SIM, SIL, PIL ve MEAS ayrı doğrulama kipleridir; SIL\'de geçen kod kartta da otomatik geçer denmez.',
      },
    ],
    codeFile: { path: 'core/bms_protect.c', label: 'core/bms_protect.c aç' },
    lesson: { id: '05-sil-nasil-calisir', label: 'Ders 05 · SIL nasıl çalışır' },
    advancedView: { view: 'live', label: 'Canlı Koşu (SIL) ekranına git' },
  },
]
