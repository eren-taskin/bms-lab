import type {
  HintLadder,
  InterviewQuestion,
  LessonExercise,
  PredictionChallenge,
  SourceReference,
  WhyQuestion,
} from '../types'

/**
 * EMB-00.13 (Interrupt ve NVIC) ders icerigi — A-N standart sablonuna uygun.
 * Ana kaynak: docs/egitim/OGRETIM-PLANI.md Bolum 5, 7, 8 (EMB-00.13), 15, 19.
 */
export const EMB0013_META = {
  id: 'EMB-00.13',
  title: 'Interrupt ve NVIC',
  titleEn: 'Interrupts and Nested Vectored Interrupt Controller',
  learningObjectives: [
    'Kesme (Interrupt) olmadan polling yaklaşımının 272,7 kSPS BMS ölçümünde CPU’yu neden kilitlediğini sayısal olarak açıklayabilmek.',
    'Olay → IRQ → NVIC (ISER/ISPR/IPR/BASEPRI) → Donanımsal Stack Çerçevesi → ISR → EXC_RETURN → Ana Programa Dönüş zincirini adım adım izleyebilmek.',
    'Cortex-M4 NVIC öncelik yönü (küçük sayı = yüksek öncelik) ile FreeRTOS görev önceliği yönü (büyük sayı = yüksek öncelik) arasındaki farkı ayırt edebilmek.',
    'Preemption, Pending bekleme, kritik bölge maskelemesi (BASEPRI) ve uzun ISR taşmasının BMS güvenliğine etkisini deneyip yorumlayabilmek.',
    'Timer → ADC → DMA → Interrupt → CPU → FreeRTOS bütünleşik BMS ölçüm yolunu tek sistem üzerinde bağlayabilmek.',
  ],
  problemIntro: {
    title: 'Önce problem: Kesme olmasaydı BMS nasıl çalışırdı?',
    withoutInterrupt:
      'STM32F446RE üzerindeki akım ölçüm zinciri saniyede ~272 727 örnek alır (her 3,67 µs’de bir dönüşüm, 10 ms’de 2727 örneklik blok). Kesme olmasaydı CPU ya her 3,67 µs’de bir "ADC bitti mi?" diye sorarak (polling) tamamen kilitlenir ya da diğer görevleri (koruma, SOC, CAN) çalıştırırken blok sonunu kaçırırdı.',
    solutionSummary:
      'Interrupt (kesme) mekanizması bu ilişkiyi tersine çevirir: CPU çevre birimini beklemez; çevre birimi (DMA) işi bitirince NVIC üzerinden CPU’nun omzuna dokunur. CPU kaldığı bağlamı Stack’e saklar, kısa ISR’yi çalıştırır ve kaldığı satıra döner.',
  },
  sources: [
    {
      label: 'Ara rapor (30.11.2026) — Gömülü yazılım ve ölçüm altyapısı',
      provenance: 'report',
      note: '272,7 kSPS örnekleme, 2727 örneklik ~10 ms DMA bloğu, ≤ 100 ms hata tepki hedefi.',
    },
    {
      label: 'firmware/target/bms_target.c & bms_freertos.c',
      provenance: 'assumption',
      note: 'TIM2 ARR=329 (F446) / 307 (F401) → 272 727 Hz, DMA2_Stream0_IRQn, NVIC prio >= 5 (lab önerisi, donanımda denenmedi).',
    },
    {
      label: 'ARM Cortex-M4 Exception Modeli (Kavramsal Görselleştirme)',
      provenance: 'conceptual',
      note: '8-kelime donanım stack çerçevesi (xPSR..R0), NVIC ISER/ISPR/IABR/IPR/BASEPRI ve EXC_RETURN; adresler ve ISR süreleri eğitim amaçlı sanaldır.',
    },
  ] satisfies SourceReference[],
}

/** Bolum 5.5: Her konuda bulunmasi gereken "Neden?" ve "Olmasaydi ne olurdu?" sorulari */
export const EMB0013_WHY_QUESTIONS: WhyQuestion[] = [
  {
    index: 1,
    question: 'Interrupt (kesme) tam olarak nedir?',
    answer:
      'Donanım çevre biriminin (Timer, DMA, EXTI vb.) bir olay gerçekleştiğinde CPU’nun yürüttüğü normal kodu güvenli biçimde geçici olarak durdurup ilgili ISR fonksiyonunu çalıştırmasını sağlayan donanım mekanizmasıdır.',
  },
  {
    index: 2,
    question: 'Neden buna ihtiyaç duyuyoruz?',
    answer:
      'CPU’nun yavaş veya periyodik donanım olaylarını boş döngüyle (polling) beklemesini önlemek ve acil olaylara (ör. donanım aşırı akım uyarısı veya tamamlanan 10 ms DMA bloğu) mikro-saniyeler içinde tepki verebilmek için.',
  },
  {
    index: 3,
    question: 'Bu olmadan (polling ile) sistem nasıl çalışır?',
    answer:
      'CPU sürekli durum bayrağını okur (while(!(DMA2->LISR & HTIF0))). Bu sırada koruma, SOC ve CAN görevleri çalışamaz; ya da başka işe dalarsa bloğu zamanında yakalayamaz ve veri kaybı olur.',
  },
  {
    index: 4,
    question: 'Fiziksel çalışma mantığı nedir?',
    answer:
      'Çevre biriminin kesme hattı silikon içindeki fiziksel bir sinyal yoluyla NVIC’e bağlanır. Bayrak kalkınca NVIC pending (ISPR) bitini 1 yapar, öncelik uygunsa CPU’yu exception girişine geçirir.',
  },
  {
    index: 5,
    question: 'CPU bu işin neresinde?',
    answer:
      'Ölçüm toplama sırasında CPU devrede değildir (TIM2+ADC+DMA çalışır). Kesme geldiğinde CPU mevcut komutu bitirir, 8 register’ı otomatik Stack’e iter, ISR’yi çalıştırır ve EXC_RETURN ile eski satırına döner.',
  },
  {
    index: 6,
    question: 'Veri nereden geliyor ve nereye gidiyor?',
    answer:
      'ADC ölçümleri DMA ile doğrudan RAM’deki s_dma tamponuna yazılır. Kesme veriyi taşımaz; yalnızca "2727 örnek RAM’de hazır" bilgisini CPU’ya iletir.',
  },
  {
    index: 7,
    question: 'Yazılım bu donanımı nasıl kontrol ediyor?',
    answer:
      'NVIC register’ları (HAL_NVIC_SetPriority, HAL_NVIC_EnableIRQ → IPR ve ISER), çevre birimi IE bitleri (HTIE/TCIE) ve kritik bölgelerde BASEPRI (taskENTER_CRITICAL) üzerinden.',
  },
  {
    index: 8,
    question: 'Bunun avantajı nedir?',
    answer:
      'CPU zamanının ~%98’i BMS algoritmalarına kalır, olay gecikmesi deterministik ve çok kısadır, yüksek öncelikli hata kesmeleri düşük öncelikli işleri bölebilir.',
  },
  {
    index: 9,
    question: 'Sınırlaması veya maliyeti nedir?',
    answer:
      'Her kesme Stack alanı tüketir (en az 32 bayt donanım çerçevesi + ISR yerelleri). ISR gereğinden uzun sürerse görevler aç kalır; paylaşılan verilere kritik bölge/atomiklik uygulanmazsa yarış durumu (race condition) oluşur.',
  },
  {
    index: 10,
    question: 'Bizim BMS projemizde nerede kullanılıyor?',
    answer:
      'target/bms_target.c içinde DMA2_Stream0_IRQn yarım/tam tampon callback’leriyle bms_adc_on_block() çağırır; VREFINT enjeksiyon kesmesi VDDA’yı günceller; bms_freertos.c:107 ise DMA NVIC önceliğinin >= 5 olduğunu denetler.',
  },
]

/** Deney oncesi tahmin sorulari (Bolum 5.9 + Yanilgi Kaydi Bolum 5.6) */
export const EMB0013_PREDICTIONS: PredictionChallenge[] = [
  {
    id: 'pred-preempt',
    scenarioId: 'preempt',
    prompt:
      'DMA ISR’si (NVIC önceliği = 5) çalışırken, acil donanım hatası EXTI kesmesi (NVIC önceliği = 2) geliyor. Ne olacağını tahmin et:',
    contextHint: 'İpucu: Cortex-M4 NVIC öncelik sayı yönünü düşün (0 ile 15 arası).',
    recheckPrompt: 'Şimdi "Deneyi Çalıştır" ile zaman çizelgesini gör ve Stack çerçevesi sayısını kontrol et.',
    options: [
      {
        id: 'dma_wins',
        label: '5 sayısı 2’den büyük olduğu için DMA ISR’si daha yüksek önceliklidir; EXTI bekler.',
        isCorrect: false,
        correctPart: 'Öncelik karşılaştırmasını sayısal değere bağlaman doğru bir başlangıç.',
        wrongPart: 'FreeRTOS kuralını (büyük sayı = yüksek öncelik) Cortex-M4 NVIC’e uyguladın.',
        explanation:
          'Cortex-M4 NVIC’de kural TERSİDİR: daha küçük sayısal değer daha yüksek kesme önceliğidir (0 en acil, 15 en düşük). Bu yüzden EXTI (2), DMA’yı (5) anında böler (Preemption).',
        misconceptionId: 'M-INT-01',
        misconceptionTitle: 'NVIC’de büyük sayının yüksek öncelik sanılması',
      },
      {
        id: 'exti_preempts',
        label: 'EXTI (2) sayısal olarak küçük = daha yüksek öncelikli olduğu için DMA ISR’sini anında böler (Preemption).',
        isCorrect: true,
        correctPart: 'Cortex-M4 NVIC yönünü (küçük sayı = yüksek öncelik) ve iç içe kesme (preemption) davranışını doğru bildin.',
        wrongPart: 'Hata yok.',
        explanation:
          'NVIC, EXTI (2) < DMA (5) olduğunu görür, ikinci bir 32 baytlık donanım stack çerçevesi iter, EXTI’yi bitirir ve sonra DMA ISR’sine geri döner.',
      },
      {
        id: 'exti_dropped',
        label: 'CPU zaten ISR içinde olduğu için gelen EXTI kesmesi kaybolur.',
        isCorrect: false,
        correctPart: 'CPU’nun o anda Handler Mode’da olduğunu fark ettin.',
        wrongPart: 'Cortex-M4’te ikinci kesme kaybolmaz; NVIC ("Nested" = iç içe) tam olarak bu yüzden vardır.',
        explanation:
          'Daha yüksek öncelikli kesme aktif ISR’yi böler (Preemption); daha düşük öncelikli olsa bile kaybolmaz, NVIC ISPR’de bekler (Pending).',
        misconceptionId: 'M-INT-02',
        misconceptionTitle: 'ISR sırasında gelen kesmenin kaybolduğunun sanılması',
      },
    ],
  },
  {
    id: 'pred-pending',
    scenarioId: 'pending',
    prompt:
      'Yüksek öncelikli EXTI ISR’si (NVIC prio = 2) çalışırken daha düşük öncelikli DMA IRQ56 (NVIC prio = 5) geliyor. DMA isteğine ne olur?',
    contextHint: 'İpucu: NVIC’in ISPR (Interrupt Set-Pending Register) bitini düşün.',
    recheckPrompt: 'Deneyi çalıştır ve EXTI bittiği andaki geçişi incele.',
    options: [
      {
        id: 'pending_saved',
        label: 'EXTI bölünmez; DMA isteği NVIC ISPR’de Pending olarak bekler ve EXTI biter bitmez çalışır.',
        isCorrect: true,
        correctPart: 'Pending mekanizmasını ve yüksek öncelikli kesmenin korunmasını doğru yakaladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'P5 >= P2 olduğu için DMA, EXTI’yi bölemez. Ancak NVIC isteği ISPR bitinde tutar ve EXTI bittiğinde ana programa dönmeden hemen DMA ISR’sine geçer.',
      },
      {
        id: 'dma_lost',
        label: 'EXTI daha yüksek öncelikli olduğu için DMA isteği iptal edilir ve o 10 ms blok kaybolur.',
        isCorrect: false,
        correctPart: 'EXTI’nin bölünmeyeceğini doğru belirttin.',
        wrongPart: 'Tek bir düşük öncelikli isteğin hemen kaybolduğunu varsaydın.',
        explanation:
          'NVIC bekleyen isteği ISPR bitinde saklar. Blok yalnızca EXTI (veya başka bir gecikme) 10 ms’lik bir sonraki DMA bloğuna kadar sürerse taşarak kaybolur.',
        misconceptionId: 'M-INT-02',
        misconceptionTitle: 'Bekleyen kesmenin kaybolduğunun sanılması',
      },
      {
        id: 'dma_preempts',
        label: 'DMA her zaman donanım ölçümü taşıdığı için EXTI’yi böler.',
        isCorrect: false,
        correctPart: 'DMA’nın donanım çevre birimi olduğunu biliyorsun.',
        wrongPart: 'NVIC çevre biriminin adına değil, yalnızca programlanan sayısal önceliğe bakar.',
        explanation:
          'DMA’nın önceliği 5, EXTI’nin önceliği 2 olduğu için NVIC EXTI’yi üstün tutar.',
        misconceptionId: 'M-INT-03',
        misconceptionTitle: 'DMA kesmesinin her zaman en yüksek öncelikli sanılması',
      },
    ],
  },
  {
    id: 'pred-masked',
    scenarioId: 'masked',
    prompt:
      'FreeRTOS kritik bölgesinde BASEPRI = 5 iken (taskENTER_CRITICAL), DMA NVIC önceliğini yanlışlıkla 3 yaparsan ne olur?',
    contextHint: 'İpucu: BASEPRI = 5 kuralı: öncelik >= 5 maskelenir, öncelik < 5 geçer.',
    recheckPrompt: 'Deneyde DMA önceliğini 5 ve 3 yaparak iki durumu karşılaştır.',
    options: [
      {
        id: 'breaks_critical',
        label: 'DMA (3) BASEPRI (5) engelini aşar ve kritik bölgeyi delerek yarış durumu (race condition) yaratır.',
        isCorrect: true,
        correctPart: 'BASEPRI sınırının yönünü ve FreeRTOS kritik bölge güvenliğini doğru çözümledin.',
        wrongPart: 'Hata yok.',
        explanation:
          'BASEPRI = 5 yalnızca önceliği 5..15 arasındaki kesmeleri maskeler. 0..4 arası kesmeler maskelenmez. Bu yüzden target/bms_freertos.c:107 configASSERT ile NVIC_GetPriority(DMA) >= 5 şartını zorunlu kılar.',
      },
      {
        id: 'still_masked',
        label: 'taskENTER_CRITICAL() işlemcideki tüm kesmeleri istisnasız kapatır, DMA yine bekler.',
        isCorrect: false,
        correctPart: 'Kritik bölgenin paylaşılan veriyi koruma amacını doğru biliyorsun.',
        wrongPart: 'FreeRTOS Cortex-M portunda taskENTER_CRITICAL() PRIMASK değil BASEPRI kullanır.',
        explanation:
          'FreeRTOS, çok acil donanım kesmelerinin (0..4) sıfır gecikmeyle çalışabilmesi için yalnız >= configMAX_SYSCALL_INTERRUPT_PRIORITY kesmelerini maskeler. Kritik veriyle paylaşılan DMA kesmesi bu yüzden >= 5 olmalıdır.',
        misconceptionId: 'M-INT-04',
        misconceptionTitle: 'FreeRTOS kritik bölgesinin tüm kesmeleri kapattığının sanılması',
      },
    ],
  },
  {
    id: 'pred-long-isr',
    scenarioId: 'long_isr',
    prompt:
      'DMA 10 ms’de bir yeni blok üretirken, DMA ISR’nin içine ağır bir işlem/bekletme koyup süresini 11,5 ms yaparsan ne olur?',
    contextHint: 'İpucu: Ping-pong tamponun diğer yarısı 10 ms’de dolar.',
    recheckPrompt: 'Deneyi 180 µs ve 11 500 µs ile çalıştırıp farkı gözlemle.',
    options: [
      {
        id: 'overrun_starve',
        label: '1. ISR bitmeden 2. blok gelir; ping-pong tampon üzerine yazılır (blok kaybı) ve FreeRTOS görevleri aç kalır.',
        isCorrect: true,
        correctPart: 'Gerçek zamanlı bütçe taşmasını ve görev açlığını doğru öngördün.',
        wrongPart: 'Hata yok.',
        explanation:
          'ISR, tüm FreeRTOS görevlerinden yüksek önceliklidir. 11,5 ms boyunca ne koruma ne SOC çalışabilir; üstelik 10 ms sonunda DMA diğer yarıyı doldurup ilk yarıyı ezmeye başlar.',
      },
      {
        id: 'dma_pauses',
        label: 'DMA, CPU’nun ISR’yi bitirmesini bekleyip ölçümü otomatik duraklatır.',
        isCorrect: false,
        correctPart: 'DMA ile CPU arasında bir senkronizasyon ihtiyacı olduğunu sezdin.',
        wrongPart: 'Circular (dairesel) moddaki TIM2+ADC+DMA, CPU’yu beklemez; sabit saat hızıyla yazmaya devam eder.',
        explanation:
          'Gerçek zamanlı donanım beklemez. Bu yüzden ISR her zaman blok periyodunun çok küçük bir kesrinde (ör. < %2) bitmelidir.',
        misconceptionId: 'M-INT-05',
        misconceptionTitle: 'Dairesel DMA’nın CPU’yu beklediğinin sanılması',
      },
    ],
  },
]

/** 5 seviyeli asamali ipucu merdiveni (Bolum 5.8) */
export const EMB0013_HINT_LADDER: HintLadder = {
  id: 'hint-nvic-bms',
  title: 'Uygulama Görevi: DMA Kesme Önceliği ve Kısa ISR Tasarımı',
  problemStatement:
    'BMS hedef kodunda (target/bms_freertos.c ve target/bms_target.c), DMA2_Stream0 kesmesi her 10 ms’de bir s_dma tamponundan yük (As) biriktiriyor; aynı yükü SOC görevi bms_hal_critical_enter() içinde okuyor. FreeRTOS configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY = 5 olduğuna göre, DMA kesme önceliğini nasıl yapılandırmalı ve başlangıçta bunu nasıl doğrulamalısın?',
  starterCode: `/* Hedef: DMA kesmesi kritik bolgeyle maskelenebilsin,
 * ama dusuk oncelikli UART kesmesinden (prio 9) daha acil olsun. */
void bms_nvic_setup(void)
{
    uint32_t dma_prio = /* TODO: 0..15 arasi uygun deger */;
    HAL_NVIC_SetPriority(DMA2_Stream0_IRQn, dma_prio, 0);
    HAL_NVIC_EnableIRQ(DMA2_Stream0_IRQn);

    /* TODO: Yanlis CubeMX ayarini baslangicta yakala */
}`,
  levels: [
    'Seviye 1 (Düşünme yönü): İki koşulu aynı anda sağlaman gerekiyor. Birincisi, bms_hal_critical_enter() (BASEPRI = 5) bu kesmeyi durdurabilmeli. İkincisi, Cortex-M4’te küçük sayı yüksek öncelik demektir.',
    'Seviye 2 (Kullanılacak kavram ve fonksiyon): BASEPRI = 5 iken maskelenmek için öncelik >= 5 olmalı. Başlangıçta kontrol için CMSIS NVIC_GetPriority(DMA2_Stream0_IRQn) ve FreeRTOS configASSERT(...) kullanılır.',
    'Seviye 3 (Sözde kod / Pseudocode):\n1) dma_prio için 5 (en yüksek maskelenebilir öncelik) veya 6 seç.\n2) HAL_NVIC_SetPriority ve HAL_NVIC_EnableIRQ çağır.\n3) Eğer NVIC_GetPriority(DMA2_Stream0_IRQn) < 5 ise assert ile sistemi durdur.',
    'Seviye 4 (Eksik parçalar):\n  uint32_t dma_prio = 5u; /* >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY, < 9 (UART) */\n  ...\n  configASSERT(NVIC_GetPriority(DMA2_Stream0_IRQn) >= ___);',
    `Seviye 5 (Tam çözüm ve satır satır açıklama):
void bms_nvic_setup(void)
{
    /* 5: FreeRTOS kritik bolgesi (BASEPRI=5) ile maskelenebilen en yuksek kesme onceligi.
     * 0..4 arasi secilirse taskENTER_CRITICAL() DMA'yi durduramaz ve yuk kaybi olur.
     * 9 (UART) degerinden kucuk oldugu icin DMA, UART'tan daha acildir. */
    uint32_t dma_prio = 5u;
    HAL_NVIC_SetPriority(DMA2_Stream0_IRQn, dma_prio, 0u);
    HAL_NVIC_EnableIRQ(DMA2_Stream0_IRQn);

    /* Gercek projedeki target/bms_freertos.c:107 guvenlik denetimi: */
    configASSERT(NVIC_GetPriority(DMA2_Stream0_IRQn) >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY);
}`,
  ],
}

/** Bolum 15: Farkli soru turleri (yalniz coktan secmeli degil!) */
export const EMB0013_EXERCISES: LessonExercise[] = [
  {
    id: 'ex-ordering-chain',
    kind: 'ordering',
    title: '1. Veri ve Kontrol Yolu Sıralama (Timer → CPU)',
    prompt: 'BMS akım ölçümünde bir 10 ms bloğun donanımdan yazılıma ulaşma sırasını doğru dizecek şekilde sırala:',
    orderItems: [
      'TIM2 TRGO (272 727 Hz) ADC dönüşümünü tetikler',
      'ADC1/2 dönüşüm sonucunu ADC_DR register’ına yazar',
      'DMA2 Stream0 veriyi CPU olmadan RAM’deki s_dma tamponuna taşır',
      '2727. örnekte DMA2 IRQ56 hattı üzerinden NVIC’e kesme isteği gider',
      'NVIC önceliği onaylar, CPU 8 register’ı Stack’e itip bms_adc_on_block() ISR’sini çalıştırır',
    ],
    orderExplanation:
      'Önemli nokta: DMA veriyi CPU’ya değil RAM’e taşır; NVIC/Interrupt ise veriyi taşımaz, 2727 örnek tamamlandığında CPU’ya haber verir.',
  },
  {
    id: 'ex-numeric-irq-rate',
    kind: 'numeric',
    title: '2. Sayısal Hesaplama: DMA Kesme Frekansı',
    prompt:
      'BMS akım ölçümünde örnekleme hızı 272 700 Hz (ara rapor) ve bir DMA yarım tamponu 2727 örnekten oluşuyor. DMA blok sonu kesmesi saniyede kaç kez (Hz) tetiklenir?',
    numericExpected: 100,
    numericTolerance: 0.5,
    numericUnit: 'Hz (kesme/saniye)',
    numericExplanation:
      'f_IRQ = 272 700 / 2727 = 100 Hz (her 10 ms’de 1 kesme). DMA olmasaydı saniyede 272 700 kesme gelirdi — DMA kesme sıklığını 2727 kat azaltır!',
  },
  {
    id: 'ex-code-reading',
    kind: 'code_reading',
    title: '3. Kod Okuma: target/bms_freertos.c Satır 107',
    prompt: 'Gerçek BMS hedef dosyasındaki bu satır neyi engellemek için yazılmıştır?',
    codeSnippet: `/* target/bms_freertos.c:107 */
configASSERT(NVIC_GetPriority(BMS_ADC_DMA_IRQn) >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY);`,
    options: [
      {
        id: 'opt-race',
        label: 'DMA kesmesinin BASEPRI sınırını aşıp taskENTER_CRITICAL() kritik bölgesini delmesini engeller.',
        isCorrect: true,
        correctPart: 'Cortex-M4 NVIC sayısal yönü (>=) ile FreeRTOS BASEPRI maskelemesi ilişkisini doğru okudun.',
        wrongPart: 'Hata yok.',
        explanation:
          'DMA önceliği 0..4 arası seçilirse taskENTER_CRITICAL() onu durduramaz ve bms_adc_take_charge_as() yük okurken yarış durumu oluşur. Assert bu yapılandırma hatasını hemen yakalar.',
      },
      {
        id: 'opt-speed',
        label: 'DMA’nın CPU’dan daha hızlı çalışıp ADC’yi yakmasını engeller.',
        isCorrect: false,
        correctPart: 'Bu satırın bir güvenlik kontrolü olduğunu fark ettin.',
        wrongPart: 'NVIC önceliği DMA’nın aktarım hızını değil, kesme maskeleme ve sıralama hakkını belirler.',
        explanation: 'Amaç yazılım eşzamanlılık güvenliğidir: kritik bölgenin DMA kesmesini gerçekten durdurabilmesi.',
        misconceptionId: 'M-INT-04',
        misconceptionTitle: 'NVIC önceliğinin aktarım hızı sanılması',
      },
    ],
  },
  {
    id: 'ex-debug-storm',
    kind: 'debug',
    title: '4. Hata Ayıklama: Sonsuz Kesme Fırtınası',
    prompt:
      'Bare-metal bir deneyde Timer kesmesini kendin yazdın. İlk Timer olayı geldiği anda ana program tamamen dondu, debugger’da CPU sürekli TIM2_IRQHandler içinde dönüyor. En olası sebep nedir?',
    options: [
      {
        id: 'opt-flag',
        label: 'ISR içinde Timer’ın UIF (Update Interrupt Flag) kesme bayrağı temizlenmedi.',
        isCorrect: true,
        correctPart: 'Donanımsal kesme bayrağı temizleme zorunluluğunu doğru yakaladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Bayrak 1 kaldığı sürece kesmeden çıkıldığı anda NVIC isteği hâlâ aktif görür ve CPU tekrar aynı ISR’ye girer (Interrupt Storm). HAL sürücüleri bunu otomatik temizler, bare-metal register kodunda sen sıfırlamalısın.',
      },
      {
        id: 'opt-ram',
        label: 'Flash belleği dolduğu için CPU main() adresini unuttu.',
        isCorrect: false,
        correctPart: 'CPU’nun ana programa dönemediğini gözlemledin.',
        wrongPart: 'Flash salt okunur program belleğidir; çalışma zamanında dolmaz.',
        explanation: 'Asıl sebep çevre birimi bayrağının (SR.UIF) temizlenmemesi nedeniyle kesmenin sürekli yeniden tetiklenmesidir.',
      },
    ],
  },
  {
    id: 'ex-free-text',
    kind: 'free_text',
    title: '5. Kendi Cümlelerinle Açıkla (Yerel Öz-Değerlendirme)',
    prompt:
      'Bir teknik mülakatta "DMA veriyi CPU’ya mı taşır, Interrupt ne işe yarar ve FreeRTOS task ile farkı nedir?" diye soruldu. Kendi cevabını yaz, sonra aşağıdaki ölçütlerle karşılaştır:',
    rubricCriteria: [
      'DMA’nın veriyi CPU’ya değil doğrudan RAM’e (s_dma) taşıdığını belirttin mi?',
      'Interrupt’ın veriyi taşımadığını, yalnızca blok bitince NVIC üzerinden CPU’ya haber verdiğini söyledin mi?',
      'Interrupt’ın donanım/NVIC tarafından tetiklendiğini ve kısa tutulması gerektiğini, FreeRTOS task’ın ise yazılım scheduler tarafından yönetildiğini ve bloke olabildiğini (vTaskDelayUntil) ayırdın mı?',
      'NVIC önceliğinde küçük sayının, FreeRTOS’ta ise büyük sayının yüksek öncelik olduğunu vurguladın mı?',
    ],
    modelAnswer:
      'DMA, ADC_DR register’ından aldığı 2727 örneği CPU’yu meşgul etmeden doğrudan RAM’deki s_dma tamponuna yazar. Blok tamamlandığında DMA fiziksel IRQ hattıyla NVIC’e haber verir; NVIC öncelik uygunsa CPU’nun bağlamını (8 register) Stack’e saklayıp kısa bms_adc_on_block ISR’sini çalıştırır. Interrupt donanım/NVIC kaynaklıdır, bloke olamaz ve çok kısa tutulmalıdır; FreeRTOS task’ları ise yazılım zamanlayıcı (scheduler) tarafından yönetilir, mutex/delay ile bloke olabilir. Ayrıca Cortex-M4 NVIC’de küçük sayı yüksek öncelik iken FreeRTOS’ta büyük sayı yüksek önceliktir.',
  },
]

/** Bolum 19: Deneyle baglantili mulakat sorulari */
export const EMB0013_INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  {
    id: 'iq-1',
    category: 'tanım',
    question: 'Interrupt (ISR) ile FreeRTOS task arasındaki temel farklar nelerdir?',
    guidance:
      'Tetikleyici (donanım/NVIC vs yazılım scheduler), öncelik yönü (NVIC küçük sayı vs FreeRTOS büyük sayı), bloke olabilme (ISR asla bloke olamaz, yalnız FromISR API kullanır) ve süre bütçesi (ISR mikrosaniyeler) üzerinden cevapla.',
    experimentLink: 'Adım 7 ve Uzun ISR senaryosu',
  },
  {
    id: 'iq-2',
    category: 'kod okuma',
    question: 'Cortex-M4’te bir ISR sıradan bir C fonksiyonu gibi (özel assembly giriş/çıkışı olmadan) nasıl yazılabiliyor?',
    guidance:
      'Donanımsal Hardware Stacking sayesinde: CPU exception girişinde xPSR, PC, LR, R12, R3..R0 register’larını otomatik Stack’e iter (AAPCS caller-saved uyumlu) ve LR’ye EXC_RETURN koyar.',
    experimentLink: 'Adım 5 (Stack Push) ve Adım 8 (EXC_RETURN)',
  },
  {
    id: 'iq-3',
    category: 'hata ayıklama',
    question: 'BMS’de DMA kesme önceliğini 2, FreeRTOS configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY değerini 5 yaparsan ne tür bir hata doğar?',
    guidance:
      'taskENTER_CRITICAL() BASEPRI=5 yazar; 2 < 5 olduğu için DMA kesmesi maskelenmez ve bms_adc_take_charge_as() paylaşılan yük değişkenini okurken kesilip yarış durumu / SOC kaybı oluşturur.',
    experimentLink: 'Kritik Bölge (BASEPRI) deneyi ve target/bms_freertos.c:107',
  },
  {
    id: 'iq-4',
    category: 'sistem tasarımı',
    question: '272,7 kSPS akım ölçümünde neden her örnekte kesme yerine DMA ping-pong (yarım/tam transfer) kesmesi kullanıyorsun?',
    guidance:
      'Her örnekte kesme 272 700 IRQ/s ile CPU’yu kesme giriş/çıkış yüküyle doyurur. 2727 örneklik ping-pong DMA kesme hızını 100 IRQ/s’ye düşürür; DMA bir yarıya yazarken CPU diğer yarıyı çakışmasız işler.',
    experimentLink: 'Polling vs Örnek-Başı ISR vs DMA Blok karşılaştırması',
  },
]
