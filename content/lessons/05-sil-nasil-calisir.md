# 05 · SIL nasıl çalışır, neyi gösterir, neyi göstermez

<!-- files: sil/sil_main.c, sil/sil_adc.c, sil/sil_hal.c, core/bms_hal.h -->

SIL (software-in-the-loop): senin C kodun bilgisayarda derlenir ve paket modeliyle kapalı döngüde
çalışır. Model akımı ve hücre gerilimlerini üretir, senin firmware'in kontaktörü açar ya da kapatır,
model bunu bir sonraki adımda görür.

## Bir koşu

1. "Başlat"a basınca kod panelindeki kaydedilmemiş dosyalar kaydedilir.
2. Sunucu `core/*.c` ve `sil/*.c` dosyalarını `cc -std=c11 -Wall -Wextra -O2` ile derler.
   Hata ve uyarılar dosya:satır olarak kod panelinde listelenir; tıklayınca satıra gidersin.
   `target/` derlenmez (STM32 HAL'i ister).
3. Derlenen program ayrı bir süreç olarak başlar. Sunucu her 10 ms'lik model adımında bir satır yollar:

```
INIT soc0 dalgalanma_A dalgalanma_Hz vdda gurultu_lsb tohum
STEP t_ms son_10ms_akimi paket_V v1 ... v35
```

4. `sil_main.c` her STEP'te şunu yapar:
   - (1) Biten 10 ms'nin bloğunu üretir (`sil_adc.c`: 2727 örnek, gürültü, dalgalanma, VDDA)
     ve senin `bms_adc_on_block`'unu çağırır: hedefteki DMA kesmesinin yerine.
   - (2) Süresi gelen görevlerin adım fonksiyonlarını `bms_tasks[]` önceliğiyle çalıştırır.
   - (3) `@@BMS OUT ...` satırıyla kontaktörü, durumu, ölçümü ve SOC'yi bildirir.
5. `printf` ile yazdığın her satır "SIL konsolu" sekmesinde görünür.

Kodun 2 s içinde cevap vermezse (sonsuz döngü) ya da çökerse koşu durur ve sebebi yazılır.
Aynı tohumla aynı koşu aynı sonucu verir.

## Sanal donanım rapordan

`sil_adc.c` donanım değerlerini `bms_params.h`'den (rapor) okur, `bms_config.h`'den değil.
Yani kart rapordaki kart; sen `bms_config.h`'de farklı bir şey varsayarsan hatayı görürsün.
Dalgalanma genliği, gürültü ve VDDA eğitim varsayımıdır; ekranda öyle yazar.

## SIL neyi gösterir

- Mantık: durum makinesi, eşikler, birim çevirme, SOC sayımı.
- Sayısal davranış: taşma, yuvarlama, gürültü altında istatistik.
- Kapalı döngü: kontaktör açılınca akım sıfırlanır, model bunu görür.
- Görev sırası: aynı tick'te hangi görevin önce çalıştığı.

## SIL neyi göstermez

- Gerçek zamanlama: görevler anında biter, kesme bir görevi yarıda kesmez, WCET yok. (Faz 2b)
- HAL ve CubeMX ayarları: saat, DMA akışı, pin, kesme önceliği. CI yalnız derler. (PIL)
- Elektriksel gerçek: ofset, kazanç hatası, EMI, kontaktörün mekanik açılma süresi. (MEAS)
- Slave haberleşmesi: hücre gerilimleri doğrudan verilir. (Faz 2d)

Bu yüzden laboratuvar her koşuyu SIM, SIL, PIL ve MEAS olarak ayrı etiketler. SIL'de geçen kod
kartta da geçer demek değildir; kartta bakılacak şeylerin listesini kısaltır.

## Alıştırmalar

1. **İlk printf.** `bms_protect_step` içinde trip anında
   `printf("TRIP t=%lu fault=%d\n", (unsigned long)now_ms, (int)f);` yaz (`#include <stdio.h>`).
   "Şarj sonunda aşırı gerilim"i çalıştır, SIL konsolunda satırı bul. Hedefte bu satır neden
   sorun olur (kesme bağlamı, UART süresi)?
2. **Derleme hatası.** Bir noktalı virgülü sil, "Derle (SIL)"e bas. Hata listesinden satıra git.
3. **Sonsuz döngü.** `bms_task_balance_step`'e `for (;;) {}` koy. Ne oldu? Kartta aynı hatayı
   ne yakalardı? (İpucu: bağımsız watchdog, IWDG.)
4. **Referansla karşılaştır.** Aynı senaryoyu C# referansla ve firmware'inle çalıştır. İkisi de
   deney günlüğüne kaydedilir; ham veriyi CSV olarak indirip yan yana koy. Koruma anı ve ölçülen
   akım nerede ayrışıyor: ölçüm zinciri mi (gürültü, VDDA), görev sırası mı?
