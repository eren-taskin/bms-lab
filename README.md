# BMS Engineering Laboratory

KON 4901 bitirme projesi (35S8P Molicel P30B paketi icin master-slave BMS) ile
birlikte gomulu sistemler, STM32/FreeRTOS ve batarya kontrolu calismak icin bir
muhendislik laboratuvari.

Plan: "BMS Muhendislik Laboratuvari - Analiz ve Mimari Plani" (proje dokumani).
Referans alinan guncel kaynaklar: KON 4901 ara raporu (30.11.2026) ve Simscape
paket modeli (03.12.2026).

## Durum

**Faz 2c.** SIM, SIL, RTOS zamanlama laboratuvari ve fiziksel paket/termal modeli var.

- SIM: 35 seri grup Rint modeli + Coulomb SOC, SignalR ile canli grafik, SQLite deney
  gunlugu ve PNG/CSV/JSON disa aktarma. Master kartin olcum zinciri (5 MOhm / 62 kOhm
  bolucu + AMC3311, 0,33 mOhm sont + AMC3302, 12 bit ADC) ve yazilim korumasi
  (OV 4,22 V, UV 2,50 V, sarj akimi 72 A; sarj sicakligi 0-45 C, desarj <= 60 C;
  10 ms olcum, 20 ms koruma) ara rapordaki degerlerle calisir.
- Fiziksel paket (sol panel): 280 hucrenin (4 x 8S8P + 1 x 3S8P) ve baralarin
  yakinlastirilabilir 2B yerlesimi, 2B isil agdan canli hucre sicaklik haritasi (lab
  varsayimi), modul basina en az 2 suruklenebilir NTC (merkez ve kenar), gercek en sicak
  hucre ile NTC farki (kor nokta) ve NTC uzerinden OT/UT korumasi (yanlis yerlesimde gec
  algilama). Kesinlesmemis slave AFE kartlari kesikli cizgi ve "belirsiz" etiketiyle
  gosterilir; Ders 07 (`content/lessons/07-ntc-yerlesimi.md`) NTC yerlesimini aciklar.
- SIL: `firmware/core` altindaki C firmware'i (ADC/DMA blok istatistigi, koruma durum
  makinesi, NTC OT/UT, SOC, rapordaki gorev kumesi) bilgisayarda derlenir ve paket
  modeliyle kapali dongude kontaktoru surer. Kod arayuzun sagindaki kod panelinden yazilir;
  derleme hatalari satira baglanir; dersler (`content/lessons`) ayni panelde.
- RTOS zamanlama laboratuvari: kullanicinin `core/bms_tasks.c` tablosundaki periyot ve
  oncelikleri okuyup yanit suresi analizi (RTA, kilit bloklamasi, kesmeler), islemci
  kullanimi (%70 hedefi ve Liu-Layland siniri), olay tabanli zamanlayici simulasyonu,
  ADC blok kaybi sayaci ve SVG Gantt cizelgesi uretir. Acilis WCET degerleri ornektir
  (olculmedi); kartta olcum icin `firmware/target/bms_timing.h` (DWT->CYCCNT) hazirdir.
- Hedef sarmalayici (`firmware/target`): STM32F446RE / F401RE HAL, FreeRTOS ve DWT
  zamanlama baglantisi. CI'da Cortex-M4 icin derlenir; donanimda denenmedi.

Hucre olcum entegresi ve slave karti raporda secilmedigi icin koruma grup gerilimini ideal
okur. OCV egrisi ve R0 egitim varsayimidir, P30B olcumu degildir. PIL ve MEAS kipleri yok.
Seri haberlesme protokolu tanimli degil (`docs/protocol.md`).

## Yapi

| Klasor | Icerik |
| --- | --- |
| `src/Bms.Contracts` | Merkezi veri sozlesmesi |
| `src/Bms.Core` | Simulasyon cekirdegi (web ve donanimdan bagimsiz) |
| `src/Bms.Sil` | Firmware calisma alani, C derleyici ve SIL kontrolcusu |
| `src/Bms.Hardware` | Seri port ve protokol (Faz 3) |
| `src/Bms.Storage` | Deney kayitlari, notlar, disa aktarma |
| `src/Bms.Server` | ASP.NET Core: REST + SignalR |
| `src/Bms.Desktop` | Mac masaustu kabugu (Faz 1f) |
| `web/` | React + TypeScript arayuzu |
| `content/` | Dersler ve deney icerikleri |
| `firmware/` | BMS firmware'i: `core` (SIL ve hedef), `sil`, `target` (STM32 + FreeRTOS) |
| `requirements/` | Gereksinimler ve hedef surum |
| `tools/trace.py` | Gereksinim-test izlenebilirlik matrisi |

## Calistirma

Gereksinimler: .NET SDK 10, Node.js 22, Python 3 + PyYAML (izlenebilirlik icin),
SIL icin bir C derleyicisi (macOS: `xcode-select --install`).

```sh
# Sunucu (http://localhost:5080)
dotnet run --project src/Bms.Server

# Arayuz (ayri terminalde; /api istekleri sunucuya yonlenir)
cd web && npm install && npm run dev

# Deney gunlugu varsayilan olarak kullanicinin uygulama verisi klasorundedir
# (macOS: ~/Library/Application Support/BmsLab/bms-lab.db). Baska dosya icin:
#   Storage__DatabasePath=/yol/gunluk.db dotnet run --project src/Bms.Server

# Testler
dotnet test BmsLab.sln
cd web && npm test

# C# veri sozlesmesi degisince TypeScript tiplerini yeniden uret
dotnet run --project tools/Bms.ContractGen

# Firmware hedef derleme kontrolu (arm-none-eabi-gcc gerekir)
tools/firmware-target-check.sh

# Izlenebilirlik matrisi
python3 tools/trace.py --release "$(cat requirements/current-release)"
```

## Gelistirme kurali

Her adim ayri bir dal ve PR ile ilerler. PR aciklamasi karsiladigi gereksinim
kimliklerini yazar; her test ilgili kimligi etiket olarak tasir.
