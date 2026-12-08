/*
 * bms_adc.c - ADC blok istatistikleri ve birim donusumu.
 *
 * Neden tam sayi toplam? 2727 ornegi float ile toplamak hem yavas hem hassasiyet kaybettirir.
 * Kodlar 12 bit oldugu icin toplam 32 bite, karelerin toplami 64 bite sigar. Fiziksel birime
 * yalniz blok sonunda bir kez cevrilir.
 */
#include "bms_adc.h"

#include <math.h>
#include <string.h>

#include "bms_hal.h"

/* Kesme ile gorev arasinda ikili tampon: kesme "yazilan" yuvaya yazar, sonra yayinlar. */
static bms_block_t s_blocks[2];
static volatile uint8_t s_ready_slot = 0xFF;   /* 0xFF: hazir blok yok */
static volatile uint32_t s_seq;
static uint32_t s_taken_seq;
static volatile float s_charge_as;   /* kesmede biriken yuk */
static float s_vrefint_v = BMS_VREFINT_V;   /* hedefte fabrika kalibrasyonundan (VREFINT_CAL) */

void bms_adc_init(void)
{
    memset(s_blocks, 0, sizeof s_blocks);
    s_ready_slot = 0xFF;
    s_seq = 0;
    s_taken_seq = 0;
    s_charge_as = 0.0f;
    s_vrefint_v = BMS_VREFINT_V;
}

void bms_adc_set_vrefint_v(float vrefint_v)
{
    s_vrefint_v = vrefint_v;
}

float bms_adc_vdda_from_vrefint(uint16_t vrefint_code)
{
    if (vrefint_code == 0u) {
        return BMS_REPORT_ADC_VREF_V;   /* gecersiz okuma: nominal degere dus */
    }
    /* VREFINT sabit (~1,21 V). VDDA = VREFINT * tam_olcek / kod */
    return s_vrefint_v * BMS_ADC_FULL_SCALE_CODES / (float)vrefint_code;
}

float bms_adc_code_to_current_a(float code, float vdda_v)
{
    /* Denklem 1'in tersi. Ofset oranli (VDDA/2), duyarlilik mutlak (V/A): ofset kodda cikarilir,
     * kalan fark gercek VDDA ile volta cevrilir. */
    const float dv = (code - BMS_CURRENT_OFFSET_CODE) * vdda_v / BMS_ADC_FULL_SCALE_CODES;
    return dv / BMS_CURRENT_SENS_V_PER_A;
}

float bms_adc_code_to_pack_v(float code, float vdda_v)
{
    const float v_adc = code * vdda_v / BMS_ADC_FULL_SCALE_CODES;
    return v_adc / BMS_DIVIDER_RATIO;
}

void bms_adc_on_block(const uint16_t *pairs, uint16_t n, uint16_t vrefint_code)
{
    if (n == 0u) {
        return;
    }

    uint32_t i_sum = 0, v_sum = 0;
    uint64_t i_sq = 0;
    uint16_t i_min = 0xFFFF, i_max = 0;
    for (uint16_t k = 0; k < n; k++) {
        const uint16_t ci = pairs[2u * k];        /* ADC1: akim */
        i_sum += ci;
        i_sq += (uint64_t)ci * ci;
        if (ci < i_min) i_min = ci;
        if (ci > i_max) i_max = ci;
        v_sum += pairs[2u * k + 1u];              /* ADC2: paket gerilimi */
    }

    const float vdda = bms_adc_vdda_from_vrefint(vrefint_code);
    const float i_mean_code = (float)i_sum / (float)n;
    /*
     * Varyans = E[x^2] - E[x]^2. Iki buyuk sayinin farki float'ta hassasiyet kaybeder, double ise
     * Cortex-M4'te yazilimla hesaplanir (FPU yalniz tek hassasiyet). Bu yuzden farki tam sayida al:
     *   n^2 * varyans = n * sum(x^2) - (sum x)^2     (2727 * 4095^2 * 2727 < 2^47, uint64'e sigar)
     * ve yalniz sonucu float'a cevir.
     */
    const uint64_t n2_var = (uint64_t)n * i_sq - (uint64_t)i_sum * i_sum;
    const float var_code = (float)n2_var / ((float)n * (float)n);
    const float lsb_a = vdda / BMS_ADC_FULL_SCALE_CODES / BMS_CURRENT_SENS_V_PER_A;

    /* Okunmakta olmayan yuvaya yaz. */
    const uint8_t slot = (s_ready_slot == 0u) ? 1u : 0u;
    bms_block_t *b = &s_blocks[slot];
    b->seq = s_seq + 1u;
    b->n = n;
    b->vdda_v = vdda;
    b->i_code_mean = i_mean_code;
    b->v_code_mean = (float)v_sum / (float)n;
    b->i_mean_a = bms_adc_code_to_current_a(i_mean_code, vdda);
    b->i_min_a = bms_adc_code_to_current_a((float)i_min, vdda);
    b->i_max_a = bms_adc_code_to_current_a((float)i_max, vdda);
    b->i_ripple_rms_a = (var_code > 0.0f) ? sqrtf(var_code) * lsb_a : 0.0f;
    b->v_pack_v = bms_adc_code_to_pack_v(b->v_code_mean, vdda);

    /* Blok suresince akan yuk. Kesme baglamindayiz: baska kesme bu degiskene yazmaz. */
    s_charge_as += b->i_mean_a * ((float)n / BMS_REPORT_ADC_SAMPLE_RATE_HZ);

    s_seq = b->seq;
    s_ready_slot = slot;   /* yayinla: son yazilan tek bir atama */
}

float bms_adc_take_charge_as(void)
{
    /* Okuma ve sifirlama arasinda kesme gelirse o blogun yuku kaybolurdu: kritik bolge. */
    bms_hal_critical_enter();
    const float q = s_charge_as;
    s_charge_as = 0.0f;
    bms_hal_critical_exit();
    return q;
}

bool bms_adc_take_block(bms_block_t *out)
{
    const uint8_t slot = s_ready_slot;
    if (slot == 0xFF || s_blocks[slot].seq == s_taken_seq) {
        return false;
    }
    *out = s_blocks[slot];
    s_taken_seq = out->seq;
    return true;
}
