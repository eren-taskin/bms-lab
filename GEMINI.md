# BMS Engineering Laboratory: ajan icin calisma kurallari ve devir notu

Bu dosya bu depoda calisan kod asistani (Gemini Code Assist, Claude Code vb.) icindir.
Once tamamini oku. Kullanici Turkce konusur; arayuz metinleri Turkce, C ve C# yorumlari
ASCII Turkce (mevcut stil).

## Proje

KON 4901 bitirme projesi: 35S8P Molicel P30B paketi icin master-slave BMS. Master kart
STM32F446RE (hedef), elde NUCLEO-F401RE var. Bu depo, kullanicinin (kontrol ve gomulu yazilim
muhendisi) kart ve slave semasi bitmeden firmware'ini yazip deneyebilecegi bir laboratuvar:
.NET simulasyon cekirdegi, ASP.NET Core sunucu, React+TS arayuz, SignalR, C firmware (SIL).

## Degismez kurallar

1. **Kaynak:** Yalniz ara rapor (30.11.2026) ve Simscape paket modeli (03.12.2026). Eski modeller,
   scriptler ve eski deney kayitlari (Test01 vb.) referans alinmaz. Parametreler
   `src/Bms.Core/Parameters/InterimReport.cs` icinde, her biri kaynak satiriyla.
2. **Belgede olmayan deger** ya egitim varsayimi (`TrainingAssumptions`) ya da "laboratuvar onerisi"
   olarak acikca etiketlenir; rapordan geliyormus gibi gosterilmez.
3. **Tanimsiz protokol veya uygulanmamis algoritma mevcutmus gibi gosterilmez** (CAN ve dengeleme
   adimlari bilerek bos; seri protokol `docs/protocol.md`'de tanimsiz).
4. **Simulink sonucu, modeller calistirilmadan iddia edilmez.**
5. **Kipler ayri:** SIM, SIL, PIL, MEAS, REPLAY (`DataSource`). SIL'de gecen kod kartta da gecer denmez.
6. **Donanim guvenligi yazilim korumasi degildir** (sigorta, watchdog, karsilastirici ayri katman).
7. Firmware cekirdeginde (`firmware/core`) `double` yok: Cortex-M4 FPU tek hassasiyet. CI
   `-Wdouble-promotion -Werror` ile derler.

## Calisma duzeni

- Her faz ayri dal + PR; main'e dogrudan yazilmaz. Commit yazari kullanicinin hesabi.
- Her test bir gereksinim kimligi tasir: C# `[Trait("Req", "EMB-002")]`, TS test adinda `@REQ-EMB-002`.
  Gereksinimler `requirements/requirements.yaml`; kontrol: `python3 tools/trace.py --release v0.0`.
- C# sozlesmesi (`src/Bms.Contracts`, `[TsExport]`) degisince: `dotnet run --project tools/Bms.ContractGen`
  (TypeScript tipleri, fixture'lar ve `firmware/core/bms_params.h` yeniden uretilir; elle duzenleme).
- Kontroller (PR oncesi hepsi gecmeli):
  ```sh
  dotnet build BmsLab.sln && dotnet test BmsLab.sln
  cd web && npm run lint && npm test && npm run build
  tools/firmware-target-check.sh      # arm-none-eabi-gcc gerekir; CI'da da kosar
  python3 tools/trace.py --release "$(cat requirements/current-release)"
  ```
- Calistirma: `dotnet run --project src/Bms.Server` (5080) ve `cd web && npm run dev`.
  SIL icin C derleyici gerekir (macOS: `xcode-select --install`).

## Mimari ozet

- `firmware/core`: portatif C cekirdegi (ADC blok istatistigi, olcum, koruma, SOC, gorev tablosu
  `bms_tasks[]`). Donanim siniri `bms_hal.h`. Gorevler adim fonksiyonu (`bms_task_*_step(now_ms)`).
- `firmware/sil`: sanal ADC/DMA ve satir protokolu (INIT/STEP/END, `@@BMS ...`). Salt okunur.
- `firmware/target`: STM32 HAL + FreeRTOS sarmalayici; yalniz derleme kontrolu, donanimda denenmedi.
- `src/Bms.Core`: paket modeli, `PackSimulator.Run(scenario, config, IBmsController, salt)`,
  `ReferenceController` (SIM) ve `src/Bms.Sil/FirmwareController` (SIL).
- `src/Bms.Server`: REST uclari (`FirmwareEndpoints.cs`, BMS uclari) ve `SimulationHub` (SignalR).
- `web/src`: uc bolmeli calisma alani (`App.tsx`): sol fiziksel paket paneli (`pack/`), orta canli
  kosu (`live/`) ve kayitlar (`runs/`), sag kod paneli (`code/`). Dersler `content/lessons/*.md`
  (`<!-- files: ... -->` satiri dersi dosyalara baglar).

## Durum (8 Aralik 2026)

main: Faz 0, 1a-1d, 2a birlesik, CI yesil.

### Faz 2b: RTOS zamanlama laboratuvari (dal `faz-2b-rtos-zamanlama`, devam ediyor)

Bitti:
- Sozlesme: `src/Bms.Contracts/Timing.cs` (TimingTask, TimingIsr, TimingRequest, TimingResult,
  ScheduleSegment, ScheduleMark, TimingDefaults). TypeScript tipleri uretildi.
- Cekirdek: `src/Bms.Core/Timing/` -> `ResponseTimeAnalysis` (RTA, bloklama, kesmeler, kullanim,
  Liu-Layland), `ScheduleSimulator` (ns tam sayi, olay tabanli, blok yayinlama/alma/kacirma),
  `TimingLab.Run/Validate`, `TimingExamples` (rapor gorev kumesi + ORNEK WCET, olculmedi).
- Testler: `tests/Bms.Core.Tests/TimingTests.cs` (EMB-002), hepsi geciyor.

Kalan:
1. `src/Bms.Sil`: firmware'i derleyip gorev tablosunu okuyan yardimci (FirmwareController'i
   baslatip `Tasks`'i alip kapatmak yeterli).
2. Sunucu: `GET /api/timing/defaults` -> TimingDefaults (gorevler kullanicinin `bms_tasks.c`'sinden;
   derlenemezse `TimingExamples.ReportTasks()` ve TaskSource'ta sebebi). `POST /api/timing/analyze`
   -> `TimingLab.Run`, ArgumentException -> 400. Entegrasyon testleri (gecici firmware kopyasiyla,
   bkz. `FirmwareEndpointTests`): oncelik degisince varsayilanlarin degistigi dahil.
3. Arayuz: orta bolmeye "Canli kosu | RTOS zamanlama" sekmesi. WCET/kilit tablosu (duzenlenebilir),
   kesmeler, sonuc tablosu (R, termin, bloklama, sim. en kotu, kacirma), kullanim cubugu (%70 hedefi
   ve Liu-Layland siniri), SVG Gantt (satir = gorev/kesme, pencere kaydirma, "ilk blok kaybina git"),
   blok kaybi sayaci. "WCET olculmedi" uyarisi her zaman gorunur.
4. `firmware/target/bms_timing.h`: DWT->CYCCNT ile adim basina en kotu cevrim olcumu; istege bagli
   olarak `bms_freertos.c` gorev dongusune baglanir; `tools/firmware-target-check.sh` ile derlenmeli.
5. Ders 06 (`content/lessons/06-zamanlama-analizi.md`): RTA, kullanim ve Liu-Layland, bloklama ve
   oncelik kalitimi, DWT ile WCET olcumu, alistirmalar (rapor sirasi vs RM, SOC'ye agir filtre).
6. README durum bolumu; PR.

Bulgular (derslerde var, laboratuvarda gosterilecek):
- Rapordaki oncelik (koruma en ustte) en kotu durumda korumaya +10 ms gecikme ekler (SIL'de olculdu).
- Akim ofseti VDDA/2 (oranli): kod biriminde cikarilmali; volt olarak cikarilirsa VDDA 3,20 V'ta -3,7 A.
- Blok 9,999 ms / gorev 10 ms: ~100 s'de bir, gorev baslangicinin titresimi kadar suren bir patlamada
  blok kaybi (ornek surelerle 15 blok). Yuk bu yuzden kesmede biriktiriliyor.

### Sonraki fazlar

- **2c Fiziksel paket (sol panel):** 4 x 8S8P + 1 x 3S8P modul, 280 hucre yerlesimi; hucre sicakliklari
  (termal model egitim varsayimi olarak etiketli); NTC'leri surukle-birak (rapor: modul basina en az
  2 NTC, merkez ve kenar); kontrolcuye yalniz fiziksel NTC noktalari gider; gercek ve olculen sicaklik
  farki; OT korumasi (Tablo 2: sarj 0-45 C, desarj <= 60 C; gereksinim SIM-008).
- **2d Slave karti referans tasarimi:** raporda AFE secilmedi. Aday AFE'leri veri sayfalarindan
  (guncel kaynakla) karsilastir, "laboratuvar onerisi" etiketiyle sematik uyumlu blok yapi ve
  `bms_hal_read_cells` icin haberlesme taslagi. Arac belgesinde 5 slave kart var.
