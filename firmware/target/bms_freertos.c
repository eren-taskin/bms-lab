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
    const bms_task_def_t *t = (const bms_task_def_t *)arg;
    TickType_t last = xTaskGetTickCount();
    for (;;) {
        t->step((uint32_t)(last * portTICK_PERIOD_MS));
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

    for (uint32_t k = 0; k < bms_task_count; k++) {
        const bms_task_def_t *t = &bms_tasks[k];
        const BaseType_t ok = xTaskCreate(task_entry, t->name, BMS_TASK_STACK_WORDS, (void *)t,
                                          tskIDLE_PRIORITY + t->priority, NULL);
        configASSERT(ok == pdPASS);
        (void)ok;
    }
}
