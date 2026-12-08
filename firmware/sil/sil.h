/* sil.h - SIL kosum duzenegi ic arayuzu. Laboratuvar dosyasi; degistirme. */
#ifndef SIL_H
#define SIL_H

#include <stdbool.h>
#include <stdint.h>

#include "bms_hal.h"

void sil_hal_reset(float soc0);
void sil_hal_set_cells(const float *v);
void sil_hal_set_ntc(const float *t_c, uint8_t count);
bool sil_hal_contactor(void);

typedef struct {
    double ripple_amp_a;   /* motor surucusu dalgalanmasi tepe genligi (yalniz desarjda) */
    double ripple_hz;
    double vdda_v;         /* gercek besleme; VREFINT bunu olcer */
    double noise_lsb;      /* kanal gurultusu standart sapmasi (LSB) */
    uint32_t seed;
} sil_adc_config_t;

void sil_adc_configure(const sil_adc_config_t *cfg);

/* [t0, t0 + n/fs) araliginda sabit i_a ve v_pack ile bir blok uretir ve bms_adc_on_block'u cagirir. */
void sil_adc_emit_block(double t0_s, double i_a, double v_pack_v);

#endif
