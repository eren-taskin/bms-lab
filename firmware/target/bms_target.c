/*
 * bms_target.c - Cekirdegin donanim sinirinin (bms_hal.h) STM32 tarafi ve ADC/DMA baglantisi.
 *
 * SIL'de derlenmez. STM32CubeIDE projesinde Core/Src'ye eklenir; firmware/core ve firmware/target
 * include yoluna eklenir. Donanimda henuz denenmedi: CI bu dosyayi resmi STM32F4 HAL ve CMSIS
 * basliklarina karsi Cortex-M4 icin derler (tools/firmware-target-check.sh), calistirmaz.
 *
 * CubeMX ayarlari (STM32F446RE). Saat ve ARR laboratuvar onerisidir; rapor yalniz 272,7 kSPS der.
 *   RCC   : SYSCLK 180 MHz, APB1 45 MHz (TIM2 saati 90 MHz), APB2 90 MHz, ADC saati APB2/4 = 22,5 MHz
 *   TIM2  : PSC 0, ARR 329 -> 90 MHz / 330 = 272 727 Hz. TRGO = Update Event
 *   ADC1  : akim kanali, 12 bit, harici tetik TIM2 TRGO yukselen kenar, ornekleme <= 56 cevrim
 *           (56 + 12 = 68 cevrim = 3,0 us < 3,67 us tetik araligi)
 *           Injected: VREFINT (kanal 17), 480 cevrim, yazilim tetigi, kesme acik
 *   ADC2  : paket gerilimi kanali, ayni ornekleme. Injected: herhangi bir kanal (eszamanli mod ister)
 *   Multi : Dual regular simultaneous + injected simultaneous, DMA erisim modu 2
 *   DMA   : DMA2 Stream0, dairesel, cevre->bellek, kelime (32 bit), oncelik yuksek
 *   NVIC  : DMA2 Stream0 ve ADC kesme onceligi >= 5 (FreeRTOS: configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY)
 *
 * STM32F401RE (elindeki NUCLEO): tek ADC. SYSCLK 84 MHz, TIM2 saati 84 MHz, ARR 307 -> 272 727 Hz.
 *   ADC1 tarama modu, sira: 1 akim, 2 gerilim; DMA yarim kelime. Iki ornek ayni anda degil, bir
 *   donusum arayla alinir (~0,7 us). 10 ms ortalamasi icin fark etmez, anlik guc icin eder.
 */
#include <stdbool.h>
#include <stdint.h>

#include "bms_adc.h"
#include "bms_hal.h"
#include "bms_target_config.h"
#include "stm32f4xx_ll_adc.h"   /* VREFINT_CAL_ADDR, VREFINT_CAL_VREF */

#define BLOCK BMS_ADC_BLOCK_SAMPLES

/*
 * DMA tamponu: iki yarim, her yari bir blok. 16 bitlik dizi olarak [i0, v0, i1, v1, ...].
 * F446 (DMA modu 2): kelime = ADC2 << 16 | ADC1; little-endian'da ayni sira.
 * F401 (tarama)    : yarim kelimeler akim, gerilim, akim, gerilim...
 * Cortex-M4'te veri onbellegi yok; M7'de olsaydi bu tampon icin onbellek bakimi gerekirdi.
 */
static uint16_t s_dma[2u * 2u * BLOCK] __attribute__((aligned(4)));
static volatile uint16_t s_vrefint_code;
static uint32_t s_blocks_since_vrefint;

/* ---------- bms_hal.h: donanim siniri ---------- */

void bms_hal_contactor_set(bool closed)
{
    HAL_GPIO_WritePin(BMS_CONTACTOR_PORT, BMS_CONTACTOR_PIN, closed ? GPIO_PIN_SET : GPIO_PIN_RESET);
}

bool bms_hal_read_cells(float v[BMS_SERIES_COUNT])
{
#if BMS_BENCH_FAKE_CELLS
    for (int k = 0; k < BMS_SERIES_COUNT; k++) {
        v[k] = BMS_BENCH_CELL_V;
    }
    return true;
#else
    /* Slave kart ve haberlesmesi henuz tanimli degil (Faz 2d). Veri yok: koruma INIT'te kalir,
     * kontaktor acik kalir. Guvenli taraf budur. */
    (void)v;
    return false;
#endif
}

uint8_t bms_hal_read_ntc(float t_c[BMS_NTC_MAX_COUNT])
{
#if BMS_BENCH_FAKE_CELLS
    const uint8_t count = (uint8_t)(BMS_REPORT_MODULE_COUNT * BMS_REPORT_NTC_PER_MODULE_MIN);
    for (uint8_t k = 0; k < count && k < BMS_NTC_MAX_COUNT; k++) {
        t_c[k] = 25.0f;
    }
    return count < BMS_NTC_MAX_COUNT ? count : (uint8_t)BMS_NTC_MAX_COUNT;
#else
    /* Slave NTC ADC kanallari henuz tanimli degil (Faz 2d). */
    (void)t_c;
    return 0u;
#endif
}

float bms_hal_nvm_load_soc(void)
{
    return BMS_TARGET_SOC_DEFAULT;
}

/* bms_hal_lock/unlock ve critical_enter/exit FreeRTOS'a bagli: bms_freertos.c */

/* ---------- ADC + DMA ---------- */

static void vrefint_read_blocking(void)
{
    /* Donusumler baslamadan once bir kez: ilk bloklar da duzeltilmis VDDA ile hesaplansin. */
    if (HAL_ADCEx_InjectedStart(&hadc1) == HAL_OK &&
        HAL_ADCEx_InjectedPollForConversion(&hadc1, 5u) == HAL_OK) {
        s_vrefint_code = (uint16_t)HAL_ADCEx_InjectedGetValue(&hadc1, ADC_INJECTED_RANK_1);
    }
}

void bms_target_adc_start(void)
{
    /* Fabrika kalibrasyonu: VREFINT_CAL, VDDA = 3,3 V'ta olculmus koddur. */
    const float vrefint_v = (float)VREFINT_CAL_VREF / 1000.0f * (float)(*VREFINT_CAL_ADDR) / 4096.0f;
    bms_adc_set_vrefint_v(vrefint_v);

    vrefint_read_blocking();
    s_blocks_since_vrefint = 0;

#if defined(STM32F446xx)
    /* Once yardimci (ADC2) etkinlesir, sonra ana ADC DMA ile baslar. Uzunluk: kelime sayisi. */
    HAL_ADC_Start(&hadc2);
    HAL_ADCEx_MultiModeStart_DMA(&hadc1, (uint32_t *)s_dma, 2u * BLOCK);
#else
    /* Tek ADC, tarama modu. Uzunluk: yarim kelime sayisi. */
    HAL_ADC_Start_DMA(&hadc1, (uint32_t *)s_dma, 2u * 2u * BLOCK);
#endif
    HAL_TIM_Base_Start(&htim2);   /* TRGO donusumleri tetiklemeye baslar */
}

static void on_half(const uint16_t *pairs)
{
    /* Kesme baglami. FreeRTOS API'si cagrilmaz; yalniz blok istatistigi ve yuk birikimi. */
    bms_adc_on_block(pairs, BLOCK, s_vrefint_code);

    if (++s_blocks_since_vrefint >= BMS_VREFINT_EVERY_N_BLOCKS) {
        s_blocks_since_vrefint = 0;
        HAL_ADCEx_InjectedStart_IT(&hadc1);   /* sonuc HAL_ADCEx_InjectedConvCpltCallback'te */
    }
}

void HAL_ADC_ConvHalfCpltCallback(ADC_HandleTypeDef *hadc)
{
    if (hadc->Instance == ADC1) {
        on_half(&s_dma[0]);              /* ilk yari doldu; DMA ikinci yariya yaziyor */
    }
}

void HAL_ADC_ConvCpltCallback(ADC_HandleTypeDef *hadc)
{
    if (hadc->Instance == ADC1) {
        on_half(&s_dma[2u * BLOCK]);     /* ikinci yari doldu; DMA basa dondu */
    }
}

void HAL_ADCEx_InjectedConvCpltCallback(ADC_HandleTypeDef *hadc)
{
    if (hadc->Instance == ADC1) {
        s_vrefint_code = (uint16_t)HAL_ADCEx_InjectedGetValue(hadc, ADC_INJECTED_RANK_1);
    }
}

void HAL_ADC_ErrorCallback(ADC_HandleTypeDef *hadc)
{
    /* Tasma (OVR): DMA zamaninda okuyamadi. Olcum gorevi yeni blok goremeyecek; koruma bunu
     * "olcum bayat" hatasi olarak ele almali (alistirma: ders 03). */
    (void)hadc;
}
