/*
 * bms_timing.h - Cortex-M4 DWT->CYCCNT ile adim basina en kotu cevrim olcumu.
 *
 * SIL'de derlenmez; yalniz hedef kartta (STM32F446RE / F401RE) kullanilir.
 * Zamanlama laboratuvarindaki WCET degerleri ornektir; gercek degerleri kartta bu baslikla
 * olcup laboratuvara girersin (ders 06).
 *
 * Dikkat: DWT->CYCCNT duvar saati cevrimini sayar. Bir gorev adimi calisirken araya kesme ya da
 * daha yuksek oncelikli bir gorev girerse gecen sure onlarin suresini de icerir (yanit suresine
 * yaklasir, saf WCET'ten buyuktur). Saf WCET icin adimi tek basina (kesmeler/zamanlayici kapaliyken)
 * masa testinde olc ya da olculen degeri ust sinir olarak yorumla.
 */
#ifndef BMS_TIMING_H
#define BMS_TIMING_H

#include <stdint.h>

#include "stm32f4xx_hal.h"

typedef struct {
    uint32_t last_cycles;
    uint32_t max_cycles;
    uint32_t count;
} bms_timing_stat_t;

/* DWT cevrim sayacini acar (Cortex-M4: LAR kilidi yoktur; Cortex-M7'de gerekir). */
static inline void bms_timing_init(void)
{
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CYCCNT = 0u;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
}

static inline uint32_t bms_timing_cycles(void)
{
    return DWT->CYCCNT;
}

static inline void bms_timing_reset(bms_timing_stat_t *s)
{
    s->last_cycles = 0u;
    s->max_cycles = 0u;
    s->count = 0u;
}

/* Isaretsiz 32 bit cikarma tasmaya karsi guvenlidir (180 MHz'de ~23,8 s'ye kadar tek adim). */
static inline void bms_timing_record(bms_timing_stat_t *s, uint32_t start_cycles)
{
    const uint32_t elapsed = DWT->CYCCNT - start_cycles;
    s->last_cycles = elapsed;
    if (elapsed > s->max_cycles) {
        s->max_cycles = elapsed;
    }
    s->count++;
}

/* Cevrim sayisini mikrosaniyeye cevirir. Tek hassasiyet float: Cortex-M4 FPU'da double yok. */
static inline float bms_timing_cycles_to_us(uint32_t cycles)
{
    return (float)cycles * 1e6f / (float)SystemCoreClock;
}

#endif
