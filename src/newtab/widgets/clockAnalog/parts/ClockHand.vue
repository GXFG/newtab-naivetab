<script setup lang="ts">
/**
 * ClockHand — 指针：`length` 是圆心到尖端，`tail` 是反方向的配重。
 * 旋转用 inline style 的 rotate()，因为 viewBox 原点就是表心，绕 (0,0) 天然正确。
 * 过渡曲线由 ClockDial 通过 CSS 变量下发，基元不知道宿主的视觉细节。
 */
import type { AnalogHandSpec } from '../types'

const props = withDefaults(
  defineProps<
    AnalogHandSpec & {
      deg: number
      color: string
      /** 是否允许播放过渡；回绕（360°→0°）时由宿主置 false */
      animate?: boolean
      /** 描边色：浅色外描边让针在深盘上也看得清（两层线宽差实现） */
      outline?: string
      /** 描边总增量（两侧合计），最终外圈宽度 = width + outlineWidth */
      outlineWidth?: number
    }
  >(),
  {
    tail: 0,
    cap: 'round',
    animate: true,
    outline: undefined,
    outlineWidth: 1.2,
  },
)

const handStyle = computed(() => ({
  transform: `rotate(${props.deg}deg)`,
}))
</script>

<template>
  <g
    class="clockAnalog__hand"
    :class="{ 'clockAnalog__hand--still': !animate }"
    :style="handStyle"
  >
    <line
      v-if="outline"
      x1="0"
      :y1="tail"
      x2="0"
      :y2="-length"
      :stroke="outline"
      :stroke-width="width + outlineWidth"
      :stroke-linecap="cap"
    />
    <line
      x1="0"
      :y1="tail"
      x2="0"
      :y2="-length"
      :stroke="color"
      :stroke-width="width"
      :stroke-linecap="cap"
    />
  </g>
</template>

<style>
/* 不写 scoped，用 #clockAnalog 前缀做作用域（同 ClockDial 的说明）。 */
#clockAnalog .clockAnalog__hand {
  transition: transform var(--nt-ca-hand-duration, 0.3s)
    var(--nt-ca-hand-ease, ease);
}

#clockAnalog .clockAnalog__hand--still {
  transition: none;
}
</style>
