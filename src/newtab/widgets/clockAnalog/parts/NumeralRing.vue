<script setup lang="ts">
/**
 * NumeralRing — 数字刻度环：12 个数字均分在同心圆上。
 * 定位三步：转到钟点方向 → 沿半径推出 → 反向转正（少最后一步数字会跟着倾斜）。
 * 字号是 SVG 用户单位，随 viewBox 缩放，7 ≈ 直径的 7%。
 */
import { SYSTEM_FONT_STACK } from '@/logic/constants/fonts'

const props = withDefaults(
  defineProps<{
    radius: number
    size: number
    color: string
    fontFamily?: string
    variant?: 'arabic' | 'roman'
  }>(),
  { fontFamily: undefined, variant: 'arabic' },
)

/**
 * 罗马数字。**4 用 IIII 而不是 IV**——钟表业惯例（watchmaker's four），写 IV 会显得外行。
 * 索引 0 对应 12 点，所以首项是 XII。
 */
const ROMAN_LABELS = [
  'XII',
  'I',
  'II',
  'III',
  'IIII',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
]

/**
 * 字体解析。`system` 是配置里的占位值，换成真正的系统字体栈（Mac 落 SF、Windows 落 Segoe UI）。
 * 罗马数字单独用衬线栈：它的字形本是碑刻衬线体，无衬线的 III 会和刻度分不开。
 */
const SERIF_FONT_STACK =
  '"New York", Georgia, "Times New Roman", "Noto Serif", "Songti SC", serif'

const resolvedFontFamily = computed(() => {
  const family = props.fontFamily
  const useSystem = !family || family === 'system'

  if (props.variant === 'roman') {
    // 用户明确选了非 system 字体时尊重它（可能是他喜欢的衬线体），否则用衬线栈
    return useSystem ? SERIF_FONT_STACK : `${family}, ${SERIF_FONT_STACK}`
  }
  return useSystem ? SYSTEM_FONT_STACK : `${family}, ${SYSTEM_FONT_STACK}`
})

/**
 * 罗马数字宽窄差大，单独降一档字号：默认半径 29.75 时相邻间距约 15.4，
 * 字号 7 的 VIII 宽约 17 会压到邻居，×0.85 后约 14.5 才贴得住。
 */
const ROMAN_SIZE_SCALE = 0.85

const effectiveSize = computed(() =>
  props.variant === 'roman' ? props.size * ROMAN_SIZE_SCALE : props.size,
)

const numerals = computed(() =>
  Array.from({ length: 12 }, (_, index) => {
    const angle = index * 30
    return {
      label:
        props.variant === 'roman'
          ? ROMAN_LABELS[index]
          : String(index === 0 ? 12 : index),
      transform: `rotate(${angle}) translate(0 ${-props.radius}) rotate(${-angle})`,
    }
  }),
)
</script>

<template>
  <g class="clockAnalog__numerals">
    <text
      v-for="(numeral, index) in numerals"
      :key="index"
      class="clockAnalog__numeral"
      x="0"
      y="0"
      :transform="numeral.transform"
      text-anchor="middle"
      dominant-baseline="central"
      :fill="color"
      :style="{
        fontFamily: resolvedFontFamily,
        fontSize: `${effectiveSize}px`,
      }"
      >{{ numeral.label }}</text
    >
  </g>
</template>
