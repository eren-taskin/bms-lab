import type {
  HintLadder,
  InterviewQuestion,
  LessonExercise,
  PredictionChallenge,
  SourceReference,
  WhyQuestion,
} from '../types'

/**
 * EMB-00.14 (Stack ve Context) pedagojik icerigi.
 * Ana kaynak: docs/egitim/OGRETIM-PLANI.md Bolum 8 (EMB-00.14), 15, 19.
 */
export const EMB0014_META = {
  id: 'EMB-00.14',
  title: 'Stack ve Context',
  titleEn: 'Stack Frame, MSP/PSP and RTOS Context Switch',
  problemIntro: {
    title: 'Önce problem: Stack ve Context olmasaydı ne olurdu?',
    withoutStack:
      'Cortex-M4’ün içinde yalnızca bir avuç donanım register’ı (R0–R12, SP, LR, PC, xPSR) vardır. Stack (yığın) ve bağlam (context) saklama mekanizması olmasaydı: (1) bir fonksiyon içinden başka bir fonksiyon çağıramazdın, (2) bir kesme (ISR) ana programın register’larını ezerdi ve (3) FreeRTOS 5 ayrı BMS görevini tek CPU üzerinde sırayla yürütemezdi.',
    solutionSummary:
      'Stack, geçici çalışma verilerini ve dönüş adreslerini RAM’de katman katman (LIFO) saklar. FreeRTOS her göreve kendi özel Stack’ini (PSP) verir; Context Switch sırasında veri kopyalamadan sadece Stack Pointer’ı değiştirerek milisaniyenin kesrinde görev değiştirir.',
  },
  sources: [
    {
      label: 'firmware/target/bms_freertos.c (satır 44, 127)',
      provenance: 'assumption',
      note: 'BMS_TASK_STACK_WORDS = 256u (1 KB / görev); uxTaskGetStackHighWaterMark ile kartta ölçülüp küçültülecek (henüz kartta ölçülmedi).',
    },
    {
      label: 'firmware/target/bms_target.c (satır 39)',
      provenance: 'assumption',
      note: 's_dma ping-pong tamponu (21,8 KB) bu yüzden Stack’te değil static SRAM’de tutulur.',
    },
    {
      label: 'ARM Cortex-M4 & FreeRTOS Bağlam Modeli (Kavramsal Görselleştirme)',
      provenance: 'conceptual',
      note: 'MSP/PSP ayrımı, 8-kelime donanım + R4–R11 yazılım çerçevesi; adresler eğitim amaçlı sanaldır.',
    },
  ] satisfies SourceReference[],
}

export const EMB0014_PREDICTIONS: PredictionChallenge[] = [
  {
    id: 'pred-stk-overflow',
    scenarioId: 'overflow',
    prompt:
      'target/bms_freertos.c içinde her BMS görevine 256 kelime (1024 bayt) Stack ayrılmış. Görev fonksiyonunun içinde yanlışlıkla `uint16_t temp[512];` yerel dizisi tanımlarsan ne olur?',
    contextHint: 'İpucu: uint16_t = 2 bayt. 512 eleman kaç bayt eder? Mevcut 1024 B bütçeyle karşılaştır.',
    recheckPrompt: 'Aşağıdaki Stack Bütçesi deneyinde yerel dizi boyutunu 512 yaparak High-Water Mark sonucunu gözlemle.',
    options: [
      {
        id: 'opt-overflow',
        label: '512 × 2 = 1024 B yalnız bu dizi tutar; çağrı/context çerçevesiyle birlikte 1024 B aşılır ve Stack Taşması (komşu RAM bozulması) olur.',
        isCorrect: true,
        correctPart: 'Yerel dizinin bayt boyutunu (1024 B) ve ek çerçeve yükünü doğru hesapladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Stack’te yalnızca dizi değil, görev bağlamı (64 B) ve fonksiyon çağrı çerçeveleri de bulunur. Toplam 1024 B’ı aşınca SP başka değişkenlerin veya başka görevlerin RAM alanına taşar.',
      },
      {
        id: 'opt-auto-grow',
        label: 'STM32 donanımı Stack dolunca RAM’de otomatik olarak yeni yer açar ve güvenle devam eder.',
        isCorrect: false,
        correctPart: 'RAM’de başka boş alanlar olabileceğini düşündün.',
        wrongPart: 'Mikrodenetleyicide işletim sistemi sanal belleği (MMU) yoktur; görev stack boyutu sabittir ve otomatik büyümez.',
        explanation:
          'FreeRTOS’ta her görevin yığını sabit boyutludur. Taşma olduğunda komşu bellek sessizce bozulur; bu yüzden büyük diziler (s_dma gibi) static/global yapılır ve uxTaskGetStackHighWaterMark() ile marj ölçülür.',
        misconceptionId: 'M-STK-01',
        misconceptionTitle: 'Görev Stack’inin dolunca otomatik büyüdüğünün sanılması',
      },
      {
        id: 'opt-flash',
        label: 'Dizi büyük olduğu için derleyici onu otomatik olarak Flash belleğe koyar.',
        isCorrect: false,
        correctPart: 'Flash’ın RAM’den büyük olduğunu hatırladın.',
        wrongPart: 'Flash salt okunurdur; çalışma zamanında yazılabilen yerel (otomatik) diziler Flash’a konamaz, Stack’e ayrılır.',
        explanation:
          'Yalnızca const (salt okunur) sabit tablolar Flash’ta saklanabilir. Değiştirilebilir yerel değişkenler her zaman Stack’tedir.',
        misconceptionId: 'M-STK-02',
        misconceptionTitle: 'Yerel değişkenlerin Flash bellekte saklanabileceğinin sanılması',
      },
    ],
  },
  {
    id: 'pred-rtos-psp',
    scenarioId: 'rtos_switch',
    prompt:
      'FreeRTOS’ta measure görevinden protect görevine geçilirken (Context Switch), measure görevinin yerel değişkenleri RAM’de başka bir yere mi kopyalanır?',
    contextHint: 'İpucu: Her görevin kendi PSP yığını ve TCB->pxTopOfStack işaretçisi vardır.',
    recheckPrompt: '3. senaryoda (FreeRTOS Context Switch) Adım 2 ve 3’ü karşılaştır.',
    options: [
      {
        id: 'opt-pointer-swap',
        label: 'Hayır! Yerel değişkenler yerinde kalır; sadece CPU register’ları measure yığınına itilir ve PSP işaretçisi protect yığınına çevrilir.',
        isCorrect: true,
        correctPart: 'Pointer değişimiyle kopyasız bağlam geçişini doğru kavradın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Her görevin kendi özel yığını olduğu için yerel veriler hiç taşınmaz. Yalnız CPU’nun aktif register seti (donanım 8 + yazılım R4–R11) saklanır ve PSP değiştirilir.',
      },
      {
        id: 'opt-copy-all',
        label: 'Evet, tüm 1 KB’lık Stack alanı başka bir yedek alana kopyalanır.',
        isCorrect: false,
        correctPart: 'Görev durumunun korunması gerektiğini doğru gördün.',
        wrongPart: 'Her görev değişiminde 1 KB kopyalamak yüzlerce saat çevrimi harcar ve gereksizdir.',
        explanation:
          'FreeRTOS’ta her görev kendi sabit Stack bölgesine sahiptir; Context Switch yalnız aktif CPU register’larını itip PSP adresini TCB’de saklar.',
        misconceptionId: 'M-STK-03',
        misconceptionTitle: 'Context Switch sırasında tüm Stack’in kopyalandığının sanılması',
      },
    ],
  },
]

export const EMB0014_HINT_LADDER: HintLadder = {
  id: 'hint-stack-dma',
  title: 'Uygulama Görevi: Dangling Pointer ve Stack Taşmasını Düzelt',
  problemStatement:
    'Bir öğrenci, BMS akım ölçümünü başlatmak için 2727 elemanlı DMA tamponunu fonksiyonun içine yerel değişken olarak yazdı ve HAL_ADC_Start_DMA() çağırdı. Bu kod neden iki farklı felakete yol açar ve nasıl düzeltilmelidir?',
  starterCode: `void start_measurement_buggy(void)
{
    uint16_t dma_buf[2u * 2u * 2727u]; /* HATA 1 ve HATA 2! */
    HAL_ADC_Start_DMA(&hadc1, (uint32_t *)dma_buf, 2u * 2u * 2727u);
} /* Fonksiyon burada biter! */`,
  levels: [
    'Seviye 1 (Düşünme yönü): İki soruyu ayrı sor: (1) Bu dizi kaç bayt yer kaplar ve Stack’e sığar mı? (2) Fonksiyon bittikten 10 ms sonra DMA hâlâ bu adrese yazarken o bellek alanı kime ait olacak?',
    'Seviye 2 (Kavramlar): Stack boyut hesabı (2 * 2 * 2727 * 2 B = 21 816 B >> 1 KB görev yığını) + Yerel değişken ömrü (Stack çerçevesi fonksiyon bitince geri alınır → Dangling Pointer).',
    'Seviye 3 (Sözde kod):\n1) dma_buf dizisini fonksiyon dışına (dosya kapsamına) taşı.\n2) static anahtar kelimesiyle kalıcı SRAM’e (.bss) yerleştir.\n3) 32-bit DMA erişimi için 4 bayt hizalama (__attribute__((aligned(4)))) ekle.',
    'Seviye 4 (Eksik parçalar):\nstatic uint16_t s_dma[___] __attribute__((aligned(4)));\nvoid start_measurement_safe(void) { HAL_ADC_Start_DMA(&hadc1, (uint32_t *)s_dma, ...); }',
    `Seviye 5 (Tam çözüm — gerçek target/bms_target.c:39):
/* Kalici SRAM (.bss): fonksiyon bitse de adres gecersiz olmaz,
 * 21,8 KB'lik tampon hicbir gorevin 1 KB'lik Stack'ini tasirmaz. */
static uint16_t s_dma[2u * 2u * BMS_ADC_BLOCK_SAMPLES] __attribute__((aligned(4)));

void start_measurement_safe(void)
{
    HAL_ADC_Start_DMA(&hadc1, (uint32_t *)s_dma, 2u * 2u * BMS_ADC_BLOCK_SAMPLES);
}`,
  ],
}

export const EMB0014_EXERCISES: LessonExercise[] = [
  {
    id: 'ex14-numeric-bytes',
    kind: 'numeric',
    title: '1. Sayısal Hesaplama: Görev Stack Bütçesi',
    prompt:
      'target/bms_freertos.c:44’te BMS_TASK_STACK_WORDS = 256 olarak tanımlanmıştır. Cortex-M4’te 1 kelime (StackType_t = uint32_t) 4 bayttır. Her BMS görevi için kaç BAYT Stack ayrılmıştır?',
    numericExpected: 1024,
    numericTolerance: 0,
    numericUnit: 'bayt',
    numericExplanation:
      '256 kelime × 4 bayt/kelime = 1024 bayt (1 KB). FreeRTOS’ta xTaskCreate yığın boyutunu bayt değil KELİME cinsinden alır — bunu karıştırmak sık yapılan bir hatadır.',
  },
  {
    id: 'ex14-code-reading',
    kind: 'code_reading',
    title: '2. Kod Okuma: MSP ve PSP Ayrımı',
    prompt: 'FreeRTOS çalışırken bir DMA kesmesi geldiğinde CPU neden Handler Mode’da MSP’ye geçer?',
    codeSnippet: `/* Thread Mode (measure gorevi): SP = PSP (measure'in 1 KB yigini)
 * DMA2_Stream0_IRQHandler:      SP = MSP (ortak sistem/ISR yigini) */`,
    options: [
      {
        id: 'opt-msp-isolate',
        label: 'ISR’nin yerel değişkenlerinin tüm görevlerin 1 KB’lık PSP yığınlarını şişirmesini önlemek ve tek ortak ISR yığını kullanmak için.',
        isCorrect: true,
        correctPart: 'MSP/PSP ayrımının bellek tasarrufu ve yalıtım amacını doğru yakaladın.',
        wrongPart: 'Hata yok.',
        explanation:
          'Her görevin yığınına tüm kesme derinliğini eklemek yerine, ISR yerelleri tek MSP yığınında tutulur. Donanım yalnızca 8 kelimelik giriş çerçevesini kesilen görevin PSP’sine bırakır.',
      },
      {
        id: 'opt-msp-flash',
        label: 'MSP Flash bellekte olduğu için daha hızlıdır.',
        isCorrect: false,
        correctPart: 'MSP’nin ayrı bir pointer olduğunu gördün.',
        wrongPart: 'Hem MSP hem PSP SRAM içindedir; Flash yazılabilir Stack alanı değildir.',
        explanation: 'İki pointer da RAM’i gösterir; fark görev yığınlarıyla çekirdek/ISR yığınını ayırmaktır.',
      },
    ],
  },
  {
    id: 'ex14-free-text',
    kind: 'free_text',
    title: '3. Kendi Cümlelerinle Açıkla: Context Nedir?',
    prompt:
      'Bir mülakatta "CPU bağlamı (context) nedir ve bir kesme ile FreeRTOS Context Switch sırasında hangileri saklanır?" diye soruldu. Cevabını yaz ve ölçütlerle karşılaştır:',
    rubricCriteria: [
      'Bağlamın PC, SP, LR, xPSR ve genel amaçlı register’ların (R0–R12) o anki anlık fotoğrafı olduğunu söyledin mi?',
      'Kesme girişinde Cortex-M4 donanımının 8 register’ı (xPSR, PC, LR, R12, R3..R0) otomatik Stack’e ittiğini belirttin mi?',
      'FreeRTOS Context Switch’te yazılımın (PendSV) ek olarak R4–R11’i kaydedip PSP adresini TCB’ye yazdığını ve yeni görevin PSP’sine geçtiğini açıkladın mı?',
    ],
    modelAnswer:
      'CPU bağlamı (context), bir kod akışının kaldığı yerden birebir devam edebilmesi için gereken tüm işlemci durumudur: Program Counter (PC), Stack Pointer (SP), Link Register (LR), durum bayrakları (xPSR) ve R0–R12 (FPU varsa S0–S31) register’ları. Kesme girişinde Cortex-M4 donanımı caller-saved 8 register’ı otomatik iterek ISR’yi C fonksiyonu gibi çalıştırır. FreeRTOS Context Switch’te ise PendSV kalan R4–R11’i de görev PSP’sine iter, PSP adresini TCB’ye saklar ve yeni görevin PSP’sini yükleyerek kopyasız biçimde diğer göreve geçer.',
  },
]

export const EMB0014_WHY_QUESTIONS: WhyQuestion[] = [
  {
    index: 1,
    question: 'Stack (yığın) nedir ve RAM’de hangi yönde büyür?',
    answer: 'LIFO (son giren ilk çıkar) çalışan RAM bölgesidir. Cortex-M4’te yüksek adresten düşük adrese doğru (aşağı) büyür; PUSH yapınca SP azalır, POP yapınca SP artar.',
  },
  {
    index: 2,
    question: 'Stack olmasaydı fonksiyon çağrıları neden çalışmazdı?',
    answer: 'Dönüş adresi (LR) ve yerel değişkenler için geçici katmanlar açılamaz; bir fonksiyon başkasını çağırdığında önceki dönüş adresi ve yerel veriler ezilirdi.',
  },
  {
    index: 3,
    question: 'Context (bağlam) nedir?',
    answer: 'Bir görev veya programın durdurulup daha sonra hiç bozulmadan devam ettirilebilmesi için korunması gereken PC, SP, LR, xPSR ve register değerlerinin tamamıdır.',
  },
  {
    index: 4,
    question: 'Program Counter (PC) ve Link Register (LR) arasındaki fark nedir?',
    answer: 'PC şu an yürütülen komutun adresini tutar. LR ise bir fonksiyon çağrıldığında (BL) veya kesmeye girildiğinde geri dönülecek adresi (ya da EXC_RETURN kodunu) tutar.',
  },
  {
    index: 5,
    question: 'Cortex-M4’te neden iki ayrı Stack Pointer (MSP ve PSP) vardır?',
    answer: 'RTOS görevleri kendi özel yığınlarını (PSP) kullanırken, donanım kesmeleri ve çekirdek ayrı ortak yığını (MSP) kullanır; böylece ISR’ler görev yığınlarını taşırmaz.',
  },
  {
    index: 6,
    question: 'FreeRTOS Context Switch nasıl oluyor da yerel değişkenleri kopyalamıyor?',
    answer: 'Her görevin RAM’de kendi ayrı yığın bölgesi vardır. PendSV sadece CPU register’larını aktif görevin PSP’sine kaydedip PSP’yi yeni görevin yığınına çevirir.',
  },
  {
    index: 7,
    question: 'Stack taşması (Stack Overflow) neden çok tehlikeli bir hatadır?',
    answer: 'Cortex-M4’te MPU yoksa taşma anında anında hata fırlatılmaz; SP komşu RAM değişkenlerinin veya başka bir görevin verisinin üzerine sessizce yazar ve rastgele zamanlı çökmelere yol açar.',
  },
  {
    index: 8,
    question: 'DMA tamponu neden Stack içinde tanımlanmaz?',
    answer: 'Hem boyutları çok büyüktür (s_dma = 21,8 KB >> 1 KB görev yığını) hem de fonksiyon bitince Stack çerçevesi geçersiz olur; DMA eski adrese yazmaya devam ederek RAM’i bozar.',
  },
  {
    index: 9,
    question: 'uxTaskGetStackHighWaterMark() neyi ölçer?',
    answer: 'Bir FreeRTOS görevinin başlangıçtan beri gördüğü en düşük boş Stack miktarını (kelime cinsinden) döndürür; 0’a yakınsa taşma tehlikesi vardır.',
  },
  {
    index: 10,
    question: 'Bizim BMS projemizde nerede kullanılır?',
    answer: 'target/bms_freertos.c:44’te her 5 BMS görevine 256 kelime (1 KB) ayrılmıştır; kartta çalıştırıldığında uxTaskGetStackHighWaterMark() ile gerçek tepe kullanım ölçülecektir.',
  },
]

export const EMB0014_INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  {
    id: 'iq14-1',
    category: 'tanım',
    question: 'Cortex-M4’te MSP ve PSP nedir, FreeRTOS bunları nasıl kullanır?',
    guidance: 'Task’lar Thread Mode’da PSP (her görevin kendi yığını), kesmeler ve çekirdek Handler Mode’da MSP kullanır.',
    experimentLink: 'Senaryo 2: MSP vs PSP',
  },
  {
    id: 'iq14-2',
    category: 'hata ayıklama',
    question: 'Bir FreeRTOS görevi ara sıra HardFault veriyor; Stack taşmasından nasıl emin olursun?',
    guidance: 'configCHECK_FOR_STACK_OVERFLOW = 2 açmak, uxTaskGetStackHighWaterMark() izlemek ve büyük yerel dizileri (printf/tampon) kontrol etmek.',
    experimentLink: 'Stack Bütçesi & Taşma Deneyi',
  },
  {
    id: 'iq14-3',
    category: 'kod okuma',
    question: 'xTaskCreate içindeki stack parametresi 256 yazıldığında STM32’de kaç bayt ayrılır?',
    guidance: 'FreeRTOS StackType_t (Cortex-M4’te 4 bayt) cinsinden alır: 256 × 4 = 1024 bayt.',
    experimentLink: 'Alıştırma 1 & target/bms_freertos.c:44',
  },
]
