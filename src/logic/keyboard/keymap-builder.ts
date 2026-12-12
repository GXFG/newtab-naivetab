/**
 * @module keyboard/keymap-builder
 * @description 把所有已配置层的书签文件夹一次性解析成 {层索引: keymap}，写入 chrome.storage.local。
 *   SW 与 newtab 共用：SW 负责书签变更/配置变更后的重建，newtab 在获得焦点时兜底刷新。
 * @dependencies bookmark/parser.ts（parseBookmarkFolderFromTree）、keyboard-constants.ts
 * @consumers background/commands/layer-keymap-builder.ts、logic/keyboard/bookmark-state.ts
 * @see docs/features/bookmark.md#书签层
 */
import { parseBookmarkFolderFromTree } from '@/logic/bookmark/parser'
import type { TLayerConfig } from '@/common/widget-constants'
import {
  KEYMAP_PARSE_CODES,
  SYSTEM_KEYMAPS_STORAGE_KEY,
} from './keyboard-constants'

export type TLayerKeymap = Record<string, TBookmarkEntry>
export type TLayerKeymapMap = Record<string, TLayerKeymap>

/**
 * 构建所有已配置层的 keymap。
 *
 * 只读一次书签树：每层各调一次 getTree 会把整棵树读 N 遍，
 * 用户书签上千条时这是主要耗时。
 *
 * 未配置 sourceFolderPath 的层不出现在结果里——它们没有对应的书签文件夹，
 * 也就不应该有 keymap。返回空对象是正常结果（用户没配层），调用方照常写入即可，
 * 正是靠整份覆盖清掉上一份数据。
 */
export const buildLayerKeymaps = async (
  layers: readonly TLayerConfig[],
): Promise<TLayerKeymapMap> => {
  const configured = layers
    .map((layer, index) => ({ index, path: layer?.sourceFolderPath }))
    .filter((item): item is { index: number; path: string } => !!item.path)

  if (configured.length === 0) return {}

  const tree = await chrome.bookmarks.getTree()
  const keymaps: TLayerKeymapMap = {}

  for (const { index, path } of configured) {
    const parsed = parseBookmarkFolderFromTree(tree, path, KEYMAP_PARSE_CODES)
    keymaps[index] = Object.fromEntries(
      parsed.entries.map((e) => [e.code, { url: e.url, name: e.name || '' }]),
    )
  }

  return keymaps
}

/** 把分层 keymap 整份写入 storage.local（跨上下文共享的唯一数据源） */
export const saveLayerKeymaps = async (keymaps: TLayerKeymapMap) => {
  await chrome.storage.local.set({ [SYSTEM_KEYMAPS_STORAGE_KEY]: keymaps })
}
