# BMS Engineering Laboratory

KON 4901 bitirme projesi (35S8P Molicel P30B paketi icin master-slave BMS) ile
birlikte gomulu sistemler, STM32/FreeRTOS ve batarya kontrolu calismak icin bir
muhendislik laboratuvari.

Plan: "BMS Muhendislik Laboratuvari - Analiz ve Mimari Plani" (proje dokumani).
Referans alinan guncel kaynaklar: KON 4901 ara raporu (30.11.2026) ve Simscape
paket modeli (03.12.2026).

## Durum

**Faz 1c.** Yalniz SIM kipi var: 35 seri grup Rint modeli + Coulomb SOC,
iki egitim senaryosu, SignalR ile canli grafik. Her kosu SQLite deney gunlugune
yazilir; kosulara not eklenir, grafik PNG, ham veri CSV ve parametreler JSON
olarak indirilir, CSV geri yuklenip ayni grafik cizilir. OCV egrisi ve R0 egitim
varsayimidir, P30B olcumu degildir. PIL ve MEAS kipleri yok. Seri haberlesme
protokolu tanimli degil (`docs/protocol.md`).

## Yapi

| Klasor | Icerik |
| --- | --- |
| `src/Bms.Contracts` | Merkezi veri sozlesmesi |
| `src/Bms.Core` | Simulasyon cekirdegi (web ve donanimdan bagimsiz) |
| `src/Bms.Hardware` | Seri port ve protokol (Faz 3) |
| `src/Bms.Storage` | Deney kayitlari, notlar, disa aktarma |
| `src/Bms.Server` | ASP.NET Core: REST + SignalR |
| `src/Bms.Desktop` | Mac masaustu kabugu (Faz 1f) |
| `web/` | React + TypeScript arayuzu |
| `content/` | Deney icerikleri |
| `firmware/` | NUCLEO iskeletleri (hazir cozum yok) |
| `requirements/` | Gereksinimler ve hedef surum |
| `tools/trace.py` | Gereksinim-test izlenebilirlik matrisi |

## Calistirma

Gereksinimler: .NET SDK 10, Node.js 22, Python 3 + PyYAML (izlenebilirlik icin).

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

# Izlenebilirlik matrisi
python3 tools/trace.py --release "$(cat requirements/current-release)"
```

## Gelistirme kurali

Her adim ayri bir dal ve PR ile ilerler. PR aciklamasi karsiladigi gereksinim
kimliklerini yazar; her test ilgili kimligi etiket olarak tasir.
