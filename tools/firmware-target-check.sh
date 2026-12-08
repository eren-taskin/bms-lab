#!/usr/bin/env bash
# firmware/core ve firmware/target'i STM32F446RE ve STM32F401RE icin Cortex-M4'e derler (baglamaz).
# Resmi ST HAL, CMSIS ve FreeRTOS kaynaklari sabit surumlerden indirilir. Donanimda calistirmaz:
# yalniz hedef kodunun gercek basliklarla tutarli oldugunu ve cekirdekte double kalmadigini gosterir.
#
# Kullanim: tools/firmware-target-check.sh [onbellek-klasoru]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEPS="${1:-${BMS_FW_DEPS:-$ROOT/.cache/fw-deps}}"
CC="${ARM_CC:-arm-none-eabi-gcc}"

fetch() { # ad url etiket
  local dir="$DEPS/$1"
  if [ ! -d "$dir/.git" ]; then
    git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$3" "$2" "$dir"
  fi
}

mkdir -p "$DEPS"
fetch hal      https://github.com/STMicroelectronics/stm32f4xx-hal-driver.git v1.8.6
fetch device   https://github.com/STMicroelectronics/cmsis-device-f4.git      v2.6.12
fetch core     https://github.com/STMicroelectronics/cmsis-core.git           v5.9.0_20250520
fetch freertos https://github.com/FreeRTOS/FreeRTOS-Kernel.git                V10.6.2

GEN="$(mktemp -d)"
trap 'rm -rf "$GEN"' EXIT
cp "$DEPS/hal/Inc/stm32f4xx_hal_conf_template.h" "$GEN/stm32f4xx_hal_conf.h"

FW="$ROOT/firmware"
COMMON=(-std=c11 -mcpu=cortex-m4 -mthumb -mfpu=fpv4-sp-d16 -mfloat-abi=hard -O2
  -Wall -Wextra -Werror -Wdouble-promotion -ffunction-sections -fdata-sections
  -DUSE_HAL_DRIVER
  -I"$FW/core" -I"$FW/target" -I"$FW/target/check" -I"$GEN"
  -isystem "$DEPS/hal/Inc" -isystem "$DEPS/device/Include" -isystem "$DEPS/core/Include"
  -isystem "$DEPS/freertos/include" -isystem "$DEPS/freertos/portable/GCC/ARM_CM4F")

for mcu in STM32F446xx STM32F401xE; do
  OUT="$GEN/$mcu"
  mkdir -p "$OUT"
  for src in "$FW"/core/*.c "$FW"/target/*.c; do
    "$CC" "${COMMON[@]}" -D"$mcu" -c "$src" -o "$OUT/$(basename "$src" .c).o"
  done
  echo "$mcu: $(ls "$OUT" | wc -l) dosya derlendi"
  arm-none-eabi-size "$OUT"/*.o | tail -n +2 | awk -v m="$mcu" '{t+=$1; d+=$2; b+=$3} END {printf "%s: text %d B, data %d B, bss %d B (baglanmadan, HAL/FreeRTOS haric)\n", m, t, d, b}'
done
