<script setup lang="ts">
/**
 * clockAnalog 宿主：推进时间、维护回绕动画、把配置解析成契约（配色 + 几何，越界值在这里钳制）。
 * 「表盘长什么样」在 ClockDial.vue，两者靠 types.ts 连接。
 */
import { localConfig, localState } from '@/logic/config/state'
import { getStyleField } from '@/logic/store/style'
import WidgetWrap from '../WidgetWrap.vue'
import {
  NUMBER_SCALE_FONT_SIZE,
  NUMBER_SCALE_RADIUS,
  WIDGET_CODE,
  WIDGET_CONFIG,
} from './config'
import ClockDial from './ClockDial.vue'
import { useClockHands } from './useClockHands'
import type { TClockColorField } from './config'
import type { AnalogNumberScale, AnalogPalette } from './types'

const customWidth = getStyleField(WIDGET_CODE, 'width', 'vmin')

const { hands, handTransition } = useClockHands(WIDGET_CODE)

/** 把配置值钳到区间内；非有限数（NaN / 字符串）退回出厂值，避免 SVG 属性变成 NaN */
const clampNumber = (
  value: number,
  range: { min: number; max: number },
  fallback: number,
) =>
  Number.isFinite(value)
    ? Math.min(range.max, Math.max(range.min, value))
    : fallback

/**
 * 颜色是 `[浅色, 深色]`，取当前主题那一档。两种兜底对应真实可达的脏数据：
 * 非数组原样返回（存档被手改成字符串，否则 `[code]` 会退化成取字符）；
 * 缺当前档退回另一档（半截导入，否则 undefined 进 SVG，parseColor 兜不住）。
 */
const resolvedColor = (field: TClockColorField) => {
  const value = localConfig.clockAnalog[field]
  if (!Array.isArray(value)) return value
  return value[localState.value.currAppearanceCode] ?? value[0]
}

const palette = computed<AnalogPalette>(() => ({
  dial: resolvedColor('dialColor'),
  mark: resolvedColor('markColor'),
  hand: resolvedColor('handColor'),
  second: resolvedColor('secondColor'),
  text: resolvedColor('numberScaleFontColor'),
}))

/** 数字刻度：颜色在 palette.text 里，这里只传形态与几何 */
const numberScale = computed<AnalogNumberScale>(() => {
  const { numberScaleRadius, numberScaleFontSize } = localConfig.clockAnalog
  return {
    mode: localConfig.clockAnalog.numberScaleMode,
    // 云端/导入的配置可能越界，钳到与滑块同一组区间；非数值退回出厂值
    radiusPercent: clampNumber(
      numberScaleRadius,
      NUMBER_SCALE_RADIUS,
      WIDGET_CONFIG.numberScaleRadius,
    ),
    fontSize: clampNumber(
      numberScaleFontSize,
      NUMBER_SCALE_FONT_SIZE,
      WIDGET_CONFIG.numberScaleFontSize,
    ),
    fontFamily: localConfig.clockAnalog.numberScaleFontFamily,
  }
})

const clockAnalogStyle = computed(() => ({
  '--nt-ca-custom-width': customWidth.value,
}))
</script>

<template>
  <WidgetWrap :widget-code="WIDGET_CODE">
    <div
      class="clockAnalog__container"
      :style="clockAnalogStyle"
    >
      <div class="clockAnalog__dial-wrap">
        <ClockDial
          :hands="hands"
          :hand-transition="handTransition"
          :palette="palette"
          :show-second-hand="localConfig.clockAnalog.showSecondHand"
          :number-scale="numberScale"
          :tick-density="localConfig.clockAnalog.tickDensity"
          :case-style="localConfig.clockAnalog.caseStyle"
          :case-finish="localConfig.clockAnalog.caseFinish"
          :bezel-pattern="localConfig.clockAnalog.bezelPattern"
          :show-bezel="localConfig.clockAnalog.showBezel"
          :bezel-width="localConfig.clockAnalog.bezelWidth"
        />
      </div>
    </div>
  </WidgetWrap>
</template>

<style>
#clockAnalog {
  user-select: none;
  .clockAnalog__container {
    z-index: var(--nt-z-index);
    position: absolute;
    text-align: center;

    .clockAnalog__dial-wrap {
      position: relative;
      height: var(--nt-ca-custom-width);
      width: var(--nt-ca-custom-width);
    }
  }
}
</style>
