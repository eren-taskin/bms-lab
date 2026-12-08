/*
 * bms_protect.h - Yazilim korumasi (ara rapor Tablo 2: OV 4,22 V, UV 2,50 V, sarj <= 72 A).
 *
 * Koruma yalniz yazilima birakilmaz: sigorta ve donanim korumasi ayridir (ara rapor,
 * Sinir kosullari). Bu modul master kartin yazilim katmanidir.
 */
#ifndef BMS_PROTECT_H
#define BMS_PROTECT_H

#include <stdint.h>

#include "bms_types.h"

void bms_protect_init(void);

/* Koruma gorevi her BMS_PROTECT_PERIOD_MS'de cagirir. */
void bms_protect_step(const bms_meas_t *meas, const bms_cells_t *cells, const bms_temps_t *temps, uint32_t now_ms);

bms_state_t bms_protect_state(void);
bms_fault_t bms_protect_fault(void);
uint32_t bms_protect_trip_ms(void);   /* hata aninda now_ms; hata yoksa 0 */

#endif
