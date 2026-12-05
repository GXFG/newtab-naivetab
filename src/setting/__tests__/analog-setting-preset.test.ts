/**
 * analog-setting-preset.test.ts — 点预设只写当前主题那一档，且五个颜色（含数字文字）
 * 一起写。写两档会悄悄改掉另一主题的配色；漏写数字颜色只有深色用户会看不见。
 * 只断言「当前档等于预设、另一档没动」，不锁具体色值。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { CLOCK_PRESETS } from '@/newtab/widgets/clockAnalog/presets'

/** 深色档的哨兵色：任何一项被预设改写都能立刻看出来 */
const OPPOSITE_TIER = {
  dial: 'rgba(1, 2, 3, 1)',
  mark: 'rgba(4, 5, 6, 1)',
  hand: 'rgba(7, 8, 9, 1)',
  second: 'rgba(10, 11, 12, 1)',
  text: 'rgba(13, 14, 15, 1)',
}

vi.mock('@/logic/config/state', async () => {
  const { reactive, ref } = await import('vue')
  const { DEFAULT_CLOCK_PALETTE } =
    await import('@/newtab/widgets/clockAnalog/presets')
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
        numberScaleFontFamily: 'system',
        numberScaleFontSize: 7,
        numberScaleFontColor: [
          DEFAULT_CLOCK_PALETTE.light.text,
          OPPOSITE_TIER.text,
        ],
        dialColor: [DEFAULT_CLOCK_PALETTE.light.dial, OPPOSITE_TIER.dial],
        markColor: [DEFAULT_CLOCK_PALETTE.light.mark, OPPOSITE_TIER.mark],
        handColor: [DEFAULT_CLOCK_PALETTE.light.hand, OPPOSITE_TIER.hand],
        secondColor: [DEFAULT_CLOCK_PALETTE.light.second, OPPOSITE_TIER.second],
      },
    }),
    localState: ref({ currAppearanceCode: 0, currAppearanceLabel: 'light' }),
  }
})

/** 五个颜色字段 → 配置里对应的 key（顺序即断言顺序） */
const COLOR_FIELDS = [
  ['dial', 'dialColor'],
  ['mark', 'markColor'],
  ['hand', 'handColor'],
  ['second', 'secondColor'],
  ['text', 'numberScaleFontColor'],
] as const

const mountSetting = async () => {
  const AnalogSetting = (await import('../panes/clockDate/AnalogSetting.vue'))
    .default
  return mount(AnalogSetting, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        SettingFormWrap: { template: '<div><slot /></div>' },
        SettingFormSection: { template: '<section><slot /></section>' },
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

const presetButton = (
  wrapper: Awaited<ReturnType<typeof mountSetting>>,
  id: string,
) => wrapper.get(`[title="clock.presets.${id}"]`)

describe('AnalogSetting 配色预设', () => {
  beforeEach(async () => {
    const { localConfig, localState } = await import('@/logic/config/state')
    localState.value.currAppearanceCode = 0
    // 上一例可能改过浅色档、甚至把某个字段写成非数组，这里整体复位成「经典白 + 哨兵」
    const { DEFAULT_CLOCK_PALETTE } =
      await import('@/newtab/widgets/clockAnalog/presets')
    localConfig.clockAnalog.dialColor = [
      DEFAULT_CLOCK_PALETTE.light.dial,
      OPPOSITE_TIER.dial,
    ]
    localConfig.clockAnalog.markColor = [
      DEFAULT_CLOCK_PALETTE.light.mark,
      OPPOSITE_TIER.mark,
    ]
    localConfig.clockAnalog.handColor = [
      DEFAULT_CLOCK_PALETTE.light.hand,
      OPPOSITE_TIER.hand,
    ]
    localConfig.clockAnalog.secondColor = [
      DEFAULT_CLOCK_PALETTE.light.second,
      OPPOSITE_TIER.second,
    ]
    localConfig.clockAnalog.numberScaleFontColor = [
      DEFAULT_CLOCK_PALETTE.light.text,
      OPPOSITE_TIER.text,
    ]
  })

  it('只写当前主题那一档，另一档原样保留', async () => {
    const { localConfig } = await import('@/logic/config/state')
    const paper = CLOCK_PRESETS.find((preset) => preset.id === 'paper')!
    const wrapper = await mountSetting()

    await presetButton(wrapper, 'paper').trigger('click')

    for (const [paletteKey, configKey] of COLOR_FIELDS) {
      expect(localConfig.clockAnalog[configKey][0]).toBe(
        paper.colors[paletteKey],
      )
      // 深色档是哨兵值，被改说明「两档一起写」的回归发生了
      expect(localConfig.clockAnalog[configKey][1]).toBe(
        OPPOSITE_TIER[paletteKey],
      )
    }
  })

  it('数字文字颜色跟着预设走（否则深色盘配深色数字看不见）', async () => {
    const { localConfig } = await import('@/logic/config/state')
    const ink = CLOCK_PRESETS.find((preset) => preset.id === 'ink')!
    const wrapper = await mountSetting()

    await presetButton(wrapper, 'ink').trigger('click')

    expect(localConfig.clockAnalog.numberScaleFontColor[0]).toBe(
      ink.colors.text,
    )
  })

  it('选中态按颜色比对：切到深色档后浅色档选的预设不再高亮', async () => {
    const { localState } = await import('@/logic/config/state')
    const wrapper = await mountSetting()

    // 浅色档是「经典白」，应高亮 classic
    expect(presetButton(wrapper, 'classic').attributes('aria-pressed')).toBe(
      'true',
    )

    await presetButton(wrapper, 'paper').trigger('click')
    expect(presetButton(wrapper, 'paper').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(presetButton(wrapper, 'classic').attributes('aria-pressed')).toBe(
      'false',
    )

    // 深色档还是哨兵色，不属于任何预设 → 一个都不该亮
    localState.value.currAppearanceCode = 1
    await wrapper.vm.$nextTick()
    const pressed = wrapper
      .findAll('.preset__item--active')
      .map((item) => item.attributes('title'))
    expect(pressed).toEqual([])
  })

  /** 颜色字段是非数组时按下标赋值会抛 TypeError，点击回调整个中断——写路径也得兜 */
  it('颜色字段是字符串时点预设不抛错，重建成两档同值', async () => {
    const { localConfig } = await import('@/logic/config/state')
    const dirty = localConfig.clockAnalog as unknown as Record<string, unknown>
    dirty.dialColor = 'rgba(1, 2, 3, 1)'

    const paper = CLOCK_PRESETS.find((preset) => preset.id === 'paper')!
    const wrapper = await mountSetting()
    await presetButton(wrapper, 'paper').trigger('click')

    expect(localConfig.clockAnalog.dialColor).toEqual([
      paper.colors.dial,
      paper.colors.dial,
    ])
  })
})
