/**
 * EMB-00.13 (Interrupt ve NVIC) kavramsal Cortex-M4 simulatoru.
 *
 * ONEMLI AYIRIM (OGRETIM-PLANI.md Bolum 14.1 ve 20):
 * Bu modul ogretim amacli kavramsal bir durum makinesidir. Gercek STM32F446RE/F401RE
 * silisyum zamanlamasi veya SIL kosusu degildir; adresler (0x0800_..., 0x2001_...)
 * ogretim amacli sanal adreslerdir.
 */

export type CpuExecMode = 'Thread (Ana Program)' | 'Handler (ISR)'

export interface NvicIrqChannel {
  id: 'exti_fault' | 'dma_adc' | 'uart_tx'
  irqNumber: number
  name: string
  bmsRole: string
  /** Cortex-M4 NVIC onceligi: 0 (en yuksek) .. 15 (en dusuk). */
  priority: number
  enabled: boolean
  pending: boolean
  active: boolean
}

export interface StackEntry {
  address: string
  label: string
  value: string
  kind: 'main' | 'hw_frame' | 'nested_frame' | 'isr_local'
}

export interface InterruptLifecycleStep {
  index: number
  id: string
  title: string
  /** Her adimda ONCE gosterilecek problem: "Bu mekanizma olmasaydi ne olurdu?" */
  withoutThisProblem: string
  /** Bu mekanizmanin problemi nasil cozdugu */
  solutionExplanation: string
  /** Temel / Muhendislik / Register derinlik aciklamalari */
  depthText: {
    basic: string
    engineering: string
    register: string
  }
  cause: string
  effect: string
  activeBlocks: Array<'peripheral' | 'irq_line' | 'nvic' | 'cpu' | 'stack' | 'isr'>
  cpu: {
    mode: CpuExecMode
    pc: string
    sp: string
    lr: string
    xpsr: string
    currentInstruction: string
  }
  nvic: {
    iserHex: string
    isprHex: string
    iabrHex: string
    basepri: number
    dmaPriority: number
    note: string
  }
  stack: StackEntry[]
  codeRef: {
    file: string
    lineHint: string
    snippet: string
  }
}

export interface PollingVsInterruptMetrics {
  sampleRateHz: number
  blockSamples: number
  blockPeriodMs: number
  /** Polling kipinde CPU'nun mesgul bekleme yuzdesi (kavramsal model). */
  pollingBusyWaitPct: number
  /** Her ornekte kesme (272,7 kHz) durumunda tahmini ISR yuku yuzdesi (kavramsal). */
  perSampleIrqPct: number
  /** DMA blok sonu kesmesi (100 Hz) durumunda tahmini ISR yuku yuzdesi (kavramsal). */
  dmaBlockIrqPct: number
  /** 10 ms icinde DMA ile koruma/SOC/CAN gorevlerine kalan CPU zamani (ms). */
  cpuFreeForBmsMs: number
  pollingFreeForBmsMs: number
  perSampleIrqCountPerSec: number
  dmaIrqCountPerSec: number
  /** Her ornekte ISR gercekci mi (CPU > %100 doyuyor mu)? */
  perSampleOverloaded: boolean
}

/**
 * Polling vs Ornek-Basi Interrupt vs DMA Blok Interrupt karsilastirmasi.
 * Varsayimlar (acikca kavramsal):
 * - Ornek basi ISR giris/cikis + okuma: ~2,2 us (84 MHz F401RE mertebesi, olculmedi)
 * - 2727 orneklik blok istatistigi (bms_adc_on_block): ~180 us (kavramsal ornek, olculmedi)
 * - Polling'de CPU ADC EOC bayragini beklerken blok suresinin %96'sini dongude harcar.
 */
export function computePollingComparison(
  sampleRateHz = 272_727,
  blockSamples = 2727,
  perSampleIsrUs = 2.2,
  dmaBlockIsrUs = 180,
): PollingVsInterruptMetrics {
  const safeRate = Math.max(1000, Math.min(1_000_000, sampleRateHz))
  const safeSamples = Math.max(10, Math.min(20_000, blockSamples))
  const blockPeriodUs = (safeSamples / safeRate) * 1_000_000
  const blockPeriodMs = blockPeriodUs / 1000

  const pollingBusyWaitPct = 96.0
  const pollingFreeForBmsMs = Math.max(0, blockPeriodMs * (1 - pollingBusyWaitPct / 100))

  const perSampleTotalUs = safeSamples * perSampleIsrUs
  const perSampleIrqPct = (perSampleTotalUs / blockPeriodUs) * 100
  const perSampleOverloaded = perSampleIrqPct >= 85

  const dmaBlockIrqPct = Math.min(100, (dmaBlockIsrUs / blockPeriodUs) * 100)
  const cpuFreeForBmsMs = Math.max(0, blockPeriodMs - dmaBlockIsrUs / 1000)

  return {
    sampleRateHz: safeRate,
    blockSamples: safeSamples,
    blockPeriodMs,
    pollingBusyWaitPct,
    perSampleIrqPct,
    dmaBlockIrqPct,
    cpuFreeForBmsMs,
    pollingFreeForBmsMs,
    perSampleIrqCountPerSec: Math.round(safeRate),
    dmaIrqCountPerSec: Math.round(safeRate / safeSamples),
    perSampleOverloaded,
  }
}

/**
 * 9 adimli Cortex-M4 Interrupt & NVIC yasam dongusu.
 * Her adimda once "Bu olmasaydi ne olurdu?" problemi, sonra donanim/yazilim cozumu yer alir.
 */
export const INTERRUPT_LIFECYCLE_STEPS: InterruptLifecycleStep[] = [
  {
    index: 0,
    id: 'step-1-main-loop',
    title: '1. CPU normal programı çalıştırıyor',
    withoutThisProblem:
      'Kesme (Interrupt) mekanizması olmasaydı, CPU 2727 adet ADC örneğinin bitip bitmediğini sürekli bir while döngüsü içinde sorarak (polling) beklemek zorunda kalırdı. 10 ms’lik blok boyunca CPU’nun ~%96’sı boş beklemeye gider, SOC ve koruma görevleri çalışamazdı.',
    solutionExplanation:
      'Kesme mimarisinde CPU kendi ana işine (ör. SOC kestirimi veya ana döngü) odaklanır; çevre birimi (TIM2 → ADC → DMA) arka planda sessizce ölçüm toplar.',
    depthText: {
      basic: 'CPU şu an ana program satırlarını sırayla işliyor. DMA’nın ne durumda olduğunu sormuyor; iş bitince donanım kendisi haber verecek.',
      engineering: 'Thread Mode’da çalışan CPU, MSP/PSP yığınını kullanarak normal fonksiyonları yürütür. TIM2 TRGO ve DMA2 Stream0 AHB veri yolu üzerinde CPU’dan bağımsız çalışır.',
      register: 'Program Counter (PC) = 0x0800_1240 (Flash), Stack Pointer (SP) = 0x2001_FF80 (SRAM). NVIC ISER[1] içinde DMA2_Stream0 (IRQ56) etkin (bit 24 = 1), ISPR = 0, IABR = 0.',
    },
    cause: 'Sistem başlangıcında bms_target_adc_start() ile TIM2 + ADC + DMA başlatıldı ve NVIC’de DMA2_Stream0_IRQn etkinleştirildi.',
    effect: 'CPU ana görevlerini yürütürken 2727 örneklik yarım tampon DMA tarafından RAM’deki s_dma dizisine dolduruluyor.',
    activeBlocks: ['cpu', 'peripheral'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_1240',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'soc_step(now_ms); // normal hesaplama',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0000_0000',
      basepri: 0,
      dmaPriority: 5,
      note: 'DMA kesmesi etkin ama henüz bekleyen istek yok.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'core/bms_app.c',
      lineHint: 'Normal görev adımı (Thread Mode)',
      snippet: 'bms_task_soc_step(now_ms); // CPU serbestçe hesaplama yapıyor',
    },
  },
  {
    index: 1,
    id: 'step-2-peripheral-event',
    title: '2. Çevre biriminde olay gerçekleşiyor (DMA yarım tampon doldu)',
    withoutThisProblem:
      'DMA’nın donanımsal olay bayrağı (HTIF/TCIF) olmasaydı, yazılım RAM’deki s_dma dizisinin kaçıncı elemanının yeni, hangisinin eski olduğunu bilemez ve yarım kalmış/bozuk akım bloğunu işlerdi.',
    solutionExplanation:
      'DMA2 Stream0 2727. örnek çiftini (akım + gerilim) RAM’e yazdığı anda donanım kendi durum register’ında Transfer Complete / Half Transfer bayrağını 1 yapar.',
    depthText: {
      basic: '10 ms doldu, 2727 ölçüm RAM’e yerleşti. DMA donanımı "ilk yarı hazır!" bayrağını kaldırdı.',
      engineering: 'DMA2 Stream0 ping-pong modunda ilk yarıyı (&s_dma[0]) tamamladı ve kesintisiz biçimde ikinci yarıya (&s_dma[2*BLOCK]) yazmaya geçti.',
      register: 'DMA2->LISR register’ında HTIF0 (bit 4) = 1 olur. DMA2_Stream0->CR içinde HTIE = 1 olduğu için kesme isteği üretilir.',
    },
    cause: 'TIM2’nin 2727. tetiği ile ADC dönüşümü tamamlandı ve DMA son yarım-kelimeyi s_dma dizisine aktardı.',
    effect: 'DMA2 donanım bayrağı (HTIF0) yükseldi; CPU hâlâ bu olaydan habersiz normal komutunu yürütüyor.',
    activeBlocks: ['peripheral'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_1244',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'soc_step() devam ediyor (henüz kesilmedi)',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0000_0000',
      basepri: 0,
      dmaPriority: 5,
      note: 'Olay DMA çevre biriminde oluştu; IRQ sinyali NVIC’e ulaşıyor.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'target/bms_target.c',
      lineHint: 's_dma ping-pong tamponu (satır 39)',
      snippet: 'static uint16_t s_dma[2u * 2u * BLOCK] __attribute__((aligned(4)));',
    },
  },
  {
    index: 2,
    id: 'step-3-irq-signal',
    title: '3. Fiziksel IRQ hattı NVIC’e kesme isteği gönderiyor',
    withoutThisProblem:
      'Çevre birimleri ile CPU arasında adanmış fiziksel IRQ hatları olmasaydı, donanım olayları yazılımı dürtemez; yalnızca belirli aralıklarla register okuyarak olay yakalamak gerekirdi (gecikme ve veri kaçırma).',
    solutionExplanation:
      'DMA2 Stream0’ın fiziksel kesme çıkış hattı (IRQ56) çip içindeki bakır bağlantı üzerinden doğrudan NVIC girişine yüksek seviye sinyal gönderir.',
    depthText: {
      basic: 'Bu bir yazılım fonksiyon çağrısı değildir; silikon içindeki fiziksel bir sinyal hattı "hey, DMA56’da iş bitti" bilgisini NVIC’e iletir.',
      engineering: 'STM32F4’te her çevre biriminin sabit bir IRQ numarası vardır. DMA2_Stream0_IRQn = 56 doğrudan NVIC giriş 56’ya bağlıdır.',
      register: 'IRQ56 giriş hattı yükselince NVIC->ISPR[1] içindeki bit 24 (56 - 32 = 24) donanımsal olarak 1 yapılır (Pending).',
    },
    cause: 'DMA2->LISR.HTIF0 == 1 ve DMA2_Stream0->CR.HTIE == 1 koşulu birlikte sağlandı.',
    effect: 'NVIC’de IRQ56 "Pending" (bekleyen kesme) durumuna geçti.',
    activeBlocks: ['peripheral', 'irq_line', 'nvic'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_1248',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'Mevcut tek makine komutu tamamlanıyor',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0100_0000 (IRQ56 PENDING)',
      iabrHex: '0x0000_0000',
      basepri: 0,
      dmaPriority: 5,
      note: 'IRQ56 NVIC bekleyen (Pending) listesine girdi.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'target/bms_target_config.h',
      lineHint: 'Kesme numarası tanımı (satır 23)',
      snippet: '#define BMS_ADC_DMA_IRQn DMA2_Stream0_IRQn /* IRQ56 */',
    },
  },
  {
    index: 3,
    id: 'step-4-nvic-arbiter',
    title: '4. NVIC yetki, maske ve öncelik değerlendirmesi yapıyor',
    withoutThisProblem:
      'NVIC gibi donanımsal bir hakem olmasaydı, aynı anda gelen 10 farklı kesmeden (UART, Timer, DMA, donanım hatası) hangisinin önce çalışacağını CPU yazılımla ayıklamak zorunda kalır, kritik koruma gecikirdi.',
    solutionExplanation:
      'NVIC üç donanım şartını tek saat çevriminde kontrol eder: (1) ISER etkin mi? (2) BASEPRI/PRIMASK engelliyor mu? (3) Öncelik (5) şu anki çalışma önceliğinden yüksek mi (sayısal olarak daha küçük mü)?',
    depthText: {
      basic: 'NVIC kapı görevlisi gibi sorar: "Bu kesme açık mı, şu an daha acil bir iş var mı?" Cevap uygun olunca CPU’ya "şimdi dur ve buna geç" der.',
      engineering: 'Cortex-M4’te sayısal olarak KÜÇÜK NVIC değeri YÜKSEK önceliktir (0 en acil, 15 en düşük). FreeRTOS’ta ise BÜYÜK sayı yüksek görev önceliğidir — ikisi karıştırılmamalıdır.',
      register: 'ISER[1].bit24 == 1, PRIMASK == 0, BASEPRI == 0 (veya > 5), IPR[56] = 5 << 4. Tüm koşullar sağlandı → Exception talebi CPU çekirdeğine onaylandı.',
    },
    cause: 'IRQ56 pending durumda; NVIC öncelik tablosunu (IPR) ve maske register’larını (ISER, BASEPRI) denetledi.',
    effect: 'CPU çekirdeğine "Exception Entry" başlatma sinyali verildi.',
    activeBlocks: ['nvic', 'cpu'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_1248',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'Exception girişi onaylandı (sonraki komut 0x0800_124C)',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0100_0000 (IRQ56 PENDING)',
      iabrHex: '0x0000_0000',
      basepri: 0,
      dmaPriority: 5,
      note: 'Kontrol geçti: ISER=1, BASEPRI=0, Öncelik 5 > Thread Modu.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'target/bms_freertos.c',
      lineHint: 'Kritik bölge öncelik kontrolü (satır 107)',
      snippet: 'configASSERT(NVIC_GetPriority(BMS_ADC_DMA_IRQn) >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY);',
    },
  },
  {
    index: 4,
    id: 'step-5-stack-push',
    title: '5. Donanım otomatik olarak CPU bağlamını Stack’e itiyor',
    withoutThisProblem:
      'Kesme anında CPU’nun kaldığı adres (PC) ve çalışma register’ları (R0–R3, R12, LR, xPSR) Stack’e saklanmasaydı, ISR kodu bu register’ların üzerine yazar; ISR bitince ana program hangi satıra döneceğini bilemez ve çökerdi.',
    solutionExplanation:
      'Cortex-M4 donanımı, C kodu daha ilk satırını bile çalıştırmadan 8 adet 32-bit register’ı (32 bayt) otomatik olarak Stack’e iter (Hardware Stacking) ve PC’ye vektör tablosundan ISR adresini yükler.',
    depthText: {
      basic: 'Kitap okurken kapı çalınca sayfaya ayraç koymak gibidir: CPU kaldığı adresi ve elindeki ara sayıları Stack’e bırakır ki döndüğünde hiçbir şey kaybolmasın.',
      engineering: 'Donanım xPSR, PC (0x0800_124C), LR, R12, R3, R2, R1, R0 sırasıyla 8 kelimeyi Stack’e yazar (SP 32 bayt azalır). Bu sayede ISR sıradan bir C fonksiyonu gibi yazılabilir.',
      register: 'SP: 0x2001_FF80 → 0x2001_FF60 (−32 B). LR ← 0xFFFF_FFF9 (EXC_RETURN: Thread Mode + MSP dönüş kodu). PC ← VectorTable[16 + 56] = 0x0800_2400.',
    },
    cause: 'NVIC exception girişini tetikledi.',
    effect: 'Ana programın bağlamı RAM’deki Stack’te güvende; CPU Handler Mode’a geçti ve ISR’nin ilk komutuna atladı.',
    activeBlocks: ['cpu', 'stack', 'nvic'],
    cpu: {
      mode: 'Handler (ISR)',
      pc: '0x0800_2400',
      sp: '0x2001_FF60',
      lr: '0xFFFF_FFF9 (EXC_RETURN)',
      xpsr: '0x6100_0048 (IPSR=72)',
      currentInstruction: 'Hardware Stacking tamamlandı → ISR girişi',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000 (Temizlendi)',
      iabrHex: '0x0100_0000 (IRQ56 ACTIVE)',
      basepri: 0,
      dmaPriority: 5,
      note: 'IRQ56 Pending’den Active’e geçti; 8 kelime Stack’e itildi.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
      { address: '0x2001_FF7C', label: 'xPSR (bayraklar)', value: '0x6100_0000', kind: 'hw_frame' },
      { address: '0x2001_FF78', label: 'PC (dönüş adresi)', value: '0x0800_124C', kind: 'hw_frame' },
      { address: '0x2001_FF74', label: 'LR (önceki)', value: '0x0800_119B', kind: 'hw_frame' },
      { address: '0x2001_FF60..70', label: 'SP → R0, R1, R2, R3, R12', value: '5 register (20 B)', kind: 'hw_frame' },
    ],
    codeRef: {
      file: 'target/bms_target.c',
      lineHint: 'Vektör tablosu → DMA2_Stream0_IRQHandler',
      snippet: '/* Donanım 8 register’ı Stack’e itti; C ISR şimdi başlıyor */',
    },
  },
  {
    index: 5,
    id: 'step-6-isr-entry',
    title: '6. ISR bayrağı temizliyor ve HAL callback’ini çağırıyor',
    withoutThisProblem:
      'ISR içinde çevre biriminin kesme bayrağı (HTIF0) temizlenmeseydi, kesmeden çıkıldığı mikrosaniye NVIC hattı hâlâ yüksek görür ve CPU sonsuza kadar aynı ISR’ye tekrar tekrar girerek ana programı tamamen kilitlerdi (Interrupt Storm).',
    solutionExplanation:
      'DMA2_Stream0_IRQHandler önce HAL_DMA_IRQHandler() ile DMA2->LIFCR üzerinden HTIF0 bayrağını temizler, ardından HAL_ADC_ConvHalfCpltCallback() fonksiyonunu çağırır.',
    depthText: {
      basic: 'ISR içeri girer girmez "mesajı aldım" diyerek DMA bayrağını indirir, sonra ilk yarım tamponu işleyecek BMS fonksiyonunu çağırır.',
      engineering: 'HAL sürücüsü HTIF0 bayrağını LIFCR register’ına 1 yazarak sıfırlar. Bu işlem yapılmazsa seviye-duyarlı IRQ hattı sürekli yeniden kesme üretir.',
      register: 'DMA2->LIFCR = DMA_LIFCR_CHTIF0 (bit 4). CPU Handler Mode’da, IABR[1].bit24 = 1.',
    },
    cause: 'Vektör tablosundan DMA2_Stream0_IRQHandler adresine atlandı.',
    effect: 'DMA bayrağı temizlendi; bms_target.c içindeki HAL_ADC_ConvHalfCpltCallback(&hadc1) çalıştırılıyor.',
    activeBlocks: ['cpu', 'isr', 'peripheral'],
    cpu: {
      mode: 'Handler (ISR)',
      pc: '0x0800_2428',
      sp: '0x2001_FF58',
      lr: '0x0800_2415',
      xpsr: '0x6100_0048 (IPSR=72)',
      currentInstruction: 'HAL_ADC_ConvHalfCpltCallback(&hadc1)',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0100_0000 (IRQ56 ACTIVE)',
      basepri: 0,
      dmaPriority: 5,
      note: 'DMA bayrağı temizlendi; ISR aktif olarak çalışıyor.',
    },
    stack: [
      { address: '0x2001_FF80', label: 'soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
      { address: '0x2001_FF60..7C', label: 'Donanım Exception Frame (32 B)', value: 'PC=0x0800_124C', kind: 'hw_frame' },
      { address: '0x2001_FF58', label: 'SP → HAL_DMA_IRQHandler', value: 'hadc = &hadc1', kind: 'isr_local' },
    ],
    codeRef: {
      file: 'target/bms_target.c',
      lineHint: 'Yarım tampon callback (satır 129–134)',
      snippet: 'void HAL_ADC_ConvHalfCpltCallback(ADC_HandleTypeDef *hadc) { on_half(&s_dma[0]); }',
    },
  },
  {
    index: 6,
    id: 'step-7-isr-work',
    title: '7. ISR içinde kısa BMS blok işlemi (bms_adc_on_block)',
    withoutThisProblem:
      'ISR içinde ağır işler (ör. printf/UART bekletme, uzun döngüler veya HAL_Delay) yapılsaydı, diğer tüm düşük/eşit öncelikli kesmeler ve FreeRTOS görevleri aç kalır; koruma 100 ms sınırını aşar ve sonraki DMA bloğu taşardı.',
    solutionExplanation:
      'on_half() yalnızca gerekli ve kısa işi yapar: bms_adc_on_block() ile 2727 örneğin ortalama/min/maks/RMS istatistiğini çıkarır ve yükü (As) biriktirir. FreeRTOS API’si veya bloklayan çağrı yapmaz.',
    depthText: {
      basic: 'ISR kısa tutulmalıdır: gelen 2727 ölçümü özetle, güvenli alana kaydet ve hemen çık. Karar ve haberleşme işini normal FreeRTOS görevlerine bırak.',
      engineering: 'Blok ~9,999 ms’de bir geldiği ama measure görevi 10 ms periyotlu olduğu için (~100 s’de bir blok kaybı patlaması), yük integrali (As) burada kesme bağlamında biriktirilir ki tek blok bile kaçmasın.',
      register: 'bms_adc_on_block(&s_dma[0], 2727, s_vrefint_code) RAM’den okur, s_latest bloğunu günceller. DMA bu sırada güvenle ikinci yarıya (&s_dma[5454]) yazmaktadır.',
    },
    cause: 'HAL_ADC_ConvHalfCpltCallback ilk yarı adresini (&s_dma[0]) on_half() fonksiyonuna geçirdi.',
    effect: 'Son blok akım/gerilim özeti ve coulomb yükü güncellendi; DMA ikinci yarıya çakışmadan yazmaya devam etti.',
    activeBlocks: ['cpu', 'isr', 'stack'],
    cpu: {
      mode: 'Handler (ISR)',
      pc: '0x0800_2510',
      sp: '0x2001_FF40',
      lr: '0x0800_2439',
      xpsr: '0x6100_0048 (IPSR=72)',
      currentInstruction: 'bms_adc_on_block(pairs, 2727, s_vrefint_code);',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0100_0000 (IRQ56 ACTIVE)',
      basepri: 0,
      dmaPriority: 5,
      note: 'Kısa ISR: FreeRTOS çağrısı yok, yalnız blok istatistiği ve yük birikimi.',
    },
    stack: [
      { address: '0x2001_FF80', label: 'soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
      { address: '0x2001_FF60..7C', label: 'Donanım Exception Frame (32 B)', value: 'PC=0x0800_124C', kind: 'hw_frame' },
      { address: '0x2001_FF40', label: 'SP → bms_adc_on_block()', value: 'sum_i, min, max', kind: 'isr_local' },
    ],
    codeRef: {
      file: 'target/bms_target.c',
      lineHint: 'Kesme bağlamı blok işleme (satır 118–122)',
      snippet: 'static void on_half(const uint16_t *pairs) { bms_adc_on_block(pairs, BLOCK, s_vrefint_code); }',
    },
  },
  {
    index: 7,
    id: 'step-8-exc-return',
    title: '8. EXC_RETURN ile donanımsal kesme çıkışı (Unstacking)',
    withoutThisProblem:
      'Normal bir fonksiyon dönüşü yapılsaydı, CPU yalnızca PC’ye atlar; xPSR durum bayrakları ve R0–R3 geri yüklenmez, işlemci Handler Mode’da takılı kalırdı.',
    solutionExplanation:
      'ISR bittiğinde CPU özel EXC_RETURN değerini (0xFFFF_FFF9) PC’ye yükler. Donanım bunu tanır: Stack’teki 8 kelimeyi tek hamlede geri çeker (Unstacking), IABR bitini 0 yapar ve Thread Mode’a döner.',
    depthText: {
      basic: 'Ayraçlı sayfaya geri dönüş: CPU Stack’e bıraktığı tüm sayıları ve kaldığı adresi otomatik geri alır.',
      engineering: 'BX LR ile LR=0xFFFF_FFF9 yürütüldüğünde Cortex-M4 donanımı unstacking yapar, SP’yi 32 bayt yükseltir ve NVIC Active bitini temizler.',
      register: 'SP: 0x2001_FF60 → 0x2001_FF80 (+32 B). PC ← 0x0800_124C, xPSR ← 0x6100_0000, IABR[1].bit24 ← 0.',
    },
    cause: 'DMA2_Stream0_IRQHandler son satırına ulaştı ve BX LR yürüttü.',
    effect: '8 register geri yüklendi, Stack eski konumuna döndü, NVIC IRQ56 artık aktif değil.',
    activeBlocks: ['cpu', 'stack', 'nvic'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_124C',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'EXC_RETURN tamamlandı → 0x0800_124C yüklendi',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0000_0000 (Temizlendi)',
      basepri: 0,
      dmaPriority: 5,
      note: 'IRQ56 tamamlandı; NVIC bir sonraki kesmeye hazır.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'target/bms_target.c',
      lineHint: 'ISR dönüşü',
      snippet: '} /* BX LR (0xFFFFFFF9) -> donanım 8 register’ı Stack’ten geri yükler */',
    },
  },
  {
    index: 8,
    id: 'step-9-resume-main',
    title: '9. Ana program kaldığı satırdan kesintisiz devam ediyor',
    withoutThisProblem:
      'Bağlam eksiksiz korunmasaydı, ana programdaki SOC hesabı yarıda değişen register değerleriyle yanlış sonuç üretir; hatayı bulmak neredeyse imkânsız (rastgele zamanlı bozulma) olurdu.',
    solutionExplanation:
      'soc_step() fonksiyonu arada kesmeye uğradığını hiç hissetmeden 0x0800_124C adresinden devam eder; üstelik 10 ms’lik yeni ölçüm bloğu artık RAM’de hazırdır.',
    depthText: {
      basic: 'Ana program tam kaldığı noktadan devam ediyor. Yeni 10 ms akım ölçümü hazır, üstelik CPU neredeyse hiç beklemedi.',
      engineering: 'Bir sonraki 10 ms periyodunda measure görevi uyandığında bms_adc_latest() ile taze bloğu okur; protect görevi 20 ms’de eşikleri denetler.',
      register: 'Thread Mode, IPSR = 0. PC = 0x0800_124C, SP = 0x2001_FF80. Tüm register’lar kesme öncesindeki değerlerine birebir eşittir.',
    },
    cause: 'Hardware Unstacking ile tüm bağlam geri yüklendi.',
    effect: 'CPU ana görevine devam ediyor; sonraki 10 ms bloğu arka planda DMA tarafından ikinci yarıya dolduruluyor.',
    activeBlocks: ['cpu', 'peripheral'],
    cpu: {
      mode: 'Thread (Ana Program)',
      pc: '0x0800_1250',
      sp: '0x2001_FF80',
      lr: '0x0800_119B',
      xpsr: '0x6100_0000',
      currentInstruction: 'soc_step() devam ediyor (yeni blok RAM’de hazır)',
    },
    nvic: {
      iserHex: '0x0100_0000 (IRQ56=1)',
      isprHex: '0x0000_0000',
      iabrHex: '0x0000_0000',
      basepri: 0,
      dmaPriority: 5,
      note: 'Döngü tamamlandı; DMA sonraki 2727 örneği arka planda topluyor.',
    },
    stack: [
      { address: '0x2001_FF88', label: 'main() yerel değişkeni', value: 'now_ms = 100', kind: 'main' },
      { address: '0x2001_FF80', label: 'SP → soc_step() çerçevesi', value: 'q_as = 0.042', kind: 'main' },
    ],
    codeRef: {
      file: 'core/bms_app.c',
      lineHint: 'Sonraki measure/protect adımı',
      snippet: 'bms_adc_latest(&blk); // Yeni 10 ms bloğu hazır',
    },
  },
]

// ==================== ONCELIK VE HATA SENARYOLARI ====================

export type PriorityScenarioId = 'preempt' | 'pending' | 'masked' | 'long_isr'

export interface PriorityScenarioConfig {
  scenarioId: PriorityScenarioId
  /** Cortex-M4 NVIC: 0 (en yuksek) .. 15 (en dusuk). */
  dmaPriority: number
  extiPriority: number
  /** BASEPRI = 0 -> maske kapali; >0 ise bu sayi ve daha buyuk (dusuk oncelikli) IRQ'lar maskelenir. */
  basepri: number
  dmaEnabled: boolean
  /** Kavramsal DMA ISR suresi (us). */
  dmaIsrUs: number
  /** Kavramsal EXTI (donanim hata) ISR suresi (us). */
  extiIsrUs: number
}

export interface TimelineSegment {
  id: string
  actor: 'main' | 'dma_isr' | 'exti_isr' | 'critical' | 'overrun'
  label: string
  startUs: number
  endUs: number
  detail: string
}

export interface PriorityEvent {
  tUs: number
  kind: 'irq_arrive' | 'preempt' | 'pending_wait' | 'masked_hold' | 'isr_done' | 'overrun'
  title: string
  detail: string
}

export interface PriorityScenarioResult {
  scenarioId: PriorityScenarioId
  title: string
  withoutThisProblem: string
  outcomeSummary: string
  didPreempt: boolean
  wasPending: boolean
  wasMasked: boolean
  hadOverrun: boolean
  maxStackDepthFrames: number
  dmaLatencyUs: number
  extiLatencyUs: number
  totalHorizonUs: number
  segments: TimelineSegment[]
  events: PriorityEvent[]
  bmsWarning?: string
}

export const DEFAULT_PRIORITY_CONFIGS: Record<PriorityScenarioId, PriorityScenarioConfig> = {
  preempt: {
    scenarioId: 'preempt',
    dmaPriority: 5,
    extiPriority: 2,
    basepri: 0,
    dmaEnabled: true,
    dmaIsrUs: 180,
    extiIsrUs: 90,
  },
  pending: {
    scenarioId: 'pending',
    dmaPriority: 5,
    extiPriority: 2,
    basepri: 0,
    dmaEnabled: true,
    dmaIsrUs: 180,
    extiIsrUs: 120,
  },
  masked: {
    scenarioId: 'masked',
    dmaPriority: 5,
    extiPriority: 2,
    basepri: 5,
    dmaEnabled: true,
    dmaIsrUs: 180,
    extiIsrUs: 80,
  },
  long_isr: {
    scenarioId: 'long_isr',
    dmaPriority: 5,
    extiPriority: 2,
    basepri: 0,
    dmaEnabled: true,
    dmaIsrUs: 11_500,
    extiIsrUs: 90,
  },
}

/**
 * Cortex-M4 NVIC oncelik kurali:
 * - Daha kucuk sayisal deger = daha yuksek kesme onceligi (0 > 1 > ... > 15).
 * - BASEPRI != 0 iken prio >= BASEPRI olan kesmeler maskelenir; prio < BASEPRI gecer.
 */
export function isMaskedByBasepri(priority: number, basepri: number): boolean {
  return basepri > 0 && priority >= basepri
}

export function simulatePriorityScenario(cfg: PriorityScenarioConfig): PriorityScenarioResult {
  const dmaP = Math.max(0, Math.min(15, Math.round(cfg.dmaPriority)))
  const extiP = Math.max(0, Math.min(15, Math.round(cfg.extiPriority)))
  const basepri = Math.max(0, Math.min(15, Math.round(cfg.basepri)))
  const dmaUs = Math.max(20, Math.min(15_000, Math.round(cfg.dmaIsrUs)))
  const extiUs = Math.max(20, Math.min(2000, Math.round(cfg.extiIsrUs)))

  if (cfg.scenarioId === 'preempt') {
    // t=100 us'de DMA (ilk) baslar; t=160 us'de EXTI (donanim hata) gelir.
    const dmaStart = 100
    const extiArrive = 160
    const dmaFirstPart = extiArrive - dmaStart // 60 us
    const dmaRem = Math.max(10, dmaUs - dmaFirstPart)

    const extiCanPreempt = extiP < dmaP // Cortex-M4: kucuk sayi = yuksek oncelik!

    if (extiCanPreempt) {
      const extiEnd = extiArrive + extiUs
      const dmaEnd = extiEnd + dmaRem
      const horizon = Math.max(600, dmaEnd + 120)
      return {
        scenarioId: 'preempt',
        title: 'Düşük öncelikli ISR çalışırken yüksek öncelikli kesme gelmesi',
        withoutThisProblem:
          'Preemption (kesme içinde kesme) olmasaydı, kritik donanım hata/karşılaştırıcı kesmesi (EXTI, prio 2) sıradan bir DMA istatistik işleminin bitmesini beklerdi.',
        outcomeSummary: `EXTI önceliği (${extiP}) DMA önceliğinden (${dmaP}) sayısal olarak KÜÇÜK (= daha yüksek) olduğu için EXTI, DMA ISR’sini anında böldü (Preemption). Stack’e ikinci donanım çerçevesi itildi.`,
        didPreempt: true,
        wasPending: false,
        wasMasked: false,
        hadOverrun: false,
        maxStackDepthFrames: 2,
        dmaLatencyUs: 0,
        extiLatencyUs: 0,
        totalHorizonUs: horizon,
        segments: [
          { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: dmaStart, detail: 'Thread Mode: normal görev' },
          {
            id: 'd1',
            actor: 'dma_isr',
            label: `DMA ISR (P${dmaP})`,
            startUs: dmaStart,
            endUs: extiArrive,
            detail: 'bms_adc_on_block başladı, henüz bitmeden EXTI geldi',
          },
          {
            id: 'e1',
            actor: 'exti_isr',
            label: `EXTI Hata (P${extiP})`,
            startUs: extiArrive,
            endUs: extiEnd,
            detail: `Preemption: P${extiP} < P${dmaP} olduğu için DMA ISR’sini kesti ve önce çalıştı`,
          },
          {
            id: 'd2',
            actor: 'dma_isr',
            label: `DMA ISR devam`,
            startUs: extiEnd,
            endUs: dmaEnd,
            detail: 'EXTI bitti; 2. stack çerçevesi çözüldü, DMA ISR kaldığı yerden bitti',
          },
          { id: 'm1', actor: 'main', label: 'Ana Program', startUs: dmaEnd, endUs: horizon, detail: 'Thread Mode’a dönüş' },
        ],
        events: [
          { tUs: dmaStart, kind: 'irq_arrive', title: `DMA IRQ56 geldi (P${dmaP})`, detail: 'Ana program kesildi, 1. stack çerçevesi itildi.' },
          {
            tUs: extiArrive,
            kind: 'preempt',
            title: `EXTI IRQ geldi (P${extiP}) → Preemption`,
            detail: `P${extiP} < P${dmaP} olduğu için NVIC, DMA ISR’sini durdurdu; 2. stack çerçevesi itildi.`,
          },
          { tUs: extiEnd, kind: 'isr_done', title: 'EXTI ISR tamamlandı', detail: 'EXC_RETURN ile DMA ISR’sine geri dönüldü.' },
          { tUs: dmaEnd, kind: 'isr_done', title: 'DMA ISR tamamlandı', detail: 'Ana programa dönüldü.' },
        ],
      }
    }

    // Kullanici slider'dan extiP >= dmaP yaptiysa preemption olmaz, pending olur!
    const dmaEnd = dmaStart + dmaUs
    const extiEnd = dmaEnd + extiUs
    const horizon = Math.max(600, extiEnd + 120)
    return {
      scenarioId: 'preempt',
      title: 'Düşük öncelikli ISR çalışırken ikinci kesme gelmesi',
      withoutThisProblem:
        'Öncelik numaraları ters (veya eşit) seçildiğinde acil bir kesme diğerinin bitmesini beklemek zorunda kalır.',
      outcomeSummary: `EXTI önceliği (${extiP}) DMA önceliğinden (${dmaP}) küçük olmadığı için Preemption OLMADI. EXTI, NVIC ISPR’de ${dmaEnd - extiArrive} µs bekledi (Pending).`,
      didPreempt: false,
      wasPending: true,
      wasMasked: false,
      hadOverrun: false,
      maxStackDepthFrames: 1,
      dmaLatencyUs: 0,
      extiLatencyUs: dmaEnd - extiArrive,
      totalHorizonUs: horizon,
      segments: [
        { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: dmaStart, detail: 'Thread Mode' },
        {
          id: 'd1',
          actor: 'dma_isr',
          label: `DMA ISR (P${dmaP})`,
          startUs: dmaStart,
          endUs: dmaEnd,
          detail: `P${extiP} >= P${dmaP} olduğu için EXTI bölemedi; DMA kesintisiz bitti`,
        },
        {
          id: 'e1',
          actor: 'exti_isr',
          label: `EXTI (P${extiP})`,
          startUs: dmaEnd,
          endUs: extiEnd,
          detail: `${dmaEnd - extiArrive} µs pending bekledikten sonra çalıştı`,
        },
        { id: 'm1', actor: 'main', label: 'Ana Program', startUs: extiEnd, endUs: horizon, detail: 'Thread Mode’a dönüş' },
      ],
      events: [
        { tUs: dmaStart, kind: 'irq_arrive', title: `DMA IRQ56 başladı (P${dmaP})`, detail: 'Handler Mode’a geçildi.' },
        {
          tUs: extiArrive,
          kind: 'pending_wait',
          title: `EXTI geldi (P${extiP}) → Pending`,
          detail: `Cortex-M4’te P${extiP} >= P${dmaP} olduğundan kesme bölemez; ISPR=1 bekler.`,
        },
        { tUs: dmaEnd, kind: 'isr_done', title: 'DMA bitti → EXTI başladı', detail: 'Tail-chaining ile bekleyen EXTI doğrudan çalışır.' },
        { tUs: extiEnd, kind: 'isr_done', title: 'EXTI tamamlandı', detail: 'Ana programa dönüldü.' },
      ],
      bmsWarning: `Dikkat: EXTI (${extiP}) sayısı DMA’dan (${dmaP}) küçük olmadıkça EXTI daha yüksek öncelikli değildir.`,
    }
  }

  if (cfg.scenarioId === 'pending') {
    // t=100 us'de EXTI (yuksek oncelik) baslar; t=140 us'de DMA (dusuk oncelik) gelir.
    const extiStart = 100
    const dmaArrive = 140
    const dmaCanPreempt = dmaP < extiP

    if (!dmaCanPreempt) {
      const extiEnd = extiStart + extiUs
      const dmaEnd = extiEnd + dmaUs
      const horizon = Math.max(600, dmaEnd + 120)
      return {
        scenarioId: 'pending',
        title: 'Yüksek öncelikli ISR çalışırken düşük öncelikli kesme gelmesi',
        withoutThisProblem:
          'NVIC’de Pending (ISPR) kaydı olmasaydı, CPU başka bir ISR içindeyken gelen DMA kesmesi tamamen kaybolur ve 10 ms’lik akım bloğu hiç işlenmezdi.',
        outcomeSummary: `DMA (P${dmaP}) geldiğinde EXTI (P${extiP}) aktif olduğu için bölünmedi; NVIC, DMA isteğini ISPR=1 olarak sakladı (${extiEnd - dmaArrive} µs bekleme) ve EXTI biter bitmez çalıştırdı.`,
        didPreempt: false,
        wasPending: true,
        wasMasked: false,
        hadOverrun: false,
        maxStackDepthFrames: 1,
        dmaLatencyUs: extiEnd - dmaArrive,
        extiLatencyUs: 0,
        totalHorizonUs: horizon,
        segments: [
          { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: extiStart, detail: 'Thread Mode' },
          {
            id: 'e1',
            actor: 'exti_isr',
            label: `EXTI ISR (P${extiP})`,
            startUs: extiStart,
            endUs: extiEnd,
            detail: 'Yüksek öncelikli kesme kesintisiz tamamlanıyor (DMA ISPR=1 bekliyor)',
          },
          {
            id: 'd1',
            actor: 'dma_isr',
            label: `DMA ISR (P${dmaP})`,
            startUs: extiEnd,
            endUs: dmaEnd,
            detail: `Bekleyen DMA isteği (${extiEnd - dmaArrive} µs sonra) kaybolmadan işlendi`,
          },
          { id: 'm1', actor: 'main', label: 'Ana Program', startUs: dmaEnd, endUs: horizon, detail: 'Thread Mode’a dönüş' },
        ],
        events: [
          { tUs: extiStart, kind: 'irq_arrive', title: `EXTI başladı (P${extiP})`, detail: 'Yüksek öncelikli kesme çalışıyor.' },
          {
            tUs: dmaArrive,
            kind: 'pending_wait',
            title: `DMA IRQ56 geldi (P${dmaP}) → Pending (ISPR=1)`,
            detail: `P${dmaP} >= P${extiP} olduğu için bölemez ama kaybolmaz; ISPR bitinde bekler.`,
          },
          { tUs: extiEnd, kind: 'isr_done', title: 'EXTI bitti → Bekleyen DMA başladı', detail: 'CPU ana programa dönmeden doğrudan DMA ISR’sine geçer.' },
          { tUs: dmaEnd, kind: 'isr_done', title: 'DMA tamamlandı', detail: 'Ana programa dönüldü.' },
        ],
      }
    }

    // Kullanici dmaP < extiP yaptiysa DMA EXTI'yi boler
    const extiFirst = dmaArrive - extiStart
    const extiRem = Math.max(10, extiUs - extiFirst)
    const dmaEnd = dmaArrive + dmaUs
    const extiEnd = dmaEnd + extiRem
    const horizon = Math.max(600, extiEnd + 120)
    return {
      scenarioId: 'pending',
      title: 'Öncelikler ters çevrildi: DMA, EXTI’yi böldü',
      withoutThisProblem: 'Öncelik ataması dikkatli yapılmazsa daha az kritik kesme daha kritik olanı bölebilir.',
      outcomeSummary: `DMA önceliğini (${dmaP}) EXTI’den (${extiP}) küçük yaptığın için DMA, EXTI’yi böldü (Preemption).`,
      didPreempt: true,
      wasPending: false,
      wasMasked: false,
      hadOverrun: false,
      maxStackDepthFrames: 2,
      dmaLatencyUs: 0,
      extiLatencyUs: 0,
      totalHorizonUs: horizon,
      segments: [
        { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: extiStart, detail: 'Thread Mode' },
        { id: 'e1', actor: 'exti_isr', label: `EXTI (P${extiP})`, startUs: extiStart, endUs: dmaArrive, detail: 'Başladı' },
        { id: 'd1', actor: 'dma_isr', label: `DMA (P${dmaP})`, startUs: dmaArrive, endUs: dmaEnd, detail: 'Preemption yaptı' },
        { id: 'e2', actor: 'exti_isr', label: 'EXTI devam', startUs: dmaEnd, endUs: extiEnd, detail: 'Kaldığı yerden bitti' },
        { id: 'm1', actor: 'main', label: 'Ana Program', startUs: extiEnd, endUs: horizon, detail: 'Thread Mode' },
      ],
      events: [
        { tUs: extiStart, kind: 'irq_arrive', title: `EXTI başladı (P${extiP})`, detail: 'Handler Mode.' },
        { tUs: dmaArrive, kind: 'preempt', title: `DMA (P${dmaP}) EXTI’yi böldü`, detail: `P${dmaP} < P${extiP}.` },
        { tUs: dmaEnd, kind: 'isr_done', title: 'DMA bitti → EXTI devam', detail: 'Geri dönüş.' },
        { tUs: extiEnd, kind: 'isr_done', title: 'EXTI bitti', detail: 'Ana programa dönüş.' },
      ],
    }
  }

  if (cfg.scenarioId === 'masked') {
    // t=80..280 us arasi kritik bolge (taskENTER_CRITICAL -> BASEPRI = cfg.basepri).
    // t=140 us'de DMA IRQ56 gelir.
    const critStart = 80
    const critEnd = 280
    const dmaArrive = 140
    const maskedByDisabled = !cfg.dmaEnabled
    const maskedByBasepri = isMaskedByBasepri(dmaP, basepri)
    const isHeld = maskedByDisabled || maskedByBasepri

    if (maskedByDisabled) {
      const horizon = 550
      return {
        scenarioId: 'masked',
        title: 'Kesme devre dışı (ISER = 0) iken IRQ gelmesi',
        withoutThisProblem:
          'Bir kesmenin NVIC’de etkinleştirilmesi (HAL_NVIC_EnableIRQ / ISER=1) unutulursa, çevre birimi çalışsa bile ISR hiç çağrılmaz ve yazılım yeni ölçüm görmez (bayat ölçüm hatası).',
        outcomeSummary:
          'DMA IRQ56 devre dışı (ISER=0). Olay ISPR=1 olarak beklemeye alındı ama ISR hiç çalışmadı — BMS ölçüm akışı donar.',
        didPreempt: false,
        wasPending: true,
        wasMasked: true,
        hadOverrun: false,
        maxStackDepthFrames: 0,
        dmaLatencyUs: horizon - dmaArrive,
        extiLatencyUs: 0,
        totalHorizonUs: horizon,
        segments: [
          { id: 'm0', actor: 'main', label: 'Ana Program (ISER=0)', startUs: 0, endUs: horizon, detail: 'DMA kesmesi kapalı olduğu için ISR hiç giremiyor' },
        ],
        events: [
          {
            tUs: dmaArrive,
            kind: 'masked_hold',
            title: 'DMA IRQ56 geldi ama ISER=0 (Kapalı)',
            detail: 'İstek NVIC ISPR’de takılı kaldı; etkinleştirilmedikçe çalışmaz.',
          },
        ],
        bmsWarning: 'BMS sonucu: bms_adc_on_block hiç çalışmaz → ölçüm bayatlar → koruma kontaktörü açar.',
      }
    }

    if (isHeld) {
      const dmaEnd = critEnd + dmaUs
      const horizon = Math.max(600, dmaEnd + 100)
      return {
        scenarioId: 'masked',
        title: 'Kritik Bölge (BASEPRI / taskENTER_CRITICAL) ile kontrollü maskeleme',
        withoutThisProblem:
          'bms_adc_take_charge_as() paylaşılan yük değişkenini okurken DMA ISR’si araya girseydi, okuma-sıfırlama arasında yarış durumu (race condition) oluşur ve 10 ms’lik akım yükü kaybolurdu (SOC sürüklenmesi).',
        outcomeSummary: `BASEPRI = ${basepri} iken DMA önceliği (${dmaP} >= ${basepri}) güvenli biçimde maskelendi. DMA isteği kaybolmadı; kritik bölge bitince (${critEnd - dmaArrive} µs gecikmeyle) hemen çalıştı.`,
        didPreempt: false,
        wasPending: true,
        wasMasked: true,
        hadOverrun: false,
        maxStackDepthFrames: 1,
        dmaLatencyUs: critEnd - dmaArrive,
        extiLatencyUs: 0,
        totalHorizonUs: horizon,
        segments: [
          { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: critStart, detail: 'Normal akış' },
          {
            id: 'c1',
            actor: 'critical',
            label: `Kritik Bölge (BASEPRI=${basepri})`,
            startUs: critStart,
            endUs: critEnd,
            detail: 'bms_hal_critical_enter() → bms_adc_take_charge_as() güvenle çalışıyor',
          },
          {
            id: 'd1',
            actor: 'dma_isr',
            label: `DMA ISR (P${dmaP})`,
            startUs: critEnd,
            endUs: dmaEnd,
            detail: `BASEPRI=0 olunca bekleyen DMA isteği (${critEnd - dmaArrive} µs gecikmeyle) çalıştı`,
          },
          { id: 'm1', actor: 'main', label: 'Ana Program', startUs: dmaEnd, endUs: horizon, detail: 'Normal akış' },
        ],
        events: [
          { tUs: critStart, kind: 'masked_hold', title: `taskENTER_CRITICAL() → BASEPRI=${basepri}`, detail: `Önceliği >= ${basepri} olan kesmeler geçici olarak durduruldu.` },
          { tUs: dmaArrive, kind: 'pending_wait', title: `DMA IRQ56 geldi (P${dmaP}) → Maskeli bekliyor`, detail: 'Veri bütünlüğü korundu; istek ISPR=1 olarak saklandı.' },
          { tUs: critEnd, kind: 'irq_arrive', title: 'taskEXIT_CRITICAL() → DMA hemen girdi', detail: 'Kritik bölge bittiği anda bekleyen DMA ISR’si çalıştı.' },
          { tUs: dmaEnd, kind: 'isr_done', title: 'DMA tamamlandı', detail: 'Ana programa dönüldü.' },
        ],
      }
    }

    // BASEPRI=5 ama kullanici dmaPriority < 5 (orn. 3) secti -> TEHLIKE! Kritik bolgeyi deler!
    const dmaEnd = dmaArrive + dmaUs
    const critEndShifted = critEnd + dmaUs
    const horizon = Math.max(600, critEndShifted + 100)
    return {
      scenarioId: 'masked',
      title: 'TEHLİKE: DMA önceliği BASEPRI sınırından yüksek seçildi!',
      withoutThisProblem:
        'FreeRTOS kritik bölgeleri yalnız önceliği >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY (5) olan kesmeleri maskeler. Daha küçük sayılı bir DMA önceliği kritik bölgeyi deler!',
      outcomeSummary: `DMA önceliği (${dmaP}) BASEPRI eşiğinden (${basepri}) küçük olduğu için taskENTER_CRITICAL() onu DURDURAMADI! DMA ISR kritik bölgeyi böldü → bms_adc_take_charge_as yarış durumu riski!`,
      didPreempt: true,
      wasPending: false,
      wasMasked: false,
      hadOverrun: false,
      maxStackDepthFrames: 1,
      dmaLatencyUs: 0,
      extiLatencyUs: 0,
      totalHorizonUs: horizon,
      segments: [
        { id: 'm0', actor: 'main', label: 'Ana Program', startUs: 0, endUs: critStart, detail: 'Normal akış' },
        { id: 'c1', actor: 'critical', label: 'Kritik Bölge (delindi!)', startUs: critStart, endUs: dmaArrive, detail: 'Paylaşılan yük okunurken kesildi' },
        { id: 'd1', actor: 'overrun', label: `DMA (P${dmaP}) DELDİ!`, startUs: dmaArrive, endUs: dmaEnd, detail: `P${dmaP} < BASEPRI(${basepri}) → kritik bölge koruyamadı!` },
        { id: 'c2', actor: 'critical', label: 'Kritik Bölge devam', startUs: dmaEnd, endUs: critEndShifted, detail: 'Yük değişkeni bozulmuş olabilir' },
        { id: 'm1', actor: 'main', label: 'Ana Program', startUs: critEndShifted, endUs: horizon, detail: 'Normal akış' },
      ],
      events: [
        { tUs: critStart, kind: 'masked_hold', title: `taskENTER_CRITICAL() (BASEPRI=${basepri})`, detail: `Sadece öncelik >= ${basepri} maskelenir.` },
        {
          tUs: dmaArrive,
          kind: 'overrun',
          title: `YARIŞ DURUMU: DMA (P${dmaP}) kritik bölgeyi deldi!`,
          detail: 'bms_freertos.c:107 configASSERT bu yüzden NVIC_GetPriority(DMA) >= 5 şartını zorunlu kılar.',
        },
        { tUs: dmaEnd, kind: 'isr_done', title: 'DMA çıktı → bozuk kritik bölge devam', detail: 'Coulomb yükü kaybı oluşabilir.' },
      ],
      bmsWarning:
        'Gerçek firmware’de (target/bms_freertos.c:107) configASSERT(NVIC_GetPriority(BMS_ADC_DMA_IRQn) >= 5) bu hatayı başlangıçta yakalar.',
    }
  }

  // long_isr senaryosu: 10 ms (9999 us) blok periyoduna karsi ISR suresi
  const blockPeriodUs = 9999
  const firstArrive = 500
  const secondArrive = firstArrive + blockPeriodUs // 10499 us
  const firstEnd = firstArrive + dmaUs
  const overrun = firstEnd > secondArrive
  const horizon = Math.max(firstEnd + 1500, secondArrive + 2500)

  if (overrun) {
    return {
      scenarioId: 'long_isr',
      title: 'Gereğinden uzun ISR: DMA tampon taşması ve görev açlığı',
      withoutThisProblem:
        'ISR içine uzun hesaplama, printf veya bloklayan bekleme konursa, yeni DMA yarım tamponu dolduğunda eski ISR hâlâ bitmemiş olur; ikinci yarım tampon işlenmeden üzerine yazılır (veri kaybı / OVR).',
      outcomeSummary: `DMA ISR süresi (${(dmaUs / 1000).toFixed(2)} ms) 10 ms’lik blok periyodunu aştı! 2. blok t=${(secondArrive / 1000).toFixed(2)} ms’de geldiğinde 1. ISR bitmemişti → Blok kaybı / taşma!`,
      didPreempt: false,
      wasPending: true,
      wasMasked: false,
      hadOverrun: true,
      maxStackDepthFrames: 1,
      dmaLatencyUs: firstEnd - secondArrive,
      extiLatencyUs: 0,
      totalHorizonUs: horizon,
      segments: [
        { id: 'm0', actor: 'main', label: 'Ana / RTOS Görevleri', startUs: 0, endUs: firstArrive, detail: 'Normal akış' },
        {
          id: 'd1',
          actor: 'dma_isr',
          label: `Uzun DMA ISR (${(dmaUs / 1000).toFixed(1)} ms)`,
          startUs: firstArrive,
          endUs: secondArrive,
          detail: 'ISR hâlâ bitmedi; bu sürede hiçbir RTOS görevi (koruma dâhil) çalışamıyor',
        },
        {
          id: 'ov',
          actor: 'overrun',
          label: 'TAŞMA / BLOK KAYBI!',
          startUs: secondArrive,
          endUs: firstEnd,
          detail: `Yeni blok geldi ama 1. ISR +${((firstEnd - secondArrive) / 1000).toFixed(2)} ms daha sürdü → ping-pong üzerine yazma`,
        },
        { id: 'm1', actor: 'main', label: 'Geç kalan görevler', startUs: firstEnd, endUs: horizon, detail: 'Koruma ve SOC gecikti' },
      ],
      events: [
        { tUs: firstArrive, kind: 'irq_arrive', title: '1. DMA bloğu geldi (t = 0,5 ms)', detail: 'ISR başladı; RTOS görevleri durdu.' },
        {
          tUs: secondArrive,
          kind: 'overrun',
          title: '2. DMA bloğu geldi — 1. ISR HÂLÂ BİTMEDİ!',
          detail: 'DMA ilk yarıya geri dönüp eski verinin üzerine yazmaya başlar; veri bozulur.',
        },
        { tUs: firstEnd, kind: 'isr_done', title: 'Uzun ISR sonunda bitti', detail: 'Blok kaçırıldı; koruma tepki süresi kötüleşti.' },
      ],
      bmsWarning: 'Kural: ISR içinde asla bekleme (HAL_Delay) veya ağır UART/printf yapma; kısa tut ve işi RTOS görevine devret.',
    }
  }

  return {
    scenarioId: 'long_isr',
    title: 'Kısa ve güvenli ISR: 10 ms blok bütçesine rahatça sığıyor',
    withoutThisProblem:
      'ISR süresi 10 ms blok periyodunun çok altında tutulmazsa hem veri kaybı hem de RTOS görev açlığı oluşur.',
    outcomeSummary: `DMA ISR (${(dmaUs / 1000).toFixed(2)} ms) 10 ms blok periyodunun yalnızca %${((dmaUs / blockPeriodUs) * 100).toFixed(1)}’ini kullandı. Kalan %${(100 - (dmaUs / blockPeriodUs) * 100).toFixed(1)} CPU zamanı BMS görevlerine kaldı.`,
    didPreempt: false,
    wasPending: false,
    wasMasked: false,
    hadOverrun: false,
    maxStackDepthFrames: 1,
    dmaLatencyUs: 0,
    extiLatencyUs: 0,
    totalHorizonUs: horizon,
    segments: [
      { id: 'm0', actor: 'main', label: 'Ana / RTOS', startUs: 0, endUs: firstArrive, detail: 'Normal' },
      { id: 'd1', actor: 'dma_isr', label: `DMA #1 (${dmaUs} µs)`, startUs: firstArrive, endUs: firstEnd, detail: 'Hızla bitti' },
      { id: 'm1', actor: 'main', label: 'RTOS Görevleri (measure / protect / SOC)', startUs: firstEnd, endUs: secondArrive, detail: 'Geniş CPU bütçesi' },
      { id: 'd2', actor: 'dma_isr', label: `DMA #2 (${dmaUs} µs)`, startUs: secondArrive, endUs: secondArrive + dmaUs, detail: 'Çakışmasız' },
      { id: 'm2', actor: 'main', label: 'RTOS Görevleri', startUs: secondArrive + dmaUs, endUs: horizon, detail: 'Normal' },
    ],
    events: [
      { tUs: firstArrive, kind: 'irq_arrive', title: '1. DMA bloğu geldi', detail: `ISR ${dmaUs} µs sürdü.` },
      { tUs: firstEnd, kind: 'isr_done', title: '1. ISR bitti → RTOS görevleri çalışıyor', detail: 'Blok kaybı yok.' },
      { tUs: secondArrive, kind: 'irq_arrive', title: '2. DMA bloğu zamanında geldi', detail: 'Ping-pong güvenli çalışıyor.' },
    ],
  }
}
