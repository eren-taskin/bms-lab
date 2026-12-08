/*
 * bms_target_config.h - Hedef kartin pinleri ve CubeMX tutamaclari.
 *
 * Hedef: STM32F446RE (NUCLEO-F446RE). Elindeki NUCLEO-F401RE icin STM32F401xE tanimi yeterli:
 * F401'de tek ADC var, bms_target.c tarama moduna gecer (bkz. ders 01).
 *
 * Pinler ara raporda tanimli degil. Asagidakiler NUCLEO masa testi icin yer tutucudur;
 * master kart semasi bitince bu dosya guncellenir. Hicbiri "sema" degeri degildir.
 */
#ifndef BMS_TARGET_CONFIG_H
#define BMS_TARGET_CONFIG_H

#include "stm32f4xx_hal.h"

/* CubeMX'in main.c (veya adc.c, tim.c) icinde tanimladigi tutamaclar */
extern ADC_HandleTypeDef hadc1;
#if defined(STM32F446xx)
extern ADC_HandleTypeDef hadc2;
#endif
extern TIM_HandleTypeDef htim2;

/* ADC1 DMA akisi (F4: DMA2 Stream0 kanal 0 veya Stream4 kanal 0). Kesme onceligi kontrolu icin. */
#define BMS_ADC_DMA_IRQn            DMA2_Stream0_IRQn

/* Kontaktor surucu cikisi. Yer tutucu: NUCLEO uzerindeki LD2 (PA5), kontaktor durumunu gosterir. */
#define BMS_CONTACTOR_PORT          GPIOA
#define BMS_CONTACTOR_PIN           GPIO_PIN_5

/* VREFINT her kac blokta bir okunsun. VREFINT >= 10 us ornekleme ister (veri sayfasi, TS_vrefint);
 * her okuma birkac akim/gerilim ornegini geciktirir. 100 blok = ~1 s. Laboratuvar onerisi. */
#define BMS_VREFINT_EVERY_N_BLOCKS  100u

/* Slave haberlesmesi tanimlanmadan once NUCLEO masa testi: tum gruplar sabit nominal gerilim.
 * ARACTA ASLA 1 YAPMA: koruma gercek hucre gerilimini gormez. Varsayilan 0: veri yok, kontaktor acik. */
#define BMS_BENCH_FAKE_CELLS        0
#define BMS_BENCH_CELL_V            3.60f

/* Kalici bellek tasarimi yok; ilk SOC yer tutucusu. Rapor: ilk acilista OCV tablosundan. */
#define BMS_TARGET_SOC_DEFAULT      0.5f

/* DWT->CYCCNT ile gorev adimi en kotu cevrim olcumu (ders 06). 0 yapilarak kapatilabilir. */
#ifndef BMS_TIMING_ENABLE
#define BMS_TIMING_ENABLE           1
#endif

#endif
