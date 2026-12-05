/**
 * clock-dial-fallback.test.ts — 表壳枚举脏值：不抛错（早先 undefined 一路到
 * parseColor 的 `.trim()` 就炸渲染），且渲染结果与回退值（auto / polished）完全一致。
 * 断言「两边 HTML 相同」而非具体色值，改配色不用跟着改测试。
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
  caseStyle: 'auto' as const,
  caseFinish: 'polished' as const,
  bezelPattern: 'none' as const,
  showBezel: true,
  bezelWidth: 10,
})

const mountDial = async (overrides: Record<string, unknown> = {}) => {
  const { default: ClockDial } = await import('../ClockDial.vue')
  return mount(ClockDial, { props: { ...baseProps(), ...overrides } })
}

/** 渐变 id 由 useId() 生成，逐次挂载会不同，比较渲染结果前先抹平 */
const normalizeIds = (html: string) =>
  html.replace(/nt-ca-(?:bezel|shade)-[^)"']+/g, 'ID')

describe('ClockDial 枚举脏值回退', () => {
  it('未知材质回退成 auto：不抛错且渲染等同 auto', async () => {
    const bad = await mountDial({ caseStyle: 'obsidian' })
    const auto = await mountDial({ caseStyle: 'auto' })
    expect(normalizeIds(bad.html())).toBe(normalizeIds(auto.html()))
  })

  it('未知表面处理回退成抛光：不抛错且渲染等同 polished', async () => {
    const bad = await mountDial({ caseFinish: 'glossy' })
    const polished = await mountDial({ caseFinish: 'polished' })
    expect(normalizeIds(bad.html())).toBe(normalizeIds(polished.html()))
  })

  it('关掉表圈时未知材质同样不抛错（此时不查材质表）', async () => {
    const wrapper = await mountDial({ showBezel: false, caseStyle: 'obsidian' })
    expect(wrapper.find('svg').attributes('viewBox')).toBe('-50 -50 100 100')
  })
})
