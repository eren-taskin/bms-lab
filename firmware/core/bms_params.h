/*
 * bms_params.h - Bms.Core'daki ara rapor parametrelerinden URETILIR; elle degistirme.
 * Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen
 * Bir degeri denemek icin bms_config.h'yi degistir.
 */
#ifndef BMS_PARAMS_H
#define BMS_PARAMS_H

/* Ara rapor (30.11.2026), Tablo 1 */
#define BMS_REPORT_SERIES_COUNT 35
/* Ara rapor (30.11.2026), Tablo 1 */
#define BMS_REPORT_PARALLEL_COUNT 8
/* Ara rapor (30.11.2026), Tablo 1 [Ah] */
#define BMS_REPORT_CELL_CAPACITY_AH 3.0f
/* Ara rapor (30.11.2026), Paket gerilimi olcumu */
#define BMS_REPORT_ADC_BITS 12
/* Ara rapor (30.11.2026), Paket gerilimi olcumu [V] */
#define BMS_REPORT_ADC_VREF_V 3.3f
/* Ara rapor (30.11.2026), Gomulu yazilim ve olcum altyapisi [Hz] */
#define BMS_REPORT_ADC_SAMPLE_RATE_HZ 272700.0f
/* Ara rapor (30.11.2026), Gomulu yazilim ve olcum altyapisi */
#define BMS_REPORT_ADC_BLOCK_SAMPLES 2727
/* Ara rapor (30.11.2026), Paket gerilimi olcumu [Ohm] */
#define BMS_REPORT_DIVIDER_TOP_OHM 5000000.0f
/* Ara rapor (30.11.2026), Paket gerilimi olcumu [Ohm] */
#define BMS_REPORT_DIVIDER_BOTTOM_OHM 62000.0f
/* Ara rapor (30.11.2026), Paket gerilimi olcumu [V] */
#define BMS_REPORT_ISOAMP_INPUT_MAX_V 2.0f
/* Ara rapor (30.11.2026), Paket akimi olcumu [Ohm] */
#define BMS_REPORT_SHUNT_OHM 0.00033f
/* Ara rapor (30.11.2026), Paket akimi olcumu */
#define BMS_REPORT_CURRENT_AMP_GAIN 41.0f
/* Ara rapor (30.11.2026), Paket akimi olcumu [V] */
#define BMS_REPORT_CURRENT_OFFSET_V 1.65f
/* Ara rapor (30.11.2026), Tablo 2 [V] */
#define BMS_REPORT_CELL_OV_TRIP_V 4.22f
/* Ara rapor (30.11.2026), Tablo 2 [V] */
#define BMS_REPORT_CELL_UV_TRIP_V 2.5f
/* Ara rapor (30.11.2026), Tablo 1 [A] */
#define BMS_REPORT_CHARGE_CURRENT_MAX_A 72.0f
/* Ara rapor (30.11.2026), Tablo 2 [ms] */
#define BMS_REPORT_MEASUREMENT_PERIOD_MS 10
/* Ara rapor (30.11.2026), Tablo 2 [ms] */
#define BMS_REPORT_PROTECTION_PERIOD_MS 20
/* Ara rapor (30.11.2026), IP12 FreeRTOS gorev yapisi [ms] */
#define BMS_REPORT_SOC_PERIOD_MS 100
/* Ara rapor (30.11.2026), IP12 FreeRTOS gorev yapisi [ms] */
#define BMS_REPORT_CAN_PERIOD_MS 100
/* Ara rapor (30.11.2026), IP12 FreeRTOS gorev yapisi [ms] */
#define BMS_REPORT_BALANCE_PERIOD_MS 1000
/* Ara rapor (30.11.2026), Tablo 2 [ms] */
#define BMS_REPORT_FAULT_TO_SAFE_MAX_MS 100
/* Ara rapor (30.11.2026), Tablo 2 [C] */
#define BMS_REPORT_CHARGE_TEMP_MIN_C 0.0f
/* Ara rapor (30.11.2026), Tablo 2 [C] */
#define BMS_REPORT_CHARGE_TEMP_MAX_C 45.0f
/* Ara rapor (30.11.2026), Tablo 2 [C] */
#define BMS_REPORT_DISCHARGE_TEMP_MAX_C 60.0f
/* Ara rapor (30.11.2026), Tablo 1 */
#define BMS_REPORT_MODULE_COUNT 5
/* Ara rapor (30.11.2026), Tablo 2 */
#define BMS_REPORT_NTC_PER_MODULE_MIN 2

#endif
