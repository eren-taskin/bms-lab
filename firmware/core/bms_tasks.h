/*
 * bms_tasks.h - Gorev tablosu: hangi adim fonksiyonu, hangi periyot, hangi oncelik.
 *
 * Tek kaynak: hedefte target/bms_freertos.c bu tablodan xTaskCreate cagirir,
 * SIL bu tablodaki oncelik sirasiyla adim fonksiyonlarini calistirir.
 * Oncelik: buyuk sayi = yuksek oncelik (FreeRTOS kurali).
 */
#ifndef BMS_TASKS_H
#define BMS_TASKS_H

#include <stdint.h>

typedef void (*bms_step_fn)(uint32_t now_ms);

typedef struct {
    const char *name;
    bms_step_fn step;
    uint32_t period_ms;
    uint8_t priority;
} bms_task_def_t;

extern const bms_task_def_t bms_tasks[];
extern const uint32_t bms_task_count;

#endif
