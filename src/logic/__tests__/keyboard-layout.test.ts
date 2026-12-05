import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * keyboard-layout.test.ts — 测试 keyboard-layout.ts 的布局计算逻辑
 *
 * currKeyboardConfig 是一个 computed，根据配置动态生成键盘布局。
 * 通过 mock store 和依赖，测试 WKL 模式、macOS 交换、Space 变体等分支。
 */

const defaultKeyLayout = [
  { code: 'Escape', x: 0, y: 0, w: 1, h: 1 },
  { code: 'Digit1', x: 1, y: 0, w: 1, h: 1 },
  { code: 'Space', x: 6, y: 4, w: 6, h: 1 },
  { code: 'MetaLeft', x: 0, y: 4, w: 1.25, h: 1 },
  { code: 'AltLeft', x: 1.25, y: 4, w: 1.25, h: 1 },
  { code: 'MetaRight', x: 10.25, y: 4, w: 1.25, h: 1 },
  { code: 'AltRight', x: 11.5, y: 4, w: 1.25, h: 1 },
]

function setupMocks(overrides?: {
  isMacOS?: boolean
  keyboardType?: string
  keyboardWklMode?: boolean
  splitSpace?: string
}) {
  const isMacOS = overrides?.isMacOS ?? false
  const keyboardType = overrides?.keyboardType ?? 'key61'
  const keyboardWklMode = overrides?.keyboardWklMode ?? false
  const splitSpace = overrides?.splitSpace ?? 'space1'

  vi.doMock('@/env', () => ({ isMacOS }))
  vi.doMock('@/logic/config/state', () => ({
    localConfig: {
      keyboardCommon: { keyboardType, keyboardWklMode, splitSpace },
    },
  }))
  // 只钉住与断言相关的三个导出，其余用真实实现。
  // 原来这里是整模块枚举 mock，被测模块一旦新增一个 import 就会抛
  // 「No "XXX" export is defined on the mock」——与被测行为无关，却必须改测试。
  vi.doMock('@/logic/keyboard/keyboard-constants', async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/logic/keyboard/keyboard-constants')
    >()),
    EMPHASIS_ONE_KEYS: ['Escape', 'Enter'],
    EMPHASIS_TWO_KEYS: ['Space'],
    DEFAULT_LAYER_SOURCE_FOLDER: 'NaiveTab',
  }))
  vi.doMock('@/logic/keyboard/layouts', () => {
    const layoutsObj: Record<string, any> = {
      key61: {
        name: '61%',
        keys: [...defaultKeyLayout],
        spaceVariants: {
          space2: [
            { code: 'SpaceSplit1', w: 3 },
            { code: 'SpaceSplit2', w: 3 },
          ],
        },
      },
      key87: {
        name: '87%',
        keys: [...defaultKeyLayout, { code: 'F1', x: 13, y: 0, w: 1, h: 1 }],
        spaceVariants: null,
      },
      // 笔记本配列：修饰键由物理布局决定，必须跳过 WKL 删除与 macOS 交换
      macbook: {
        name: 'MacBook',
        fixedModifiers: true,
        keys: [...defaultKeyLayout],
        spaceVariants: null,
      },
      // Fallback for tests that use non-existent preset
      nonexistent: undefined,
    }
    return layoutsObj
  })
}

describe('currKeyboardConfig', () => {
  let currKeyboardConfig: (typeof import('@/logic/keyboard/keyboard-layout'))['currKeyboardConfig']

  beforeEach(() => {
    vi.resetModules()
  })

  it('returns default preset when type matches', async () => {
    setupMocks()
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    expect(currKeyboardConfig.value.name).toBe('61%')
    expect(currKeyboardConfig.value.keys.length).toBeGreaterThan(0)
  })

  it('falls back to key61 when preset not found', async () => {
    setupMocks({ keyboardType: 'nonexistent' })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    expect(currKeyboardConfig.value.name).toBe('61%')
  })

  it('injects emphasis codes', async () => {
    setupMocks()
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    expect(currKeyboardConfig.value.emphasisOneCodes).toEqual([
      'Escape',
      'Enter',
    ])
    expect(currKeyboardConfig.value.emphasisTwoCodes).toEqual(['Space'])
  })

  it('removes Win keys in WKL mode', async () => {
    setupMocks({ keyboardWklMode: true })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const config = currKeyboardConfig.value
    const lastRowY = Math.max(...config.keys.map((k) => k.y))
    const lastRowMetaKeys = config.keys.filter(
      (k) => k.y === lastRowY && ['MetaLeft', 'MetaRight'].includes(k.code),
    )
    expect(lastRowMetaKeys).toHaveLength(0)
  })

  it('does not remove Win keys when WKL mode is off', async () => {
    setupMocks()
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const codes = currKeyboardConfig.value.keys.map((k) => k.code)
    expect(codes).toContain('MetaLeft')
    expect(codes).toContain('MetaRight')
  })

  it('swaps Meta and Alt on macOS when not in WKL mode', async () => {
    setupMocks({ isMacOS: true })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const config = currKeyboardConfig.value
    const lastRowY = Math.max(...config.keys.map((k) => k.y))
    const lastRowKeys = config.keys.filter((k) => k.y === lastRowY)
    const metaLeft = lastRowKeys.find((k) => k.code === 'MetaLeft')
    const altLeft = lastRowKeys.find((k) => k.code === 'AltLeft')

    expect(metaLeft?.x).toBe(1.25)
    expect(altLeft?.x).toBe(0)
  })

  it('splits Space key when splitSpace is not space1', async () => {
    setupMocks({ splitSpace: 'space2' })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const config = currKeyboardConfig.value
    const lastRowY = Math.max(...config.keys.map((k) => k.y))
    const spaceKeys = config.keys.filter(
      (k) =>
        k.y === lastRowY && ['SpaceSplit1', 'SpaceSplit2'].includes(k.code),
    )
    expect(spaceKeys).toHaveLength(2)
    const originalSpace = config.keys.find(
      (k) => k.code === 'Space' && k.y === lastRowY,
    )
    expect(originalSpace).toBeUndefined()
  })

  it('splits Space on real macbook preset: half-height arrows below the space row must not hide Space', async () => {
    // 回归：applySpaceSplit 曾用 maxY 定位「最后一行」，而 macbook 的半高方向键
    // 在空格行下方（y: 5.5 > 5），maxY 落在方向键上，Space 匹配不到，拆分静默失效。
    // 这里的 mock 布局全是平铺行，复现不了该结构，必须加载真实 macbook 预设。
    vi.resetModules()
    vi.doMock('@/env', () => ({ isMacOS: false }))
    vi.doMock('@/logic/config/state', () => ({
      localConfig: {
        keyboardCommon: {
          keyboardType: 'macbook',
          keyboardWklMode: false,
          splitSpace: 'space2',
        },
      },
    }))
    vi.doMock('@/logic/keyboard/layouts', async () => {
      const { macbook } = await import('@/logic/keyboard/layouts/macbook')
      return { macbook }
    })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    const keys = mod.currKeyboardConfig.value.keys
    const find = (code: string) => keys.find((k) => k.code === code)!

    // 真实 macbook 的 space2 变体 = Space(2.5u) + SpaceSplit1(2.5u)：
    // 拆分生效的标志是 Space 被拦腰截半、SpaceSplit1 落在右半边
    expect(find('SpaceSplit1').x).toBeCloseTo(6.75, 5)
    expect(find('SpaceSplit1').w).toBeCloseTo(2.5, 5)
    expect(find('SpaceSplit1').y).toBe(5)
    expect(find('Space').w).toBeCloseTo(2.5, 5)
    // 空格行下方的半高方向键必须原样保留
    expect(find('ArrowDown').y).toBe(5.5)
    expect(find('ArrowDown').x).toBeCloseTo(12.5, 5)
  })

  it('removes Win keys in WKL mode on real key98 preset: arrows below the space row must not hide the modifier row', async () => {
    // 回归：WKL 曾用 maxY 定位「最后一行」，key98 的半高方向键在空格行下方
    // （y: 5.5 > 5.25），maxY 落在方向键上，Meta 永远删不掉——开关可点但无效果
    vi.resetModules()
    vi.doMock('@/env', () => ({ isMacOS: false }))
    vi.doMock('@/logic/config/state', () => ({
      localConfig: {
        keyboardCommon: {
          keyboardType: 'key98',
          keyboardWklMode: true,
          splitSpace: 'space1',
        },
      },
    }))
    vi.doMock('@/logic/keyboard/layouts', async () => {
      const { key98 } = await import('@/logic/keyboard/layouts/key98')
      return { key98 }
    })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    const codes = mod.currKeyboardConfig.value.keys.map((k) => k.code)

    expect(codes).not.toContain('MetaLeft')
    expect(codes).not.toContain('MetaRight')
    // 只删 Meta：其余底行键与方向键必须原样保留
    expect(codes).toContain('Space')
    expect(codes).toContain('ArrowDown')
  })

  it('swaps Meta and Alt on macOS on real key98 preset (geometry untouched)', async () => {
    vi.resetModules()
    vi.doMock('@/env', () => ({ isMacOS: true }))
    vi.doMock('@/logic/config/state', () => ({
      localConfig: {
        keyboardCommon: {
          keyboardType: 'key98',
          keyboardWklMode: false,
          splitSpace: 'space1',
        },
      },
    }))
    vi.doMock('@/logic/keyboard/layouts', async () => {
      const { key98 } = await import('@/logic/keyboard/layouts/key98')
      return { key98 }
    })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    const keys = mod.currKeyboardConfig.value.keys
    const preset = (await import('@/logic/keyboard/layouts/key98')).key98

    // 交换只动 code/label：Meta 语义落到物理 Alt 的位置（贴近空格，macOS 惯例）
    const metaLeft = keys.find((k) => k.code === 'MetaLeft')!
    const physicalAltLeft = preset.keys.find((k) => k.code === 'AltLeft')!
    expect(metaLeft.x).toBe(physicalAltLeft.x)
    expect(metaLeft.y).toBe(physicalAltLeft.y)
    const altLeft = keys.find((k) => k.code === 'AltLeft')!
    const physicalMetaLeft = preset.keys.find((k) => k.code === 'MetaLeft')!
    expect(altLeft.x).toBe(physicalMetaLeft.x)
  })

  it('keeps Space as-is when splitSpace is space1', async () => {
    setupMocks()
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const config = currKeyboardConfig.value
    const lastRowY = Math.max(...config.keys.map((k) => k.y))
    const spaceKey = config.keys.find(
      (k) => k.code === 'Space' && k.y === lastRowY,
    )
    expect(spaceKey).toBeDefined()
  })

  it('keeps Win keys in WKL mode when layout declares fixedModifiers', async () => {
    setupMocks({ keyboardType: 'macbook', keyboardWklMode: true })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const codes = currKeyboardConfig.value.keys.map((k) => k.code)
    expect(codes).toContain('MetaLeft')
    expect(codes).toContain('MetaRight')
  })

  it('skips macOS modifier swap when layout declares fixedModifiers', async () => {
    setupMocks({ keyboardType: 'macbook', isMacOS: true })
    const mod = await import('@/logic/keyboard/keyboard-layout')
    currKeyboardConfig = mod.currKeyboardConfig
    const config = currKeyboardConfig.value
    const lastRowY = Math.max(...config.keys.map((k) => k.y))
    const metaLeft = config.keys.find(
      (k) => k.code === 'MetaLeft' && k.y === lastRowY,
    )
    const altLeft = config.keys.find(
      (k) => k.code === 'AltLeft' && k.y === lastRowY,
    )
    expect(metaLeft?.x).toBe(0)
    expect(altLeft?.x).toBe(1.25)
  })
})

describe('keyboardCurrentModelAllKeyList', () => {
  let keyboardCurrentModelAllKeyList: (typeof import('@/logic/keyboard/keyboard-layout'))['keyboardCurrentModelAllKeyList']

  beforeEach(async () => {
    vi.resetModules()
    setupMocks()
    const mod = await import('@/logic/keyboard/keyboard-layout')
    keyboardCurrentModelAllKeyList = mod.keyboardCurrentModelAllKeyList
  })

  it('returns list of all key codes', () => {
    const codes = keyboardCurrentModelAllKeyList.value
    expect(codes).toContain('Escape')
    expect(codes).toContain('Space')
    expect(codes).toContain('Digit1')
  })
})
