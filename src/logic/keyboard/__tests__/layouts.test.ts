import { describe, it, expect } from 'vitest'
import * as layouts from '@/logic/keyboard/layouts'
import { ALL_KEYBOARD_CODES } from '@/logic/keyboard/keyboard-constants'

/**
 * 布局几何回归测试。
 *
 * 布局是手写坐标数据，最容易出的错是复制粘贴导致的 code 重复、
 * 行内宽度算错导致键帽互相压盖。这些错误在渲染层不会报错，只会看起来不对。
 */

/**
 * 渲染虚拟码：浏览器不产生对应 KeyboardEvent——Fn 的书签只能鼠标点击触发。
 * Fn 不在 ALL_KEYBOARD_CODES 里，但该列表只用于 SW 端切层 keymap 构建；
 * newtab 前端解析用当前布局键位列表（含 Fn），绑定正常保留。
 */
const VIRTUAL_CODES = ['Fn']
const VALID_CODES = new Set([...ALL_KEYBOARD_CODES, ...VIRTUAL_CODES])

const presets = Object.entries(layouts) as [string, TKeyboardDefinition][]

/** 浮点坐标允许的误差（布局里大量 1.25 / 2.25 / 0.66 这类分数） */
const EPSILON = 1e-6

describe('keyboard layouts', () => {
  it('至少导出一个布局', () => {
    expect(presets.length).toBeGreaterThan(0)
  })

  for (const [exportName, preset] of presets) {
    describe(exportName, () => {
      it('id 与导出名一致', () => {
        expect(preset.id).toBe(exportName)
      })

      it('code 不重复且都是合法键码', () => {
        const codes = preset.keys.map((k) => k.code)
        expect(new Set(codes).size).toBe(codes.length)
        for (const code of codes) {
          expect(VALID_CODES.has(code), `未知键码 ${code}`).toBe(true)
        }
      })

      it('宽度与高度都是正数', () => {
        for (const key of preset.keys) {
          expect(key.w ?? 1).toBeGreaterThan(0)
          expect(key.h ?? 1).toBeGreaterThan(0)
        }
      })

      it('同一行的键位不重叠', () => {
        const rows = new Map<number, TKeyDefinition[]>()
        for (const key of preset.keys) {
          rows.set(key.y, [...(rows.get(key.y) ?? []), key])
        }
        for (const [y, keys] of rows) {
          const sorted = [...keys].sort((a, b) => a.x - b.x)
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1]
            const curr = sorted[i]
            const prevRight = prev.x + (prev.w ?? 1)
            expect(
              curr.x,
              `第 ${y} 行 ${prev.code} 与 ${curr.code} 重叠`,
            ).toBeGreaterThanOrEqual(prevRight - EPSILON)
          }
        }
      })

      it('Space 变体宽度与原 Space 一致', () => {
        if (!preset.spaceVariants) return
        const space = preset.keys.find((k) => k.code === 'Space')
        if (!space) return
        const variants = Object.values(preset.spaceVariants)
        for (const variant of variants) {
          const total = variant.reduce((sum, v) => sum + v.w, 0)
          expect(total).toBeCloseTo(space.w ?? 1, 5)
        }
      })
    })
  }
})

describe('macbook 配列', () => {
  const macbook = layouts.macbook

  it('是 78 键的 6 行 14.5u 布局（含 fn 与 Touch ID）', () => {
    expect(macbook.keys).toHaveLength(78)
    expect(Math.max(...macbook.keys.map((k) => k.y + (k.h ?? 1)))).toBe(6)
    expect(Math.max(...macbook.keys.map((k) => k.x + (k.w ?? 1)))).toBeCloseTo(
      14.5,
      6,
    )
  })

  it('宽键与真机测量一致（esc 1.5、Tab 1.5、delete 1.5、caps 1.75、return 1.75、shift 2.25）', () => {
    const width = (code: string) =>
      macbook.keys.find((k) => k.code === code)?.w ?? 1
    expect(width('Escape')).toBe(1.5)
    expect(width('Tab')).toBe(1.5)
    expect(width('Backslash')).toBe(1)
    expect(width('CapsLock')).toBe(1.75)
    expect(width('Backspace')).toBe(1.5)
    expect(width('Enter')).toBe(1.75)
    expect(width('ShiftLeft')).toBe(2.25)
    expect(width('ShiftRight')).toBe(2.25)
  })

  it('功能行：esc 之后 F1-F12 与 F13 共 13 个键等宽（各 1u）', () => {
    const row = macbook.keys.filter((k) => k.y === 0).sort((a, b) => a.x - b.x)
    expect(row[0].code).toBe('Escape')
    expect(row).toHaveLength(14)
    expect(row.at(-1)?.code).toBe('F13')
    for (const key of row.slice(1)) {
      expect(key.w ?? 1, `${key.code} 应与 F 键等宽`).toBe(1)
    }
  })

  it('底行：space 对齐 C→M，⌘ 1.25u 比 ⌥/⌃ 宽', () => {
    const find = (code: string) => macbook.keys.find((k) => k.code === code)!
    const space = find('Space')
    expect(space.x).toBeCloseTo(find('KeyC').x, 5)
    expect(space.x + (space.w ?? 1)).toBeCloseTo(
      find('KeyM').x + (find('KeyM').w ?? 1),
      5,
    )
    expect(find('MetaLeft').w).toBe(1.25)
    expect(find('MetaRight').w).toBe(1.25)
    expect(find('AltLeft').w).toBe(1)
    expect(find('ControlLeft').w).toBe(1)
    expect(find('Fn').w).toBe(1)
  })

  it('标记为 fixedModifiers，不参与 WKL / macOS 交换', () => {
    expect(macbook.fixedModifiers).toBe(true)
  })

  it('方向键：四个半高键组成倒 T，↑ 在 ↓ 正上方', () => {
    const find = (code: string) => macbook.keys.find((k) => k.code === code)!
    const left = find('ArrowLeft')
    const right = find('ArrowRight')
    const up = find('ArrowUp')
    const down = find('ArrowDown')

    for (const key of [left, up, down, right]) {
      expect(key.h).toBe(0.5)
      expect(key.w).toBe(1)
    }
    // ← ↓ → 在底行下半，↑ 在上半
    expect(left.y).toBe(5.5)
    expect(right.y).toBe(5.5)
    expect(up.y).toBe(5)
    expect(down.y).toBe(5.5)
    expect(up.x).toBeCloseTo(down.x, 5)
  })

  it('没有导航簇与右侧 Control（笔记本配列的特征）', () => {
    const codes = macbook.keys.map((k) => k.code)
    for (const code of [
      'Insert',
      'Delete',
      'Home',
      'End',
      'PageUp',
      'PageDown',
      'ControlRight',
    ]) {
      expect(codes).not.toContain(code)
    }
  })
})
