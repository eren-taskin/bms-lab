/*
 * bms_app.h - Gorevlerin adim fonksiyonlari.
 *
 * Her FreeRTOS gorevi tek bir adim fonksiyonunu periyodik cagirir:
 *
 *   void vProtectTask(void *arg) {
 *       TickType_t last = xTaskGetTickCount();
 *       for (;;) {
 *           bms_task_protect_step(xTaskGetTickCount());
 *           vTaskDelayUntil(&last, pdMS_TO_TICKS(BMS_PROTECT_PERIOD_MS));
 *       }
 *   }
 *
 * SIL ayni adim fonksiyonlarini sanal zamanda, gorev onceligi sirasiyla cagirir.
 * Periyot ve oncelikler (ara rapor IP12): koruma 20 ms (en yuksek), olcum 10 ms,
 * SOC 100 ms, CAN 100 ms, dengeleme/kayit 1 s.
 */
#ifndef BMS_APP_H
#define BMS_APP_H

#include <stdint.h>

#include "bms_types.h"

void bms_app_init(void);

void bms_task_protect_step(uint32_t now_ms);
void bms_task_measure_step(uint32_t now_ms);
void bms_task_soc_step(uint32_t now_ms);
void bms_task_can_step(uint32_t now_ms);
void bms_task_balance_step(uint32_t now_ms);

/* Gozlem icin (SIL ve hata ayiklayici). */
void bms_app_snapshot(bms_meas_t *meas, bms_cells_t *cells, float *soc);

#endif
