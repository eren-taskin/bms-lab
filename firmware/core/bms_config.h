/*
 * bms_config.h - Firmware ayarlari.
 *
 * Varsayilanlar ara rapordan uretilen bms_params.h'den gelir (BMS_REPORT_...).
 * Bir degeri denemek icin buradaki satiri degistir; rapordaki deger bms_params.h'de kalir.
 * Laboratuvardaki "olcum zinciri ve koruma ayarlari" paneli yalniz C# referans kontrolcusunu
 * etkiler; senin firmware'in burada yazani kullanir.
 */
#ifndef BMS_CONFIG_H
#define BMS_CONFIG_H

#include "bms_params.h"

/* Paket */
#define BMS_SERIES_COUNT            BMS_REPORT_SERIES_COUNT
#define BMS_GROUP_CAPACITY_AH       (BMS_REPORT_CELL_CAPACITY_AH * BMS_REPORT_PARALLEL_COUNT)

/* ADC ve olcum zinciri */
#define BMS_ADC_MAX_CODE            ((1u << BMS_REPORT_ADC_BITS) - 1u)
#define BMS_ADC_FULL_SCALE_CODES    ((float)(1u << BMS_REPORT_ADC_BITS))
#define BMS_ADC_BLOCK_SAMPLES       BMS_REPORT_ADC_BLOCK_SAMPLES
#define BMS_VREFINT_V               1.21f   /* STM32F446 VREFINT tipik; hedefte VREFINT_CAL kullanilir */
#define BMS_DIVIDER_RATIO           (BMS_REPORT_DIVIDER_BOTTOM_OHM / (BMS_REPORT_DIVIDER_TOP_OHM + BMS_REPORT_DIVIDER_BOTTOM_OHM))
#define BMS_CURRENT_SENS_V_PER_A    (BMS_REPORT_SHUNT_OHM * BMS_REPORT_CURRENT_AMP_GAIN)
/*
 * Sifir akim ofseti VDDA'dan 47k/47k bolucu ve tamponla uretilir (ara rapor): VDDA/2. Yani ofset
 * VDDA ile birlikte kayar ve ADC kodunda hep ayni yere duser (oranli olcum). Bu yuzden volt olarak
 * degil kod olarak cikarilir: 4096 * 1,65 / 3,3 = 2048. Ders 02, alistirma 2.
 */
#define BMS_CURRENT_OFFSET_CODE     (BMS_ADC_FULL_SCALE_CODES * BMS_REPORT_CURRENT_OFFSET_V / BMS_REPORT_ADC_VREF_V)

/* Koruma esikleri (ara rapor Tablo 2) */
#define BMS_CELL_OV_TRIP_V          BMS_REPORT_CELL_OV_TRIP_V
#define BMS_CELL_UV_TRIP_V          BMS_REPORT_CELL_UV_TRIP_V
#define BMS_CHARGE_OC_TRIP_A        BMS_REPORT_CHARGE_CURRENT_MAX_A
#define BMS_CHARGE_TEMP_MIN_C       BMS_REPORT_CHARGE_TEMP_MIN_C
#define BMS_CHARGE_TEMP_MAX_C       BMS_REPORT_CHARGE_TEMP_MAX_C
#define BMS_DISCHARGE_TEMP_MAX_C    BMS_REPORT_DISCHARGE_TEMP_MAX_C
#define BMS_CHARGE_DETECT_A         0.5f    /* sarj yonunu ADC gurultusunden ayiran olu bant */

/* Fiziksel NTC ust siniri (ara rapor: 5 modul x en az 2 NTC = 10) */
#define BMS_NTC_MAX_COUNT           16u

/* Gorev periyotlari (ara rapor Tablo 2 ve IP12) */
#define BMS_MEASURE_PERIOD_MS       BMS_REPORT_MEASUREMENT_PERIOD_MS
#define BMS_PROTECT_PERIOD_MS       BMS_REPORT_PROTECTION_PERIOD_MS
#define BMS_SOC_PERIOD_MS           BMS_REPORT_SOC_PERIOD_MS
#define BMS_CAN_PERIOD_MS           BMS_REPORT_CAN_PERIOD_MS
#define BMS_BALANCE_PERIOD_MS       BMS_REPORT_BALANCE_PERIOD_MS

#endif
