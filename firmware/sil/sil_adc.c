/*
 * sil_adc.c - Sanal ADC + DMA. Laboratuvar dosyasi; degistirme.
 *
 * Donanim degerleri bms_params.h'deki BMS_REPORT_... sabitleridir (bms_config.h degil):
 * kart degismez, senin firmware ayarin degisir. Boylece kalibrasyon hatasini gorebilirsin.
 */
#include <math.h>

#include "bms_adc.h"
#include "sil.h"

static sil_adc_config_t s_cfg;
static uint32_t s_rng;
/* Hedefteki DMA tamponunun bir yarisiyla ayni duzen: [i0, v0, i1, v1, ...] */
static uint16_t s_pairs[2u * BMS_REPORT_ADC_BLOCK_SAMPLES];

void sil_adc_configure(const sil_adc_config_t *cfg)
{
    s_cfg = *cfg;
    s_rng = cfg->seed ? cfg->seed : 1u;
}

static double uniform(void)
{
    /* xorshift32: deterministik, tohumla tekrarlanabilir */
    s_rng ^= s_rng << 13;
    s_rng ^= s_rng >> 17;
    s_rng ^= s_rng << 5;
    return (s_rng + 0.5) / 4294967296.0;
}

static double gauss(void)
{
    const double u1 = uniform(), u2 = uniform();
    return sqrt(-2.0 * log(u1)) * cos(6.283185307179586 * u2);
}

static uint16_t quantize(double v_in)
{
    const double full = (double)(1u << BMS_REPORT_ADC_BITS);
    double code = v_in / s_cfg.vdda_v * full;
    if (s_cfg.noise_lsb > 0.0) {
        code += gauss() * s_cfg.noise_lsb;
    }
    code = floor(code + 0.5);
    if (code < 0.0) code = 0.0;
    if (code > full - 1.0) code = full - 1.0;
    return (uint16_t)code;
}

void sil_adc_emit_block(double t0_s, double i_a, double v_pack_v)
{
    const double fs = BMS_REPORT_ADC_SAMPLE_RATE_HZ;
    const double sens = BMS_REPORT_SHUNT_OHM * BMS_REPORT_CURRENT_AMP_GAIN;
    const double k = BMS_REPORT_DIVIDER_BOTTOM_OHM / (BMS_REPORT_DIVIDER_TOP_OHM + BMS_REPORT_DIVIDER_BOTTOM_OHM);
    const uint16_t n = BMS_REPORT_ADC_BLOCK_SAMPLES;

    /* Sifir akim ofseti VDDA'dan bolucuyle uretilir (ara rapor): VDDA ile birlikte kayar. */
    const double offset_v = s_cfg.vdda_v * (BMS_REPORT_CURRENT_OFFSET_V / BMS_REPORT_ADC_VREF_V);

    double v_iso = v_pack_v * k;
    if (v_iso > BMS_REPORT_ISOAMP_INPUT_MAX_V) v_iso = BMS_REPORT_ISOAMP_INPUT_MAX_V;
    if (v_iso < 0.0) v_iso = 0.0;

    for (uint16_t j = 0; j < n; j++) {
        const double t = t0_s + j / fs;
        double i = i_a;
        if (i_a > 0.0 && s_cfg.ripple_amp_a > 0.0) {
            i += s_cfg.ripple_amp_a * sin(6.283185307179586 * s_cfg.ripple_hz * t);
        }
        s_pairs[2u * j] = quantize(offset_v + sens * i);
        s_pairs[2u * j + 1u] = quantize(v_iso);
    }

    const uint16_t vrefint = quantize(1.21);
    bms_adc_on_block(s_pairs, n, vrefint);
}
