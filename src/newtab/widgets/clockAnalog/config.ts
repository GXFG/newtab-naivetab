import { DEFAULT_CLOCK_PALETTE } from './presets'
import type {
  TBezelPattern,
  TCaseFinish,
  TCaseStyle,
  TNumberScaleMode,
  TTickDensity,
} from './types'

/** 五个随主题分档的颜色字段名，宿主取档与面板写档共用（新增配色只改这里） */
export type TClockColorField =
  | 'dialColor'
  | 'markColor'
  | 'handColor'
  | 'secondColor'
  | 'numberScaleFontColor'

export const WIDGET_CODE = 'clockAnalog'

export const SCALABLE_FIELDS = {
  width: { min: 100, max: 500 },
}

/**
 * 数字刻度可调区间，面板与宿主共用（避免「滑块能拖、渲染兜不住」）。FontField 通用
 * 区间是 5~1000（px 口径），套到 viewBox 单位上会叠成一团。
 * 上限 10：默认位置间距约 15.4、双位数宽约 1.1 × 字号，10 号还剩约 4 单位余量。
 */
export const NUMBER_SCALE_FONT_SIZE = { min: 4, max: 10 }

/** 数字位置：占刻度内缘的百分比。50 靠内、95 贴刻度 */
export const NUMBER_SCALE_RADIUS = { min: 50, max: 95 }

/**
 * 表圈宽度区间：外圈直径相对盘面直径的膨胀比例。0 只剩一圈细边（彻底关掉用开关）、
 * 100 时外径翻倍。面板滑块与表盘的渲染钳制共用，避免「滑块能拖、渲染兜不住」。
 */
export const BEZEL_WIDTH = { min: 0, max: 100 }

export const WIDGET_CONFIG = {
  enabled: false,
  layout: {
    xOffsetKey: 'left',
    xOffsetValue: 50,
    xTranslateValue: -50,
    yOffsetKey: 'top',
    yOffsetValue: 25,
    yTranslateValue: 0,
  },
  width: 150,
  // 以下字段共享给整块表盘，没有「按样式分支」的设置
  showSecondHand: true,
  /** 盘面刻度密度：60 格 / 12 格 */
  tickDensity: 'minutes' as TTickDensity,
  /** 表壳材质：auto 按盘面明暗选，其余强制指定 */
  caseStyle: 'auto' as TCaseStyle,
  /** 表面处理：三段明暗的跨度与高光强度 */
  caseFinish: 'polished' as TCaseFinish,
  /** 表圈纹样：光滑 / 刻线 / 硬币纹 / 齿轮纹 */
  bezelPattern: 'ticks' as TBezelPattern,
  /** 关闭后材质、宽度、纹样三项全部失效 */
  showBezel: false,
  /** 表圈宽度百分比：0-100，外圈直径相对盘面的膨胀比例 */
  bezelWidth: 15,
  /** 数字刻度形态：不显示 / 阿拉伯 / 罗马 */
  numberScaleMode: 'arabic' as TNumberScaleMode,
  /** 数字圆心位置，占刻度内缘的百分比 */
  numberScaleRadius: 85,
  /** 字体占位值：'system' 在表盘里解析成系统字体栈 */
  numberScaleFontFamily: 'system',
  /** 字号，viewBox 单位（7 ≈ 直径的 7%，不是 px）；区间见 NUMBER_SCALE_FONT_SIZE */
  numberScaleFontSize: 7,
  // 颜色随配色走（深盘配浅字）；数组 [浅色, 深色]，预设只改当前档
  numberScaleFontColor: [
    DEFAULT_CLOCK_PALETTE.light.text,
    DEFAULT_CLOCK_PALETTE.dark.text,
  ],
  // 出厂配色「经典白 / 墨黑」，其余配色字段同此结构
  dialColor: [
    DEFAULT_CLOCK_PALETTE.light.dial,
    DEFAULT_CLOCK_PALETTE.dark.dial,
  ],
  markColor: [
    DEFAULT_CLOCK_PALETTE.light.mark,
    DEFAULT_CLOCK_PALETTE.dark.mark,
  ],
  handColor: [
    DEFAULT_CLOCK_PALETTE.light.hand,
    DEFAULT_CLOCK_PALETTE.dark.hand,
  ],
  secondColor: [
    DEFAULT_CLOCK_PALETTE.light.second,
    DEFAULT_CLOCK_PALETTE.dark.second,
  ],
}

export type TWidgetConfig = typeof WIDGET_CONFIG
