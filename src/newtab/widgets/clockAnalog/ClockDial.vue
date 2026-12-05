<script setup lang="ts">
/**
 * ClockDial — 表盘绘制（原 5 层 PNG 改为矢量）。只管「这块表长什么样」：
 * 几何 spec、由配色派生表壳、指针曲线；骨架由 parts/ 拼装。
 * 渐变 id 必须用 useId()——SVG id 是全局的，写死会让同页两个实例串色。
 */
import { isDarkColor, mixColor } from './color'
import { BEZEL_WIDTH, WIDGET_CONFIG } from './config'
import type {
  AnalogTickSpec,
  ClockDialProps,
  TCaseFinish,
  TCaseStyle,
} from './types'
import TickRing from './parts/TickRing.vue'
import NumeralRing from './parts/NumeralRing.vue'
import ClockHand from './parts/ClockHand.vue'

const props = defineProps<ClockDialProps>()

const uid = useId()
const bezelId = `nt-ca-bezel-${uid}`
const shadeId = `nt-ca-shade-${uid}`

type TResolvedCase = Exclude<TCaseStyle, 'auto'>

/**
 * 表壳材质基色：只决定色相，光泽由表面处理决定（同一块银可抛光也可拉丝）。
 */
const CASE_MATERIALS: Record<TResolvedCase, string> = {
  silver: '#d3d7db',
  steel: '#949aa2',
  gold: '#d6b477',
  graphite: '#3f434a',
}

/**
 * 表面处理：三段明暗跨度 + 顶部高光。抛光跨度大、高光窄而亮；拉丝居中；
 * 哑光几乎无渐变。不画真实拉丝纹理——150px 表盘上极密细线会摩尔纹。
 */
const CASE_FINISHES: Record<
  TCaseFinish,
  { lighten: number; darken: number; highlight: number; highlightWidth: number }
> = {
  polished: {
    lighten: 0.45,
    darken: 0.42,
    highlight: 0.6,
    highlightWidth: 0.8,
  },
  brushed: { lighten: 0.2, darken: 0.22, highlight: 0.18, highlightWidth: 1.6 },
  matte: { lighten: 0.04, darken: 0.06, highlight: 0.02, highlightWidth: 2.2 },
}

/**
 * `auto` 跟**盘面明暗**走，不跟系统主题——否则深盘预设会配到银灰表壳。
 * 枚举值先验白名单：脏字符串会让 `CASE_MATERIALS[坏值]` 得到 undefined，
 * 传进 mixColor 就在 parseColor 里炸掉整块表盘；落空按 auto 处理。
 */
const resolvedCase = computed<TResolvedCase>(() => {
  const style = props.caseStyle
  if (style !== 'auto' && Object.hasOwn(CASE_MATERIALS, style)) return style
  return isDarkColor(props.palette.dial) ? 'graphite' : 'silver'
})

const caseFinishSpec = computed(() =>
  Object.hasOwn(CASE_FINISHES, props.caseFinish)
    ? CASE_FINISHES[props.caseFinish]
    : CASE_FINISHES.polished,
)

const shellStops = computed(() => {
  const base = CASE_MATERIALS[resolvedCase.value]
  const finish = caseFinishSpec.value
  return [
    mixColor(base, 'white', finish.lighten),
    base,
    mixColor(base, 'black', finish.darken),
  ]
})

/** 无表圈时的盘面收口线：深盘用浅线、浅盘用暗线，否则整块盘会融进背景 */
const dialEdgeColor = computed(() =>
  isDarkColor(props.palette.dial)
    ? 'rgba(255, 255, 255, 0.2)'
    : 'rgba(0, 0, 0, 0.16)',
)

const spec = {
  dial: { radius: 43.5 },
  /** 12 格时刻度更长更细——只剩 12 根，和 60 格一样短会显得孤零零 */
  ticks: {
    minutes: {
      major: { length: 5.5, width: 1.7, radius: 40.5 },
      minor: { length: 3.5, width: 0.9, radius: 40.5 },
    },
    hours: {
      major: { length: 8, width: 1.5, radius: 40.5 },
    },
  },
  hands: {
    hour: { length: 23, width: 4.2, tail: 3.5 },
    minute: { length: 33, width: 3.2, tail: 4 },
    second: { length: 38, width: 1.6, tail: 10 },
  },
  capRadius: 1.9,
}

/**
 * 表圈三层几何：真实表壳截面有台阶——外倒角朝天（最亮）、主体承光（渐变）、
 * 内斜面向下（最暗）。单环 + 渐变缺这道明暗断裂，观感像塑料圈。
 * 内缘固定、加宽只推外缘，三层按 12% / 24% / 余量分配；内缘比盘面半径小 0.35，
 * 压住盘边，否则表壳与盘面之间会露出一圈缝。
 */
const BEZEL_INNER_RADIUS = spec.dial.radius - 0.35

/**
 * 表圈几何。宽度百分比是「外圈直径相对盘面直径的膨胀比例」——100% 时外圈直径是
 * 盘面的两倍，盘面只占表盘面积的 1/4。
 */
const bezel = computed(() => {
  // 非有限数（脏配置）退回出厂值；viewBox 由这条链派生，NaN 会渲染成 viewBox="NaN" 白屏
  const percent = Number.isFinite(props.bezelWidth)
    ? Math.min(BEZEL_WIDTH.max, Math.max(BEZEL_WIDTH.min, props.bezelWidth))
    : WIDGET_CONFIG.bezelWidth
  // 外圈单边宽度 = 盘面半径 × 比例（直径 × 比例 ÷ 2 约掉 2）。
  // 下限 1.2 保证 0% 时仍看得见（要彻底关掉用开关）
  const total = Math.max(1.2, spec.dial.radius * (percent / 100))
  // 三层按固定比例分配，不做上下限钳制——比例恒定，任何 total 都不会出现负值。
  const chamferWidth = total * 0.12
  const outerWidth = total * 0.24
  const bodyWidth = total - chamferWidth - outerWidth

  return {
    chamfer: {
      radius: BEZEL_INNER_RADIUS + chamferWidth / 2,
      width: chamferWidth,
    },
    body: {
      radius: BEZEL_INNER_RADIUS + chamferWidth + bodyWidth / 2,
      width: bodyWidth,
    },
    outer: {
      radius: BEZEL_INNER_RADIUS + total - outerWidth / 2,
      width: outerWidth,
    },
  }
})

/**
 * viewBox 跟着表圈外缘走：大表圈时画布外扩、等比缩小，盘面相对变小（厚表圈的观感）。
 * 关表圈时必须回到 50——bezelWidth 是持久化的，缩小的盘面在面板里已无从修复。
 */
const viewBoxExtent = computed(() =>
  props.showBezel
    ? Math.max(50, bezel.value.outer.radius + bezel.value.outer.width / 2 + 0.5)
    : 50,
)
const viewBox = computed(() => {
  const v = viewBoxExtent.value
  return `-${v} -${v} ${v * 2} ${v * 2}`
})

/**
 * 表圈纹样。刻线与纹理画在同一环带上，用一组 marks 统一生成（不是两套渲染）；
 * 半径跟着表圈宽度走，否则宽表圈上纹样会飘在环带中间。
 */
interface BezelMark {
  angle: number
  d: string
  fill: string
}

/**
 * 这里不校验枚举脏值：未知纹样落不进任何分支，返回空数组，与 `none` 同效，
 * 也不会产生非法属性。需要查表的 caseStyle / caseFinish 才做白名单。
 */
const bezelPatternMarks = computed<BezelMark[]>(() => {
  const pattern = props.bezelPattern
  if (pattern === 'none') return []

  // 只画在主体环内：跨到倒角/斜面上时同一根刻线落在三种明暗上，对比度会碎
  const outer = bezel.value.body.radius + bezel.value.body.width / 2 - 0.18
  const inner = bezel.value.body.radius - bezel.value.body.width / 2 + 0.18
  const height = outer - inner
  const marks: BezelMark[] = []

  if (pattern === 'ticks') {
    // 凹槽 = 暗槽 + 右侧亮边：单线只有 0.4 单位宽、不到 0.7px，小尺寸必然看不见
    // 起点必须是 -outer（y 向下为正），反过来写会画进盘面
    const grooveD = `M -0.38 ${-outer} h 0.56 v ${height} h -0.56 Z`
    const edgeD = `M 0.16 ${-outer} h 0.26 v ${height} h -0.26 Z`
    for (let i = 0; i < 12; i++) {
      marks.push({ angle: i * 30, d: grooveD, fill: 'rgba(0, 0, 0, 0.34)' })
      marks.push({ angle: i * 30, d: edgeD, fill: 'rgba(255, 255, 255, 0.65)' })
    }
  } else if (pattern === 'coin') {
    // 硬币纹：60 组「暗槽 + 亮脊」，亮脊比暗槽窄一半，错开半个刻度
    const grooveD = `M -0.35 ${-outer} h 0.7 v ${height} h -0.7 Z`
    const ridgeD = `M -0.14 ${-outer} h 0.28 v ${height} h -0.28 Z`
    for (let i = 0; i < 60; i++) {
      marks.push({ angle: i * 6, d: grooveD, fill: 'rgba(0, 0, 0, 0.12)' })
      marks.push({
        angle: i * 6 + 3,
        d: ridgeD,
        fill: 'rgba(255, 255, 255, 0.4)',
      })
    }
  } else if (pattern === 'fluted') {
    // 齿轮纹：60 个梯形凹槽，明暗交替，宽度从外缘 0.25 放大到内缘 1.1
    const d = `M -1.1 ${-inner} L -0.25 ${-outer} L 0.25 ${-outer} L 1.1 ${-inner} Z`
    for (let i = 0; i < 60; i++) {
      marks.push({
        angle: i * 6,
        d,
        fill: i % 2 === 0 ? 'rgba(255, 255, 255, 0.42)' : 'rgba(0, 0, 0, 0.22)',
      })
    }
  }

  return marks
})

/** 拟物手感：指针到位后有明显回弹，这是原设计的标志性曲线 */
const dialStyle = {
  '--nt-ca-hand-duration': '0.3s',
  '--nt-ca-hand-ease': 'cubic-bezier(0.4, 2.08, 0.55, 0.44)',
}

/**
 * 表壳顶部高光弧：真实抛光表壳会反射上方光源，形成一条比底色亮的窄弧。
 * 这是「金属」与「塑料」的分界——渐变只给整体明暗，缺这道方向性反射。
 */
const caseHighlightPath = computed(() => {
  // 落在倒角与主体交界的受光带
  const radius = bezel.value.outer.radius - 0.5
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180
    return `${(radius * Math.cos(rad)).toFixed(2)} ${(radius * Math.sin(rad)).toFixed(2)}`
  }
  // 210° → 330°：从左上绕到右上，覆盖上半圈
  return `M ${point(210)} A ${radius} ${radius} 0 0 1 ${point(330)}`
})

const tickSpec = computed<{ major: AnalogTickSpec; minor?: AnalogTickSpec }>(
  () =>
    props.tickDensity === 'hours'
      ? { major: spec.ticks.hours.major }
      : spec.ticks.minutes,
)

/**
 * 数字半径 = `radiusPercent` × 刻度内缘（默认 35），不是盘面半径：
 * 按 43.5 算会得到约 37，数字压住刻度。12 格模式内缘 32.5，数字跟着更靠内。
 */
const numeralRadius = computed(() => {
  const { major } = tickSpec.value
  const innerTickRadius = major.radius - major.length
  return (props.numberScale.radiusPercent / 100) * innerTickRadius
})
</script>

<template>
  <!-- aria-hidden 是刻意的：盘面内有 12 个数字 + 最多 120 条路径，不隐藏的话
       读屏会逐个念出来。同类时间 widget 也都没有 role，真要支持应在 widget 层
       （index.vue）统一给出可读时间文本再一起改。 -->
  <svg
    class="clockAnalog__dial"
    :viewBox="viewBox"
    aria-hidden="true"
    :style="dialStyle"
  >
    <defs>
      <linearGradient
        :id="bezelId"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          offset="0%"
          :stop-color="shellStops[0]"
        />
        <stop
          offset="35%"
          :stop-color="shellStops[1]"
        />
        <stop
          offset="100%"
          :stop-color="shellStops[2]"
        />
      </linearGradient>
      <radialGradient
        :id="shadeId"
        cx="50%"
        cy="40%"
        r="65%"
      >
        <stop
          offset="72%"
          stop-color="#000000"
          stop-opacity="0"
        />
        <stop
          offset="100%"
          stop-color="#000000"
          stop-opacity="0.07"
        />
      </radialGradient>
    </defs>

    <circle
      cx="0"
      cy="0"
      :r="spec.dial.radius"
      :fill="palette.dial"
    />
    <circle
      cx="0"
      cy="0"
      :r="spec.dial.radius"
      :fill="`url(#${shadeId})`"
    />

    <!-- 刻度用 fill-opacity 分两级（整点深、分点浅）。合成后分钟刻度约 1.7:1，
         低于 WCAG 3:1——这是刻意的层次：刻度不承载读数。presets.test.ts 只保证
         「配色本身」达标，别以为渲染结果也满足。 -->
    <TickRing
      :count="tickDensity === 'hours' ? 12 : 60"
      :major="tickSpec.major"
      :minor="tickSpec.minor"
      :major-every="tickDensity === 'hours' ? 1 : 5"
      :color="palette.mark"
      :major-opacity="0.58"
      :minor-opacity="0.26"
      cap="round"
    />

    <!-- 表圈三层 + 刻线。关闭后只留盘面与一圈细边 -->
    <template v-if="showBezel">
      <!-- 外倒角：最亮的一圈。金属边缘朝天，接收最多环境光 -->
      <circle
        cx="0"
        cy="0"
        :r="bezel.outer.radius"
        fill="none"
        :stroke="shellStops[0]"
        :stroke-width="bezel.outer.width"
      />
      <!-- 外缘收口线：亮色表壳在浅色背景上会「飘」，一圈极淡的暗边把轮廓收住 -->
      <circle
        cx="0"
        cy="0"
        :r="bezel.outer.radius + bezel.outer.width / 2"
        fill="none"
        stroke="rgba(0, 0, 0, 0.1)"
        stroke-width="0.5"
      />
      <!-- 表圈主体：承接上下方向的渐变 -->
      <circle
        cx="0"
        cy="0"
        :r="bezel.body.radius"
        fill="none"
        :stroke="`url(#${bezelId})`"
        :stroke-width="bezel.body.width"
      />
      <!-- 顶部高光：强度与宽度由表面处理决定，抛光窄而亮、哑光几乎没有 -->
      <path
        :d="caseHighlightPath"
        fill="none"
        :stroke="`rgba(255, 255, 255, ${caseFinishSpec.highlight})`"
        :stroke-width="caseFinishSpec.highlightWidth"
        stroke-linecap="round"
      />
      <!-- 内斜面：向下沉，比主体暗，靠这道台阶把表圈「立」起来 -->
      <circle
        cx="0"
        cy="0"
        :r="bezel.chamfer.radius"
        fill="none"
        :stroke="shellStops[2]"
        :stroke-width="bezel.chamfer.width"
      />
      <!-- 表圈纹样：刻线与纹理共用一套生成逻辑，一次性铺在主体环上 -->
      <g
        v-for="(mark, index) in bezelPatternMarks"
        :key="index"
        :transform="`rotate(${mark.angle})`"
      >
        <path
          :d="mark.d"
          :fill="mark.fill"
        />
      </g>
      <!-- 表壳压在盘面上的内缘阴影 -->
      <circle
        cx="0"
        cy="0"
        :r="bezel.chamfer.radius - bezel.chamfer.width / 2"
        fill="none"
        stroke="rgba(0, 0, 0, 0.14)"
        stroke-width="1"
      />
    </template>
    <!-- 无表圈：盘面直接收口，只留一条细边区分盘面与背景 -->
    <circle
      v-else
      cx="0"
      cy="0"
      :r="spec.dial.radius"
      fill="none"
      :stroke="dialEdgeColor"
      stroke-width="0.8"
    />

    <NumeralRing
      v-if="numberScale.mode !== 'none'"
      :radius="numeralRadius"
      :size="numberScale.fontSize"
      :color="palette.text"
      :font-family="numberScale.fontFamily"
      :variant="numberScale.mode === 'roman' ? 'roman' : 'arabic'"
    />

    <ClockHand
      :deg="hands.hour"
      v-bind="spec.hands.hour"
      :color="palette.hand"
      :outline="palette.dial"
      :animate="handTransition.hour"
    />
    <ClockHand
      :deg="hands.minute"
      v-bind="spec.hands.minute"
      :color="palette.hand"
      :outline="palette.dial"
      :animate="handTransition.minute"
    />
    <ClockHand
      v-if="showSecondHand"
      :deg="hands.second"
      v-bind="spec.hands.second"
      :color="palette.second"
      :animate="handTransition.second"
    />

    <!-- 秒针关掉时中心帽改用指针色，否则圆心会留一块红色孤点 -->
    <circle
      cx="0"
      cy="0"
      :r="spec.capRadius"
      :fill="showSecondHand ? palette.second : palette.hand"
    />
  </svg>
</template>

<style>
/* 不写 scoped，与本目录其余 widget 一致：用 `#clockAnalog` 做作用域。
   要改成 scoped 就全目录一起改，只改这一个文件只会留下两套写法。 */
#clockAnalog .clockAnalog__dial {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  /* 整块表盘投在壁纸上的阴影，不要下沉到单个元素 */
  filter: drop-shadow(0 1.5px 3px rgba(0, 0, 0, 0.16));
}

#clockAnalog .clockAnalog__dial .clockAnalog__hand {
  filter: drop-shadow(0.4px 0.6px 0.5px rgba(0, 0, 0, 0.32));
}
</style>
