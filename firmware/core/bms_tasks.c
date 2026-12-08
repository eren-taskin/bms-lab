/*
 * bms_tasks.c - Gorev tablosu (ara rapor IP12).
 *
 * Rapordaki karar: koruma gorevi en yuksek oncelikte. Hiz monotonik (RM) atama olcum
 * gorevini (10 ms) en uste koyardi; burada bilerek koruma ustte. Fark SIL'de gorunur:
 * ayni tick'te koruma, olcumden once calisir ve bir onceki olcumu kullanir.
 */
#include "bms_tasks.h"

#include "bms_app.h"
#include "bms_config.h"

const bms_task_def_t bms_tasks[] = {
    { "protect", bms_task_protect_step, BMS_PROTECT_PERIOD_MS, 5 },
    { "measure", bms_task_measure_step, BMS_MEASURE_PERIOD_MS, 4 },
    { "soc",     bms_task_soc_step,     BMS_SOC_PERIOD_MS,     3 },
    { "can",     bms_task_can_step,     BMS_CAN_PERIOD_MS,     2 },
    { "balance", bms_task_balance_step, BMS_BALANCE_PERIOD_MS, 1 },
};

const uint32_t bms_task_count = sizeof bms_tasks / sizeof bms_tasks[0];
