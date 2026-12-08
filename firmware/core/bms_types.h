/*
 * bms_types.h - Gorevler arasinda paylasilan veri tipleri.
 *
 * Hedef kartta (STM32F446RE + FreeRTOS) ve SIL'de (bilgisayarda, sanal paketle) ayni.
 * Akim isareti: + desarj, - sarj (ara rapor, Gomulu yazilim ve olcum altyapisi).
 */
#ifndef BMS_TYPES_H
#define BMS_TYPES_H

#include <stdbool.h>
#include <stdint.h>

#include "bms_config.h"

/* Bir ADC blogunun (10 ms, 2727 ornek) ozeti. ISR/geri cagri doldurur, olcum gorevi okur. */
typedef struct {
    uint32_t seq;            /* blok sayaci; 0 = henuz blok yok */
    uint16_t n;              /* bloktaki ornek sayisi */
    float i_mean_a;          /* akim ortalamasi */
    float i_min_a;
    float i_max_a;
    float i_ripple_rms_a;    /* ortalama etrafindaki RMS (motor surucusu dalgalanmasi) */
    float v_pack_v;          /* paket gerilimi ortalamasi */
    float i_code_mean;       /* ham kod ortalamalari (kalibrasyon icin) */
    float v_code_mean;
    float vdda_v;            /* VREFINT ile hesaplanan besleme */
} bms_block_t;

/* Olcum gorevinin yayinladigi son olcum. */
typedef struct {
    bms_block_t block;
    uint32_t t_ms;           /* olcumun alindigi an */
    bool valid;
} bms_meas_t;

/* Slave kartlardan gelen grup gerilimleri. */
typedef struct {
    float v[BMS_SERIES_COUNT];
    float v_max;
    float v_min;
    uint32_t t_ms;
    bool valid;
} bms_cells_t;

/* Fiziksel NTC sensorlerinden okunan sicakliklar (ara rapor: modul basina en az 2 NTC). */
typedef struct {
    float t_c[BMS_NTC_MAX_COUNT];
    uint8_t count;
    float t_max_c;
    float t_min_c;
    uint32_t t_ms;
    bool valid;
} bms_temps_t;

typedef enum {
    BMS_FAULT_NONE = 0,
    BMS_FAULT_CELL_OV = 1,
    BMS_FAULT_CELL_UV = 2,
    BMS_FAULT_CHARGE_OC = 3,
    BMS_FAULT_CHARGE_OT = 4,
    BMS_FAULT_CHARGE_UT = 5,
    BMS_FAULT_DISCHARGE_OT = 6,
} bms_fault_t;

typedef enum {
    BMS_STATE_INIT = 0,      /* olcum gelmeden kontaktor acik */
    BMS_STATE_READY = 1,     /* kontaktor kapali */
    BMS_STATE_FAULT = 2,     /* hata kilitli, kontaktor acik */
} bms_state_t;

#endif
