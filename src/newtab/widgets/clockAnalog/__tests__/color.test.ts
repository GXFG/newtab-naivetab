/**
 * color.test.ts — 颜色解析与对比度兜底：合法输入解析正确，非法输入（非字符串、
 * 非颜色格式）回退黑色且不抛错，WCAG 极值与已知值一致。
 * 入参来自配置，早先 `.trim()` 对着入参调用，一个脏字段就能在渲染期打断整块表盘。
 */
import { describe, it, expect } from 'vitest'
import {
  contrastRatio,
  isDarkColor,
  mixColor,
  parseColor,
  relativeLuminance,
} from '../color'

const BLACK = { r: 0, g: 0, b: 0, a: 1 }

describe('parseColor', () => {
  it('rgba 带 alpha', () => {
    expect(parseColor('rgba(18, 52, 86, 0.5)')).toEqual({
      r: 18,
      g: 52,
      b: 86,
      a: 0.5,
    })
  })

  it('rgb 无 alpha 时按不透明处理', () => {
    expect(parseColor('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 })
  })

  it('#rgb 展开成 #rrggbb', () => {
    expect(parseColor('#abc')).toEqual({ r: 0xaa, g: 0xbb, b: 0xcc, a: 1 })
  })

  it('#rrggbb 大小写不敏感', () => {
    expect(parseColor('#1C1C1E')).toEqual({ r: 28, g: 28, b: 30, a: 1 })
  })

  it('非法格式回退黑色', () => {
    expect(parseColor('not-a-color')).toEqual(BLACK)
    expect(parseColor('')).toEqual(BLACK)
  })

  /**
   * 回归保护：这些不是"防御性冗余"，而是真实可到达的配置形态——
   * 云端 / 导入的 JSON 里可以出现 null、数字，颜色数组缺档位会取出 undefined。
   * 任何一处漏兜都会在渲染期抛 `Cannot read properties of undefined (reading 'trim')`。
   */
  it('非字符串回退黑色而不是抛错', () => {
    const dirty = [undefined, null, 42, {}, []] as unknown as string[]
    for (const value of dirty) {
      expect(() => parseColor(value)).not.toThrow()
      expect(parseColor(value)).toEqual(BLACK)
    }
  })
})

describe('relativeLuminance', () => {
  it('纯黑 0、纯白 1', () => {
    expect(relativeLuminance(parseColor('#000'))).toBe(0)
    expect(relativeLuminance(parseColor('#fff'))).toBeCloseTo(1, 5)
  })
})

describe('contrastRatio', () => {
  it('黑白对比度是 21:1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('同色对比度是 1:1', () => {
    expect(contrastRatio('rgba(1, 2, 3, 1)', '#010203')).toBeCloseTo(1, 5)
  })

  it('与入参顺序无关', () => {
    const forward = contrastRatio('#ffffff', '#16161a')
    const backward = contrastRatio('#16161a', '#ffffff')
    expect(forward).toBeCloseTo(backward, 10)
  })
})

describe('isDarkColor', () => {
  it('预设的两组配色落在阈值两侧', () => {
    expect(isDarkColor('rgba(22, 22, 26, 1)')).toBe(true) // 墨黑盘
    expect(isDarkColor('rgba(251, 251, 248, 1)')).toBe(false) // 经典白盘
  })

  it('非字符串按黑色处理，判为深色且不抛错', () => {
    expect(() => isDarkColor(undefined as unknown as string)).not.toThrow()
    expect(isDarkColor(undefined as unknown as string)).toBe(true)
  })
})

describe('mixColor', () => {
  it('两端分别是原色与目标色', () => {
    expect(mixColor('#808080', 'white', 0)).toBe('rgba(128, 128, 128, 1)')
    expect(mixColor('#808080', 'white', 1)).toBe('rgba(255, 255, 255, 1)')
    expect(mixColor('#808080', 'black', 1)).toBe('rgba(0, 0, 0, 1)')
  })

  it('比例超出 0~1 时钳制，不产生越界通道值', () => {
    expect(mixColor('#808080', 'white', 2)).toBe('rgba(255, 255, 255, 1)')
    expect(mixColor('#808080', 'black', -1)).toBe('rgba(128, 128, 128, 1)')
  })

  /**
   * 表壳枚举脏值真正会走到的路径：`CASE_MATERIALS[坏值]` 是 undefined，
   * 一路传进这里。只要不抛，一块表盘不会因为一个坏枚举整块渲染失败。
   */
  it('入参为 undefined 时不抛错（枚举脏值的必经之路）', () => {
    expect(() =>
      mixColor(undefined as unknown as string, 'white', 0.45),
    ).not.toThrow()
  })
})
