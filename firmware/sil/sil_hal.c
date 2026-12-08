/*
 * sil_hal.c - bms_hal.h'nin bilgisayar (SIL) gerceklemesi. Laboratuvar dosyasi; degistirme.
 */
#include "sil.h"

static bool s_contactor;
static float s_cells[BMS_SERIES_COUNT];
static bool s_cells_valid;
static float s_ntc[BMS_NTC_MAX_COUNT];
static uint8_t s_ntc_count;
static float s_soc0;

void sil_hal_reset(float soc0)
{
    s_contactor = false;
    s_cells_valid = false;
    s_ntc_count = 0;
    s_soc0 = soc0;
}

void sil_hal_set_cells(const float *v)
{
    for (int k = 0; k < BMS_SERIES_COUNT; k++) {
        s_cells[k] = v[k];
    }
    s_cells_valid = true;
}

void sil_hal_set_ntc(const float *t_c, uint8_t count)
{
    uint8_t n = count < BMS_NTC_MAX_COUNT ? count : (uint8_t)BMS_NTC_MAX_COUNT;
    for (uint8_t k = 0; k < n; k++) {
        s_ntc[k] = t_c[k];
    }
    s_ntc_count = n;
}

bool sil_hal_contactor(void) { return s_contactor; }

void bms_hal_contactor_set(bool closed) { s_contactor = closed; }

bool bms_hal_read_cells(float v[BMS_SERIES_COUNT])
{
    if (!s_cells_valid) {
        return false;
    }
    for (int k = 0; k < BMS_SERIES_COUNT; k++) {
        v[k] = s_cells[k];
    }
    return true;
}

uint8_t bms_hal_read_ntc(float t_c[BMS_NTC_MAX_COUNT])
{
    for (uint8_t k = 0; k < s_ntc_count; k++) {
        t_c[k] = s_ntc[k];
    }
    return s_ntc_count;
}

float bms_hal_nvm_load_soc(void) { return s_soc0; }

void bms_hal_lock(void) {}
void bms_hal_unlock(void) {}

void bms_hal_critical_enter(void) {}
void bms_hal_critical_exit(void) {}
