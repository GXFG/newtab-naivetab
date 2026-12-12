/**
 * @module commands/layer-keymap-builder
 * @description SW 端分层 keymap 的构建与重建监听。
 *   所有已配置层的 keymap 一次性写入 chrome.storage.local：按键时按层查表即可打开
 *   任意层书签，切层只改激活层下标、不再重建 keymap。
 * @dependencies chrome.bookmarks API（bookmarks 权限）、keyboard/keymap-builder.ts（一次读树构建 + 写入）、
 *   config/cache.ts（层配置与就绪状态）、config/init-guard.ts（等初始化完成）
 * @see docs/decisions/0010-per-layer-modifier-keys.md
 */

import { log } from '@/logic/utils/common'
import {
  buildLayerKeymaps,
  saveLayerKeymaps,
} from '@/logic/keyboard/keymap-builder'
import { SYSTEM_KEYMAPS_STORAGE_KEY } from '@/logic/keyboard/keyboard-constants'
import { BookmarkSource } from '@/common/widget-constants'
import {
  getCachedKeyboardBookmarkConfig,
  getCachedKeyboardBookmarkLayers,
  getIsKeyboardBookmarkConfigReady,
} from '../config/cache'
import { waitInitialized } from '../config/init-guard'

/**
 * 重建并写入所有已配置层的 keymap。
 *
 * 书签源不是浏览器书签时写空对象：切回内部书签后不应残留系统 keymap。
 *
 * 只在拿到可信输入时才写：解析抛错时不写；配置没读到（sync 失败/超时）时 layers 全空、
 * buildLayerKeymaps 会「成功」返回 {}，也要跳过——那不是"用户删光了层"。
 * 两种情况都保留上一次的数据，避免一次瞬时失败把用户的快捷键清空。
 */
export const buildAndSaveLayerKeymaps = async (): Promise<void> => {
  await waitInitialized()

  if (!getIsKeyboardBookmarkConfigReady()) {
    log('Skip layer keymap build: bookmark config not ready')
    return
  }

  const config = getCachedKeyboardBookmarkConfig()
  const isBrowserSource = config.source === BookmarkSource.BROWSER

  try {
    const keymaps = isBrowserSource
      ? await buildLayerKeymaps(getCachedKeyboardBookmarkLayers())
      : {}
    await saveLayerKeymaps(keymaps)
    log(
      `Built layer keymaps: ${Object.keys(keymaps)
        .map(
          (layer) =>
            `layer${Number(layer) + 1}=${Object.keys(keymaps[layer]).length}`,
        )
        .join(', ')}`,
    )
  } catch (e) {
    log('Build layer keymaps error:', e)
  }
}

/**
 * 书签批量整理（拖动/多选删除）时事件会连着来，合并成一次重建。
 *
 * 300ms 同时用于盖住 sync 配置的异步解析（实测几毫秒），让重建读到新的 layers。
 * 这是时间耦合、不是同步保证：万一某次解析超过 300ms，本次会拿旧 layers 覆盖掉
 * newtab 刚写好的值。不为这个极端情况加等待——newtab 聚焦/可见时的兜底重建、
 * 以及下一次书签或配置变更都会把正确值写回来。
 */
const REBUILD_DEBOUNCE_MS = 300

/**
 * 注册重建触发点。
 *
 * 过去只在切层时重建，书签改动要等下一次切层才生效；
 * 分层常驻后没有"切层"这个时机，必须自己监听书签变化。
 */
export const setupKeymapWatchers = () => {
  let timer: ReturnType<typeof setTimeout> | undefined

  const scheduleRebuild = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      void buildAndSaveLayerKeymaps()
    }, REBUILD_DEBOUNCE_MS)
  }

  // 五个事件 Chrome / Firefox 都有，且 bookmarks 是必需权限（manifest.permissions），
  // 所以不做存在性判断。这里抛错会中断 SW 模块加载，后续 listener 全部不注册。
  const bookmarkEvents = [
    'onCreated',
    'onRemoved',
    'onChanged',
    'onMoved',
    'onChildrenReordered',
  ] as const
  for (const event of bookmarkEvents) {
    chrome.bookmarks[event].addListener(scheduleRebuild)
  }

  // 层文件夹、书签源都属于 sync 配置：不跟着重建的话，
  // 新绑定的文件夹会一直读到上一次的 keymap
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes['naive-tab-keyboardBookmark']) {
      scheduleRebuild()
    }
  })

  // 首次启动 / 升级后还没有分层数据：立即构建，不走防抖
  waitInitialized().then(async () => {
    const stored = await chrome.storage.local.get(SYSTEM_KEYMAPS_STORAGE_KEY)
    if (!stored[SYSTEM_KEYMAPS_STORAGE_KEY]) {
      void buildAndSaveLayerKeymaps()
    }
  })
}
