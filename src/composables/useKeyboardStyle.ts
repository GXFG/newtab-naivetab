/**
 * useKeyboardStyle
 *
 * 统一计算键盘键帽 / 外壳 / 定位板所需的所有样式变量。
 * - widget（newtab）使用 `vmin` 单位，baseSize 由 `keycapSize * 0.1` 得到的 vmin 数值
 * - popup 使用固定 `px` 基准（默认 40px），直接传入 baseSize 数字
 * - 受 general.scaleMode 控制：fixed 时 vmin 转为 px
 *
 * 调用方通过 `unit` 参数区分两种场景：
 *   - `'vmin'`：widget 场景，内部乘以 0.1 再拼上 vmin（fixed 模式时跳过缩放用 px）
 *   - `'px'`：popup 场景，直接拼上 px
 *
 * 这样两侧的视觉计算公式完全一致，改一处即可同步更新。
 */

import { TEXT_ALIGN_TO_JUSTIFY_CONTENT_MAP } from '@/logic/constants/app'
import { KEYBOARD_CODE_TO_DEFAULT_CONFIG } from '@/logic/keyboard/keyboard-constants'
import { currKeyboardConfig } from '@/logic/keyboard/keyboard-layout'
import { localConfig } from '@/logic/config/state'
import { getStyleField, toCssUnit } from '@/logic/store/style'

type Unit = 'vmin' | 'px'

// ─────────────────────────────────────────────────────────────────────────────
/**
 * @param keysSource 本次渲染实际使用的键位数组。传入后所有按键尺寸都从它推导，
 *   不再读全局 `currKeyboardConfig`——容器尺寸（调用方）与键帽尺寸（这里）分开取数时，
 *   一旦两套数据不一致（布局改造后热更新尤易发生），宽键的键帽会撑出键位盒。
 */
export const useKeyboardStyle = (
  unit: Unit,
  baseSizeOverride?: number,
  keysSource?: () => TKeyDefinition[] | undefined,
) => {
  // ── base ──────────────────────────────────────────────────────────────────
  /**
   * 所有尺寸计算的基准值（响应式 computed）：
   * - vmin 模式：读取 localConfig.keyboardCommon.keycapSize，用户调整后所有依赖自动更新
   * - px  模式：使用 baseSizeOverride（默认 40px），固定不变
   */
  const base = computed(() =>
    unit === 'px'
      ? (baseSizeOverride ?? 40)
      : localConfig.keyboardCommon.keycapSize,
  )

  // ── keys 查找辅助 ────────────────────────────────────────────────────────
  const currentKeys = computed(
    () => keysSource?.() ?? currKeyboardConfig.value.keys,
  )

  /** 按 code 查找键位定义，未找到返回 undefined */
  const findKey = (code: string): TKeyDefinition | undefined =>
    currentKeys.value.find((k) => k.code === code)

  // ── 颜色 ──────────────────────────────────────────────────────────────────
  // getStyleField 返回 computed ref，自动跟随外观模式（light/dark）切换

  // 键帽主色
  const mainFontColor = getStyleField('keyboardCommon', 'mainFontColor')
  const mainBgColor = getStyleField('keyboardCommon', 'mainBackgroundColor')

  // 强调色 1 / 2
  const emphasisOneFontColor = getStyleField(
    'keyboardCommon',
    'emphasisOneFontColor',
  )
  const emphasisOneBgColor = getStyleField(
    'keyboardCommon',
    'emphasisOneBackgroundColor',
  )
  const emphasisTwoFontColor = getStyleField(
    'keyboardCommon',
    'emphasisTwoFontColor',
  )
  const emphasisTwoBgColor = getStyleField(
    'keyboardCommon',
    'emphasisTwoBackgroundColor',
  )

  // 键帽边框 / 字体
  const keycapBorderColor = getStyleField('keyboardCommon', 'keycapBorderColor')
  const keycapKeyFontFamily = getStyleField(
    'keyboardCommon',
    'keycapKeyFontFamily',
  )
  const keycapBookmarkFontFamily = getStyleField(
    'keyboardCommon',
    'keycapBookmarkFontFamily',
  )
  const faviconSize = getStyleField('keyboardCommon', 'faviconSize')

  // Shell
  const shellColor = getStyleField('keyboardCommon', 'shellColor')
  const shellShadowColor = getStyleField('keyboardCommon', 'shellShadowColor')
  const shellBorderRadiusPx = getStyleField(
    'keyboardCommon',
    'shellBorderRadius',
    'px',
  )
  const shellBackgroundBlurPx = getStyleField(
    'keyboardCommon',
    'shellBackgroundBlur',
    'px',
  )

  // Plate
  const plateColor = getStyleField('keyboardCommon', 'plateColor')
  const plateBorderRadiusPx = getStyleField(
    'keyboardCommon',
    'plateBorderRadius',
    'px',
  )

  // ── 键帽尺寸 ──────────────────────────────────────────────────────────────

  /** 内边距基准（文本区 / 图标区 / stage flat 统一使用 8% base） */
  const keycapInnerPaddingCss = computed(() =>
    toCssUnit(0.08 * base.value, unit),
  )

  const keycapBaseSizeCss = computed(() => toCssUnit(base.value, unit))

  const keycapBorderWidthCss = computed(
    () => `${localConfig.keyboardCommon.keycapBorderWidth}px`,
  )

  const borderRadiusCss = computed(() => {
    const r = localConfig.keyboardCommon.keycapBorderRadius
    const s = localConfig.keyboardCommon.keycapSize
    return toCssUnit((r / s) * base.value, unit)
  })

  const keycapPaddingCss = computed(() => {
    const p = localConfig.keyboardCommon.keycapPadding
    const s = localConfig.keyboardCommon.keycapSize
    return toCssUnit((p / s) * base.value, unit)
  })

  const keycapKeyFontSizeCss = computed(() => {
    const s = localConfig.keyboardCommon.keycapSize
    const fs = localConfig.keyboardCommon.keycapKeyFontSize
    return toCssUnit((fs / s) * base.value, unit)
  })

  const keycapBookmarkFontSizeCss = computed(() => {
    const s = localConfig.keyboardCommon.keycapSize
    const fs = localConfig.keyboardCommon.keycapBookmarkFontSize
    return toCssUnit((fs / s) * base.value, unit)
  })

  // ── Keycap 立体边缘（GMK / DSA 键帽型别）─────────────────────────────────
  /**
   * 半高键阈值：h 低于此值按「紧凑键」渲染——键帽顶面用百分比收缩并居中、
   * 四边边缘与字号按比例缩小、只保留键位标识。现有布局只有笔记本配列的
   * 半高方向键（h: 0.5）会命中。
   */
  const COMPACT_KEY_HEIGHT = 0.6

  // GMK：仿 Cherry 高度，顶面向内收窄，底部边缘较厚
  const GMK_EDGE = 0.03
  const gmkTopBorderCss = computed(() => toCssUnit(GMK_EDGE * base.value, unit))
  const gmkHBorderCss = computed(() =>
    toCssUnit(GMK_EDGE * 6 * base.value, unit),
  )
  const gmkBotBorderCss = computed(() =>
    toCssUnit(GMK_EDGE * 7 * base.value, unit),
  )
  const gmkStageMarginTopCss = computed(() =>
    toCssUnit(GMK_EDGE * 0.3 * base.value, unit),
  )
  const gmkStageMarginLeftCss = computed(() =>
    toCssUnit(GMK_EDGE * 1.5 * base.value, unit),
  )
  const gmkStageHeightCss = computed(() =>
    toCssUnit((1 - GMK_EDGE * 8) * base.value, unit),
  )

  // DSA：球面均等高度，四边等宽边缘
  const DSA_EDGE = 0.18
  const dsaBorderCss = computed(() => toCssUnit(DSA_EDGE * base.value, unit))
  const dsaStageMargCss = computed(() =>
    toCssUnit((DSA_EDGE / 3.8) * base.value, unit),
  )
  const dsaStageHeightCss = computed(() =>
    toCssUnit((1 - DSA_EDGE * 1.7) * base.value, unit),
  )

  // ── Shell 尺寸 ────────────────────────────────────────────────────────────
  const shellVPaddingCss = computed(() => {
    const p = localConfig.keyboardCommon.shellVerticalPadding
    const s = localConfig.keyboardCommon.keycapSize
    return toCssUnit((p / s) * base.value, unit)
  })
  const shellHPaddingCss = computed(() => {
    const p = localConfig.keyboardCommon.shellHorizontalPadding
    const s = localConfig.keyboardCommon.keycapSize
    return toCssUnit((p / s) * base.value, unit)
  })

  // ── Plate 尺寸 ────────────────────────────────────────────────────────────
  const platePaddingCss = computed(() => {
    const p = localConfig.keyboardCommon.platePadding
    const s = localConfig.keyboardCommon.keycapSize
    return toCssUnit((p / s) * base.value, unit)
  })

  // ── 触感凸起尺寸（随 base size 等比缩放，约 4% 基准高度） ──────────────────
  const tactileBumpsHeightCss = computed(
    () => `${(0.04 * base.value).toFixed(2)}px`,
  )
  const tactileBumpsWidthCss = computed(
    () => `${(0.18 * base.value).toFixed(2)}px`,
  )

  // ── 配置读取 helpers ──────────────────────────────────────────────────────
  // 读取自定义配置时，优先使用用户覆盖值，回退到默认配置

  /** 获取键帽显示标签（优先自定义 label） */
  const getCustomLabel = (code: string): string =>
    findKey(code)?.label ?? KEYBOARD_CODE_TO_DEFAULT_CONFIG[code]?.label ?? code

  /** 获取键帽文字对齐（优先自定义 textAlign） */
  const getCustomTextAlign = (code: string): string =>
    findKey(code)?.textAlign ??
    KEYBOARD_CODE_TO_DEFAULT_CONFIG[code]?.textAlign ??
    'center'

  /** 获取键帽宽度（原始数值，不含单位；用于算术计算） */
  const getKeycapWidthValue = (code: string, addRatio = 0): number => {
    const key = findKey(code)
    // 命中布局时，省略 w 的语义就是 1u；不能回退到桌面默认宽度
    // （Tab 1.5 / Backspace 2 / 右 shift 2.75 等），否则键帽会按桌面尺寸绘制、
    // 撑出布局里 1u 的键位盒——笔记本配列的 `\` 就是这么飞出去的。
    const size = key
      ? (key.w ?? 1)
      : (KEYBOARD_CODE_TO_DEFAULT_CONFIG[code]?.size ?? 1)
    return (size + addRatio) * base.value
  }

  /** 获取键帽宽度（CSS 字符串，含单位） */
  const getKeycapWidthCss = (code: string, addRatio = 0): string =>
    toCssUnit(getKeycapWidthValue(code, addRatio), unit)

  /**
   * 计算键盘第一行的总宽度（含 shell 左右 padding + 2px border 补偿）。
   * - 供 popup 动态计算弹窗容器宽度，避免调用方重复内联换算公式。
   */
  const getFirstRowWidth = (): number => {
    const SHELL_BORDER_PX = 2
    let width = 0
    if (localConfig.keyboardCommon.isShellVisible) {
      const s = localConfig.keyboardCommon.keycapSize
      width +=
        (localConfig.keyboardCommon.shellHorizontalPadding / s) * base.value * 2
      width += SHELL_BORDER_PX
    }
    const firstRowKeys = currentKeys.value
      .filter((k) => k.y === 0)
      .sort((a, b) => a.x - b.x)
    for (const key of firstRowKeys) {
      width += (key.w ?? 1) * base.value
    }
    return width
  }

  // ── 复合内联样式 helpers ──────────────────────────────────────────────────
  // 以下函数返回内联 style 字符串，供模板直接绑定 :style

  /** keycap stage 顶面（GMK / DSA 型别的立体偏移） */
  const getKeycapStageStyle = (code: string): string => {
    const keycapType = localConfig.keyboardCommon.keycapType
    const isSpace = code === 'Space'
    const keyH = findKey(code)?.h ?? 1
    const isVerticallyExpanded = keyH > 1
    const isCompact = keyH < COMPACT_KEY_HEIGHT
    // 半高键：宽高用相对 wrapper 的百分比收缩并居中。
    // 绝对尺寸要经过「布局 w → base」的换算，与键位盒的换算一旦有分毫差异，
    // 在半键高的小键上就是肉眼可见的「键帽浮出格子」；GMK 的负 margin 还会把偏移放大。
    // 代价是 flat 型别的侧壁内缩也被这条覆盖——半高键在三种型别下统一为等边收缩。
    if (isCompact) {
      const edge = GMK_EDGE * 4 * keyH * base.value
      const edgeCss = toCssUnit(edge, unit)
      const halfCss = toCssUnit(edge / 2, unit)
      // overflow: visible —— 半键高的顶面只有约 25px，箭头字形向下延伸的部分
      // 会被 GMK 类的 overflow: hidden 裁掉（↓ 尤其明显）
      return `width: calc(100% - ${edgeCss}); height: calc(100% - ${edgeCss}); margin: ${halfCss} auto; overflow: visible;`
    }
    const spaceGradient =
      'background: linear-gradient(to bottom, rgba(255,255,255,0.15) 0%, rgba(0,0,0,0.1) 90%); background-color: inherit;'
    let style = ''
    if (keycapType === 'gmk') {
      style += `margin-top: -${gmkStageMarginTopCss.value};`
      style += `margin-left: -${gmkStageMarginLeftCss.value};`
      style += `width: ${toCssUnit(getKeycapWidthValue(code, -(GMK_EDGE * 10)), unit)};`
      if (isVerticallyExpanded) {
        // 纵向扩展键：stage 撑满 wrapper 内容区，避免固定高度溢出
        style += `height: calc(100% + ${gmkStageMarginTopCss.value});`
      } else {
        style += `height: ${gmkStageHeightCss.value};`
      }
      if (isSpace) style += `${spaceGradient} border-radius;`
    } else if (keycapType === 'dsa') {
      // 不给负 margin：顶面由 .row__keycap-dsa 的 flex 居中，任意键宽/键高都严格居中
      style += `width: ${toCssUnit(getKeycapWidthValue(code, -(DSA_EDGE * 1.7)), unit)};`
      if (isVerticallyExpanded) {
        style += `height: calc(100% + ${dsaStageMargCss.value} * 2);`
      } else {
        style += `height: ${dsaStageHeightCss.value};`
      }
      if (isSpace) style += spaceGradient
    }
    return style
  }

  /** keycap 文本区（text-align + 非居中时加横向 padding） */
  const getKeycapTextStyle = (code: string): string => {
    const textAlign = getCustomTextAlign(code)
    let style = `text-align: ${textAlign};`
    if (textAlign !== 'center')
      style += `padding: 0 ${keycapInnerPaddingCss.value};`
    return style
  }

  /** keycap 图标区（justify-content + padding，依据是否显示名称分支） */
  const getKeycapIconStyle = (code: string): string => {
    const textAlign = getCustomTextAlign(code)
    const justifyContent =
      TEXT_ALIGN_TO_JUSTIFY_CONTENT_MAP[
        textAlign as keyof typeof TEXT_ALIGN_TO_JUSTIFY_CONTENT_MAP
      ]
    let style = `justify-content: ${justifyContent};`
    if (localConfig.keyboardCommon.isNameVisible) {
      if (justifyContent !== 'center')
        style += `padding: 0 ${keycapInnerPaddingCss.value};`
    } else {
      style += `padding: ${keycapInnerPaddingCss.value};`
    }
    return style
  }

  /** 获取某个键当前的强调色分组（0=普通 / 1=强调一 / 2=强调二） */
  const getEmphasisGroup = (code: string): 0 | 1 | 2 => {
    const override = localConfig.keyboardCommon.emphasisKeyOverrides?.[code]
    if (override !== undefined) return override
    if (currKeyboardConfig.value.emphasisOneCodes?.includes(code)) return 1
    if (currKeyboardConfig.value.emphasisTwoCodes?.includes(code)) return 2
    return 0
  }

  /** 强调键（emphasisOne / emphasisTwo）底色 + 文字色 */
  const getEmphasisStyle = (code: string): string => {
    const group = getEmphasisGroup(code)
    if (group === 1)
      return `background-color:${emphasisOneBgColor.value};--nt-kb-keycap-bg:${emphasisOneBgColor.value};color:${emphasisOneFontColor.value};`
    if (group === 2)
      return `background-color:${emphasisTwoBgColor.value};--nt-kb-keycap-bg:${emphasisTwoBgColor.value};color:${emphasisTwoFontColor.value};`
    return ''
  }

  /**
   * 计算单个键的绝对定位样式。
   * 返回 { left, top, width, height } 的 CSS 变量字符串，绑定到 :style。
   *
   * 键位定位包含 shell padding 偏移（仅外壳可见时），确保开启外壳时键盘整体居中于容器内。
   */
  const getLayoutKeyStyle = (keyDef: TKeyDefinition): string => {
    const w = keyDef.w ?? 1
    const h = keyDef.h ?? 1
    const isShellVisible = localConfig.keyboardCommon.isShellVisible
    const padX = isShellVisible
      ? localConfig.keyboardCommon.shellHorizontalPadding
      : 0
    const padY = isShellVisible
      ? localConfig.keyboardCommon.shellVerticalPadding
      : 0
    const s = localConfig.keyboardCommon.keycapSize
    const offsetX = (padX / s) * base.value
    const offsetY = (padY / s) * base.value
    const left = keyDef.x * base.value + offsetX
    const top = keyDef.y * base.value + offsetY
    let style = `left: ${toCssUnit(left, unit)}; top: ${toCssUnit(top, unit)}; width: ${toCssUnit(w * base.value, unit)}; height: ${toCssUnit(h * base.value, unit)};`
    // 半高键（笔记本配列的方向键）：GMK/DSA 的边框厚度是绝对值，
    // 0.66u × 0.5u 的小键里左右各 0.18base 的边缘会吃掉大半个键帽，顶面只剩一条。
    // 四边边框统一按高度比例收缩，让小键的立体感与普通键保持同一种「薄边」观感。
    // 这四个变量的默认值在 layoutCssVars（KeyboardLayout 容器）声明，
    // 这里内联在 wrap 上就近覆盖，才能穿透到消费边框的键帽根元素。
    if (h < COMPACT_KEY_HEIGHT) {
      const scale = Math.min(1, h)
      style += `--nt-kb-gmk-top-border:${toCssUnit(GMK_EDGE * scale * base.value, unit)};`
      style += `--nt-kb-gmk-bot-border:${toCssUnit(GMK_EDGE * 7 * scale * base.value, unit)};`
      style += `--nt-kb-gmk-h-border:${toCssUnit(GMK_EDGE * 6 * scale * base.value, unit)};`
      style += `--nt-kb-dsa-border:${toCssUnit(DSA_EDGE * scale * base.value, unit)};`
    }
    return style
  }

  /** 是否为半高键（笔记本配列的倒 T 方向键）：只放键位标识，不显示图标与书签名称 */
  const isCompactKey = (code: string): boolean =>
    (findKey(code)?.h ?? 1) < COMPACT_KEY_HEIGHT

  // ── 按压位移（随 base size 等比缩放，约 4.3% 基准） ─────────────────────
  const activeTranslateYCss = computed(
    () => `${(0.043 * base.value).toFixed(2)}px`,
  )

  // ── CSS 变量集合 ───────────────────────────────────────────────────────────
  // 汇总所有 keycap 相关 CSS 变量，通过 :style 注入到 KeyboardKeycapDisplay 根节点

  const keycapCssVars = computed(() => ({
    '--nt-kb-main-font-color': mainFontColor.value,
    '--nt-kb-main-bg-color': mainBgColor.value,
    /* 键帽实际底色：默认取普通键色，强调键用内联同值覆盖。
       flat 的侧壁与顶面渐变都由它派生，否则修饰键会用普通键色算明暗。 */
    '--nt-kb-keycap-bg': mainBgColor.value,
    '--nt-kb-border-radius': borderRadiusCss.value,
    '--nt-kb-key-font-family': keycapKeyFontFamily.value,
    '--nt-kb-key-font-size': keycapKeyFontSizeCss.value,
    '--nt-kb-bookmark-font-size': keycapBookmarkFontSizeCss.value,
    '--nt-kb-favicon-size': faviconSize.value,
    '--nt-kb-stage-flat-padding': keycapInnerPaddingCss.value,
    '--nt-kb-border-width': keycapBorderWidthCss.value,
    '--nt-kb-border-color': keycapBorderColor.value,
    '--nt-kb-tactile-height': tactileBumpsHeightCss.value,
    '--nt-kb-tactile-width': tactileBumpsWidthCss.value,
    '--nt-kb-active-translate-y': activeTranslateYCss.value,
  }))

  const layoutCssVars = computed(() => ({
    '--nt-kb-bookmark-font-family': keycapBookmarkFontFamily.value,
    '--nt-kb-keycap-padding': keycapPaddingCss.value,
    '--nt-kb-keycap-height': keycapBaseSizeCss.value,
    '--nt-kb-plate-padding': platePaddingCss.value,
    '--nt-kb-plate-color': plateColor.value,
    '--nt-kb-plate-radius': plateBorderRadiusPx.value,
    '--nt-kb-shell-v-padding': shellVPaddingCss.value,
    '--nt-kb-shell-h-padding': shellHPaddingCss.value,
    '--nt-kb-shell-radius': shellBorderRadiusPx.value,
    '--nt-kb-shell-color': shellColor.value,
    '--nt-kb-shell-blur': shellBackgroundBlurPx.value,
    '--nt-kb-shell-shadow': shellShadowColor.value,
    // 立体边框的默认值声明在容器层而不是 keycapCssVars：消费它的
    // .row__keycap-gmk / .row__keycap-dsa 正是键帽组件的根元素，若在此处
    // 内联重声明同名变量，元素自身声明会遮蔽 wrap 上紧凑键的缩小覆盖。
    // 紧凑覆盖见 getLayoutKeyStyle。
    '--nt-kb-gmk-top-border': gmkTopBorderCss.value,
    '--nt-kb-gmk-h-border': gmkHBorderCss.value,
    '--nt-kb-gmk-bot-border': gmkBotBorderCss.value,
    '--nt-kb-dsa-border': dsaBorderCss.value,
  }))

  // ── 返回值 ────────────────────────────────────────────────────────────────
  return {
    // 基准
    base,

    // CSS 变量集合（注入 KeyboardKeycapDisplay）
    keycapCssVars,

    // CSS 变量集合（注入 KeyboardLayout）
    layoutCssVars,

    // 配置读取
    getCustomLabel,
    getCustomTextAlign,
    getKeycapWidthValue,
    getKeycapWidthCss,
    getFirstRowWidth,

    // 内联样式生成
    getKeycapStageStyle,
    getKeycapTextStyle,
    getKeycapIconStyle,
    getEmphasisGroup,
    getEmphasisStyle,
    getLayoutKeyStyle,
    isCompactKey,

    // Shell 尺寸（供调用方计算容器尺寸时使用）
    shellHPaddingCss,
    shellVPaddingCss,
  }
}
