# 06 · RTOS zamanlama analizi, RTA ve DWT ile WCET ölçümü

<!-- files: core/bms_tasks.c, target/bms_freertos.c, target/bms_timing.h, target/bms_target.c -->

SIL koşusunda her görev adımı sanal zamanda sıfır sürede biter; bir kesme bir görevi yarıda kesmez.
Gerçek STM32F446RE (180 MHz) ya da NUCLEO-F401RE (84 MHz) üzerinde her adımın bir en kötü çalışma
süresi (**WCET**, `C_i`) vardır. "RTOS zamanlama" sekmesi, `core/bms_tasks.c` içindeki görev
kümesini okuyup bu sürelerle zamanlanabilirliği analiz eder.

> **Not:** Laboratuvarın açılışındaki WCET ve kilit süreleri **ölçülmemiştir**; örnek değerlerdir.
> Gerçek sayıları kartta DWT çevrim sayacıyla ölçüp tabloya girmen gerekir.

## İşlemci kullanımı ve Liu-Layland sınırı

Her görev periyodu `T_i` boyunca en fazla `C_i` kadar işlemci kullanır; kesmeler de eklenir:

```
U = sum(C_i / T_i) + sum(C_ISR,k / T_ISR,k)
```

- **Ara rapor hedefi (Tablo 2 / İP12):** U ≤ %70. Kalan %30 pay; gelecekteki algoritmalar
  (EKF, CAN yığını, hata kayıtları) ve ölçüm belirsizliği içindir.
- **Liu-Layland sınırı (hız monoton / RM):** `n` periyodik görev için `U_LL(n) = n · (2^(1/n) − 1)`.
  5 görev için bu sınır **%74,4** (`n → ∞` için %69,3).

Liu-Layland **yeterli** bir koşuldur, **gerekli** değildir; ayrıca üç varsayımı vardır: (1) öncelikler
hız monoton (kısa periyot = yüksek öncelik) atanmıştır, (2) kilit bloklaması yoktur, (3) kesmeler
yoktur. Bizim BMS'de koruma (20 ms) ölçümden (10 ms) yüksek önceliklidir, mutex ve DMA kesmesi
vardır. Bu yüzden tek başına kullanıma değil, yanıt süresi analizine bakılır.

## Yanıt süresi analizi (RTA)

Sabit öncelikli, kesintili (preemptive) bir zamanlayıcıda `i` görevinin en kötü yanıt süresi `R_i`,
kendi süresi, bloklama ve kendisinden yüksek (veya eşit) öncelikli görevlerle kesmelerin girişiminin
toplamıdır:

```
R_i = C_i + B_i
    + sum_{j in hp(i)} ceil(R_i / T_j) · C_j
    + sum_{k in ISR}   ceil(R_i / T_k) · C_k
```

Denklem `R_i(0) = C_i + B_i` ile başlatılır ve değer sabitlenene kadar yinelenir. Tüm görevler
`t = 0`'da aynı anda hazır olduğunda (**kritik an**) bu en kötü durum gerçekleşir. Her görev için
`R_i ≤ T_i` ise görev kümesi zamanlanabilirdir.

## Bloklama (`B_i`) ve öncelik kalıtımı

Düşük öncelikli bir görev ortak veriyi tutarken yüksek öncelikli bir görev aynı kilidi isterse
beklemek zorunda kalır. `target/bms_freertos.c` bunun için ikili semafor değil **öncelik kalıtımlı
mutex** (`xSemaphoreCreateMutex`) kullanır:

- `soc` kilidi tutarken `protect` beklerse, FreeRTOS `soc`'yi geçici olarak `protect` önceliğine
  yükseltir; araya `can` giremez (sınırsız öncelik tersinmesi önlenir).
- Böylece `i` görevi tek bir kilit için en fazla bir kez bloklanır:
  `B_i = max(daha düşük öncelikli görevlerin en uzun kilit süresi, en uzun kritik bölge)`.
- Kritik bölge (`taskENTER_CRITICAL`) yalnız görevleri değil, NVIC önceliği
  `configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY` ve altındaki kesmeleri de geciktirir; bu yüzden
  kesme yanıt süresine de eklenir.

## 9,999 ms blok kayması ve blok kaybı patlaması

Örnek değerlerle DMA bloğu 9,999 ms'de bir, ölçüm görevi 10 ms'de bir çalışır. Blok her periyotta
1 µs öne kayar ve `T_g · T_b / (T_g − T_b) ≈ 99,99 s`'de bir ölçüm görevinin başlangıcını geçer.

Ölçüm görevi her 20 ms'de koruma görevinden (30 µs) sonra başladığı için başlama anı 30 µs'lik bir
bant içinde titrer. Blok bu bandı geçerken tek bir blok değil, art arda gelen bir patlamada **15
blok** üzerine yazılır. Gantt çizelgesinde **"İlk blok kaybına git"** düğmesine basarak bu anı
görebilirsin. Akım yükünün (`s_charge_as`) görevde değil DMA kesmesinde biriktirilmesinin sebebi
budur: blok kaybolsa da Coulomb sayımı yük kaybetmez.

## Kartta DWT ile WCET ölçümü

`target/bms_timing.h`, Cortex-M4 çekirdeğindeki donanım çevrim sayacını (`DWT->CYCCNT`) kullanır:

```c
bms_timing_init();                         /* CoreDebug->DEMCR TRCENA + DWT->CTRL CYCCNTENA */
uint32_t start = bms_timing_cycles();
t->step(now_ms);
bms_timing_record(&bms_task_timing[k], start);
```

- `target/bms_target_config.h` içinde `BMS_TIMING_ENABLE` `1` iken `bms_freertos.c` her görevin
  en son ve en büyük çevrim sayısını `bms_task_timing[k]` dizisine yazar.
- STM32CubeIDE'de **Live Expressions** penceresine `bms_task_timing` ekleyip UART çıktısı bile
  yazmadan `max_cycles` değerlerini okuyabilir, `bms_timing_cycles_to_us` ile mikrosaniyeye
  çevirebilirsin (F446RE: 180 MHz, F401RE: 84 MHz).
- **Önemli ayrım:** `DWT->CYCCNT` duvar saati çevrimini sayar. Bir görev çalışırken araya DMA
  kesmesi ya da daha yüksek öncelikli bir görev girerse `max_cycles` onların süresini de içerir
  (yani saf WCET'ten büyük, gözlenen yanıt süresine yakın bir üst sınırdır). Saf WCET için adım
  fonksiyonunu masa testinde tek başına (kesmeler kapalıyken) ölç ya da çalışan sistemdeki ölçümü
  güvenli üst sınır olarak kullan.

## Alıştırmalar

1. **Rapor sırası vs hız monoton (RM).** Önce varsayılan tabloda (`protect = 5`, `measure = 4`)
   `measure`'ın RTA yanıt süresini ve 120 s'deki blok kaybı sayısını (15) not al. Sonra
   `core/bms_tasks.c`'de ölçüme 5, korumaya 4 ver; "RTOS zamanlama" sekmesinde **"Firmware'den
   görevleri yenile"**ye bas.
   - `measure`'ın yanıt süresi nasıl değişti?
   - Blok kaybı sayısı neden 15'ten 1'e düştü? (İpucu: ölçüm görevinin başlama titresimi ne oldu?)
   - Koruma görevinin RTA yanıt süresi ne kadar arttı; 20 ms termini ve 100 ms koruma bütçesi
     içinde hâlâ güvenli mi?
2. **SOC'ye ağır filtre (örneğin EKF).** `soc` görevinin WCET'ini 15 µs'den önce 30 000 µs'ye
   (30 ms), sonra 70 000 µs'ye çıkar.
   - 70 ms'de kullanım çubuğu %70 hedefini aşar; hangi görevler termin kaçırır, `protect` ve
     `measure` neden etkilenmez?
   - Şimdi `soc` WCET'ini 15 000 µs'de bırakıp **Kilit** süresini 12 000 µs yap (kilidi tutup
     hesap yapma hatası). `protect` ve `measure`'ın `Bloklama` ve `R (RTA)` sütunlarına ne oldu?
     "Kopyala, kilidi bırak, sonra hesapla" kuralını sayıyla görmüş oldun.
3. **Kesme yükü.** `dma_adc` kesmesinin süresini 200 µs'den 4000 µs'ye çıkar (örneğin kesme içine
   ağır bir işlem ya da `printf` koymak). Kullanım ve tüm görevlerin yanıt süresi nasıl etkilenir?
4. **NUCLEO-F401RE'de gerçek ölçüm.** Hedef projede `BMS_TIMING_ENABLE 1` ile derle, kartta
   birkaç dakika çalıştır, `bms_task_timing[k].max_cycles` değerlerini 84 MHz'e bölüp mikrosaniye
   olarak buraya gir. F446RE (180 MHz) için kaba oran ~84/180'dir; ancak F446'daki bellek ve flaş
   bekleme durumları fark yaratır, kesin sayı F446 kartında tekrar ölçülür.
