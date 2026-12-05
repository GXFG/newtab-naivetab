<script setup lang="ts">
/**
 * TickRing — 刻度环：按 `count` 均分 360°，每 `majorEvery` 个用长刻度。
 * 用 rect 而不是 line：宽度与半径方向正交，圆头由 rx 控制，不受极细线的
 * stroke-linecap 差异影响。深浅两级用 fill-opacity 而非 color-mix（兼容性）。
 */
import { getTickAngle } from '../geometry'
import type { AnalogTickSpec } from '../types'

const props = withDefaults(
  defineProps<{
    count: number
    major: AnalogTickSpec
    minor?: AnalogTickSpec
    /** 每几个刻度算一次长刻度，默认 5 */
    majorEvery?: number
    color: string
    majorColor?: string
    minorColor?: string
    /** 长/短刻度的不透明度，用于做出「整点深、分点浅」的层次 */
    majorOpacity?: number
    minorOpacity?: number
    /** round 时给 rect 加满圆角，视觉上等同圆头线 */
    cap?: 'round' | 'butt'
  }>(),
  {
    // 显式给 undefined：可选对象 prop 不声明默认值时会触发 vue/require-default-prop
    minor: undefined,
    majorEvery: 5,
    majorColor: undefined,
    minorColor: undefined,
    majorOpacity: 1,
    minorOpacity: 1,
    cap: 'butt',
  },
)

const ticks = computed(() => {
  const minorSpec = props.minor ?? props.major
  const items: Array<{
    angle: number
    radius: number
    length: number
    width: number
    color: string
    opacity: number
  }> = []

  for (let i = 0; i < props.count; i++) {
    const isMajor = i % props.majorEvery === 0
    const spec = isMajor ? props.major : minorSpec
    items.push({
      angle: getTickAngle(i, props.count),
      radius: spec.radius,
      length: spec.length,
      width: spec.width,
      color: isMajor
        ? (props.majorColor ?? props.color)
        : (props.minorColor ?? props.color),
      opacity: isMajor ? props.majorOpacity : props.minorOpacity,
    })
  }

  return items
})
</script>

<template>
  <g class="clockAnalog__ticks">
    <g
      v-for="(tick, index) in ticks"
      :key="index"
      :transform="`rotate(${tick.angle})`"
    >
      <rect
        class="clockAnalog__tick"
        :x="-tick.width / 2"
        :y="-tick.radius"
        :width="tick.width"
        :height="tick.length"
        :rx="cap === 'round' ? tick.width / 2 : 0"
        :fill="tick.color"
        :fill-opacity="tick.opacity"
      />
    </g>
  </g>
</template>
