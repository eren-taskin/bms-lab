# 04 · Görevler, FreeRTOS ve paylaşılan veri

<!-- files: core/bms_tasks.c, core/bms_app.c, target/bms_freertos.c, core/bms_hal.h -->

## Rapordan gelen görev kümesi (IP12, Tablo 2)

| Görev | Periyot | Öncelik (rapor) | Adım fonksiyonu |
|---|---|---|---|
| Koruma | 20 ms | en yüksek | `bms_task_protect_step` |
| Ölçüm | 10 ms | | `bms_task_measure_step` |
| SOC | 100 ms | | `bms_task_soc_step` |
| CAN | 100 ms | | `bms_task_can_step` (protokol tanımsız, boş) |
| Dengeleme / kayıt | 1 s | en düşük | `bms_task_balance_step` (slave bekleniyor, boş) |

Rapor yalnız korumanın en yüksek öncelikte olduğunu söyler; aradaki sıra (5..1) bu laboratuvarın
önerisi, `core/bms_tasks.c`'de tek tabloda durur. İşlemci kullanım hedefi ≤ %70.

## Adım fonksiyonu deseni

Görevin gövdesi sonsuz döngü değil, bir kez çalışıp dönen bir fonksiyondur:

```c
void bms_task_protect_step(uint32_t now_ms);   /* core/: SIL ve hedefte aynı */

static void task_entry(void *arg)              /* target/bms_freertos.c: yalnız hedefte */
{
    const bms_task_def_t *t = arg;
    TickType_t last = xTaskGetTickCount();
    for (;;) {
        t->step(last * portTICK_PERIOD_MS);
        vTaskDelayUntil(&last, pdMS_TO_TICKS(t->period_ms));
    }
}
```

Kazanç: aynı adım fonksiyonu SIL'de sanal zamanda, hedefte FreeRTOS altında çalışır. Mantık
hatasını kart olmadan bulursun; kartta yalnız zamanlama ve donanım kalır.

**`vTaskDelay` değil `vTaskDelayUntil`.** `vTaskDelay(10)` "şimdiden 10 ms sonra" demektir; adım
2 ms sürerse periyot 12 ms olur ve kayar. `vTaskDelayUntil` bir önceki uyanma zamanına göre
sayar: periyot adım süresinden bağımsız kalır.

## Öncelik: rapor mu, hız monoton mu?

Hız monoton sıralama (RM) kısa periyoda yüksek öncelik verir: ölçüm (10 ms) en üstte olurdu.
Rapor kritikliği öne alır: koruma en üstte. İki sonuç:

1. Ölçüm, korumadan önce bitirilemezse 10 ms'lik termini kaçırabilir. RM yanıt süresi analizi
   bunu WCET'lerle söyler (Faz 2b).
2. Her 20 ms'de ikisi aynı anda hazır olur; koruma önce çalışır ve 10 ms önceki ölçümü kullanır.
   SIL'de ölçüldü: en kötü durumda +10 ms gecikme (ders 03).

Hangisi doğru? Bütçeye (100 ms) ikisi de sığıyor. Karar, ölçüm görevinin termin kaçırmasının ne
kadar kötü olduğuna ve koruma gecikmesine bağlı. Bunu bir tablo ile danışmanına götürebilirsin.

## Paylaşılan veri: üç araç

| Ne paylaşılıyor | Kim ile kim | Araç | Neden |
|---|---|---|---|
| `s_meas`, `s_cells`, `s_soc` | görev ↔ görev | mutex (`bms_hal_lock`) | Bekleyebilir; öncelik kalıtımı var |
| ADC blok yuvası | kesme → görev | iki yuva + tek atama | Kesme bekleyemez, kilit alamaz |
| `s_charge_as` (oku + sıfırla) | kesme ↔ görev | kritik bölge | İki adımlık işlem bölünmemeli |

**Kopyala, sonra hesapla.** `bms_task_protect_step` kilidi alır, iki yapıyı yerel değişkene
kopyalar, kilidi bırakır, kararı kilit dışında verir. Kilit kısa kalır; düşük öncelikli bir görev
kilidi tutarken yüksek öncelikli koruma uzun beklemez.

**Öncelik kalıtımı.** SOC (düşük) kilidi tutarken koruma (yüksek) beklerse, araya orta öncelikli
CAN girip SOC'yi bekletebilir: koruma dolaylı olarak CAN'i bekler (öncelik tersinmesi). FreeRTOS
mutex'i SOC'yi geçici olarak koruma önceliğine yükseltir. İkili semafor bunu yapmaz.

**Kritik bölge ve kesme önceliği.** `taskENTER_CRITICAL` tüm kesmeleri değil, yalnız önceliği
`configMAX_SYSCALL_INTERRUPT_PRIORITY` (burada 5) ve daha düşük olanları maskeler. DMA kesmesine
CubeMX'te 0..4 verirsen kritik bölge onu durdurmaz ve şu olur:

```
görev:  q = s_charge_as;          // 0,50 A·s okundu
kesme:  s_charge_as += 0,50;      // tam bu arada yeni blok: 1,00
görev:  s_charge_as = 0;          // 0,50 A·s kayboldu
```

`bms_rtos_init` bunu `configASSERT` ile başlangıçta kontrol eder.

## Alıştırmalar

1. **RM sırası.** `core/bms_tasks.c`'de ölçüme 5, korumaya 4 ver. "Şarj sonunda aşırı gerilim"i
   SIL'de çalıştır. Koruma gecikmesi değişti mi? SIL konsolundaki görev tablosu ne gösteriyor?
2. **Kilitsiz dene.** `bms_task_soc_step`'te kilidi kaldır. SIL'de bir şey bozuldu mu? Neden
   bozulmadı ve hedefte neden bozulabilir? (İpucu: SIL'de bir görev diğerini kesmez.)
3. **Olay güdümlü ölçüm.** Ölçüm görevini periyodik değil, DMA kesmesinden
   `vTaskNotifyGiveFromISR` ile uyandır; görev `ulTaskNotifyTake` ile beklesin. 9,999 ms kayması
   ne olur? Kesme önceliği için hangi şart gerekir? Kodu `target/bms_freertos.c`'ye yaz;
   CI'daki derleme kontrolü geçiyor mu?
4. **Yığın.** Kartta her görevden sonra `uxTaskGetStackHighWaterMark(NULL)` yazdır. 256 kelime
   gerçekten gerekli mi? `float v[35]` kaç bayt?
