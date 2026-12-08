# 03 · Koruma durum makinesi ve gecikme bütçesi

<!-- files: core/bms_protect.c, core/bms_protect.h, core/bms_app.c, core/bms_config.h -->

## Rapordan gelenler (Tablo 2)

| Gereksinim | Değer |
|---|---|
| Hücre OV koruma eşiği | 4,22 V (OV 4,20 V) |
| Hücre UV eşiği | 2,50 V |
| Şarj akımı üst sınırı | 72 A (8P × 9 A) |
| Ölçüm periyodu | 10 ms |
| Koruma periyodu | 20 ms |
| Hatadan güvenli duruma | ≤ 100 ms |

Rapor deşarj aşırı akım eşiğini, geri dönüş kuralını ve sıcaklık eşiği dışında başka hata
türlerini tanımlamıyor. Kodda olmayanlar bilerek yok; tasarım kararı senin ve danışmanının.

## Durum makinesi

```
           geçerli ölçüm + hücre verisi, hata yok
   INIT ─────────────────────────────────────────► READY (kontaktör kapalı)
    │                                                  │
    │ hata                                             │ OV | UV | şarj OC
    ▼                                                  ▼
  FAULT (kontaktör açık, kilitli) ◄────────────────────┘
```

- Açılışta kontaktör **açık**. Veri gelmeden kapanmaz: güvenli varsayılan.
- FAULT kilitlidir. Çıkış kuralı (operatör onayı, bekleme, histerezis) raporda yok; şimdilik
  çıkış yeniden başlatmadır.
- Eşikler `>=` ve `<=` ile: 4,22 V tam değer de trip eder. C# referansı da aynı kuralı kullanır.

## Gecikme bütçesi

"Hatadan güvenli duruma ≤ 100 ms" bir zincirdir. En kötü hizalamayla:

| Halka | En kötü | Not |
|---|---|---|
| Koşul blok ortasında başlar, blok ortalaması eşiği geçer | ~10–20 ms | Ortalama, adım değişimini yumuşatır |
| Ölçüm görevi bloğu alır | ≤ 10 ms | 10 ms periyot |
| Koruma görevi yeni veriyi görür | ≤ 20 ms | 20 ms periyot, bkz. öncelik notu |
| GPIO → sürücü → kontaktör mekanik açılma | ? | Kontaktör veri sayfası; raporda yok |
| Slave kartın hücre ölçüm periyodu | ? | Slave tasarımı bekleniyor (Faz 2d) |

Yazılım kısmı ~50 ms'ye kadar çıkabilir; kalan pay kontaktör ve slave içindir. Laboratuvar her
koşuda gerçek eşik geçişinden (model) kontaktörün açılmasına kadar geçen süreyi ölçer ve
koruma satırında gösterir.

**Öncelik notu.** Koruma ve ölçüm aynı tick'te hazır olduğunda (her 20 ms) rapordaki öncelik
gereği önce koruma çalışır ve 10 ms önceki ölçümü kullanır. SIL'de doğrulandı: koşul t = 110 ms'de
başlarsa trip 120 ms'de, t = 120 ms'de başlarsa 140 ms'de. Ölçüme yüksek öncelik verilirse
(hız monoton sıralama) ikisi de 120 ms'de. Bu ders 04'ün konusu.

## Yazılım koruması donanım güvenliği değildir

Bu kod bir katmandır. Raporda paket sigortası 100 A (Tablo 1). Firmware takılırsa, kesme
kilitlenirse ya da ölçüm yanlışsa kontaktörü açacak bağımsız bir yol (watchdog, donanım
karşılaştırıcısı, sigorta) gerekir. SIL bunların hiçbirini test etmez.

## Alıştırmalar

1. **Gecikmeyi oku.** "Şarj sonunda aşırı gerilim" senaryosunu önce C# referansla, sonra kendi
   firmware'inle çalıştır. Koruma satırındaki gecikmeler aynı mı? Neden?
2. **Eşik.** `bms_config.h`'de `BMS_CELL_OV_TRIP_V`'yi 4,20 V yap. Trip ne kadar erken geldi?
   Şarj sonunda gerçek bir pakette bu neden sorun olurdu (gürültü, ölçüm hatası ±5 mV)?
3. **Doğrulama sayacı.** Bir hatanın iki ardışık koruma adımında görülmesini şart koş. Gürültüyü
   SIL'de 3 LSB yap, "Şarjda aşırı akım" senaryosunu çalıştır. Gecikme kaç ms arttı? 100 ms
   bütçesine sığıyor mu?
4. **Bayat ölçüm.** `meas.block.seq` 3 ölçüm periyodu boyunca değişmezse veya `cells.t_ms` çok
   eskiyse FAULT'a geç (yeni bir `BMS_FAULT_MEAS_STALE`). Denemek için `bms_task_measure_step`'i
   `now_ms > 5000` olunca hemen döndür. Kontaktör kaç ms sonra açıldı?
5. **Deşarj aşırı akımı.** Raporda deşarj eşiği yok, sigorta 100 A. Hangi eşiği, hangi süre
   filtresiyle seçerdin? Motorun 80 A ani yükü (senaryo) trip etmemeli.
