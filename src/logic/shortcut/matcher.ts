/**
 * @module shortcut/matcher
 * @description 快捷键匹配核心 — 位掩码比较，O(1) 修饰键集合匹配。
 *   支持 noModifierMode、输入框内过滤、URL 黑名单等高级匹配；
 *   matchLayerShortcut 在其上增加"按键属于哪个书签层"的解析。
 * @dependencies keyboard/keyboard-constants.ts（ALLOWED_SET）、keyboard/layer-matcher.ts、shortcut/utils.ts
 * @consumers contentScripts/index.ts、shortcut/shortcut-executor.ts、newtab/widgets/keyboardBookmark/index.vue
 * @see docs/features/global-shortcut.md
 * @see docs/features/bookmark.md#书签层
 */
import { ALLOWED_SET } from '@/logic/keyboard/keyboard-constants'
import { resolveBookmarkLayer } from '@/logic/keyboard/layer-matcher'
import {
  isUrlInBlacklist,
  isInInputElement,
  toModifierMask,
  toEventModifierMask,
} from './utils'
import type { TShortcutModifier } from './utils'

/**
 * 两套快捷键共用的前置过滤：重复按键、总开关、输入框、域名黑名单。
 * 抽出来是为了让书签（按层匹配）与命令（单一修饰键）走同一份判断，
 * 避免两处各自维护一份过滤顺序。
 */
const passesGates = (
  e: KeyboardEvent,
  isEnabled: boolean,
  shortcutInInputElement: boolean,
  urlBlacklist?: string[],
  hostname?: string,
): boolean => {
  if (e.repeat) return false
  if (!isEnabled) return false

  if (!shortcutInInputElement && isInInputElement(e)) return false

  // hostname 为空即跳过黑名单：扩展自身页面（chrome-extension://，hostname 为 ''）
  // 和 about:blank 都没有可比对的域名。黑名单的语义是"在这些域名下禁用"，
  // 不是"除白名单外全禁用"——用户在自己的新标签页上按快捷键，理应始终有效。
  //
  // 不要为了"让黑名单更严格"改成按 location.href 匹配：只要某条规则足够宽
  // （例如带上 chrome-extension），就会连带命中扩展页，新标签页快捷键集体失效，
  // 而且极难排查。这不是 bug，是有意留的短路。
  if (
    hostname &&
    urlBlacklist &&
    urlBlacklist.length > 0 &&
    isUrlInBlacklist(hostname, urlBlacklist)
  )
    return false

  return true
}

/**
 * 命令快捷键的匹配。
 *
 * 保持位置参数：调用方（命令执行器 / CS / 测试）都是逐个裸值传入，
 * 改成 options 只换来形式统一。按层匹配另用 TLayerShortcutOptions，两者不共用参数形态。
 */
export function matchShortcut(
  e: KeyboardEvent,
  isEnabled: boolean,
  globalShortcutModifiers: TShortcutModifier[],
  shortcutInInputElement: boolean,
  urlBlacklist?: string[],
  hostname?: string,
  noModifierMode?: boolean,
): string | null {
  if (
    !passesGates(e, isEnabled, shortcutInInputElement, urlBlacklist, hostname)
  )
    return null

  if (noModifierMode) {
    if (!ALLOWED_SET.has(e.code)) return null
    if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return null
    return e.code
  }

  if (!globalShortcutModifiers || globalShortcutModifiers.length === 0) {
    console.warn(
      '[NaiveTab] global shortcut enabled but modifiers is empty, shortcuts will not fire',
    )
    return null
  }

  if (toEventModifierMask(e) !== toModifierMask(globalShortcutModifiers))
    return null

  if (!ALLOWED_SET.has(e.code)) return null

  return e.code
}

export interface TLayerShortcutOptions {
  isEnabled: boolean
  /** 层配置（只有 modifiers 参与匹配） */
  layers: readonly { modifiers?: TShortcutModifier[] }[]
  /** true = 每层独立修饰键；false = 共用 globalModifiers，按键作用于当前层 */
  perLayerModifiers: boolean
  /** 当前激活层，共用模式下按键作用于它 */
  activeLayer: number
  /** 共用模式下使用的修饰键 */
  globalModifiers: TShortcutModifier[]
  shortcutInInputElement: boolean
  urlBlacklist?: string[]
  hostname?: string
  noModifierMode?: boolean
}

export interface TLayerShortcutMatch {
  layerIndex: number
  code: string
}

/** 共用模式修饰键为空只警告一次：该配置错误会持续存在，每次按键都打印会刷满控制台 */
let warnedEmptySharedModifiers = false

/**
 * 书签快捷键匹配：在 matchShortcut 的过滤之上解析出目标层。
 *
 * 无修饰键模式与分层修饰键互斥：没有修饰键就没有"选层"的依据，
 * 因此该模式下恒定作用于当前激活层。
 */
export function matchLayerShortcut(
  e: KeyboardEvent,
  options: TLayerShortcutOptions,
): TLayerShortcutMatch | null {
  const {
    isEnabled,
    layers,
    perLayerModifiers,
    activeLayer,
    globalModifiers,
    shortcutInInputElement,
    urlBlacklist,
    hostname,
    noModifierMode,
  } = options

  if (
    !passesGates(e, isEnabled, shortcutInInputElement, urlBlacklist, hostname)
  )
    return null

  if (!ALLOWED_SET.has(e.code)) return null

  if (noModifierMode) {
    if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return null
    return { layerIndex: activeLayer, code: e.code }
  }

  if (!perLayerModifiers && (globalModifiers ?? []).length === 0) {
    if (!warnedEmptySharedModifiers) {
      warnedEmptySharedModifiers = true
      console.warn(
        '[NaiveTab] bookmark shortcut enabled but modifiers is empty, shortcuts will not fire',
      )
    }
    return null
  }

  const layerIndex = resolveBookmarkLayer(
    toEventModifierMask(e),
    layers,
    perLayerModifiers,
    activeLayer,
    globalModifiers,
  )
  if (layerIndex === null) return null

  return { layerIndex, code: e.code }
}
