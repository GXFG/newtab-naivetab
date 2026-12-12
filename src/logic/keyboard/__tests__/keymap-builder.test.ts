import { describe, it, expect, vi, beforeEach } from 'vitest'
import { buildLayerKeymaps } from '@/logic/keyboard/keymap-builder'

/**
 * keymap-builder.test.ts — 分层 keymap 的一次读树构建
 *
 * 关键约束：多层绝不能各读一次书签树。用户书签上千条时 getTree 是主要耗时，
 * 4 层各读一次等于把这条最贵的调用放大 4 倍。
 */

vi.mock('@/env', () => ({ isFirefox: false, isChrome: true, isMacOS: false }))

type TreeNode = chrome.bookmarks.BookmarkTreeNode

const link = (id: string, title: string, url: string): TreeNode => ({
  id,
  title,
  url,
})

const folder = (id: string, title: string, children: TreeNode[]): TreeNode => ({
  id,
  title,
  children,
})

/** 书签栏（id=1）→ NaiveTab → layer1 / layer2 */
const buildTree = (): TreeNode[] => [
  folder('0', '', [
    folder('1', 'Bookmarks bar', [
      folder('10', 'NaiveTab', [
        folder('11', 'layer1', [
          link('111', '[KeyQ] Example', 'https://example.com'),
          link('112', '[Fn] VirtualKey', 'https://fn.example'),
          link('113', '普通书签（无前缀）', 'https://ignored.example'),
        ]),
        folder('12', 'layer2', [
          link('121', '[KeyW] Second', 'https://second.example'),
        ]),
        folder('13', 'layer3', [
          link('131', '[KeyE] Third', 'https://third.example'),
          link('132', '没有键位前缀', 'https://no-prefix.example'),
        ]),
      ]),
    ]),
  ]),
]

const getTree = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  getTree.mockResolvedValue(buildTree())
  ;(globalThis as any).chrome.bookmarks = { getTree }
})

describe('buildLayerKeymaps', () => {
  it('一次 getTree 构建所有已配置层', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: 'NaiveTab/layer1', modifiers: [] },
      { sourceFolderPath: 'NaiveTab/layer2', modifiers: [] },
    ])

    expect(getTree).toHaveBeenCalledTimes(1)
    expect(keymaps['0']).toEqual({
      KeyQ: { url: 'https://example.com', name: 'Example' },
      Fn: { url: 'https://fn.example', name: 'VirtualKey' },
    })
    expect(keymaps['1']).toEqual({
      KeyW: { url: 'https://second.example', name: 'Second' },
    })
  })

  it('未配置 sourceFolderPath 的层不出现在结果里', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: 'NaiveTab/layer1', modifiers: [] },
      { sourceFolderPath: '', modifiers: [] },
      { sourceFolderPath: '', modifiers: [] },
      { sourceFolderPath: '', modifiers: [] },
    ])

    expect(Object.keys(keymaps)).toEqual(['0'])
  })

  it('一层都没配置时不读书签树', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: '', modifiers: [] },
    ])

    expect(keymaps).toEqual({})
    expect(getTree).not.toHaveBeenCalled()
  })

  it('目录不存在时该层为空 keymap，不影响其他层', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: 'NaiveTab/layer2', modifiers: [] },
      { sourceFolderPath: 'NaiveTab/not-exist', modifiers: [] },
    ])

    expect(Object.keys(keymaps['0'])).toEqual(['KeyW'])
    expect(keymaps['1']).toEqual({})
  })

  it('白名单包含渲染虚拟码（Fn / SpaceSplit），键帽上的书签不会丢', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: 'NaiveTab/layer1', modifiers: [] },
    ])

    expect(keymaps['0']).toHaveProperty('Fn')
  })

  it('没有 [X] 前缀的书签不参与绑定', async () => {
    const keymaps = await buildLayerKeymaps([
      { sourceFolderPath: 'NaiveTab/layer3', modifiers: [] },
    ])

    expect(Object.keys(keymaps['0'])).toEqual(['KeyE'])
  })
})
