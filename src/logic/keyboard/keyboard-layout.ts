/**
 * @module keyboard/keyboard-layout
 * @description 键盘布局变换引擎：WKL 模式、macOS 修饰键交换、Space 键拆分、
 *   强调键注入。从 layouts/ 目录加载 19 种预设布局，运行时根据配置转换。
 * @dependencies keyboard/keyboard-constants.ts（强调键集合）、keyboard/layouts/（预设布局）
 * @consumers widgets/keyboardBookmark/logic.ts、components/KeyboardLayout.vue
 * @see docs/features/keyboard.md
 */
import { isMacOS } from '@/env'
import { localConfig } from '@/logic/config/state'
import {
  EMPHASIS_ONE_KEYS,
  EMPHASIS_TWO_KEYS,
  SPACE_KEYCODE_LIST,
} from './keyboard-constants'
import * as layouts from './layouts'

// ── 布局注册表 ─────────────────────────────────────────────
const KEYBOARD_PRESETS: Record<string, TKeyboardDefinition> = layouts

// ── 不可变变换函数 ──────────────────────────────────────────

/** 修饰键行（底行）的 y 坐标：以 Space 键定位。
 * 不能用 maxY 找「最后一行」：笔记本配列的半高方向键位于空格行下方
 * （y 更大，如 macbook / key98 的 y: 5.5），maxY 会落在方向键上，
 * 修饰键永远匹配不到，WKL 删除与 mac 交换随之静默失效 */
function bottomRowY(keys: TKeyDefinition[]): number | undefined {
  return keys.find((k) => k.code === 'Space')?.y
}

/** WKL 模式：移除底行的 Win/Meta 键 */
function applyWklMode(keys: TKeyDefinition[]): TKeyDefinition[] {
  const rowY = bottomRowY(keys)
  if (rowY === undefined) return keys
  return keys.filter(
    (k) => !(k.y === rowY && ['MetaLeft', 'MetaRight'].includes(k.code)),
  )
}

/** macOS 修饰键交换：只交换 code 和 label，不交换几何信息（x/y/w/h），
 *  避免 Meta/Alt 宽度不一致的布局（如 HHKB）出现样式错位 */
function applyMacSwap(keys: TKeyDefinition[]): TKeyDefinition[] {
  if (!isMacOS) return keys
  const rowY = bottomRowY(keys)
  if (rowY === undefined) return keys
  const lastRowKeys = keys.filter((k) => k.y === rowY)
  const swap = (a: string, b: string) => {
    const keyA = lastRowKeys.find((k) => k.code === a)
    const keyB = lastRowKeys.find((k) => k.code === b)
    if (keyA && keyB) {
      ;[keyA.code, keyB.code] = [keyB.code, keyA.code]
      ;[keyA.label, keyB.label] = [keyB.label, keyA.label]
      ;[keyA.textAlign, keyB.textAlign] = [keyB.textAlign, keyA.textAlign]
    }
  }
  swap('MetaLeft', 'AltLeft')
  swap('MetaRight', 'AltRight')
  return keys
}

/** Space 键拆分：把空格行的 Space 区域替换为变体键 */
function applySpaceSplit(
  keys: TKeyDefinition[],
  spaceVariants: TKeyboardDefinition['spaceVariants'],
  splitMode: string,
): TKeyDefinition[] {
  if (splitMode === 'space1') return keys
  const variants =
    spaceVariants?.[splitMode as keyof NonNullable<typeof spaceVariants>]
  if (!variants) return keys

  // 必须按 Space 键自身定位所在行，不能用 maxY 找「最后一行」：
  // 笔记本配列的半高方向键位于空格行下方（y 更大，如 macbook 的 y: 5.5），
  // maxY 会落在方向键上，Space 永远匹配不到，拆分随之静默失效
  const spaceKey = keys.find((k) => k.code === 'Space')
  if (!spaceKey) return keys

  const filtered = keys.filter(
    (k) => !(k.y === spaceKey.y && SPACE_KEYCODE_LIST.includes(k.code)),
  )

  let currentX = spaceKey.x
  for (const vKey of variants) {
    filtered.push({
      code: vKey.code,
      x: currentX,
      y: spaceKey.y,
      w: vKey.w,
      h: 1,
    })
    currentX += vKey.w
  }

  return filtered
}

/** 基于预设构造新键盘定义（不可变，不修改原始预设） */
function buildKeyboardDefinition(
  preset: TKeyboardDefinition,
  wklMode: boolean,
  splitSpace: string,
): TKeyboardDefinition {
  let keys = preset.keys.map((k) => ({ ...k }))

  // fixedModifiers 的布局（笔记本配列）物理修饰键顺序即目标顺序，两种变换都会改坏它
  if (!preset.fixedModifiers) {
    keys = wklMode ? applyWklMode(keys) : applyMacSwap(keys)
  }

  keys = applySpaceSplit(keys, preset.spaceVariants, splitSpace)

  return {
    id: preset.id,
    name: preset.name,
    keys,
    emphasisOneCodes: [...EMPHASIS_ONE_KEYS],
    emphasisTwoCodes: [...EMPHASIS_TWO_KEYS],
    fixedModifiers: preset.fixedModifiers,
  }
}

// ── 当前键盘配置 ───────────────────────────────────────────

export const currKeyboardConfig = computed((): TKeyboardDefinition => {
  const preset =
    KEYBOARD_PRESETS[localConfig.keyboardCommon.keyboardType] ??
    KEYBOARD_PRESETS.key61

  return buildKeyboardDefinition(
    preset,
    localConfig.keyboardCommon.keyboardWklMode,
    localConfig.keyboardCommon.splitSpace,
  )
})

export const keyboardCurrentModelAllKeyList = computed(() =>
  currKeyboardConfig.value.keys.map((k) => k.code),
)
