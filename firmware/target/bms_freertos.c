/*
 * bms_freertos.c - Gorev tablosunu (bms_tasks[]) FreeRTOS gorevlerine ceviren ince sarmalayici.
 *
 * SIL'de derlenmez. Cekirdekteki adim fonksiyonlari burada sonsuz donguye sarilir:
 *     for (;;) { step(simdi); vTaskDelayUntil(&son, periyot); }
 * SIL ayni adim fonksiyonlarini sanal zamanda ayni oncelik sirasiyla calistirir; fark, gercek
 * kartta kesmelerin ve gorev surelerinin (WCET) zamanlamayi kaydirabilmesidir (Faz 2b).
 *
 * main.c (CubeMX) icinde, MX_..._Init cagrilarindan sonra:
 *     bms_rtos_init();
 *     vTaskStartScheduler();      // CMSIS-RTOS v2 kullaniyorsan: osKernelInitialize(); bms_rtos_init(); osKernelStart();
 *
 * FreeRTOSConfig.h icin gerekenler: configUSE_MUTEXES 1, configSUPPORT_DYNAMIC_ALLOCATION 1,
 * INCLUDE_vTaskDelayUntil 1, configTICK_RATE_HZ 1000, configMAX_PRIORITIES >= 6.
 * CubeMX'te FreeRTOS acikken HAL zaman tabani SysTick yerine bir TIM (orn. TIM6) olmali.
 */
#include <stdint.h>

#include "FreeRTOS.h"
#include "semphr.h"
#include "task.h"

#include "bms_app.h"
#include "bms_hal.h"
#include "bms_tasks.h"
#include "bms_target_config.h"

#if BMS_TIMING_ENABLE
#include "bms_timing.h"

#define BMS_TIMING_MAX_TASKS 16u

/* Hata ayiklayicida (STM32CubeIDE Live Expressions) gorev indeksine gore izlenebilir. */
bms_timing_stat_t bms_task_timing[BMS_TIMING_MAX_TASKS];

typedef struct {
    const bms_task_def_t *def;
    bms_timing_stat_t *stat;
} bms_task_ctx_t;

static bms_task_ctx_t s_task_ctx[BMS_TIMING_MAX_TASKS];
#endif

#define BMS_TASK_STACK_WORDS 256u   /* 1 KB; uxTaskGetStackHighWaterMark ile olc, sonra kucult */

void bms_target_adc_start(void);   /* bms_target.c */

static SemaphoreHandle_t s_lock;

/* ---------- bms_hal.h: paylasilan veri kilidi ve kritik bolge ---------- */

void bms_hal_lock(void)
{
    /* Mutex, ikili semafordan farkli olarak oncelik kalitimi yapar: dusuk oncelikli SOC gorevi
     * kilidi tutarken koruma gorevi beklerse, SOC gecici olarak koruma onceligine yukseltilir. */
    xSemaphoreTake(s_lock, portMAX_DELAY);
}

void bms_hal_unlock(void)
{
    xSemaphoreGive(s_lock);
}

void bms_hal_critical_enter(void)
{
    /* Yalniz onceligi configMAX_SYSCALL_INTERRUPT_PRIORITY ve altindaki kesmeleri maskeler.
     * DMA kesmesi bundan yuksek oncelikliyse (sayi olarak kucukse) bu bolge onu durdurmaz ve
     * bms_adc_take_charge_as yuk kaybedebilir. bms_rtos_init bunu kontrol eder. */
    taskENTER_CRITICAL();
}

void bms_hal_critical_exit(void)
{
    taskEXIT_CRITICAL();
}

/* ---------- Gorevler ---------- */

static void task_entry(void *arg)
{
#if BMS_TIMING_ENABLE
    const bms_task_ctx_t *ctx = (const bms_task_ctx_t *)arg;
    const bms_task_def_t *t = ctx->def;
#else
    const bms_task_def_t *t = (const bms_task_def_t *)arg;
#endif
    TickType_t last = xTaskGetTickCount();
    for (;;) {
#if BMS_TIMING_ENABLE
        const uint32_t start = bms_timing_cycles();
        t->step((uint32_t)(last * portTICK_PERIOD_MS));
        bms_timing_record(ctx->stat, start);
#else
        t->step((uint32_t)(last * portTICK_PERIOD_MS));
#endif
        /* vTaskDelay degil vTaskDelayUntil: periyot, adimin ne kadar surdugunden bagimsiz kalir. */
        vTaskDelayUntil(&last, pdMS_TO_TICKS(t->period_ms));
    }
}

void bms_rtos_init(void)
{
    s_lock = xSemaphoreCreateMutex();
    configASSERT(s_lock != NULL);

    /* DMA kesmesi kritik bolgeyle maskelenebilmeli (yukaridaki not). */
    configASSERT(NVIC_GetPriority(BMS_ADC_DMA_IRQn) >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY);

    bms_app_init();          /* kontaktor acik, koruma INIT */
    bms_target_adc_start();  /* timer + ADC + DMA: bloklar kesmede gelmeye baslar */

#if BMS_TIMING_ENABLE
    bms_timing_init();
    configASSERT(bms_task_count <= BMS_TIMING_MAX_TASKS);
#endif

    for (uint32_t k = 0; k < bms_task_count; k++) {
        const bms_task_def_t *t = &bms_tasks[k];
#if BMS_TIMING_ENABLE
        bms_timing_reset(&bms_task_timing[k]);
        s_task_ctx[k].def = t;
        s_task_ctx[k].stat = &bms_task_timing[k];
        void *arg = &s_task_ctx[k];
#else
        void *arg = (void *)t;
#endif
        const BaseType_t ok = xTaskCreate(task_entry, t->name, BMS_TASK_STACK_WORDS, arg,
                                          tskIDLE_PRIORITY + t->priority, NULL);
        configASSERT(ok == pdPASS);
        (void)ok;
    }
}
