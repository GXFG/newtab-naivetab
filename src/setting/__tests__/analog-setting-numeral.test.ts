/**
 * analog-setting-numeral.test.ts — 数字刻度与表壳设置项的渲染回归。
 * 背景：「数字刻度」三档曾在浏览器里消失，而 typecheck 与单测全绿——模板引用未注册
 * 组件只在运行时 warn。这里真挂面板断言选项渲染出来了。
 */

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import zhCN from '@/locales/zh-CN.json'

vi.mock('@/logic/config/state', async () => {
  const { reactive, ref } = await import('vue')
  const palette = ['rgba(251, 251, 248, 1)', 'rgba(28, 28, 30, 1)']
  return {
    localConfig: reactive({
      clockAnalog: {
        width: 150,
        showSecondHand: true,
        tickDensity: 'minutes',
        caseStyle: 'auto',
        caseFinish: 'polished',
        bezelPattern: 'none',
        showBezel: true,
        bezelWidth: 10,
        numberScaleMode: 'arabic',
        numberScaleRadius: 75,
        numberScaleFontFamily: 'Arial',
        numberScaleFontSize: 7,
        numberScaleFontColor: palette,
        dialColor: palette,
        markColor: palette,
        handColor: palette,
        secondColor: palette,
      },
    }),
    localState: ref({ currAppearanceCode: 0, currAppearanceLabel: 'light' }),
  }
})

const mountSetting = async () => {
  const AnalogSetting = (await import('../panes/clockDate/AnalogSetting.vue'))
    .default
  return mount(AnalogSetting, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        SettingFormWrap: { template: '<div><slot /></div>' },
        // 把 sectionKey 渲染出来，才能断言分组是否拆开
        SettingFormSection: {
          props: ['sectionKey'],
          template: '<section>{{ sectionKey }}<slot /></section>',
        },
        SettingFormItem: { template: '<div><slot /></div>' },
        NumberField: true,
        SwitchField: true,
        FontField: true,
        ColorField: true,
        ClockPresetThumb: true,
      },
    },
  })
}

describe('AnalogSetting 数字刻度', () => {
  it('渲染三个形态选项', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    expect(text).toContain('clock.numberScaleMode.none')
    expect(text).toContain('clock.numberScaleMode.arabic')
    expect(text).toContain('clock.numberScaleMode.roman')
  })

  it('数字位置是数值，不再有三档文案', async () => {
    const { localConfig } = await import('@/logic/config/state')
    expect(typeof localConfig.clockAnalog.numberScaleRadius).toBe('number')
    expect(zhCN.clock).not.toHaveProperty('numberScalePositionTier')
  })

  it('数字形态的文案都已定义', () => {
    // 模板里这些 key 是拼出来的，grep 不到，只能在这里锁住
    expect(Object.keys(zhCN.clock.numberScaleMode).sort()).toEqual([
      'arabic',
      'none',
      'roman',
    ])
  })

  it('表壳材质五档都可选且文案齐全', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    for (const style of ['auto', 'silver', 'steel', 'gold', 'graphite']) {
      expect(text).toContain(`clock.caseStyleOption.${style}`)
    }
    expect(Object.keys(zhCN.clock.caseStyleOption).sort()).toEqual([
      'auto',
      'gold',
      'graphite',
      'silver',
      'steel',
    ])
  })

  it('外观与外壳拆成两组', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    expect(text).toContain('common.appearance')
    expect(text).toContain('common.dial')
    expect(text).toContain('common.case')
    expect(text).toContain('common.size')
    // 按 sectionKey 定位而不是数组下标：组的排列顺序不该由这条测试锁死
    const appearance = wrapper
      .findAll('section')
      .find((sec) => sec.text().startsWith('common.appearance'))!
      .text()
    expect(appearance).not.toContain('clock.caseStyle')
    expect(appearance).not.toContain('clock.caseFinish')
    expect(appearance).not.toContain('clock.bezelPattern')
  })

  it('刻度密度两档都可选且文案齐全', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    for (const density of ['minutes', 'hours']) {
      expect(text).toContain(`clock.tickDensityOption.${density}`)
    }
    expect(Object.keys(zhCN.clock.tickDensityOption).sort()).toEqual([
      'hours',
      'minutes',
    ])
  })

  it('表面处理三档都可选且文案齐全', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    for (const finish of ['polished', 'brushed', 'matte']) {
      expect(text).toContain(`clock.caseFinishOption.${finish}`)
    }
    expect(Object.keys(zhCN.clock.caseFinishOption).sort()).toEqual([
      'brushed',
      'matte',
      'polished',
    ])
  })

  it('数字颜色并入字体设置，不再有独立的颜色文案', () => {
    // 颜色与字体、字号同属 FontField 一行，拆开会出现「同一个颜色两个入口」
    expect(zhCN.clock).not.toHaveProperty('textColor')
    expect(zhCN.clock).toHaveProperty('numberScaleFont')
  })

  it('表圈纹样四项都可选且文案齐全', async () => {
    const wrapper = await mountSetting()
    const text = wrapper.text()

    for (const pattern of ['none', 'ticks', 'coin', 'fluted']) {
      expect(text).toContain(`clock.bezelPatternOption.${pattern}`)
    }
    expect(Object.keys(zhCN.clock.bezelPatternOption).sort()).toEqual([
      'coin',
      'fluted',
      'none',
      'ticks',
    ])
    // 旧的「刻线密度」维度已并入纹样，文案不该残留
    expect(zhCN.clock).not.toHaveProperty('bezelMarkersOption')
  })

  it('表圈宽度是数值配置，不再有三档枚举文案', async () => {
    const { localConfig } = await import('@/logic/config/state')
    expect(typeof localConfig.clockAnalog.bezelWidth).toBe('number')
    // 枚举文案已删除，留着会让「改了文案但配置没变」的错觉延续
    expect(zhCN.clock).not.toHaveProperty('bezelWidthOption')
  })
})
