/**
 * @module keyboard/layer-matcher
 * @description 按键 → 书签层的解析，以及已配置层之间的轮转。两种修饰键模式：
 *   - shared（共用）：所有层共用一个修饰键，按键作用于当前激活层（旧行为）
 *   - perLayer（独立）：每层自带修饰键，按键直接选中该层，与激活层无关
 *   纯函数，CS 与 newtab 共用（SW 不匹配按键，只按 CS 传来的层号取 keymap），
 *   保证两端"哪个键开哪层"的判断一致；轮转规则同理（滚轮/侧键/切层命令共用）。
 * @dependencies shortcut/utils.ts（toModifierMask）
 * @consumers shortcut/matcher.ts（matchLayerShortcut）、composables/useKeyboardLayerWheel、
 *   composables/useKeyboardLayerMouseButtons、background/commands/registry.ts（cycleBookmarkLayers）
 * @see docs/features/bookmark.md#书签层
 */
import { toModifierMask, type TShortcutModifier } from '@/logic/shortcut/utils'

/**
 * 解析按键的修饰键掩码属于哪一层。
 *
 * @param eventMask 本次按键的位掩码（由 toEventModifierMask 计算）
 * @param layers 层配置数组，下标即层索引
 * @param activeLayer 当前激活层（共用模式下按键作用于它；独立模式下不参与判断）
 * @returns 命中的层索引；无命中返回 null
 *
 * 独立模式下修饰键相同的多个层属于非法配置（设置面板会校验），
 * 这里仍按"索引最小者优先"兜底，不因脏数据抛错或落到随机层。
 */
export const resolveBookmarkLayer = (
  eventMask: number,
  layers: readonly { modifiers?: TShortcutModifier[] }[],
  perLayerModifiers: boolean,
  activeLayer: number,
  sharedModifiers: TShortcutModifier[],
): number | null => {
  if (!perLayerModifiers) {
    const mask = toModifierMask(sharedModifiers ?? [])
    return mask !== 0 && mask === eventMask ? activeLayer : null
  }

  for (let i = 0; i < layers.length; i++) {
    const mask = toModifierMask(layers[i]?.modifiers ?? [])
    // 掩码为 0 = 该层未分配修饰键，不参与匹配。
    // 若放行，它会与 noModifierMode 抢"无修饰键"这个入口。
    if (mask !== 0 && mask === eventMask) return i
  }
  return null
}

/**
 * 在已配置的层之间按步长轮转（滚轮、鼠标侧键、cycleBookmarkLayers 命令共用）。
 *
 * 只遍历有 sourceFolderPath 的层：未配置的层没有 keymap，切过去等于整层失灵。
 * 三个入口原本各写一份相同的取模逻辑，规则改动时容易只改一处。
 *
 * @param configured 已配置层的索引，顺序即轮转顺序
 * @param current 当前激活层
 * @param step +1 前进 / -1 后退
 * @returns 目标层索引；不足两层，或 current 不在已配置列表里时返回 null
 *   （由调用方决定保持现状还是回退到端点，不在这里隐式选层）
 */
export const nextConfiguredLayer = (
  configured: readonly number[],
  current: number,
  step: 1 | -1,
): number | null => {
  if (configured.length <= 1) return null
  const pos = configured.indexOf(current)
  if (pos === -1) return null
  return configured[(pos + step + configured.length) % configured.length]
}
