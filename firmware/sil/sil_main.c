/*
 * sil_main.c - SIL kosum duzenegi. Laboratuvar dosyasi; degistirme.
 *
 * Laboratuvar sunucusu bu programi baslatir ve her 10 ms'lik simulasyon adiminda bir satir yollar:
 *   INIT soc0 ripple_amp_a ripple_hz vdda_v noise_lsb seed
 *   STEP t_ms i_last_a v_pack_v v1 ... vN      (i_last_a: son 10 ms'de akan akim)
 *   END
 * Her STEP'e "@@BMS OUT ..." satiriyla cevap verir. printf ile yazdigin diger satirlar
 * laboratuvarda konsolda gorunur.
 *
 * Bir tick'te sira: (1) DMA blok kesmesi, (2) gorevler oncelik sirasiyla (bms_tasks[]).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "bms_adc.h"
#include "bms_app.h"
#include "bms_protect.h"
#include "bms_tasks.h"
#include "sil.h"

#define LINE_MAX_LEN 4096

static int by_priority(const void *a, const void *b)
{
    const bms_task_def_t *x = *(const bms_task_def_t *const *)a;
    const bms_task_def_t *y = *(const bms_task_def_t *const *)b;
    return (int)y->priority - (int)x->priority;
}

int main(void)
{
    static char line[LINE_MAX_LEN];
    const bms_task_def_t *order[16];
    uint32_t n_tasks = bms_task_count < 16u ? bms_task_count : 16u;
    for (uint32_t k = 0; k < n_tasks; k++) {
        order[k] = &bms_tasks[k];
    }
    qsort(order, n_tasks, sizeof order[0], by_priority);

    setvbuf(stdout, NULL, _IOLBF, 0);
    printf("@@BMS READY %u\n", (unsigned)n_tasks);
    for (uint32_t k = 0; k < n_tasks; k++) {
        printf("@@BMS TASK %s %u %u\n", order[k]->name, (unsigned)order[k]->period_ms, (unsigned)order[k]->priority);
    }

    double block_ms = 1000.0 * BMS_REPORT_ADC_BLOCK_SAMPLES / BMS_REPORT_ADC_SAMPLE_RATE_HZ;

    while (fgets(line, sizeof line, stdin)) {
        if (strncmp(line, "INIT", 4) == 0) {
            float soc0;
            sil_adc_config_t cfg = { 0 };
            unsigned seed = 1;
            if (sscanf(line + 4, "%f %lf %lf %lf %lf %u", &soc0, &cfg.ripple_amp_a, &cfg.ripple_hz,
                       &cfg.vdda_v, &cfg.noise_lsb, &seed) != 6) {
                printf("@@BMS ERROR INIT satiri okunamadi\n");
                return 2;
            }
            cfg.seed = seed;
            sil_hal_reset(soc0);
            sil_adc_configure(&cfg);
            bms_app_init();
            printf("@@BMS INITOK %.9g\n", block_ms);
        } else if (strncmp(line, "STEP", 4) == 0) {
            char *p = line + 4;
            char *end;
            const unsigned long t_ms = strtoul(p, &end, 10); p = end;
            const double i_last = strtod(p, &end); p = end;
            const double v_pack = strtod(p, &end); p = end;
            float cells[BMS_SERIES_COUNT];
            for (int k = 0; k < BMS_SERIES_COUNT; k++) {
                cells[k] = (float)strtod(p, &end);
                if (end == p) {
                    printf("@@BMS ERROR STEP satirinda %d grup gerilimi bekleniyordu\n", BMS_SERIES_COUNT);
                    return 2;
                }
                p = end;
            }
            sil_hal_set_cells(cells);

            /* Istege bagli NTC sicakliklari: ntc_count t1 ... tM */
            const unsigned long ntc_raw = strtoul(p, &end, 10);
            if (end != p) {
                p = end;
                float ntc[BMS_NTC_MAX_COUNT];
                uint8_t ntc_n = ntc_raw < BMS_NTC_MAX_COUNT ? (uint8_t)ntc_raw : (uint8_t)BMS_NTC_MAX_COUNT;
                for (unsigned long k = 0; k < ntc_raw; k++) {
                    const float t_val = (float)strtod(p, &end);
                    if (end == p) {
                        printf("@@BMS ERROR STEP satirinda %lu NTC sicakligi bekleniyordu\n", ntc_raw);
                        return 2;
                    }
                    p = end;
                    if (k < ntc_n) {
                        ntc[k] = t_val;
                    }
                }
                sil_hal_set_ntc(ntc, ntc_n);
            }

            /* (1) DMA kesmesi: biten 10 ms'lik blok. t=0'da henuz blok yok. */
            if (t_ms > 0) {
                sil_adc_emit_block((t_ms - block_ms) / 1000.0, i_last, v_pack);
            }
            /* (2) Bu tick'te suresi gelen gorevler, oncelik sirasiyla. */
            for (uint32_t k = 0; k < n_tasks; k++) {
                if (order[k]->period_ms > 0 && t_ms % order[k]->period_ms == 0) {
                    order[k]->step((uint32_t)t_ms);
                }
            }

            bms_meas_t m;
            bms_cells_t c;
            float soc;
            bms_app_snapshot(&m, &c, &soc);
            printf("@@BMS OUT %lu %d %d %d %lu %d %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %lu\n",
                   t_ms, sil_hal_contactor() ? 1 : 0, (int)bms_protect_state(), (int)bms_protect_fault(),
                   (unsigned long)bms_protect_trip_ms(), m.valid ? 1 : 0,
                   m.block.i_mean_a, m.block.i_min_a, m.block.i_max_a, m.block.i_ripple_rms_a,
                   m.block.v_pack_v, m.block.i_code_mean, m.block.v_code_mean, soc,
                   (unsigned long)m.block.seq);
        } else if (strncmp(line, "END", 3) == 0) {
            break;
        }
    }
    return 0;
}
