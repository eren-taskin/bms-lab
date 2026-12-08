/*
 * bms_hal.h - Firmware cekirdeginin donanimla konustugu tek sinir.
 *
 * Cekirdek (core/) yalniz bu fonksiyonlari cagirir; STM32 HAL'ine dogrudan dokunmaz.
 *   - Hedefte: target/bms_target.c bunlari HAL_GPIO_WritePin, HAL_ADC_..., slave haberlesmesi ile gercekler.
 *   - SIL'de:  sil/sil_hal.c bunlari sanal paketle gercekler.
 * Boylece ayni core/ dosyalari iki yerde de derlenir.
 */
#ifndef BMS_HAL_H
#define BMS_HAL_H

#include <stdbool.h>
#include <stdint.h>

#include "bms_types.h"

/* Ana kontaktor (AIR+) surucusu. true = kapali (akim akar). */
void bms_hal_contactor_set(bool closed);

/* Slave kartlardan son grup gerilimleri. Veri yoksa false. */
bool bms_hal_read_cells(float v[BMS_SERIES_COUNT]);

/* Fiziksel NTC sensorlerinden sicakliklar (C). Okunan sensor sayisini dondurur (0 = veri yok). */
uint8_t bms_hal_read_ntc(float t_c[BMS_NTC_MAX_COUNT]);

/* Kalici bellekteki son SOC (0..1). Ilk acilista OCV tablosundan gelecek; SIL senaryodan verir. */
float bms_hal_nvm_load_soc(void);

/* Gorevler arasi paylasilan veriye erisim. Hedefte FreeRTOS mutex, SIL'de bos. */
void bms_hal_lock(void);
void bms_hal_unlock(void);

/* Kesme ile gorev arasinda paylasilan degisken icin kisa kritik bolge.
 * Hedefte taskENTER_CRITICAL/taskEXIT_CRITICAL (kesmeleri kisa sure kapatir), SIL'de bos. */
void bms_hal_critical_enter(void);
void bms_hal_critical_exit(void);

#endif
