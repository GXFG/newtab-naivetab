/**
 * useKeyboardStyle.test.ts — 键盘布局的尺寸数学（零测试覆盖率的最核心一层）
 *
 * 背景：popup、setting、widget 三处键盘都从这里取样式，任何一处算错都会让
 * 键位整体错位，而且视觉上不像"计算错"，像"布局乱"。这里只测有分支的部分：
 * shell padding 偏移、首行宽度、键帽立体边缘、强调色分组。
 *
 * 口径：
 * - 不 mock 配置：直接改写真实的 localConfig，测的是"配置 → 尺寸"的完整链路。
 * - 数值断言一律用 toBeCloseTo：这类公式天然带浮点尾数，锁死字面量只会
 *   在下次无害重构时变红。
 * - px 模式 + baseSizeOverride，避开视口相关的 vmin 阻尼公式（那是
 *   toCssUnit 的职责，不在这里重复验证）。
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { useKeyboardStyle } from '@/composables/useKeyboardStyle'
import { localConfig } from '@/logic/config/state'

/** 选成能被整除的一组值：padding / keycapSize * baseSize 得到整数，便于读断言 */
const BASE = 50
const KEYCAP_SIZE = 50
const SHELL_PADDING_X = 10
const SHELL_PADDING_Y = 8

/** 从内联 style 串里读回某个 CSS 变量的数值（去掉 px 单位） */
const readVar = (style: string, name: string): number => {
  const match = style.match(new RegExp(`${name}:\\s*(-?[\\d.]+)px`))
  if (!match) throw new Error(`样式串里没有 ${name}：${style}`)
  return Number(match[1])
}

/** 新建一套样式计算器；unit=px 时尺寸不随视口变化 */
const createStyle = () => useKeyboardStyle('px', BASE)

beforeEach(() => {
  const common = localConfig.keyboardCommon
  common.keyboardType = 'key61'
  common.keycapType = 'gmk'
  common.keycapSize = KEYCAP_SIZE
  common.isShellVisible = true
  common.shellHorizontalPadding = SHELL_PADDING_X
  common.shellVerticalPadding = SHELL_PADDING_Y
  common.emphasisKeyOverrides = {}
})

describe('getLayoutKeyStyle 的绝对定位', () => {
  it('外壳可见时把左右/上下 padding 折算成偏移叠加到 left/top', () => {
    const { getLayoutKeyStyle } = createStyle()
    const style = getLayoutKeyStyle({ code: 'Digit1', x: 1, y: 0 })

    // 公式：(padding / keycapSize) * base，px 模式下 base = baseSizeOverride
    expect(readVar(style, 'left')).toBeCloseTo(
      BASE + (SHELL_PADDING_X / KEYCAP_SIZE) * BASE,
    )
    expect(readVar(style, 'top')).toBeCloseTo(
      (SHELL_PADDING_Y / KEYCAP_SIZE) * BASE,
    )
    expect(readVar(style, 'width')).toBeCloseTo(BASE)
    expect(readVar(style, 'height')).toBeCloseTo(BASE)
  })

  it('关掉外壳后不再叠加 padding 偏移，键位贴容器左上角', () => {
    localConfig.keyboardCommon.isShellVisible = false
    const { getLayoutKeyStyle } = createStyle()
    const style = getLayoutKeyStyle({ code: 'Digit1', x: 1, y: 0 })

    expect(readVar(style, 'left')).toBeCloseTo(BASE)
    expect(readVar(style, 'top')).toBeCloseTo(0)
  })

  it('多宽/多高的键按 w/h 倍数换算宽高', () => {
    const { getLayoutKeyStyle } = createStyle()
    const style = getLayoutKeyStyle({ code: 'Tab', x: 0, y: 1, w: 1.5 })

    expect(readVar(style, 'width')).toBeCloseTo(BASE * 1.5)
  })

  it('半高键（笔记本方向键）按高度收缩三道立体边缘，普通键不追加', () => {
    const { getLayoutKeyStyle } = createStyle()
    const compact = getLayoutKeyStyle({ code: 'ArrowUp', x: 0, y: 0, h: 0.5 })

    // 不收缩的话，固定厚度的底部边缘会吃掉整个 0.5u 的键帽
    expect(readVar(compact, '--nt-kb-gmk-top-border')).toBeCloseTo(
      0.03 * 1 * 0.5 * BASE,
    )
    expect(readVar(compact, '--nt-kb-gmk-bot-border')).toBeCloseTo(
      0.03 * 7 * 0.5 * BASE,
    )
    expect(readVar(compact, '--nt-kb-dsa-border')).toBeCloseTo(
      0.18 * 0.5 * BASE,
    )

    const normal = getLayoutKeyStyle({ code: 'Digit1', x: 0, y: 0 })
    expect(normal).not.toContain('--nt-kb-gmk-top-border')
    expect(normal).not.toContain('--nt-kb-dsa-border')
  })
})

describe('getFirstRowWidth 的容器宽度', () => {
  it('等于首行键宽之和 + 两侧 shell padding + 2px 边框补偿', () => {
    const { getFirstRowWidth } = createStyle()

    // key61 首行：Esc 1u + 数字键 11u（含 0 与 -/=）+ Backspace 2u = 15u
    const firstRowUnits = 15
    expect(getFirstRowWidth()).toBeCloseTo(
      firstRowUnits * BASE + SHELL_PADDING_X * 2 + 2,
    )
  })

  it('关掉外壳后只剩首行键宽，不再补 padding 与边框', () => {
    localConfig.keyboardCommon.isShellVisible = false
    const { getFirstRowWidth } = createStyle()

    expect(getFirstRowWidth()).toBeCloseTo(15 * BASE)
  })
})

describe('getKeycapStageStyle 的顶面立体边缘', () => {
  it('GMK 顶面用负 margin 向内收，宽度按边缘比例缩窄', () => {
    const { getKeycapStageStyle } = createStyle()
    const style = getKeycapStageStyle('Digit1')

    expect(style).toContain('margin-top: -')
    expect(style).toContain('margin-left: -')
    expect(readVar(style, 'width')).toBeLessThan(BASE)
  })

  it('DSA 顶面不用负 margin —— 居中交给 flex，否则换键宽/键高会倒向一侧', () => {
    localConfig.keyboardCommon.keycapType = 'dsa'
    const { getKeycapStageStyle } = createStyle()
    const style = getKeycapStageStyle('Digit1')

    expect(style).not.toContain('margin')
    expect(readVar(style, 'width')).toBeLessThan(BASE)
  })

  it('纵向扩展键的顶面用 calc(100% + …) 撑满，避免固定高度溢出', () => {
    // key104 的小键盘 + 键是 2u 高，用来触发纵向拉伸分支
    localConfig.keyboardCommon.keyboardType = 'key104'
    const { getKeycapStageStyle } = createStyle()

    const style = getKeycapStageStyle('NumpadAdd')

    expect(style).toMatch(/height: calc\(100% \+/)
  })

  it('Space 键顶面叠渐变，让长条键不至于一片平色', () => {
    const { getKeycapStageStyle } = createStyle()

    expect(getKeycapStageStyle('Space')).toContain('linear-gradient')
    expect(getKeycapStageStyle('Digit1')).not.toContain('linear-gradient')
  })

  it('紧凑键的顶面走百分比收缩分支：居中且 overflow 可见', () => {
    localConfig.keyboardCommon.keyboardType = 'macbook'
    const { getKeycapStageStyle } = createStyle()
    const style = getKeycapStageStyle('ArrowUp')

    expect(style).toMatch(/width: calc\(100% - /)
    expect(style).toContain('overflow: visible')
    expect(style).toContain('margin:')
  })

  it('立体边框默认值声明在 layoutCssVars（容器层），keycapCssVars 不重声明', () => {
    const { keycapCssVars, layoutCssVars } = createStyle()

    // keycapCssVars 绑定在键帽组件根元素——正是消费这四个变量的元素。
    // 元素自身的内联声明优先于继承，一旦在这里重声明正常值，
    // wrap 上紧凑键的缩小覆盖就被遮蔽（见 getLayoutKeyStyle 的紧凑分支）。
    expect(keycapCssVars.value).not.toHaveProperty('--nt-kb-gmk-top-border')
    expect(keycapCssVars.value).not.toHaveProperty('--nt-kb-gmk-bot-border')
    expect(keycapCssVars.value).not.toHaveProperty('--nt-kb-dsa-border')
    expect(layoutCssVars.value['--nt-kb-gmk-top-border']).toBeTruthy()
    expect(layoutCssVars.value['--nt-kb-gmk-bot-border']).toBeTruthy()
    expect(layoutCssVars.value['--nt-kb-dsa-border']).toBeTruthy()
  })
})

describe('getEmphasisGroup 的分组优先级', () => {
  it('用户覆盖值优先于预设集合', () => {
    localConfig.keyboardCommon.emphasisKeyOverrides = { Backspace: 0 }
    const { getEmphasisGroup } = createStyle()

    // Backspace 本身在 EMPHASIS_ONE_KEYS 里，覆盖成 0 必须生效
    expect(getEmphasisGroup('Backspace')).toBe(0)
  })

  it('无覆盖时按预设集合分组，普通键返回 0', () => {
    const { getEmphasisGroup } = createStyle()

    expect(getEmphasisGroup('Backspace')).toBe(1)
    expect(getEmphasisGroup('Digit1')).toBe(0)
  })

  it('覆盖成 2 时落到强调二', () => {
    localConfig.keyboardCommon.emphasisKeyOverrides = { Digit1: 2 }
    const { getEmphasisStyle, getEmphasisGroup } = createStyle()

    expect(getEmphasisGroup('Digit1')).toBe(2)
    expect(getEmphasisStyle('Digit1')).toContain('--nt-kb-keycap-bg')
  })

  it('普通键不产生内联底色（避免覆盖键帽自身配色）', () => {
    const { getEmphasisStyle } = createStyle()

    expect(getEmphasisStyle('Digit1')).toBe('')
  })
})
