# 02 · Kod → amper ve volt: Denklem 1, VREFINT ve kalibrasyon

<!-- files: core/bms_adc.c, core/bms_config.h, core/bms_params.h -->

ADC sana volt vermez, 0–4095 arası bir kod verir. Bu ders o kodu raporun denklemleriyle fiziksel
birime çevirir ve "hangi gerilim neye göre ölçülüyor" sorusunu sorar.

## Akım: Denklem 1

Rapordan: şönt 0,33 mΩ (dört uçlu), AMC3302 kazancı 41, sıfır akım ofseti 1,65 V.

```
V_ADC = 1,65 V + 0,33 mΩ · 41 · I = 1,65 + 13,53 mV/A · I
I     = (V_ADC − 1,65) / 13,53 mV/A
```

- LSB: 3,3 V / 4096 = 0,806 mV → 0,806 / 13,53 = **59,6 mA**.
- Ölçüm aralığı: 1,65 V / 13,53 mV/A = **±122 A**. Tablo 2 hedefi: ±%1 · 122 A = **±1,22 A**.

## Paket gerilimi: bölücü

Rapordan: 5 × 1 MΩ üst, 62 kΩ alt, AMC3311 girişi 0–2 V.

- k = 62 k / 5,062 M = **0,012248**. Tam ölçek: 2,0 V / k = **163,3 V** (AMC3311 sınırı).
- LSB: 0,806 mV / k = **65,8 mV** paket, 35 seride hücre başına ~1,9 mV.
- Bu kanal hücre koruması için yeterli değil (Tablo 2: hücre ±5 mV). Hücre gerilimi slave
  kartlardan gelir (`bms_hal_read_cells`); paket kanalı tutarlılık ve ön şarj içindir.

`bms_params.h` bu sayıları rapordan üretir (elle değiştirme). Denemek istediğin değeri
`bms_config.h`'de değiştir: kart (SIL'in sanal donanımı) rapordaki değerle kalır, senin
firmware'in farklı bir değer varsayar. Kalibrasyon hatası böyle görünür.

## VDDA ve VREFINT

ADC kodu `V / VDDA · 4096`'dır. F446RE'nin 64 bacaklı kılıfında VREF+ içeriden VDDA'ya bağlıdır.
VDDA 3,3 V değil de 3,25 V ise her volt hesabın %1,5 kayar.

VREFINT, VDDA'dan bağımsız ~1,21 V'luk iç referanstır. Onu ölçersen VDDA'yı bulursun:

```
VDDA = VREFINT · 4096 / kod_vrefint
```

ST her çipe fabrikada VREFINT_CAL yazar (0x1FFF7A2A, VDDA = 3,3 V ve 30 °C'de ölçülmüş kod).
`target/bms_target.c` gerçek VREFINT'i bundan hesaplar ve `bms_adc_set_vrefint_v` ile verir.
VREFINT en az 10 µs örnekleme ister; bu yüzden her blokta değil ~1 s'de bir okunur (laboratuvar önerisi).

## Oranlı ve mutlak

Rapora göre 1,65 V ofset VDDA'dan 47 k / 47 k bölücü ve tamponla üretilir: ofset **VDDA/2**'dir.
VDDA kayarsa ofset de kayar, ama ADC kodunda hep 2048'e düşer. Bu oranlı (ratiometrik) bir sinyal.
AMC3302'nin ürettiği `13,53 mV/A · I` ise mutlak: VDDA'dan bağımsız.

Doğru çevirme ikisini ayırır (`bms_adc_code_to_current_a`):

```
I = (kod − 2048) · VDDA / 4096 / 13,53 mV/A
```

Ofseti volt olarak (1,65 V) çıkarsaydın, VDDA = 3,20 V'ta gerçek ofset 1,60 V olurdu:
hata = (1,60 − 1,65) / 13,53 mV/A = **−3,7 A**. Bu Tablo 2'deki ±1,22 A hedefinin üç katı.

## Sayılar ve hassasiyet

Grup kapasitesi 8 × 3 Ah = 24 Ah = 86 400 A·s. 0,1 A'lik bir bekleme akımı 100 ms'de SOC'yi
1,16·10⁻⁷ değiştirir. Float'ta 0,8 civarında iki komşu sayı arası 6,0·10⁻⁸: artış yalnız ~2 adım.
Her adımda yarım adıma kadar yuvarlama, küçük akımlarda %25'e varan sayım hatası demek.

## Alıştırmalar

1. **VDDA.** SIL ayarlarında "Gerçek VDDA"yı 3,20 V yap, "Sürüş, ani yük ve şarj" çalıştır.
   "Paket akımı ölçüm hatası" ve "Paket gerilimi ölçüm hatası" grafikleri ne gösteriyor?
2. **Yanlış ofset.** `bms_adc_code_to_current_a` içinde ofseti volt olarak çıkar:
   `(code * vdda_v / BMS_ADC_FULL_SCALE_CODES - 1.65f) / BMS_CURRENT_SENS_V_PER_A`.
   VDDA 3,20 V ile tekrar çalıştır. Hata −3,7 A civarında mı? Sonra geri al.
3. **VREFINT kapalı.** `bms_adc_vdda_from_vrefint` her zaman 3,3 döndürsün. VDDA 3,20 V'ta
   147 V'luk paket kaç volt okunur? Hücre başına kaç mV eder?
   <details><summary>Cevap</summary>147 · 3,3 / 3,2 ≈ 151,6 V; hücre başına ~131 mV fazla. Paket kanalı bu yüzden VREFINT düzeltmesi ister.</details>
4. **Sıfır akım kalibrasyonu.** Kontaktör açıkken akım sıfırdır. Açılışta INIT'ten READY'ye
   geçişi 10 blok geciktir, bu blokların ortalama akım kodunu ofset olarak sakla ve 2048 yerine onu
   kullan (`bms_protect.c` ve `bms_adc.c`). SIL'in sanal kartında ofset
   idealdir (tam VDDA/2), yani SIL'de 2048'e çok yakın bulmalısın. Alıştırma 2'deki yanlış ofsetle
   ve VDDA 3,20 V ile dene: kalibrasyon −3,7 A'yı kapatıyor mu? Gerçek kartta direnç toleransı ve
   yükselteç ofseti de eklenir; bunu ancak kart üzerinde (MEAS) görürsün.
5. **SOC sayacı.** SOC'yi float yerine `int64_t` mA·s sayacı olarak tut, SOC'yi yalnız raporlarken
   hesapla. "SOC farkı (firmware − model)" grafiğinde fark değişti mi?
