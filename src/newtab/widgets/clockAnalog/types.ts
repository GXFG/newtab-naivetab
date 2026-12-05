/**
 * @module clockAnalog/types
 * @description 宿主与表盘（ClockDial.vue）之间的契约。ClockDial 不读 localConfig：
 *   颜色走 palette、部件显隐走布尔字段、几何走自己的 spec，单位一律是 viewBox 单位。
 * @consumers ClockDial.vue、parts/*、index.vue、presets.ts
 */

/** 三针角度（度，0 指向 12 点，顺时针） */
export interface AnalogHandAngles {
  hour: number
  minute: number
  second: number
}

/** 每根针当前是否允许播放过渡动画 */
export interface AnalogHandTransition {
  hour: boolean
  minute: boolean
  second: boolean
}

/** 已按当前主题解析好的颜色 */
export interface AnalogPalette {
  /** 盘面底色 */
  dial: string
  /** 刻度与数字 */
  mark: string
  /** 时针 / 分针 */
  hand: string
  /** 秒针 */
  second: string
  /** 数字刻度上的文字。深盘必须配浅字，所以它属于配色而不是字体设置 */
  text: string
}

/** 数字刻度形态。枚举而非「开关 + 形态」，避免出现「关闭 + 罗马」这种无意义组合 */
export type TNumberScaleMode = 'none' | 'arabic' | 'roman'

/**
 * 数字刻度。`radiusPercent` 占**刻度内缘**的比例（按盘面半径算会压住刻度），
 * 字号是 viewBox 单位而非屏幕像素；颜色走 `palette.text`，随配色一起换。
 */
export interface AnalogNumberScale {
  mode: TNumberScaleMode
  /** 数字圆心距圆心的位置，占「刻度内缘」的百分比 */
  radiusPercent: number
  /** 字号，viewBox 单位（7 ≈ 7% 表盘直径） */
  fontSize: number
  fontFamily: string
}

/** 表壳材质：只决定色相，光泽见 `TCaseFinish`（两个维度正交） */
export type TCaseStyle = 'auto' | 'silver' | 'steel' | 'gold' | 'graphite'

/** 表面处理：决定三段明暗的跨度与顶部高光强度（抛光 > 拉丝 > 哑光） */
export type TCaseFinish = 'polished' | 'brushed' | 'matte'

/** 表圈纹样：刻线与纹理画在同一环带上，是同一维度的互斥选项 */
export type TBezelPattern = 'none' | 'ticks' | 'coin' | 'fluted'

/** 盘面刻度密度：60 格分钟刻度（整点加长）/ 12 个整点刻度 */
export type TTickDensity = 'minutes' | 'hours'

/** 宿主 → 表盘 的完整契约 */
export interface ClockDialProps {
  hands: AnalogHandAngles
  handTransition: AnalogHandTransition
  palette: AnalogPalette
  /** 显示秒针。关闭时中心帽改用指针色，否则中心会空一块 */
  showSecondHand: boolean
  numberScale: AnalogNumberScale
  tickDensity: TTickDensity
  caseStyle: TCaseStyle
  caseFinish: TCaseFinish
  bezelPattern: TBezelPattern
  /** 是否绘制表圈。关闭后只剩盘面与一圈细边，材质/宽度/刻线全部失效 */
  showBezel: boolean
  /**
   * 表圈宽度百分比（0-100）：外圈直径 = 盘面直径 × (1 + n/100)。
   * 内缘固定 43.15，加宽只推外缘；向内加宽会压住盘面 43.5。
   * 关闭表圈时该值不参与 viewBox 计算。
   */
  bezelWidth: number
}

/**
 * 刻度组几何（parts/TickRing 的输入）：`radius` 是外缘距圆心，`length` 由外缘向内量。
 * `radius` 必填——没有安全默认值（早先的 46 兜底比盘面 43.5 还大，会画到表圈外）。
 */
export interface AnalogTickSpec {
  length: number
  width: number
  radius: number
}

/** 指针的几何描述（parts/ClockHand 的输入） */
export interface AnalogHandSpec {
  /** 从圆心到尖端的长度 */
  length: number
  width: number
  /** 圆心另一侧的配重长度 */
  tail?: number
  cap?: 'round' | 'butt' | 'square'
}
