/**
 * EMB-00.14 (Stack ve Context) kavramsal Cortex-M4 & FreeRTOS simülatörü.
 *
 * ONEMLI AYIRIM (OGRETIM-PLANI.md Bolum 8 EMB-00.14 & Bolum 20):
 * Adresler (0x2001_..., 0x2000_...) ve çerçeve boyutları Cortex-M4 AAPCS + FreeRTOS
 * ilkelerini öğretmek için oluşturulmuş kavramsal değerlerdir; gerçek ELF bellek haritası
 * derleyici optimizasyonuna göre değişir.
 */

export type StackScenarioId = 'func_call' | 'irq_stack' | 'rtos_switch'

export interface StackSlot {
  address: string
  label: string
  value: string
  bytes: number
  kind: 'main' | 'callee' | 'hw_frame' | 'sw_frame' | 'task_b' | 'guard'
}

export interface StackStep {
  index: number
  id: string
  title: string
  withoutThisProblem: string
  solutionExplanation: string
  depthText: {
    basic: string
    engineering: string
    register: string
  }
  activePointer: 'MSP' | 'PSP (measure)' | 'PSP (protect)'
  pc: string
  sp: string
  lr: string
  stackUsedBytes: number
  stackLimitBytes: number
  slots: StackSlot[]
  codeRef: {
    file: string
    lineHint: string
    snippet: string
  }
}

export interface StackOverflowReport {
  stackLimitBytes: number
  baseOverheadBytes: number
  localArrayBytes: number
  isrNestingBytes: number
  totalUsedBytes: number
  highWaterMarkWords: number
  highWaterMarkBytes: number
  overflowed: boolean
  overflowBytes: number
  verdict: string
}

/**
 * FreeRTOS görev stack bütçesi ve uxTaskGetStackHighWaterMark hesabı.
 * Referans: target/bms_freertos.c:44 (#define BMS_TASK_STACK_WORDS 256u -> 1024 B).
 * Not: Gerçek kartta derleyici optimizasyonu ve HAL çağrı derinliğine göre uxTaskGetStackHighWaterMark ile ölçülmelidir.
 */
export function evaluateStackBudget(
  stackWords = 256,
  localUint16Count = 32,
  callDepth = 3,
  includeInterruptFrame = true,
): StackOverflowReport {
  const safeWords = Math.max(64, Math.min(1024, Math.round(stackWords)))
  const stackLimitBytes = safeWords * 4
  const localArrayBytes = Math.max(0, Math.min(2048, Math.round(localUint16Count))) * 2
  // FreeRTOS context frame (64 B) + cagrilan fonksiyon basi ~48 B (kavramsal)
  const baseOverheadBytes = 64 + Math.max(1, Math.min(10, Math.round(callDepth))) * 48
  const isrNestingBytes = includeInterruptFrame ? 32 : 0
  const totalUsedBytes = baseOverheadBytes + localArrayBytes + isrNestingBytes
  const remaining = stackLimitBytes - totalUsedBytes
  const overflowed = remaining < 0
  const highWaterMarkBytes = Math.max(0, remaining)
  const highWaterMarkWords = Math.floor(highWaterMarkBytes / 4)

  let verdict: string
  if (overflowed) {
    verdict = `STACK TAŞMASI (+${Math.abs(remaining)} B)! Görev yığını komşu RAM değişkenlerinin veya başka bir görevin TCB/yığınının üzerine yazdı.`
  } else if (highWaterMarkBytes < 128) {
    verdict = `KRİTİK EŞİK: Yalnız ${highWaterMarkBytes} B (${highWaterMarkWords} kelime) boşluk kaldı. Ek bir fonksiyon çağrısı veya kesme taşmaya yol açar.`
  } else {
    verdict = `GÜVENLİ MARJ (kavramsal): ${highWaterMarkBytes} B (${highWaterMarkWords} kelime) boşluk var. Gerçek kartta uxTaskGetStackHighWaterMark() ile doğrulanmalıdır.`
  }

  return {
    stackLimitBytes,
    baseOverheadBytes,
    localArrayBytes,
    isrNestingBytes,
    totalUsedBytes,
    highWaterMarkWords,
    highWaterMarkBytes,
    overflowed,
    overflowBytes: overflowed ? Math.abs(remaining) : 0,
    verdict,
  }
}

export const STACK_SCENARIOS: Record<
  StackScenarioId,
  { id: StackScenarioId; title: string; subtitle: string; steps: StackStep[] }
> = {
  func_call: {
    id: 'func_call',
    title: '1. Fonksiyon Çağrısı ve Yerel Değişkenler',
    subtitle: 'main() → measure_step() → convert_current() çağrı zincirinde SP, LR ve yerel değişkenlerin ömrü',
    steps: [
      {
        index: 0,
        id: 'fc-1',
        title: '1. bms_task_measure_step() çalışıyor',
        withoutThisProblem:
          'Stack (yığın) olmasaydı, her fonksiyonun yerel değişkenleri için sabit global RAM ayırmak gerekirdi; bir fonksiyon başka bir fonksiyonu çağırdığında dönüş adresi ve yerel veriler ezilirdi.',
        solutionExplanation:
          'Stack, RAM’in üst adresinden aşağı doğru büyüyen bir çalışma alanıdır. Her fonksiyon girerken kendi yerel değişkenleri için SP’yi azaltır (yer açar), çıkarken SP’yi geri artırır.',
        depthText: {
          basic: 'Stack üst üste konulan tabaklar (LIFO) gibidir: en son giren fonksiyonun verisi en üsttedir ve ilk o çıkar.',
          engineering: 'Cortex-M4’te Stack "Full Descending" çalışır: yeni veri itilince SP önce azalır, sonra yazılır.',
          register: 'SP = 0x2001_03C0, PC = 0x0800_1A10. Yerel değişken blk (16 B) bu çerçevede yaşar.',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_1A10',
        sp: '0x2001_03C0',
        lr: '0x0800_1805',
        stackUsedBytes: 64,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03F0', label: 'Görev tabanı (task_entry)', value: 'last_tick = 100', bytes: 32, kind: 'main' },
          { address: '0x2001_03C0', label: 'SP → measure_step() yerelleri', value: 'bms_block_t blk', bytes: 32, kind: 'main' },
        ],
        codeRef: {
          file: 'core/bms_app.c',
          lineHint: 'bms_task_measure_step',
          snippet: 'bms_adc_block_t blk; // Stack uzerinde gecici yerel degisken',
        },
      },
      {
        index: 1,
        id: 'fc-2',
        title: '2. İç fonksiyon çağrısı (BL) — LR ve yeni çerçeve itiliyor',
        withoutThisProblem:
          'Dönüş adresi (LR) Stack’e kaydedilmeden ikinci bir iç fonksiyon çağrılsaydı, ikinci BL komutu LR register’ının üzerine yazar ve ilk fonksiyonun nereye döneceği sonsuza dek kaybolurdu.',
        solutionExplanation:
          'BL komutu dönüş adresini LR’ye yazar; çağrılan fonksiyon prologda {R4, LR} register’larını ve kendi yerel değişkenlerini Stack’e iterek (PUSH) bir önceki katmanı korur.',
        depthText: {
          basic: 'Yeni fonksiyon kendi küçük çalışma masasını (çerçeve) öncekinin üstüne açar; işi bitince masayı toplar.',
          engineering: 'Callee-saved register’lar (R4–R11) ve LR prologda Stack’e itilir. SP 32 bayt daha aşağı iner.',
          register: 'PUSH {R4-R5, LR}; SUB SP, #20 → SP: 0x2001_03C0 → 0x2001_03A0.',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_1B40',
        sp: '0x2001_03A0',
        lr: '0x0800_1A25',
        stackUsedBytes: 96,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03F0', label: 'task_entry()', value: 'last_tick = 100', bytes: 32, kind: 'main' },
          { address: '0x2001_03C0', label: 'measure_step()', value: 'bms_block_t blk', bytes: 32, kind: 'main' },
          { address: '0x2001_03A0', label: 'SP → bms_adc_latest() yerelleri + LR', value: 'LR=0x0800_1A25', bytes: 32, kind: 'callee' },
        ],
        codeRef: {
          file: 'core/bms_adc.c',
          lineHint: 'bms_adc_latest',
          snippet: 'bool ok = bms_adc_latest(&blk); // &blk adresi Stack icindedir',
        },
      },
      {
        index: 2,
        id: 'fc-3',
        title: '3. Fonksiyon dönüşü (POP {..., PC}) — Yerel veri ömrü biter!',
        withoutThisProblem:
          'Bir fonksiyonun içinde tanımlanmış yerel dizinin adresini (pointer) fonksiyon bittikten sonra DMA’ya veya başka göreve verseydin, SP geri çekildiği için o bellek alanı bir sonraki çağrıda ezilir (Dangling Pointer hatası).',
        solutionExplanation:
          'Fonksiyon çıkarken SP eski yerine (0x2001_03C0) yükselir ve PC geri yüklenir. Bu yüzden DMA tamponu (s_dma) asla yerel Stack değişkeni değil, static/global RAM dizisidir.',
        depthText: {
          basic: 'Fonksiyon bitince o masadaki veriler artık "geçersiz" sayılır. Kalıcı veya DMA’nın kullanacağı veriler Stack’e konmaz.',
          engineering: 'target/bms_target.c:39’da s_dma tamponunun static tanımlanmasının sebebi budur: fonksiyon bitse de RAM adresi sabit ve geçerli kalır.',
          register: 'ADD SP, #20; POP {R4-R5, PC} → SP = 0x2001_03C0, PC = 0x0800_1A24.',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_1A24',
        sp: '0x2001_03C0',
        lr: '0x0800_1805',
        stackUsedBytes: 64,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03F0', label: 'task_entry()', value: 'last_tick = 100', bytes: 32, kind: 'main' },
          { address: '0x2001_03C0', label: 'SP → measure_step() devam', value: 'blk dolu', bytes: 32, kind: 'main' },
        ],
        codeRef: {
          file: 'target/bms_target.c',
          lineHint: 'Static DMA tamponu (satır 39)',
          snippet: 'static uint16_t s_dma[2u * 2u * BLOCK]; /* Stack degil, kalici SRAM */',
        },
      },
    ],
  },

  irq_stack: {
    id: 'irq_stack',
    title: '2. Kesme Anında Donanım Stack Çerçevesi (MSP vs PSP)',
    subtitle: 'Görev kendi PSP yığınında çalışırken DMA kesmesi geldiğinde donanım çerçevesi nereye itilir?',
    steps: [
      {
        index: 0,
        id: 'is-1',
        title: '1. Görev PSP üzerinde çalışıyor, DMA IRQ56 geliyor',
        withoutThisProblem:
          'RTOS görevleriyle donanım kesmeleri aynı tek yığını paylaşsaydı, kesme derinliği arttığında hangi görevin yığınının taşacağını hesaplamak ve yalıtmak çok zorlaşırdı.',
        solutionExplanation:
          'Cortex-M4’te iki ayrı Stack Pointer bulunur: FreeRTOS görevleri PSP (Process Stack Pointer) kullanır; donanım kesmeleri (Handler Mode) ise ayrı MSP (Main Stack Pointer) kullanır.',
        depthText: {
          basic: 'Her görevin kendi defteri (PSP) vardır; donanım kesmeleri ise çekirdeğin ortak acil defterini (MSP) kullanır.',
          engineering: 'Exception girişinde donanım 8 kelimelik çerçeveyi (xPSR..R0) kesilen görevin aktif yığınına (PSP) iter, ardından ISR kendi yerelleri için MSP’ye geçer.',
          register: 'CONTROL.SPSEL = 1 (Thread → PSP). LR ← 0xFFFF_FFFD (Thread + PSP dönüş kodu).',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_1A18',
        sp: '0x2001_03A0 (PSP)',
        lr: '0xFFFF_FFFD',
        stackUsedBytes: 96,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03C0', label: 'measure görevi yerelleri', value: 'PSP çerçevesi', bytes: 64, kind: 'main' },
          { address: '0x2001_03A0', label: 'PSP → Donanım Frame (xPSR,PC,LR,R12,R3..R0)', value: '32 B otomatik', bytes: 32, kind: 'hw_frame' },
        ],
        codeRef: {
          file: 'target/bms_target.c',
          lineHint: 'DMA ISR girişi',
          snippet: '/* Donanim 8 registeri PSP uzerine itti; ISR artik MSP kullanir */',
        },
      },
      {
        index: 1,
        id: 'is-2',
        title: '2. Handler Mode (MSP) üzerinde bms_adc_on_block() çalışıyor',
        withoutThisProblem:
          'ISR, measure görevinin PSP yığınını kullanmaya devam etseydi, 5 farklı görevin her birinin stack boyutunu en kötü iç içe kesme derinliği kadar büyütmek gerekir ve kilobaytlarca RAM israf olurdu.',
        solutionExplanation:
          'ISR MSP yığınına geçtiği için yerel ISR değişkenleri (sum, min, max) tek bir ortak sistem yığınında yaşar; görevlerin 1 KB’lık PSP yığınları bu yükten kurtulur.',
        depthText: {
          basic: 'Kesme işini kendi ayrı masasında (MSP) yapar; görevlerin yığınlarını şişirmez.',
          engineering: 'EXC_RETURN = 0xFFFF_FFFD bit 2 = 1 olduğu için dönüşte CPU otomatik olarak PSP’ye geri geçer ve 8 kelimeyi oradan çeker.',
          register: 'Handler Mode daima MSP kullanır. MSP = 0x2001_FFC0, PSP = 0x2001_03A0 (dondurulmuş).',
        },
        activePointer: 'MSP',
        pc: '0x0800_2510',
        sp: '0x2001_FFC0 (MSP)',
        lr: '0xFFFF_FFFD',
        stackUsedBytes: 64,
        stackLimitBytes: 2048,
        slots: [
          { address: '0x2001_FFE0', label: 'MSP tabanı', value: 'Sistem / ISR yığını', bytes: 32, kind: 'main' },
          { address: '0x2001_FFC0', label: 'MSP → bms_adc_on_block() yerelleri', value: 'sum_i, sum_v, rms', bytes: 32, kind: 'callee' },
        ],
        codeRef: {
          file: 'core/bms_adc.c',
          lineHint: 'bms_adc_on_block',
          snippet: 'bms_adc_on_block(pairs, BLOCK, s_vrefint_code); // MSP uzerinde',
        },
      },
    ],
  },

  rtos_switch: {
    id: 'rtos_switch',
    title: '3. FreeRTOS Context Switch (measure → protect)',
    subtitle: 'PendSV kesmesinin bir görevin tüm bağlamını dondurup diğer görevi milisaniyenin kesrinde uyandırması',
    steps: [
      {
        index: 0,
        id: 'rs-1',
        title: '1. SysTick/PendSV tetiklendi — Donanım 8 register’ı kaydetti',
        withoutThisProblem:
          'Context Switch (bağlam değişimi) olmasaydı, tek çekirdekli STM32 CPU’su aynı anda hem 10 ms ölçüm hem 20 ms koruma hem 100 ms SOC görevlerini birbirini engellemeden yürütemezdi.',
        solutionExplanation:
          '20 ms periyodu dolunca daha yüksek öncelikli protect görevi (prio 5) Ready olur. FreeRTOS en düşük öncelikli PendSV kesmesini tetikler; donanım önce measure görevinin 8 register’ını (R0–R3, R12, LR, PC, xPSR) PSP’ye iter.',
        depthText: {
          basic: 'CPU şu an measure görevini dondurup protect görevine geçecek. İlk yarıyı (8 register) donanım zaten otomatik kaydetti.',
          engineering: 'Donanım yalnızca caller-saved 8 register’ı iter. R4–R11 register’ları ise hâlâ CPU içindedir; onları FreeRTOS’un PendSV assembly kodu kaydeder.',
          register: 'measure PSP: 0x2001_03C0 → 0x2001_03A0 (32 B donanım çerçevesi itildi).',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_3100 (PendSV)',
        sp: '0x2001_03A0',
        lr: '0xFFFF_FFFD',
        stackUsedBytes: 96,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03C0', label: 'measure yerelleri', value: 'now_ms = 20', bytes: 64, kind: 'main' },
          { address: '0x2001_03A0', label: 'Donanım Frame (xPSR,PC,LR,R12,R3..R0)', value: '32 B', bytes: 32, kind: 'hw_frame' },
        ],
        codeRef: {
          file: 'target/bms_freertos.c',
          lineHint: 'Görev öncelikleri ve stack (satır 44, 127)',
          snippet: 'xTaskCreate(task_entry, t->name, BMS_TASK_STACK_WORDS /* 256 */, arg, tskIDLE_PRIORITY + t->priority, NULL);',
        },
      },
      {
        index: 1,
        id: 'rs-2',
        title: '2. Yazılım R4–R11’i kaydedip PSP adresini TCB’ye yazıyor',
        withoutThisProblem:
          'R4–R11 register’ları kaydedilmeseydi, protect görevi bu register’ları kullandığında measure görevinin yarım kalan döngü sayaçları ve ara değişkenleri bozulurdu.',
        solutionExplanation:
          'PendSV, R4–R11’i (32 B) measure yığınına iter (STMDB) ve güncel PSP adresini (0x2001_0380) measure görevinin TCB (Task Control Block) yapısının ilk alanına saklar.',
        depthText: {
          basic: 'Kalan 8 register da measure defterine yazıldı ve defterin kaldığı sayfa numarası (PSP) FreeRTOS’un fihristine (TCB) not edildi.',
          engineering: 'Toplam 64 baytlık (FPU kullanılıyorsa ek S0–S31 + FPSCR) tam bağlam artık measure yığınında dondurulmuştur.',
          register: 'STMDB R0!, {R4-R11} → measure.TCB->pxTopOfStack = 0x2001_0380.',
        },
        activePointer: 'PSP (measure)',
        pc: '0x0800_3114 (PendSV)',
        sp: '0x2001_0380',
        lr: '0xFFFF_FFFD',
        stackUsedBytes: 128,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_03C0', label: 'measure yerelleri', value: 'now_ms = 20', bytes: 64, kind: 'main' },
          { address: '0x2001_03A0', label: 'Donanım Frame (xPSR..R0)', value: '32 B', bytes: 32, kind: 'hw_frame' },
          { address: '0x2001_0380', label: 'Yazılım Frame (R4..R11)', value: '32 B → TCB’ye kaydedildi', bytes: 32, kind: 'sw_frame' },
        ],
        codeRef: {
          file: 'target/bms_freertos.c',
          lineHint: 'FreeRTOS context switch',
          snippet: '/* FreeRTOS port: pxCurrentTCB->pxTopOfStack = PSP (0x2001_0380) */',
        },
      },
      {
        index: 2,
        id: 'rs-3',
        title: '3. PSP, protect görevinin yığınına çevrilir ve protect uyanır',
        withoutThisProblem:
          'Her görevin kendine ait ayrı bir Stack alanı olmasaydı, görev değişimi sırasında tüm yığını RAM’de başka yere kopyalamak gerekir ve gerçek zamanlı tepki süresi çökerdi.',
        solutionExplanation:
          'FreeRTOS yalnız bir pointer değiştirir: protect.TCB->pxTopOfStack değerini okuyup R4–R11’i geri yükler (LDMIA), PSP’ye yazar ve BX LR (0xFFFF_FFFD) yürütür. Donanım protect’in 8 register’ını çekip koruma koduna devam eder.',
        depthText: {
          basic: 'Başka defteri açmak kadar hızlıdır: veri kopyalanmaz, sadece PSP işaretçisi protect görevinin yığınına çevrilir!',
          engineering: 'Bu mekanizma sayesinde tek CPU, koruma (20 ms, prio 5), ölçüm (10 ms, prio 4) ve SOC (100 ms, prio 3) görevlerini deterministik biçimde paylaştırır.',
          register: 'LDMIA R0!, {R4-R11}; MSR PSP, R0 (0x2001_07A0); BX LR (0xFFFF_FFFD) → PC = protect_step.',
        },
        activePointer: 'PSP (protect)',
        pc: '0x0800_1E40 (protect_step)',
        sp: '0x2001_07C0',
        lr: '0x0800_1805',
        stackUsedBytes: 64,
        stackLimitBytes: 1024,
        slots: [
          { address: '0x2001_07F0', label: 'protect görevi tabanı (1 KB ayrı yığın)', value: 'prio = 5 (en yüksek)', bytes: 32, kind: 'task_b' },
          { address: '0x2001_07C0', label: 'PSP → bms_task_protect_step()', value: 'OV/UV/OC/OT denetimi', bytes: 32, kind: 'task_b' },
        ],
        codeRef: {
          file: 'core/bms_protect.c',
          lineHint: 'Koruma görevi adımı',
          snippet: 'bms_protect_step(&meas, now_ms); /* protect kendi PSP yigininda calisiyor */',
        },
      },
    ],
  },
}
