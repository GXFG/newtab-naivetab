/**
 * @module cache
 * @description Background 配置缓存 — SW 无法使用 Vue 响应式状态，采用启动时加载 + onChanged 自动更新模式。
 * @dependencies config/defaults.ts（默认值）、config/compress.ts（parseStoredData）
 * @consumers commands/registry.ts（execSwCommand 读取缓存）、messaging/port-manager.ts（按层取 keymap）
 * @pitfalls
 *   - onChanged 监听器必须返回 Promise（见 pitfalls.md），否则 SW 回收会截断异步操作
 *   - 分层 keymap 与 activeLayer 是两份独立缓存：按键由修饰键决定层，不存在"切层瞬间读到旧层"的窗口，
 *     所以取消了过去的 isBuildingLayerKeymap 冷却标志
 *   - 读配置失败时 cache 停在默认值，拿它重建 keymap 会写出 {}：重建方先看 getIsKeyboardBookmarkConfigReady
 *   - SW 和 CS 各自独立解析 gzip 配置，不通过 SW 广播分发（postMessage 开销与 gzip 解压同量级）
 * @see docs/architecture/background-modules.md#config/cache-配置缓存
 */
import { defaultConfig, KEYBOARD_COMMAND_CONFIG } from '@/logic/config/defaults'
import { log } from '@/logic/utils/common'
import { parseStoredData } from '@/logic/config/compress'
import {
  ACTIVE_LAYER_STORAGE_KEY,
  SYSTEM_KEYMAPS_STORAGE_KEY,
} from '@/logic/keyboard/keyboard-constants'

const CONFIG_LOAD_TIMEOUT_MS = 5000

// ── KeyboardBookmark 配置缓存 ─────────────────────────────────────────────

let cachedKeyboardBookmarkConfig = JSON.parse(
  JSON.stringify(defaultConfig.keyboardBookmark),
) as typeof defaultConfig.keyboardBookmark
cachedKeyboardBookmarkConfig.keymap = {}

/**
 * bookmark 配置是否已真正读到（解析成功，或确认 storage 里没有配置）。
 *
 * 读取失败/超时后 cache 仍是默认值（layers 全空），拿它重建会把用户 keymap 覆盖成 {}。
 */
let isKeyboardBookmarkConfigReady = false

let bookmarkConfigLoadingPromise: Promise<void> | null = null

// ── 分层 keymap 缓存（source=1，来自 chrome.storage.local）─────────────────

let cachedSystemKeymaps: Record<string, Record<string, TBookmarkEntry>> = {}

/** 当前激活层，只用于共用模式（修饰键作用于当前层）与切层反馈 */
let cachedActiveLayer = 0

// ── KeyboardCommand 配置缓存 ──────────────────────────────────────────────

let cachedKeyboardCommandConfig = JSON.parse(
  JSON.stringify(KEYBOARD_COMMAND_CONFIG),
) as typeof KEYBOARD_COMMAND_CONFIG
cachedKeyboardCommandConfig.keymap = {}

let commandConfigLoadingPromise: Promise<void> | null = null

// ── 监听配置变化，自动更新缓存 ─────────────────────────────────────────────

chrome.storage.onChanged.addListener((changes, areaName) => {
  const promises: Promise<void>[] = []

  if (changes['naive-tab-keyboardBookmark']) {
    const raw = changes['naive-tab-keyboardBookmark'].newValue as string
    if (raw && raw.length > 0) {
      const p = parseStoredData(raw)
        .then((parsed) => {
          cachedKeyboardBookmarkConfig = parsed.data
          isKeyboardBookmarkConfigReady = true
          log('KeyboardBookmark config updated')
        })
        .catch((e) => {
          log('Update keyboardBookmark cache error', e)
        })
      promises.push(p)
    } else {
      cachedKeyboardBookmarkConfig = JSON.parse(
        JSON.stringify(defaultConfig.keyboardBookmark),
      )
      cachedKeyboardBookmarkConfig.keymap = {}
      isKeyboardBookmarkConfigReady = true
      log('KeyboardBookmark config removed, reset to defaults')
    }
  }

  if (changes['naive-tab-keyboardCommand']) {
    const raw = changes['naive-tab-keyboardCommand'].newValue as string
    if (raw && raw.length > 0) {
      const p = parseStoredData(raw)
        .then((parsed) => {
          cachedKeyboardCommandConfig = parsed.data
          log('KeyboardCommand config updated')
        })
        .catch((e) => {
          log('Update keyboardCommand cache error', e)
        })
      promises.push(p)
    } else {
      cachedKeyboardCommandConfig = JSON.parse(
        JSON.stringify(KEYBOARD_COMMAND_CONFIG),
      )
      cachedKeyboardCommandConfig.keymap = {}
      log('KeyboardCommand config removed, reset to defaults')
    }
  }

  if (areaName === 'local' && changes[SYSTEM_KEYMAPS_STORAGE_KEY]) {
    const newKeymaps = changes[SYSTEM_KEYMAPS_STORAGE_KEY].newValue as
      Record<string, Record<string, TBookmarkEntry>> | undefined
    cachedSystemKeymaps = newKeymaps ?? {}
    log('System keymaps updated from storage.local')
  }

  if (areaName === 'local' && changes[ACTIVE_LAYER_STORAGE_KEY]) {
    const newLayer = changes[ACTIVE_LAYER_STORAGE_KEY].newValue as
      number | undefined
    cachedActiveLayer = typeof newLayer === 'number' ? newLayer : 0
  }

  if (promises.length > 0) {
    return Promise.all(promises).then(() => undefined)
  }
})

// ── 加载并缓存 keyboardBookmark 配置 ──────────────────────────────────────

export const loadAndCacheKeyboardBookmarkConfig = (): Promise<void> => {
  if (bookmarkConfigLoadingPromise) {
    return bookmarkConfigLoadingPromise
  }
  bookmarkConfigLoadingPromise = (async () => {
    let timeoutTimer: ReturnType<typeof setTimeout>
    const timeoutPromise = new Promise<void>((_, reject) => {
      timeoutTimer = setTimeout(
        () => reject(new Error('Load keyboardBookmark config timeout')),
        CONFIG_LOAD_TIMEOUT_MS,
      )
    })

    try {
      await Promise.race([
        chrome.storage.sync
          .get('naive-tab-keyboardBookmark')
          .then(async (data) => {
            const raw = data['naive-tab-keyboardBookmark'] as string
            if (raw && raw.length > 0) {
              const parsed = await parseStoredData(raw)
              cachedKeyboardBookmarkConfig = parsed.data
              log('KeyboardBookmark config cached')
            } else {
              log('No keyboardBookmark config in storage, using defaults')
            }
            // 两条分支都拿到了 storage 的真实状态（解析成功 / 确实没有），与超时、异常区分开
            isKeyboardBookmarkConfigReady = true
          }),
        timeoutPromise,
      ])
    } catch (e) {
      log('Load keyboardBookmark config error', e)
    } finally {
      clearTimeout(timeoutTimer!)
      bookmarkConfigLoadingPromise = null
    }
  })()
  return bookmarkConfigLoadingPromise
}

// ── 加载分层 keymap 与激活层（source=1，来自 chrome.storage.local）────────

export const loadAndCacheSystemKeymaps = async (): Promise<void> => {
  try {
    const data = await chrome.storage.local.get([
      SYSTEM_KEYMAPS_STORAGE_KEY,
      ACTIVE_LAYER_STORAGE_KEY,
    ])
    const keymaps = data[SYSTEM_KEYMAPS_STORAGE_KEY] as
      Record<string, Record<string, TBookmarkEntry>> | undefined
    if (keymaps) {
      cachedSystemKeymaps = keymaps
      log('System keymaps loaded from storage.local')
    }
    const activeLayer = data[ACTIVE_LAYER_STORAGE_KEY]
    if (typeof activeLayer === 'number') cachedActiveLayer = activeLayer
  } catch (e) {
    log('Load system keymaps error', e)
  }
}

// ── 加载并缓存 keyboardCommand 配置 ───────────────────────────────────────

export const loadAndCacheKeyboardCommandConfig = (): Promise<void> => {
  if (commandConfigLoadingPromise) {
    return commandConfigLoadingPromise
  }
  commandConfigLoadingPromise = (async () => {
    let timeoutTimer: ReturnType<typeof setTimeout>
    const timeoutPromise = new Promise<void>((_, reject) => {
      timeoutTimer = setTimeout(
        () => reject(new Error('Load keyboardCommand config timeout')),
        CONFIG_LOAD_TIMEOUT_MS,
      )
    })

    try {
      await Promise.race([
        chrome.storage.sync
          .get('naive-tab-keyboardCommand')
          .then(async (data) => {
            const raw = data['naive-tab-keyboardCommand'] as string
            if (raw && raw.length > 0) {
              const parsed = await parseStoredData(raw)
              cachedKeyboardCommandConfig = parsed.data
              log('KeyboardCommand config cached')
            } else {
              log('No keyboardCommand config in storage, using defaults')
            }
          }),
        timeoutPromise,
      ])
    } catch (e) {
      log('Load keyboardCommand config error', e)
    } finally {
      clearTimeout(timeoutTimer!)
      commandConfigLoadingPromise = null
    }
  })()
  return commandConfigLoadingPromise
}

// ── 读取缓存（供外部调用） ─────────────────────────────────────────────────

export const getCachedKeyboardBookmarkConfig = () =>
  cachedKeyboardBookmarkConfig
export const getCachedKeyboardCommandConfig = () => cachedKeyboardCommandConfig
export const getCachedActiveLayer = () => cachedActiveLayer
export const getIsKeyboardBookmarkConfigReady = () =>
  isKeyboardBookmarkConfigReady

/** 取指定层的 keymap；未配置的层返回空对象 */
export const getCachedSystemKeymapForLayer = (layerIndex: number) =>
  cachedSystemKeymaps[String(layerIndex)] ?? {}

/**
 * 获取当前键盘书签层配置（供 commands/registry.ts 使用）。
 *
 * 为什么放在 cache.ts 而非 main.ts：
 * commands/registry.ts 被 main.ts 导入（用于 execSwCommand 分发），
 * 而 registry.ts 需要读取层配置。
 * 放在此模块可避免循环依赖。
 */
export const getCachedKeyboardBookmarkLayers = () => {
  const config = getCachedKeyboardBookmarkConfig()
  return config?.layers ?? []
}
