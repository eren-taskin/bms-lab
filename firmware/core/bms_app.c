/*
 * bms_app.c - Gorevlerin paylastigi veri ve adim fonksiyonlari.
 *
 * Paylasilan veri (s_meas, s_cells, s_soc) bms_hal_lock/unlock ile korunur. Her gorev
 * once yerel kopyasini alir, kilidi kisa tutar, hesabi kilit disinda yapar.
 */
#include "bms_app.h"

#include <string.h>

#include "bms_adc.h"
#include "bms_hal.h"
#include "bms_protect.h"

static bms_meas_t s_meas;
static bms_cells_t s_cells;
static bms_temps_t s_temps;
static float s_soc;
static float s_charge_as;   /* son SOC adimindan beri gecen yuk (A*s) */

void bms_app_init(void)
{
    memset(&s_meas, 0, sizeof s_meas);
    memset(&s_cells, 0, sizeof s_cells);
    memset(&s_temps, 0, sizeof s_temps);
    s_soc = bms_hal_nvm_load_soc();
    s_charge_as = 0.0f;
    bms_adc_init();
    bms_protect_init();
}

/* Koruma: en yuksek oncelik. Son olcumu, hucre gerilimini ve NTC sicakliklarini kullanir. */
void bms_task_protect_step(uint32_t now_ms)
{
    bms_meas_t meas;
    bms_cells_t cells;
    bms_temps_t temps;
    bms_hal_lock();
    meas = s_meas;
    cells = s_cells;
    temps = s_temps;
    bms_hal_unlock();

    bms_protect_step(&meas, &cells, &temps, now_ms);
}

/* Olcum: ADC blogunu, slave gerilimlerini ve NTC sicakliklarini alir, yayinlar. */
void bms_task_measure_step(uint32_t now_ms)
{
    bms_block_t block;
    const bool have_block = bms_adc_take_block(&block);

    float v[BMS_SERIES_COUNT];
    const bool have_cells = bms_hal_read_cells(v);
    float v_max = 0.0f, v_min = 0.0f;
    if (have_cells) {
        v_max = v[0];
        v_min = v[0];
        for (int k = 1; k < BMS_SERIES_COUNT; k++) {
            if (v[k] > v_max) v_max = v[k];
            if (v[k] < v_min) v_min = v[k];
        }
    }

    float t_c[BMS_NTC_MAX_COUNT];
    const uint8_t ntc_count = bms_hal_read_ntc(t_c);
    float t_max_c = 0.0f, t_min_c = 0.0f;
    if (ntc_count > 0u) {
        t_max_c = t_c[0];
        t_min_c = t_c[0];
        for (uint8_t k = 1u; k < ntc_count; k++) {
            if (t_c[k] > t_max_c) t_max_c = t_c[k];
            if (t_c[k] < t_min_c) t_min_c = t_c[k];
        }
    }

    bms_hal_lock();
    /* Kesmede biriken yuku al: gorev bir blogu kacirsa bile yuk kaybolmaz. */
    s_charge_as += bms_adc_take_charge_as();
    if (have_block) {
        s_meas.block = block;
        s_meas.t_ms = now_ms;
        s_meas.valid = true;
    }
    if (have_cells) {
        memcpy(s_cells.v, v, sizeof v);
        s_cells.v_max = v_max;
        s_cells.v_min = v_min;
        s_cells.t_ms = now_ms;
        s_cells.valid = true;
    }
    if (ntc_count > 0u) {
        memcpy(s_temps.t_c, t_c, ntc_count * sizeof(float));
        s_temps.count = ntc_count;
        s_temps.t_max_c = t_max_c;
        s_temps.t_min_c = t_min_c;
        s_temps.t_ms = now_ms;
        s_temps.valid = true;
    }
    bms_hal_unlock();
}

/* SOC: Coulomb sayimi. dSOC = -Q / (3600 * C_grup), Q = kesmede biriken ve olcum gorevinin topladigi yuk (A*s). */
void bms_task_soc_step(uint32_t now_ms)
{
    (void)now_ms;
    bms_hal_lock();
    const float q_as = s_charge_as;
    s_charge_as = 0.0f;
    const float soc = s_soc - q_as / (3600.0f * BMS_GROUP_CAPACITY_AH);
    s_soc = soc < 0.0f ? 0.0f : (soc > 1.0f ? 1.0f : soc);
    bms_hal_unlock();
}

/* CAN: protokol henuz tanimli degil (docs/protocol.md). Bilerek bos. */
void bms_task_can_step(uint32_t now_ms)
{
    (void)now_ms;
}

/* Dengeleme/kayit: slave kart ve dengeleme devresi tanimlaninca (2d). Bilerek bos. */
void bms_task_balance_step(uint32_t now_ms)
{
    (void)now_ms;
}

void bms_app_snapshot(bms_meas_t *meas, bms_cells_t *cells, float *soc)
{
    bms_hal_lock();
    *meas = s_meas;
    *cells = s_cells;
    *soc = s_soc;
    bms_hal_unlock();
}
