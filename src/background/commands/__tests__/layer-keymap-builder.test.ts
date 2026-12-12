import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { TLayerConfig } from '@/common/widget-constants'

/**
 * layer-keymap-builder.test.ts — SW 端分层 keymap 的构建与写入
 *
 * 与旧版（ADR 0004）的区别：切层不再重建 keymap，「冷却标志位」整套机制已删除，
 * 所以这里不再断言标志位，只关心三条：「构建范围」「异常时保留旧数据」
 * 「配置没读到时不要拿默认值覆盖」。
 */

const { state, buildLayerKeymaps, saveLayerKeymaps } = vi.hoisted(() => ({
  state: {
    source: 1,
    layers: [] as TLayerConfig[],
    configReady: true,
  },
  buildLayerKeymaps: vi.fn(),
  saveLayerKeymaps: vi.fn(),
}))

vi.mock('@/background/config/cache', () => ({
  getCachedKeyboardBookmarkConfig: () => ({ source: state.source }),
  getCachedKeyboardBookmarkLayers: () => state.layers,
  getIsKeyboardBookmarkConfigReady: () => state.configReady,
}))

vi.mock('@/background/config/init-guard', () => ({
  waitInitialized: () => Promise.resolve(),
}))

vi.mock('@/logic/keyboard/keymap-builder', () => ({
  buildLayerKeymaps,
  saveLayerKeymaps,
}))

vi.mock('@/logic/utils/common', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/logic/utils/common')>()),
  log: vi.fn(),
}))

import { buildAndSaveLayerKeymaps } from '../layer-keymap-builder'

describe('buildAndSaveLayerKeymaps', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.source = 1
    state.configReady = true
    state.layers = [{ sourceFolderPath: 'NaiveTab/layer1', modifiers: [] }]
  })

  it('浏览器书签源：构建全部层并整份写入 storage', async () => {
    buildLayerKeymaps.mockResolvedValue({
      '0': { KeyQ: { url: 'https://example.com', name: 'Example' } },
    })

    await buildAndSaveLayerKeymaps()

    expect(buildLayerKeymaps).toHaveBeenCalledWith(state.layers)
    expect(saveLayerKeymaps).toHaveBeenCalledWith({
      '0': { KeyQ: { url: 'https://example.com', name: 'Example' } },
    })
  })

  it('内部书签源：写空对象，清掉残留的系统 keymap', async () => {
    state.source = 2

    await buildAndSaveLayerKeymaps()

    expect(buildLayerKeymaps).not.toHaveBeenCalled()
    expect(saveLayerKeymaps).toHaveBeenCalledWith({})
  })

  it('构建抛错时不写 storage，保留上一次的数据', async () => {
    buildLayerKeymaps.mockRejectedValue(new Error('bookmarks unavailable'))

    await buildAndSaveLayerKeymaps()

    expect(saveLayerKeymaps).not.toHaveBeenCalled()
    expect(chrome.storage.local.set).not.toHaveBeenCalled()
  })

  it('配置没读到时跳过：默认 layers 全空，不能拿它把已有 keymap 覆盖成 {}', async () => {
    // sync 读取失败/超时后 cache 停在默认值，此时 layers 全是空路径，
    // buildLayerKeymaps 会「成功」返回 {}
    state.configReady = false
    state.layers = [{ sourceFolderPath: '', modifiers: [] }]

    await buildAndSaveLayerKeymaps()

    expect(buildLayerKeymaps).not.toHaveBeenCalled()
    expect(saveLayerKeymaps).not.toHaveBeenCalled()
  })
})
