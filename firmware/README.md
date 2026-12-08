# Firmware

Master kartin (STM32F446RE) firmware'i. Ayni cekirdek iki yerde derlenir:
laboratuvarda SIL olarak bilgisayarda, kartta STM32CubeIDE projesinde.

| Klasor | Icerik | Nerede derlenir |
| --- | --- | --- |
| `core/` | Portatif cekirdek: ADC blok istatistigi, olcum, koruma, SOC, gorev tablosu | SIL ve hedef |
| `core/bms_params.h` | Ara rapordan uretilen sabitler (`BMS_REPORT_...`). Elle degistirme | SIL ve hedef |
| `core/bms_config.h` | Senin ayarlarin; varsayilanlar rapordan | SIL ve hedef |
| `core/bms_hal.h` | Cekirdegin donanimla konustugu tek sinir | SIL ve hedef |
| `sil/` | SIL kosum duzenegi: sanal ADC/DMA, sanal kontaktor, satir protokolu | Yalniz SIL |
| `target/` | STM32 HAL ve FreeRTOS baglantisi, CubeMX ayar notlari | Yalniz hedef |

Kod laboratuvarin sagindaki kod panelinden duzenlenir; `core/` ve `target/` yazilabilir,
`sil/` ve `bms_params.h` salt okunur. Dersler `content/lessons/` altindadir.

## SIL

Laboratuvarda kontrolcu olarak "Benim firmware'im (SIL)" secilince sunucu
`core/*.c` ve `sil/*.c` dosyalarini yerel C derleyicisiyle derler ve paket modeliyle
kapali dongude calistirir (ders 05). macOS'ta derleyici icin bir kez:

```sh
xcode-select --install
```

Elle derlemek icin:

```sh
cd firmware
cc -std=c11 -Wall -Wextra -O2 -Icore -Isil core/*.c sil/*.c -o /tmp/bms_sil -lm
```

## Hedef (STM32F446RE, NUCLEO-F401RE ile masa testi)

`target/bms_target.c` ADC/DMA kesmelerini ve kontaktor cikisini, `target/bms_freertos.c`
gorev tablosunu FreeRTOS gorevlerine baglar. CubeMX ayarlari dosyalarin basinda yazilidir.
Pinler ara raporda tanimli olmadigi icin `bms_target_config.h` yer tutucu kullanir
(kontaktor = NUCLEO LD2). Slave haberlesmesi tanimlanana kadar `bms_hal_read_cells` veri
vermez ve kontaktor acik kalir.

Hedef kodu donanimda henuz denenmedi. CI, `core/` ve `target/` dosyalarini resmi ST HAL,
CMSIS ve FreeRTOS basliklarina karsi Cortex-M4 icin derler (calistirmaz):

```sh
sudo apt-get install gcc-arm-none-eabi libnewlib-arm-none-eabi   # veya Arm GNU Toolchain
tools/firmware-target-check.sh
```
