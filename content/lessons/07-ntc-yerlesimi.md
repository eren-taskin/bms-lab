# 07 · Fiziksel paket, termal ağ ve NTC yerleşimi

<!-- files: core/bms_protect.c, core/bms_app.c, core/bms_config.h, core/bms_hal.h -->

Batarya paketinde aşırı sıcaklık (**OT**) koruması, gerilim ve akım korumasından temelde bir noktada
ayrılır: 35 seri grubun tamamının gerilimini ve paket akımını doğrudan ölçebilirsin, ama 280 hücrenin
her birine ayrı sıcaklık sensörü koymazsın. BMS kontrolcüsü — hem C# referans (SIM) hem de senin C
firmware'in (SIL) — **yalnız fiziksel NTC sensörlerinin yerleştirildiği noktalardan** sıcaklık okur.

Bu ders ve sol bölmedeki fiziksel paket görünümü, yanlış NTC yerleşiminin nasıl bir **kör nokta**
(`ΔT = T_gerçek,maks − T_NTC,maks`) ve **geç OT algılaması** yarattığını gösterir.

## Ara rapordaki sabitler vs lab varsayımları

Laboratuvar kuralı gereği belgeden gelen değerlerle eğitim varsayımları birbirinden ayrı tutulur:

| Büyüklük | Değer | Kaynak |
| --- | --- | --- |
| Paket topolojisi | 35S8P (280 × Molicel P30B) | Ara rapor (30.11.2026), Tablo 1 |
| Modül bölünmesi | 4 × 8S8P + 1 × 3S8P (5 slave kartı) | Ara rapor, Tablo 1 |
| NTC sayısı ve yeri | Modül başına en az 2 NTC (**merkez ve kenar**) | Ara rapor, Tablo 2 |
| Şarj sıcaklık aralığı | **0 – 45 °C** | Ara rapor, Tablo 2 |
| Deşarj üst sıcaklık sınırı | **≤ 60 °C** | Ara rapor, Tablo 2 |
| Slave AFE entegresi | Seçilmedi (kesikli çerçeve: *belirsiz*) | Ara rapor (Faz 2d konusu) |
| Hücre ısıl sığası (`C_th`) | 45 J/K | **Lab varsayımı** |
| Hücreler arası yanal iletkenlik (`G_cc`) | 0,18 W/K | **Lab varsayımı** |
| İç / kenar ortam taşınımı (`G_amb`) | 0,035 W/K + açık kenar × 0,22 W/K | **Lab varsayımı** |
| Polarizasyon + bara temas ısı direnci | `R0 (8,5 mΩ) + 16,5 mΩ = 25 mΩ` | **Lab varsayımı** (yalnız ısı üretiminde) |
| NTC ısıl zaman sabiti (`τ_NTC`) | 1,5 s | **Lab varsayımı** |

> **Önemli:** 2B ısıl ağ parametreleri, bara/tutucu geometrisi ve sıcak nokta direnci **lab
> varsayımıdır**; ara raporda veya Simscape paket modelinde yoktur. Gerçek paket mekaniği ve soğutma
> yolu kesinleştiğinde deneyle doğrulanmalıdır.

## Merkez neden kenardan daha sıcak çalışır?

Her 8S8P modülde 64 adet silindirik 18650 hücre 8×8 düzende yan yana durur:

1. **Kenar ve köşe hücreler** dış kasaya ve hava akışına 1 veya 2 yan yüzeyle açıktır; ürettikleri
   `I_hücre² · R` ısısını ortama hızla atarlar.
2. **Merkez hücreler** dört yandan başka ısınan hücrelerle çevrilidir; ısının dışarı çıkması için
   önce komşu hücrelerden ve baralardan yanal iletimle kenara ulaşması gerekir.
3. **Orta modüller (M2–M4)** iki yanda başka modüllerle komşu olduğu için uç modüllere (M1, M5) göre
   daha az soğuma görür; M5 (3S8P) ise daha yüksek yüzey/hacim oranıyla daha serin kalır.
4. **Yerel kusur (sıcak nokta):** Gevşek bir punta kaynağı veya yaşlanmış/yüksek iç dirençli tek bir
   hücre merkezde yer alırsa, kenardaki NTC 48–52 °C okurken o hücre 60 °C sınırını çoktan aşabilir.

## Firmware'de NTC okuması ve Tablo 2 koruması

C firmware çekirdeğinde sıcaklık akışı şu üç katmandan geçer:

1. **Donanım sınırı (`core/bms_hal.h`):** `bms_hal_read_ntc(float t_c[BMS_NTC_MAX_COUNT])` fiziksel
   NTC kanallarını okur ve geçerli sensör sayısını döndürür. SIL'de bu veriyi `PackThermalModel`'deki
   NTC konumları üretir; hedef kartta (Faz 2d) slave kartı NTC ADC kanalları dolduracaktır.
2. **Ölçüm görevi (`core/bms_app.c`):** `bms_task_measure_step` her 10 ms'de NTC okumalarını alır,
   en yüksek (`t_max_c`) ve en düşük (`t_min_c`) değerleri hesaplayıp mutex altında `s_temps`'e yazar.
3. **Koruma görevi (`core/bms_protect.c`):** `bms_task_protect_step` her 20 ms'de kilit altında
   `s_temps` kopyasını alır ve `bms_protect_step` içinde Tablo 2 sınırlarını denetler:

```c
const bool charging = meas->block.i_mean_a < -BMS_CHARGE_DETECT_A;
if (charging) {
    if (temps->t_max_c >= BMS_CHARGE_TEMP_MAX_C) return BMS_FAULT_CHARGE_OT;
    if (temps->t_min_c < BMS_CHARGE_TEMP_MIN_C)  return BMS_FAULT_CHARGE_UT;
} else if (temps->t_max_c >= BMS_DISCHARGE_TEMP_MAX_C) {
    return BMS_FAULT_DISCHARGE_OT;
}
```

- **Şarj yönü ölü bandı (`BMS_CHARGE_DETECT_A = 0,5 A`):** Akım ölçüm kanalının 12 bitlik çözünürlüğü
  yaklaşık 60 mA'dir. Dinlenme (`0 A`) anında birkaç LSB'lik gürültü ortalama akımı `-0,03 A`
  gösterebilir. Ölü bant olmasaydı 50 °C'de dinlenen bir paket yanlışlıkla "şarjda" sanılıp 45 °C
  sınırından hata verebilirdi.
- **Şarjda 0 °C alt sınırı (`BMS_FAULT_CHARGE_UT`):** 0 °C altında şarj akımı anot yüzeyinde geri
  dönüşsüz **lityum kaplamasına** (lithium plating) ve iç kısa devre riskine yol açar; bu yüzden
  deşarjda izin verilen soğuk bölgede şarj yasaklanır.
- **Katman ayrımı:** Yazılım OT/UT koruması ana kontaktörü (`AIR+`) açar. 100 A sigorta ve bağımsız
  donanım koruma katmanı yazılımın yerine geçmez; ayrı güvenlik katmanlarıdır.

## Alıştırmalar

1. **Doğru yerleşim vs yanlış yerleşim (`desarj-ot`).**
   - Ortada **"Yüksek yükte ısınma — deşarj OT (60 °C)"** senaryosunu seç, hızı `20×` yap.
   - Solda **"Rapor: Merkez + Kenar"** seçiliyken **Başlat**'a bas. Sol panelde `Gerçek en sıcak`,
     `NTC en sıcak`, `Kör nokta ΔT` ve `OT algılama` değerlerini not al.
   - Şimdi solda **"Yanlış: Yalnız Kenar"** düğmesine bas (her modülde hâlâ 2 NTC var ama hepsi dış
     kenarda!) ve koşuyu tekrar başlat.
   - Gerçek en sıcak hücre kaç °C'ye çıktı? Kör nokta `ΔT` kaç °C oldu? Kontaktör neden geç açıldı
     veya hiç açılamadı?
2. **1 hücrelik kaymanın bedeli.**
   - **"Rapor: Merkez + Kenar"** konumuna dön. Solda **M2** sekmesine tıklayarak Modül 2'ye yakınlaş.
   - `2M` etiketli mor elmas NTC probunu sıcak noktadan (`M2 · S12 · P4`) 1 hücre yana sürükle, koşuyu
     tekrar çalıştır; sonra 2 hücre uzağa sürükleyip tekrar dene.
   - Sadece 1–2 hücre (~20–40 mm) uzaklaşmanın OT algılama gecikmesini nasıl büyüttüğünü grafiklerden
     ve sol paneldeki karolardan gözle.
3. **Şarj sınırları (`sarj-ot` ve `soguk-sarj-ut`) ve SIL doğrulaması.**
   - **"Sıcak pakette hızlı şarj — şarj OT (45 °C)"** senaryosunu önce **SIM**, sonra **Benim
     firmware'im (SIL)** ile çalıştır. 45 °C'de `ChargeOt` açtığını doğrula; NTC'yi kenara taşıyınca
     SIL firmware'in de aynı kör noktaya yakalandığını gör.
   - **"Soğuk pakette şarj — şarj UT (0 °C altı)"** senaryosunda dinlenme sırasında (ilk 1 s)
     kontaktörün kapalı kaldığını, şarj başlayınca `ChargeUt` ile ≤ 100 ms içinde açtığını gözle.
4. **Eşik deneyi (`core/bms_config.h`).**
   - Sağdaki kod panelinde `core/bms_config.h` içinde `BMS_DISCHARGE_TEMP_MAX_C` değerini geçici
     olarak `55.0f` yapıp SIL'de `desarj-ot` koş; `bms_params.h`'nin değişmeden ara rapor değerini
     (60 °C) korumaya devam ettiğini kontrol et (bitince `BMS_REPORT_DISCHARGE_TEMP_MAX_C` satırına
     geri al).
