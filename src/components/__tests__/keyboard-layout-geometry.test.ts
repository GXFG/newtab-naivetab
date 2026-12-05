import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { macbook } from '@/logic/keyboard/layouts'
import * as allLayouts from '@/logic/keyboard/layouts'
import { useKeyboardStyle } from '@/composables/useKeyboardStyle'
import { localConfig } from '@/logic/config/state'

vi.mock('@/logic/config/state', () => ({
  localConfig: {
    keyboardCommon: {
      keycapSize: 58,
      isShellVisible: true,
      isShellShadowEnabled: false,
      isPlateVisible: false,
      shellHorizontalPadding: 20,
      shellVerticalPadding: 20,
      keycapPadding: 5,
      keycapBorderRadius: 8,
      keycapBorderWidth: 1,
      keycapKeyFontSize: 13,
      keycapBookmarkFontSize: 10,
      keycapKeyFontFamily: 'sans-serif',
      keycapBookmarkFontFamily: 'sans-serif',
      faviconSize: 1,
      platePadding: 4,
      plateBorderRadius: 6,
      shellBorderRadius: 12,
      shellBackgroundBlur: 10,
      keycapType: 'gmk',
      nameplates: [],
      emphasisKeyOverrides: {},
    },
    general: { scaleMode: 'fixed' },
  },
  localState: { value: { currAppearanceCode: 'light' } },
}))

vi.mock('@/logic/keyboard/keyboard-layout', async () => {
  const { macbook: preset } = await import('@/logic/keyboard/layouts/macbook')
  return {
    currKeyboardConfig: {
      value: {
        id: preset.id,
        name: preset.name,
        keys: preset.keys,
        emphasisOneCodes: [],
        emphasisTwoCodes: [],
      },
    },
  }
})

vi.mock('@/logic/moveable', () => ({
  isDragMode: { value: false },
  moveState: { currDragTarget: { type: '', code: '' } },
}))

vi.mock('@/logic/store/style', () => ({
  toCssUnit: (value: number, unit: string) =>
    unit === 'px' ? `${value}px` : `${value / 10}vmin`,
  unitToPx: (value: number) => value,
  getStyleField: () => ({ value: '0' }),
}))

const { default: KeyboardLayout } =
  await import('@/components/KeyboardLayout.vue')

describe('KeyboardLayout 几何自洽', () => {
  const wrapper = mount(KeyboardLayout, {
    props: { unit: 'px', baseSize: 58, keys: macbook.keys },
  })
  const root = wrapper.find('.keyboard-layout').element as HTMLElement
  const containerWidth = parseFloat(root.style.width)
  const containerHeight = parseFloat(root.style.height)
  const base = 58
  const pad = 20

  it('容器尺寸 = 键区范围 + 两侧 padding + border 补偿', () => {
    expect(containerWidth).toBeCloseTo(14.5 * base + 2 * pad + 2, 3)
    expect(containerHeight).toBeCloseTo(6 * base + 2 * pad + 2, 3)
  })

  it('外壳关闭时容器尺寸等于键区尺寸，且键位不带 padding 偏移', () => {
    localConfig.keyboardCommon.isShellVisible = false
    const bare = mount(KeyboardLayout, {
      props: { unit: 'px', baseSize: base, keys: macbook.keys },
    })
    const bareRoot = bare.find('.keyboard-layout').element as HTMLElement

    // 与 getFirstRowWidth 同口径：没有外壳就不补 padding / border
    expect(parseFloat(bareRoot.style.width)).toBeCloseTo(14.5 * base, 3)
    expect(parseFloat(bareRoot.style.height)).toBeCloseTo(6 * base, 3)

    const first = bareRoot.querySelector<HTMLElement>(
      '.keyboard-layout__keycap-wrap',
    )
    expect(parseFloat(first!.style.left)).toBeCloseTo(0, 3)
    expect(parseFloat(first!.style.top)).toBeCloseTo(0, 3)

    bare.unmount()
    localConfig.keyboardCommon.isShellVisible = true
  })

  it('每个键都落在容器内部', () => {
    const wraps = root.querySelectorAll<HTMLElement>(
      '.keyboard-layout__keycap-wrap',
    )
    expect(wraps.length).toBe(macbook.keys.length)

    const overflow: string[] = []
    for (const wrap of wraps) {
      const left = parseFloat(wrap.style.left)
      const top = parseFloat(wrap.style.top)
      const width = parseFloat(wrap.style.width)
      const height = parseFloat(wrap.style.height)
      if (left + width > containerWidth + 0.01) overflow.push('right')
      if (top + height > containerHeight + 0.01) overflow.push('bottom')
    }
    expect(overflow).toEqual([])
  })

  it('键帽顶面宽度不超过所属键位盒（否则宽键会撑出外壳）', () => {
    const parseWidth = (css: string) => {
      const match = /(?:^|;)\s*width:\s*([\d.]+)px/.exec(css)
      return match ? Number(match[1]) : NaN
    }

    const offenders: string[] = []
    for (const [name, preset] of Object.entries(allLayouts)) {
      const { getKeycapStageStyle } = useKeyboardStyle(
        'px',
        base,
        () => preset.keys,
      )
      for (const key of preset.keys) {
        const width = parseWidth(getKeycapStageStyle(key.code))
        // 半高键与纵向扩展键走 calc(100%) 分支，宽度另算，跳过
        if (Number.isNaN(width)) continue
        if (width > (key.w ?? 1) * base + 0.01) {
          offenders.push(
            `${name}/${key.code}: ${width} > ${(key.w ?? 1) * base}`,
          )
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
