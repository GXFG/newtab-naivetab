/**
 * presets.test.ts — 预设配色回归：刻度/指针/秒针 ≥ 3:1、数字文字 ≥ 4.5:1，
 * id 唯一、出厂两档能对上预设、微调后不再属于任何预设。预设是纯数据，改坏了没有视觉回归。
 * ⚠️ 校验的是配色本身：渲染时刻度还会叠 fill-opacity（分钟刻度约 1.7:1），刻意如此。
 */

import { describe, it, expect } from 'vitest'
import {
  CLOCK_PRESETS,
  DEFAULT_CLOCK_PALETTE,
  getPreset,
  matchPresetId,
} from '../presets'
import { contrastRatio } from '../color'

/** WCAG 1.4.11 对「理解内容所必需的图形」要求 3:1 */
const MIN_CONTRAST = 3
/** 数字刻度是文本，按 WCAG 1.4.3 Contrast (Minimum) 要求 4.5:1 */
const MIN_TEXT_CONTRAST = 4.5

const CASES = CLOCK_PRESETS.map((preset) => [preset.id, preset.colors] as const)

describe('CLOCK_PRESETS', () => {
  it('id 唯一', () => {
    const ids = CLOCK_PRESETS.map((preset) => preset.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(CASES)('%s 的刻度对比度 ≥ 3:1', (_id, colors) => {
    expect(contrastRatio(colors.mark, colors.dial)).toBeGreaterThanOrEqual(
      MIN_CONTRAST,
    )
  })

  it.each(CASES)('%s 的指针对比度 ≥ 3:1', (_id, colors) => {
    expect(contrastRatio(colors.hand, colors.dial)).toBeGreaterThanOrEqual(
      MIN_CONTRAST,
    )
  })

  it.each(CASES)('%s 的秒针对比度 ≥ 3:1', (_id, colors) => {
    expect(contrastRatio(colors.second, colors.dial)).toBeGreaterThanOrEqual(
      MIN_CONTRAST,
    )
  })

  it.each(CASES)('%s 的数字文字对比度 ≥ 4.5:1', (_id, colors) => {
    expect(contrastRatio(colors.text, colors.dial)).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    )
  })
})

describe('DEFAULT_CLOCK_PALETTE', () => {
  it('浅色档等于经典白、深色档等于墨黑', () => {
    expect(DEFAULT_CLOCK_PALETTE.light).toEqual(getPreset('classic').colors)
    expect(DEFAULT_CLOCK_PALETTE.dark).toEqual(getPreset('ink').colors)
  })

  /**
   * 断言「不是同一个对象」而不是只断言值相等：共享引用会让上面那种
   * toEqual 也恒真（永远指向预设本体），并埋下「改默认值顺手改了预设」的隐患。
   */
  it('是预设的副本，不与预设共享对象引用', () => {
    const defaults = [DEFAULT_CLOCK_PALETTE.light, DEFAULT_CLOCK_PALETTE.dark]
    for (const preset of CLOCK_PRESETS) {
      expect(defaults).not.toContain(preset.colors)
    }
  })

  it('两档都能被 matchPresetId 认出来', () => {
    expect(matchPresetId(DEFAULT_CLOCK_PALETTE.light)).toBe('classic')
    expect(matchPresetId(DEFAULT_CLOCK_PALETTE.dark)).toBe('ink')
  })
})

describe('matchPresetId', () => {
  it('每套预设都能认回自己', () => {
    for (const preset of CLOCK_PRESETS) {
      expect(matchPresetId(preset.colors)).toBe(preset.id)
    }
  })

  it('改了一个颜色就不再属于任何预设', () => {
    const tweaked = {
      ...CLOCK_PRESETS[0].colors,
      hand: 'rgba(1, 2, 3, 1)',
    }
    expect(matchPresetId(tweaked)).toBeNull()
  })
})
