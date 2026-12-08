/*
 * bms_protect.c - Koruma durum makinesi.
 *
 *   INIT --(gecerli olcum + hucre verisi, hata yok)--> READY (kontaktor kapali)
 *   READY --(OV | UV | sarj OC)--> FAULT (kontaktor acik, kilitli)
 *   INIT  --(hata)--> FAULT
 *
 * FAULT'tan cikis yok: ara rapor geri donus kuralini tanimlamadi; sifirlama yeniden baslatmadir.
 */
#include "bms_protect.h"

#include "bms_hal.h"

static bms_state_t s_state;
static bms_fault_t s_fault;
static uint32_t s_trip_ms;

void bms_protect_init(void)
{
    s_state = BMS_STATE_INIT;
    s_fault = BMS_FAULT_NONE;
    s_trip_ms = 0;
    bms_hal_contactor_set(false);
}

static bms_fault_t check(const bms_meas_t *meas, const bms_cells_t *cells, const bms_temps_t *temps)
{
    if (cells->v_max >= BMS_CELL_OV_TRIP_V) {
        return BMS_FAULT_CELL_OV;
    }
    if (cells->v_min <= BMS_CELL_UV_TRIP_V) {
        return BMS_FAULT_CELL_UV;
    }
    /* Sarj akimi negatif isaretlidir. */
    if (-meas->block.i_mean_a > BMS_CHARGE_OC_TRIP_A) {
        return BMS_FAULT_CHARGE_OC;
    }
    /* Sicaklik korumasi yalniz fiziksel NTC olcumleri uzerinden calisir (ara rapor Tablo 2). */
    if (temps->valid && temps->count > 0u) {
        const bool charging = meas->block.i_mean_a < -BMS_CHARGE_DETECT_A;
        if (charging) {
            if (temps->t_max_c >= BMS_CHARGE_TEMP_MAX_C) {
                return BMS_FAULT_CHARGE_OT;
            }
            if (temps->t_min_c < BMS_CHARGE_TEMP_MIN_C) {
                return BMS_FAULT_CHARGE_UT;
            }
        } else if (temps->t_max_c >= BMS_DISCHARGE_TEMP_MAX_C) {
            return BMS_FAULT_DISCHARGE_OT;
        }
    }
    return BMS_FAULT_NONE;
}

void bms_protect_step(const bms_meas_t *meas, const bms_cells_t *cells, const bms_temps_t *temps, uint32_t now_ms)
{
    if (s_state == BMS_STATE_FAULT) {
        return;
    }
    if (!meas->valid || !cells->valid) {
        return;   /* veri gelene kadar INIT'te kal, kontaktor acik */
    }

    const bms_fault_t f = check(meas, cells, temps);
    if (f != BMS_FAULT_NONE) {
        s_fault = f;
        s_trip_ms = now_ms;
        s_state = BMS_STATE_FAULT;
        bms_hal_contactor_set(false);
        return;
    }

    if (s_state == BMS_STATE_INIT) {
        s_state = BMS_STATE_READY;
        bms_hal_contactor_set(true);
    }
}

bms_state_t bms_protect_state(void) { return s_state; }
bms_fault_t bms_protect_fault(void) { return s_fault; }
uint32_t bms_protect_trip_ms(void) { return s_trip_ms; }
