import { describe, it, expect } from 'vitest'
import { truncateChars } from '@/logic/utils/common'

describe('truncateChars', () => {
  it('未超长时原样返回', () => {
    expect(truncateChars('哔哩哔哩', 20)).toBe('哔哩哔哩')
    expect(truncateChars('', 20)).toBe('')
  })

  it('按字符数截断中文（一个汉字算一个字符）', () => {
    expect(truncateChars('知乎-有问题就会有答案', 4)).toBe('知乎-有')
  })

  it('边界：正好等于上限时不截断', () => {
    expect(truncateChars('12345678901234567890', 20)).toBe(
      '12345678901234567890',
    )
    expect(truncateChars('123456789012345678901', 20)).toBe(
      '12345678901234567890',
    )
  })

  // 回归：直接 slice 会把 emoji 的代理对劈成半个字符
  it('emoji 不被劈开（代理对按 1 个字符计）', () => {
    expect(truncateChars('🎉🎉🎉', 2)).toBe('🎉🎉')
    expect(truncateChars('🎉🎉🎉', 3)).toBe('🎉🎉🎉')
    const cut = truncateChars('a🎉b', 2)
    expect(cut).toBe('a🎉')
    expect(cut.length).toBe(3) // 2 个码点 = 3 个 code unit
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(cut)).toBe(false)
  })
})
