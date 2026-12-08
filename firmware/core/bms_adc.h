/*
 * bms_adc.h - Timer tetiklemeli ADC + DMA olcum zinciri (ara rapor IP11).
 *
 * TIM, ADC1 (akim) ve ADC2 (paket gerilimi) donusumlerini 272,7 kSPS ile ayni anda tetikler.
 * DMA dairesel tampona yazar; tamponun her yarisi bir bloktur (2727 ornek, ~10 ms). Yarim tampon
 * ve tam tampon kesmelerinde bms_adc_on_block() cagrilir: blok istatistikleri hesaplanir, sonuc
 * olcum gorevine birakilir. Islemci her donusumde mesgul edilmez.
 *
 * Tampon duzeni (STM32F4 cift ADC, DMA erisim modu 2): her 32 bit kelime = ADC2 << 16 | ADC1.
 * Cortex-M little-endian oldugu icin 16 bitlik dizi olarak bakinca [i0, v0, i1, v1, ...] olur.
 * Tek ADC'li F401'de tarama modu (sira: akim, gerilim) ayni duzeni verir. SIL de ayni duzende yazar.
 */
#ifndef BMS_ADC_H
#define BMS_ADC_H

#include <stdbool.h>
#include <stdint.h>

#include "bms_types.h"

void bms_adc_init(void);

/*
 * DMA yarim/tam tampon geri cagrisindan cagrilir (hedefte kesme baglaminda).
 * pairs: 2*n kod, [akim, gerilim] ciftleri halinde. vrefint_code: son okunan VREFINT kodu.
 */
void bms_adc_on_block(const uint16_t *pairs, uint16_t n, uint16_t vrefint_code);

/* Son tamamlanan blogu kopyalar. Yeni blok yoksa false. Olcum gorevi cagirir. */
bool bms_adc_take_block(bms_block_t *out);

/*
 * Son cagridan beri kesmede biriken yuk (A*s) ve sifirlar. Yuk kesmede biriktirilir:
 * gorev bir blogu kacirsa bile (ornegin blok 9,999 ms, gorev 10 ms) Coulomb sayimi eksilmez.
 */
float bms_adc_take_charge_as(void);

/* Kod -> fiziksel birim (Denklem 1'in tersi ve bolucu). vdda: VREFINT ile duzeltilmis besleme. */
float bms_adc_code_to_current_a(float code, float vdda_v);
float bms_adc_code_to_pack_v(float code, float vdda_v);
float bms_adc_vdda_from_vrefint(uint16_t vrefint_code);

/* VREFINT'in gercek degeri. Varsayilan BMS_VREFINT_V (tipik); hedef, fabrika kalibrasyonundan
 * (VREFINT_CAL, 3,3 V'ta olculmus kod) hesaplayip bms_app_init'ten sonra cagirir. */
void bms_adc_set_vrefint_v(float vrefint_v);

#endif
