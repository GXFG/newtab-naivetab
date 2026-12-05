/**
 * clock-dial-width.test.ts — bezelWidth 必须真的影响渲染（用户反馈过「宽度没效果」）。
 * 直接挂 ClockDial 改 prop，断言 viewBox 与表圈几何跟着变；这里有效说明问题不在渲染端。
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'

const baseProps = () => ({
  hands: { hour: 300, minute: 60, second: 210 },
  handTransition: { hour: false, minute: false, second: false },
  palette: {
    dial: 'rgba(251, 251, 248, 1)',
    mark: 'rgba(28, 28, 30, 1)',
    hand: 'rgba(28, 28, 30, 1)',
    second: 'rgba(216, 52, 43, 1)',
    text: 'rgba(28, 28, 30, 1)',
  },
  showSecondHand: true,
  numberScale: {
    mode: 'arabic' as const,
    radiusPercent: 75,
    fontSize: 7,
    fontFamily: 'system',
  },
  tickDensity: 'minutes' as const,
  caseStyle: 'silver' as const,
  caseFinish: 'polished' as const,
  bezelPattern: 'none' as const,
  showBezel: true,
  bezelWidth: 10,
})

const mountDial = async (overrides: Record<string, unknown> = {}) => {
  const { default: ClockDial } = await import('../ClockDial.vue')
  return mount(ClockDial, { props: { ...baseProps(), ...overrides } })
}

describe('ClockDial 表圈宽度响应', () => {
  it('bezelWidth 变化时 viewBox 跟着扩展', async () => {
    const wrapper = await mountDial()
    const svg = wrapper.find('svg')

    expect(svg.attributes('viewBox')).toBe('-50 -50 100 100')

    await wrapper.setProps({ bezelWidth: 100 })
    const at100 = svg.attributes('viewBox')!
    expect(at100).not.toBe('-50 -50 100 100')
    // 100% 时外缘 86.65 + 0.5 边距 → 画布 87.15，宽 174.3
    expect(Number(at100.split(' ')[2])).toBeGreaterThan(170)

    await wrapper.setProps({ bezelWidth: 0 })
    // 0% 时 total 钳到 1.2，外缘 44.35，画布仍是 50
    expect(svg.attributes('viewBox')).toBe('-50 -50 100 100')
  })

  /**
   * 关掉表圈但 bezelWidth 仍是大值时，画布不能继续按表圈扩——否则盘面缩成一半、
   * 四周留白，而面板里这个值已不可见（分组隐藏），用户没有入口能修。
   */
  it('关闭表圈后 viewBox 不跟随 bezelWidth', async () => {
    const wrapper = await mountDial({ showBezel: false, bezelWidth: 100 })
    expect(wrapper.find('svg').attributes('viewBox')).toBe('-50 -50 100 100')
  })

  it('bezelWidth 变化时表圈主体跟着变厚', async () => {
    const wrapper = await mountDial()
    const bodyCircle = () =>
      wrapper
        .findAll('circle')
        .find((c) => c.attributes('stroke')?.startsWith('url('))!

    const w10 = Number(bodyCircle().attributes('stroke-width'))
    await wrapper.setProps({ bezelWidth: 50 })
    const w50 = Number(bodyCircle().attributes('stroke-width'))

    expect(w10).toBeGreaterThan(1.5)
    expect(w50).toBeGreaterThan(w10 * 2)
  })
})
