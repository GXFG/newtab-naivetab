<script setup lang="ts">
/**
 * ClockPresetThumb — 预设配色的迷你表盘（仅设置面板）。
 * 固定 10:10 姿态：表达「这套配色长什么样」，不是「现在几点」。不做表壳渐变，
 * 缩略图尺寸下看不出金属感，一条半透明描边足够交代边界。
 */
import type { AnalogPalette } from '@/newtab/widgets/clockAnalog/types'

withDefaults(
  defineProps<{
    palette: AnalogPalette
    size?: number
  }>(),
  { size: 56 },
)

/** 12 个刻度，从 12 点方向每 30° 一根 */
const ticks = Array.from({ length: 12 }, (_, index) => index * 30)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="-50 -50 100 100"
    aria-hidden="true"
    class="clockPresetThumb"
  >
    <circle
      cx="0"
      cy="0"
      r="44"
      :fill="palette.dial"
      :stroke="palette.mark"
      stroke-opacity="0.28"
      stroke-width="2"
    />

    <g :fill="palette.mark">
      <rect
        v-for="angle in ticks"
        :key="angle"
        x="-1"
        y="-41"
        width="2"
        height="6"
        rx="1"
        :transform="`rotate(${angle})`"
      />
    </g>

    <line
      x1="0"
      y1="4"
      x2="0"
      y2="-24"
      :stroke="palette.hand"
      stroke-width="4.5"
      stroke-linecap="round"
      transform="rotate(-60)"
    />
    <line
      x1="0"
      y1="4"
      x2="0"
      y2="-33"
      :stroke="palette.hand"
      stroke-width="3.4"
      stroke-linecap="round"
      transform="rotate(60)"
    />
    <line
      x1="0"
      y1="8"
      x2="0"
      y2="-37"
      :stroke="palette.second"
      stroke-width="2"
      stroke-linecap="round"
      transform="rotate(210)"
    />
    <circle
      cx="0"
      cy="0"
      r="2.4"
      :fill="palette.second"
    />
  </svg>
</template>
