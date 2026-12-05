/**
 * numeral-ring.test.ts — 数字环：索引 0 在 12 点、罗马 4 写 IIII、定位三步不能少
 * 最后一步（否则倾斜）、罗马字号单独降一档。全是渲染细节，typecheck 与肉眼都难拦。
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { SYSTEM_FONT_STACK } from '@/logic/constants/fonts'
import NumeralRing from '../parts/NumeralRing.vue'

const mountRing = (props: Record<string, unknown> = {}) =>
  mount(NumeralRing, {
    props: {
      radius: 30,
      size: 7,
      color: 'rgba(0, 0, 0, 1)',
      fontFamily: 'system',
      ...props,
    },
  })

const labelsOf = (wrapper: ReturnType<typeof mountRing>) =>
  wrapper.findAll('.clockAnalog__numeral').map((node) => node.text())

describe('NumeralRing 阿拉伯数字', () => {
  it('12 个数字，索引 0 是 12、索引 1 是 1', () => {
    const labels = labelsOf(mountRing())
    expect(labels).toHaveLength(12)
    expect(labels[0]).toBe('12')
    expect(labels[1]).toBe('1')
    expect(labels[11]).toBe('11')
  })

  it('定位三步齐全：转到钟点方向 → 推出半径 → 反向转正', () => {
    const numerals = mountRing().findAll('.clockAnalog__numeral')

    // 3 点方向（90°）：trans (0, -radius) 后应落在 (radius, 0)
    expect(numerals[3].attributes('transform')).toBe(
      'rotate(90) translate(0 -30) rotate(-90)',
    )
    // 12 点方向不需要转，但格式必须一致（-0 会被序列化成 0）
    expect(numerals[0].attributes('transform')).toBe(
      'rotate(0) translate(0 -30) rotate(0)',
    )
  })

  it('字号按 viewBox 单位下发，不是屏幕 px', () => {
    const numeral = mountRing({ size: 9 }).find('.clockAnalog__numeral')
    expect((numeral.element as SVGElement).style.fontSize).toBe('9px')
  })
})

describe('NumeralRing 罗马数字', () => {
  it('4 写 IIII（钟表惯例），12 是 XII', () => {
    const labels = labelsOf(mountRing({ variant: 'roman' }))
    expect(labels[0]).toBe('XII')
    expect(labels[4]).toBe('IIII')
    expect(labels[11]).toBe('XI')
  })

  it('字号降一档，避免 VIII 压到相邻数字', () => {
    const arabic = mountRing().find('.clockAnalog__numeral')
    const roman = mountRing({ variant: 'roman' }).find('.clockAnalog__numeral')
    const arabicSize = parseFloat((arabic.element as SVGElement).style.fontSize)
    const romanSize = parseFloat((roman.element as SVGElement).style.fontSize)

    expect(romanSize).toBeLessThan(arabicSize)
    expect(romanSize).toBeCloseTo(arabicSize * 0.85, 5)
  })

  it('system 在罗马数字下落到衬线栈（无衬线的 III 与刻度几乎分不开）', () => {
    const numeral = mountRing({ variant: 'roman' }).find(
      '.clockAnalog__numeral',
    )
    expect((numeral.element as SVGElement).style.fontFamily).toContain(
      'New York',
    )
  })
})

describe('NumeralRing 字体解析', () => {
  /**
   * 不比对整条字体栈：happy-dom 会去掉单字族名的引号，与 SYSTEM_FONT_STACK 永不相同。
   * 断言「以系统栈开头、以 sans-serif 收尾」即可，既不依赖归一化细节又锁住语义。
   */
  it('system 解析成系统字体栈', () => {
    const numeral = mountRing().find('.clockAnalog__numeral')
    const fontFamily = (numeral.element as SVGElement).style.fontFamily
    expect(fontFamily.startsWith(SYSTEM_FONT_STACK.split(',')[0])).toBe(true)
    expect(fontFamily).toContain('PingFang SC')
    expect(fontFamily.trim().endsWith('sans-serif')).toBe(true)
  })

  it('用户自选字体后面追加系统栈兜底', () => {
    const numeral = mountRing({ fontFamily: 'Georgia' }).find(
      '.clockAnalog__numeral',
    )
    const fontFamily = (numeral.element as SVGElement).style.fontFamily
    expect(fontFamily.startsWith('Georgia, ')).toBe(true)
    expect(fontFamily).toContain('PingFang SC')
  })
})
