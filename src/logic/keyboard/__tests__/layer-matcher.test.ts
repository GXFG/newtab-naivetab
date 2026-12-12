import { describe, it, expect } from 'vitest'
import {
  nextConfiguredLayer,
  resolveBookmarkLayer,
} from '@/logic/keyboard/layer-matcher'
import { matchLayerShortcut } from '@/logic/shortcut/matcher'
import type { TShortcutModifier } from '@/logic/shortcut/utils'

/**
 * 分层修饰键的选层规则：
 * - 共用模式：修饰键只有一份，按键作用于当前激活层（旧行为）
 * - 独立模式：每层自带修饰键，按键直接选中该层，与激活层无关
 *
 * 修饰键掩码：ctrl=1、shift=2、alt=4、meta=8，组合按位或。
 */

const ALT = 4
const ALT_SHIFT = 6
const ALT_SHIFT_CTRL = 7

type TLayerModifiers = { modifiers: TShortcutModifier[] }

const createEvent = (partial: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent('keydown', {
    code: 'KeyK',
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    repeat: false,
    ...partial,
  })

describe('resolveBookmarkLayer — 共用模式', () => {
  const layers: TLayerModifiers[] = [
    { modifiers: [] },
    { modifiers: [] },
    { modifiers: [] },
    { modifiers: [] },
  ]

  it('修饰键匹配时返回当前激活层', () => {
    expect(resolveBookmarkLayer(ALT, layers, false, 2, ['alt'])).toBe(2)
  })

  it('修饰键不匹配返回 null', () => {
    expect(
      resolveBookmarkLayer(ALT_SHIFT, layers, false, 2, ['alt']),
    ).toBeNull()
  })

  it('共用修饰键为空时任何按键都不命中', () => {
    expect(resolveBookmarkLayer(0, layers, false, 1, [])).toBeNull()
    expect(resolveBookmarkLayer(ALT, layers, false, 1, [])).toBeNull()
  })
})

describe('resolveBookmarkLayer — 独立模式', () => {
  const layers: TLayerModifiers[] = [
    { modifiers: ['alt'] },
    { modifiers: ['alt', 'shift'] },
    { modifiers: ['ctrl', 'alt', 'shift'] },
    { modifiers: [] },
  ]

  it('三层嵌套组合各自命中对应层', () => {
    expect(resolveBookmarkLayer(ALT, layers, true, 0, [])).toBe(0)
    expect(resolveBookmarkLayer(ALT_SHIFT, layers, true, 0, [])).toBe(1)
    expect(resolveBookmarkLayer(ALT_SHIFT_CTRL, layers, true, 0, [])).toBe(2)
  })

  it('与激活层无关：显示第 2 层时按 layer3 的组合键仍开 layer3', () => {
    expect(resolveBookmarkLayer(ALT_SHIFT_CTRL, layers, true, 1, [])).toBe(2)
  })

  it('未分配修饰键的层不参与匹配', () => {
    // 掩码 0 不会被任何按键命中，否则会与 noModifierMode 抢"无修饰键"入口
    expect(resolveBookmarkLayer(0, layers, true, 3, [])).toBeNull()
  })

  it('精确匹配：少按或多按一个修饰键都不命中', () => {
    // ctrl+alt = 5，既不是 layer1 的 4 也不是 layer3 的 7
    expect(resolveBookmarkLayer(5, layers, true, 0, [])).toBeNull()
  })

  it('修饰键重复的脏配置按最小索引兜底', () => {
    const duplicated: TLayerModifiers[] = [
      { modifiers: ['alt'] },
      { modifiers: ['alt'] },
    ]
    expect(resolveBookmarkLayer(ALT, duplicated, true, 1, [])).toBe(0)
  })
})

describe('matchLayerShortcut', () => {
  const layers: TLayerModifiers[] = [
    { modifiers: ['alt'] },
    { modifiers: ['alt', 'shift'] },
  ]

  const base = {
    isEnabled: true,
    layers,
    perLayerModifiers: true,
    activeLayer: 1,
    globalModifiers: ['alt'] as TShortcutModifier[],
    shortcutInInputElement: false,
    hostname: '',
  }

  it('独立模式下返回命中的层与键码', () => {
    const e = createEvent({ altKey: true, shiftKey: true })
    expect(matchLayerShortcut(e, base)).toEqual({ layerIndex: 1, code: 'KeyK' })
  })

  it('共用模式下作用于当前激活层', () => {
    const e = createEvent({ altKey: true })
    expect(
      matchLayerShortcut(e, { ...base, perLayerModifiers: false }),
    ).toEqual({ layerIndex: 1, code: 'KeyK' })
  })

  it('无修饰键模式作用于当前激活层', () => {
    const e = createEvent({})
    expect(matchLayerShortcut(e, { ...base, noModifierMode: true })).toEqual({
      layerIndex: 1,
      code: 'KeyK',
    })
  })

  it('无修饰键模式下按修饰键不触发', () => {
    const e = createEvent({ altKey: true })
    expect(matchLayerShortcut(e, { ...base, noModifierMode: true })).toBeNull()
  })

  it('总开关关闭时不匹配', () => {
    const e = createEvent({ altKey: true })
    expect(matchLayerShortcut(e, { ...base, isEnabled: false })).toBeNull()
  })

  it('重复按键（长按）不匹配', () => {
    const e = createEvent({ altKey: true, repeat: true })
    expect(matchLayerShortcut(e, base)).toBeNull()
  })

  it('非白名单主键不匹配', () => {
    const e = createEvent({ code: 'Tab', altKey: true })
    expect(matchLayerShortcut(e, base)).toBeNull()
  })

  it('共用模式修饰键为空时不匹配', () => {
    const e = createEvent({ altKey: true })
    expect(
      matchLayerShortcut(e, {
        ...base,
        perLayerModifiers: false,
        globalModifiers: [],
      }),
    ).toBeNull()
  })
})

describe('nextConfiguredLayer — 已配置层轮转', () => {
  it('前进/后退只在已配置层之间移动，跳未配置的层', () => {
    expect(nextConfiguredLayer([0, 2], 0, 1)).toBe(2)
    expect(nextConfiguredLayer([0, 2, 3], 2, 1)).toBe(3)
    expect(nextConfiguredLayer([0, 2], 2, -1)).toBe(0)
  })

  it('到端点后回绕', () => {
    expect(nextConfiguredLayer([0, 2], 2, 1)).toBe(0)
    expect(nextConfiguredLayer([0, 2], 0, -1)).toBe(2)
  })

  it('不足两层时返回 null（没有其他层可切）', () => {
    expect(nextConfiguredLayer([], 0, 1)).toBeNull()
    expect(nextConfiguredLayer([1], 1, 1)).toBeNull()
  })

  it('激活层不在已配置列表时不隐式选层', () => {
    expect(nextConfiguredLayer([0, 1], 3, 1)).toBeNull()
  })
})
