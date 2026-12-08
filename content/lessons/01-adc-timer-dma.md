# 01 · ADC, timer ve DMA: 10 ms'lik blok

<!-- files: core/bms_adc.c, core/bms_adc.h, target/bms_target.c, target/bms_target_config.h -->

Bu ders ara rapordaki ölçüm altyapısını (IP11) koda çevirir. Hedef: işlemciyi her dönüşümde
meşgul etmeden akımı ve paket gerilimini 272,7 kSPS ile örneklemek, her 10 ms'de bir özet çıkarmak.

## Rapordan gelenler

| Değer | Kaynak |
|---|---|
| Örnekleme ~272,7 kSPS, timer tetiklemeli | Ara rapor, gömülü yazılım ve ölçüm altyapısı |
| Blok 2727 örnek (~10 ms), DMA ile | Aynı bölüm |
| Blok başına ortalama, min, maks, dalgalanma RMS | Aynı bölüm |
| Motor sürücüsü dalgalanması 8 kHz ve üstü, akım kanalı ~48 kHz bant | Aynı bölüm |
| Ölçüm periyodu 10 ms | Tablo 2 |

Rapor timer saatini, ARR değerini ve ADC örnekleme süresini vermiyor. Aşağıdaki sayılar
**laboratuvar önerisidir**; CubeMX'te sen seçeceksin.

## Zincir

```
TIM2 (TRGO) ──► ADC1 akım ─┐
                ADC2 gerilim┴─► DMA2 Stream0 (dairesel) ──► RAM tamponu [yarı A | yarı B]
                                     │ yarı doldu / tamamı doldu kesmesi
                                     ▼
                          bms_adc_on_block()  (kesme bağlamı)
                                     │ blok yuvası + biriken yük
                                     ▼
                          bms_task_measure_step()  (10 ms görevi)
```

**Neden timer tetikleme?** Örnekler arası süre sabit olmazsa ortalama ve RMS "zaman ağırlıklı"
olmaz; frekans bilgisi de bozulur. Yazılımla tetiklemek (SWSTART) görev zamanlamasına bağlıdır.

**Neden DMA?** 272 727 Hz'de her dönüşümde kesme, saniyede 545 bin kesme demek (iki kanal).
DMA tamponu doldururken işlemci başka iş yapar; yalnız her 2727 örnekte bir kesme gelir.

**Neden dairesel ve iki yarı?** DMA ikinci yarıya yazarken sen birinci yarıyı işlersin. Tek koşul:
işin bir sonraki yarı dolmadan (~10 ms) bitmeli. Bitmezse veri üzerine yazılır.

## Sayılar

F446RE, SYSCLK 180 MHz, APB1 45 MHz → TIM2 saati 90 MHz:

- ARR = 329 → 90 MHz / 330 = **272 727 Hz**. Blok süresi 2727 / 272 727 = **9,999 ms**.
- ADC saati APB2/4 = 22,5 MHz. Tetik aralığı 3,667 µs = 82,5 ADC çevrimi.
- 12 bit dönüşüm = örnekleme + 12 çevrim. 56 + 12 = 68 ≤ 82,5 sığar; 84 + 12 = 96 sığmaz.

F401RE (elindeki NUCLEO): tek ADC, tarama modu. TIM2 saati 84 MHz, ARR = 307. Bkz. alıştırma 3.

## Bellek düzeni

F446'da ADC1 ve ADC2 eşzamanlı çalışır, DMA erişim modu 2 her tetikte bir 32 bit kelime yazar:
`ADC2 << 16 | ADC1`. Cortex-M little-endian olduğu için 16 bitlik dizi olarak bakınca
`[i0, v0, i1, v1, ...]` görürsün. `bms_adc_on_block(pairs, n, vrefint)` bu düzeni bekler.
SIL de aynı düzende yazar, yani SIL'de çalışan kod hedefte de aynı belleği okur.

Tampon: 2 yarı × 2727 × 4 B = 21,8 KB. Derleme kontrolünde görülen `bss 22136 B` bunun çoğu.

## Blok istatistiği neden tam sayıyla?

- Toplam: en çok 2727 × 4095 = 11 167 065 < 2³² → `uint32_t`.
- Kareler toplamı: en çok 2727 × 4095² ≈ 4,57·10¹⁰ > 2³² → `uint64_t`.
- Varyans `E[x²] − E[x]²` iki büyük sayının farkıdır. Float'ta yapılırsa hassasiyet kaybolur;
  `double` ise Cortex-M4'te yazılımla hesaplanır (FPU yalnız tek hassasiyet, yavaş).
  Çözüm: `n·Σx² − (Σx)²` tam sayıda (< 2⁴⁷), yalnız sonucu float'a çevir.
- CI, çekirdeği `-Wdouble-promotion -Werror` ile Cortex-M4 için derler: bir yere `double`
  sızarsa derleme kırılır.

Dalgalanma RMS'i = standart sapma (kod) × LSB (A). Tepe genliği A olan bir sinüs için A/√2.

## Kesme mi, görev mi?

Kesmede yalnız kısa ve sınırlı süreli iş: istatistik, yük biriktirme, yuvayı yayınlama.
Görevde: kilitle paylaşılan veriye yazma, karar verme. Kesme FreeRTOS mutex'i alamaz (bekleyemez).

`bms_adc.c` iki yuvalı tampon kullanır: kesme okunmayan yuvaya yazar, en sonda tek bir atamayla
(`s_ready_slot = slot`) yayınlar. Görev yuvayı kopyalar. 32 bit hizalı bir atama Cortex-M4'te
tek komuttur, yarım kalamaz.

**9,999 ms ile 10 ms neden önemli?** Blok her periyotta 1 µs öne kayar ve ~100 s'de bir ölçüm
görevinin başlangıç anını geçer. Görevin başlangıcı titrer (her 20 ms'de önce koruma çalışır), bu
yüzden geçiş tek bir blokla bitmez: zamanlama simülasyonu örnek sürelerle ~97 s civarında tek bir
patlamada 15 blok kaybı gösteriyor. Görev kaybolan blokları hiç görmez. Yük (A·s) görevde
biriktirilseydi bu bloklar da kaybolurdu. Bu yüzden yük kesmede biriktirilir (`s_charge_as`), görev
kritik bölgede alır. SIL her tick'te tam bir blok verdiği için bunu göstermez; zamanlama laboratuvarı gösterir.

## Alıştırmalar

1. **Dalgalanma.** Kontrolcüyü "Benim firmware'im (SIL)" yap, "Sürüş, ani yük ve şarj" senaryosunu
   çalıştır. Motor dalgalanmasını 4 A yap. "Akım dalgalanması RMS" grafiğinde ne bekliyorsun?
   <details><summary>Cevap</summary>4/√2 ≈ 2,83 A, yalnız deşarj sırasında (SIL dalgalanmayı yalnız deşarjda ekler).</details>
2. **Taşma sınırı.** Blok uzunluğunu 2727'den büyütseydin `uint32_t` toplam hangi n'de taşardı?
   Kareler toplamı için `uint64_t` neden yeterli?
   <details><summary>Cevap</summary>2³² / 4095 ≈ 1 048 832 örnek. Kareler için 2⁶⁴ / 4095² ≈ 1,1·10¹² örnek; pratikte sınırsız.</details>
3. **F401 için hesap.** ADC saati 84 MHz / 4 = 21 MHz. Tarama modunda bir tetikte iki dönüşüm
   (akım, gerilim) sığmalı. En uzun örnekleme süresi seçeneği hangisi (3, 15, 28, 56 çevrim)?
   <details><summary>Cevap</summary>Tetik aralığı 3,667 µs × 21 MHz = 77 çevrim. 2 × (S + 12) ≤ 77 → S ≤ 26,5 → 15 çevrim.</details>
4. **Min/maks tepe.** `i_max_a` motor sürücüsünün anlık tepe akımını mı gösterir? 48 kHz bant ve
   272,7 kSPS ile 8 kHz'lik bir dalgalanmanın tepesini ne kadar yakalarsın? Kodda neyi
   değiştirmeden bunu SIL'de deneyebilirsin?
