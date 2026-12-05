/**
 * clock-analog-host.test.ts — 宿主把配置翻译成表盘契约时的钳制与兜底。
 * 越界值（字号 40、位置 5、非数值）在渲染层看来是"合法"入参，只能在这一层拦；
 * ClockDial 被 stub 掉，只断言宿主交出去的 props。
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const CONFIG = {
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
  numberScaleFontColor: ['rgba(28, 28, 28, 1)', 'rgba(236, 236, 240, 1)'],
  dialColor: ['rgba(251, 251, 248, 1)', 'rgba(22, 22, 26, 1)'],
  markColor: ['rgba(28, 28, 30, 1)', 'rgba(232, 232, 236, 1)'],
  handColor: ['rgba(28, 28, 30, 1)', 'rgba(242, 242, 245, 1)'],
  secondColor: ['rgba(216, 52, 43, 1)', 'rgba(255, 69, 58, 1)'],
}

vi.mock('@/logic/config/state', async () => {
  const { reactive, ref } = await import('vue')
  return {
    localConfig: reactive({ clockAnalog: { ...CONFIG } }),
    localState: ref({ currAppearanceCode: 0, currAppearanceLabel: 'light' }),
  }
})

vi.mock('@/logic/task', () => ({
  addTimerTask: vi.fn(),
  removeTimerTask: vi.fn(),
  addVisibilityTask: vi.fn(),
}))

vi.mock('@/logic/store/style', async () => {
  const { ref } = await import('vue')
  return {
    getStyleField: () => ref('15vmin'),
    getIsWidgetRender: () => ref(true),
  }
})

const ClockDialStub = {
  name: 'ClockDial',
  props: [
    'hands',
    'handTransition',
    'palette',
    'showSecondHand',
    'numberScale',
    'tickDensity',
    'caseStyle',
    'caseFinish',
    'bezelPattern',
    'showBezel',
    'bezelWidth',
  ],
  template: '<div class="dial-stub" />',
}

const mountHost = async () => {
  const Host = (await import('../index.vue')).default
  return mount(Host, {
    global: {
      stubs: {
        WidgetWrap: { template: '<div><slot /></div>' },
        ClockDial: ClockDialStub,
      },
    },
  })
}

const numberScaleOf = (wrapper: Awaited<ReturnType<typeof mountHost>>) =>
  wrapper.findComponent(ClockDialStub).props('numberScale') as {
    radiusPercent: number
    fontSize: number
  }

describe('clockAnalog 宿主：配置 → 表盘契约', () => {
  // localConfig / localState 是模块级单例，用例间必须复位，否则断言依赖执行顺序
  beforeEach(async () => {
    const { localConfig, localState } = await import('@/logic/config/state')
    Object.assign(localConfig.clockAnalog, CONFIG)
    localState.value.currAppearanceCode = 0
  })

  it('默认配置原样传递', async () => {
    const scale = numberScaleOf(await mountHost())
    expect(scale.radiusPercent).toBe(75)
    expect(scale.fontSize).toBe(7)
  })

  it('越界字号钳到区间上限，不会把数字叠成一团', async () => {
    const { localConfig } = await import('@/logic/config/state')
    localConfig.clockAnalog.numberScaleFontSize = 40
    const scale = numberScaleOf(await mountHost())
    expect(scale.fontSize).toBe(10)
  })

  it('越界位置钳到区间下限', async () => {
    const { localConfig } = await import('@/logic/config/state')
    localConfig.clockAnalog.numberScaleRadius = 5
    const scale = numberScaleOf(await mountHost())
    expect(scale.radiusPercent).toBe(50)
  })

  it('非数值退回出厂值，避免 SVG 属性出现 NaN', async () => {
    const { localConfig } = await import('@/logic/config/state')
    // 手改备份/跨版本同步都可能把数字写成字符串
    localConfig.clockAnalog.numberScaleFontSize = 'big' as unknown as number
    const scale = numberScaleOf(await mountHost())
    expect(scale.fontSize).toBe(7)
  })

  it('配色按当前主题档取值', async () => {
    const wrapper = await mountHost()
    expect(wrapper.findComponent(ClockDialStub).props('palette')).toEqual({
      dial: 'rgba(251, 251, 248, 1)',
      mark: 'rgba(28, 28, 30, 1)',
      hand: 'rgba(28, 28, 30, 1)',
      second: 'rgba(216, 52, 43, 1)',
      text: 'rgba(28, 28, 28, 1)',
    })
  })

  /**
   * 颜色是二元数组，mergeState 对数组整段替换、不校验长度，半截导入可能只剩一个。
   * 深色档取到 undefined 会让盘面变黑、表壳按亮盘派生，parseColor 兜不住。
   */
  it('颜色数组缺当前档时退回另一档，不会把盘面/表壳推给 undefined', async () => {
    const { localConfig, localState } = await import('@/logic/config/state')
    localState.value.currAppearanceCode = 1
    localConfig.clockAnalog.dialColor = [CONFIG.dialColor[0]]

    const palette = (await mountHost())
      .findComponent(ClockDialStub)
      .props('palette') as { dial: string }

    expect(palette.dial).toBe(CONFIG.dialColor[0])
  })
})
