/**
 * @module clockAnalog/color
 * @description 颜色解析与 WCAG 对比度。表壳金属色按**盘面明暗**派生（不跟系统主题），
 *   另供预设配色的对比度测试。只处理不透明颜色；非法输入回退黑色、绝不抛错
 *   （配置可能来自云端或导入的备份）。
 * @consumers ClockDial.vue、__tests__/presets.test.ts
 */

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

const RGBA_RE =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/i
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/**
 * 解析 `rgba(r, g, b, a)` 或 `#rgb` / `#rrggbb`，失败回退黑色（与 SVG 非法 fill 一致）。
 * 入参不一定是字符串：配置来自存储 / 云端 / 备份，只有 mergeState 的「同类型保留」
 * 挡一层；不兜住的话 `.trim()` 会在渲染期抛错。
 */
export const parseColor = (input: string): Rgba => {
  if (typeof input !== 'string') return { r: 0, g: 0, b: 0, a: 1 }
  const value = input.trim()

  const rgbaMatch = value.match(RGBA_RE)
  if (rgbaMatch) {
    return {
      r: Number(rgbaMatch[1]),
      g: Number(rgbaMatch[2]),
      b: Number(rgbaMatch[3]),
      a: rgbaMatch[4] === undefined ? 1 : Number(rgbaMatch[4]),
    }
  }

  const hexMatch = value.match(HEX_RE)
  if (hexMatch) {
    const hex = hexMatch[1]
    const full =
      hex.length === 3
        ? hex
            .split('')
            .map((c) => c + c)
            .join('')
        : hex
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: 1,
    }
  }

  return { r: 0, g: 0, b: 0, a: 1 }
}

/** WCAG 相对亮度（sRGB 线性化后加权） */
export const relativeLuminance = (color: Rgba): number => {
  const channel = (raw: number) => {
    const value = raw / 255
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4)
  }
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  )
}

/** WCAG 对比度，返回 1~21 的比值 */
export const contrastRatio = (a: string, b: string): number => {
  const l1 = relativeLuminance(parseColor(a))
  const l2 = relativeLuminance(parseColor(b))
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (light + 0.05) / (dark + 0.05)
}

/**
 * 判断颜色是否偏暗。阈值 0.4 落在两组预设的亮度间隙里：
 * 「墨黑/深蓝/森林」判深，「经典白/米纸/雾灰」判浅。
 */
export const isDarkColor = (input: string, threshold = 0.4): boolean =>
  relativeLuminance(parseColor(input)) < threshold

/**
 * 把颜色按比例混向白或黑。表壳三段明暗由材质基色派生（材质给色相、
 * 表面处理给混合幅度），不必为每种材质手写三组色值。
 */
export const mixColor = (
  input: string,
  toward: 'white' | 'black',
  amount: number,
): string => {
  const { r, g, b } = parseColor(input)
  const target = toward === 'white' ? 255 : 0
  const mix = (value: number) =>
    Math.round(value + (target - value) * Math.min(1, Math.max(0, amount)))
  return `rgba(${mix(r)}, ${mix(g)}, ${mix(b)}, 1)`
}
