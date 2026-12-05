/**
 * @module clockAnalog/presets
 * @description 表盘配色预设：**每套只有一组颜色**，选中时只写当前主题那一档，
 *   另一个主题保留原配色（与键盘主题同一心智模型）。选中态不持久化，靠颜色比对。
 * @consumers config.ts（出厂默认值）、AnalogSetting.vue（选择器）
 * @pitfalls
 *   - 预设必须过对比度测试：刻度/指针/秒针 3:1（图形），数字 4.5:1（文本）
 *   - 颜色格式必须与 ColorPicker 一致（rgba），否则选中态永远匹配不上
 */
import type { AnalogPalette } from './types'

export interface ClockPreset {
  id: string
  labelKey: string
  colors: AnalogPalette
}

export const CLOCK_PRESETS: ClockPreset[] = [
  {
    id: 'classic',
    labelKey: 'clock.presets.classic',
    colors: {
      dial: 'rgba(251, 251, 248, 1)',
      mark: 'rgba(28, 28, 30, 1)',
      hand: 'rgba(28, 28, 30, 1)',
      second: 'rgba(216, 52, 43, 1)',
      text: 'rgba(28, 28, 30, 1)',
    },
  },
  {
    id: 'paper',
    labelKey: 'clock.presets.paper',
    colors: {
      dial: 'rgba(245, 239, 227, 1)',
      mark: 'rgba(74, 64, 52, 1)',
      hand: 'rgba(46, 40, 32, 1)',
      second: 'rgba(184, 68, 43, 1)',
      text: 'rgba(74, 64, 52, 1)',
    },
  },
  {
    id: 'mist',
    labelKey: 'clock.presets.mist',
    colors: {
      dial: 'rgba(237, 238, 240, 1)',
      mark: 'rgba(96, 100, 107, 1)',
      hand: 'rgba(50, 54, 60, 1)',
      second: 'rgba(217, 83, 79, 1)',
      text: 'rgba(70, 74, 80, 1)',
    },
  },
  {
    id: 'ink',
    labelKey: 'clock.presets.ink',
    colors: {
      dial: 'rgba(22, 22, 26, 1)',
      mark: 'rgba(232, 232, 236, 1)',
      hand: 'rgba(242, 242, 245, 1)',
      second: 'rgba(255, 69, 58, 1)',
      text: 'rgba(236, 236, 240, 1)',
    },
  },
  {
    id: 'navy',
    labelKey: 'clock.presets.navy',
    colors: {
      dial: 'rgba(22, 35, 58, 1)',
      mark: 'rgba(207, 224, 245, 1)',
      hand: 'rgba(228, 239, 252, 1)',
      second: 'rgba(255, 107, 90, 1)',
      text: 'rgba(222, 234, 250, 1)',
    },
  },
  {
    id: 'forest',
    labelKey: 'clock.presets.forest',
    colors: {
      dial: 'rgba(27, 42, 34, 1)',
      mark: 'rgba(214, 228, 217, 1)',
      hand: 'rgba(232, 241, 234, 1)',
      second: 'rgba(232, 137, 74, 1)',
      text: 'rgba(224, 236, 227, 1)',
    },
  },
]

/** 按 id 取预设；id 失效时回退到第一套，避免配置里留下已删除的预设导致空值 */
export const getPreset = (id: string): ClockPreset =>
  CLOCK_PRESETS.find((preset) => preset.id === id) ?? CLOCK_PRESETS[0]

const sameColors = (a: AnalogPalette, b: AnalogPalette): boolean =>
  a.dial === b.dial &&
  a.mark === b.mark &&
  a.hand === b.hand &&
  a.second === b.second &&
  a.text === b.text

/** 找出与当前主题那一档完全匹配的预设；微调过则返回 null */
export const matchPresetId = (palette: AnalogPalette): string | null => {
  const hit = CLOCK_PRESETS.find((preset) => sameColors(preset.colors, palette))
  return hit?.id ?? null
}

/**
 * 出厂默认配色：浅色「经典白」+ 深色「墨黑」。属于出厂设置而非预设（数组配置必须
 * 两个元素）。必须展开成新对象：共享引用会被就地改动污染预设，也会让
 * `matchPresetId(DEFAULT_CLOCK_PALETTE.x)` 变成自反断言。
 */
export const DEFAULT_CLOCK_PALETTE = {
  light: { ...getPreset('classic').colors },
  dark: { ...getPreset('ink').colors },
}
