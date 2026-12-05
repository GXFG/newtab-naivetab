import { isMacOS } from '@/env'

/**
 * MacBook（14/16 英寸，M 系列起）ANSI 配列：6 行 × 14.5u，78 个物理键。
 *
 * 全部数值来自对真机键盘正面照的像素测量（标准 1u ≈ 78px、格位 97px），不是按总宽推算：
 * - 键区 14.5u：从行首键帽左缘到行尾键帽右缘连续量得
 * - 功能行：esc 1.5u，F1-F12 与右上角 F13 共 13 个键全部 1u
 * - 数字行 / Q 行末位：delete 1.5u、`\` 1u（比桌面 ANSI 窄）
 * - A 行 return 1.75u、Z 行左右 shift 各 2.25u
 * - 底行：空格 5u，左缘对齐 C、右缘对齐 M；两侧 command 1.25u（比 option / fn 宽）
 * - 方向键：四个半高键组成倒 T，↑ 在 ↓ 正上方，← ↓ → 位于底行下半
 * - 右上角用 F13 占真机的 Touch ID 位，使该键可绑定书签
 *
 * 其他与桌面配列的差异：
 * - 功能行全高且与数字行紧贴，没有 F 区与主键区的视觉分隔
 * - 无导航簇（Home/End/PgUp/PgDn 靠 Fn 组合），无右侧 Control
 *
 * fixedModifiers：底行物理顺序就是 ⌃ ⌥ ⌘，macOS 语义与物理一致，
 * 因此不能被 WKL 删除 ⌘、也不能被运行时的 macSwap 交换（否则 ⌘ 会跑到 ⌥ 外侧）。
 */
const KEY_AREA_WIDTH = 14.5

/** 底行：fn 1 + ⌃ 1 + ⌥ 1 + ⌘ 1.25 + space 5 + ⌘ 1.25 + ⌥ 1 + 方向键区 3 */
const BOTTOM_FN_WIDTH = 1
const BOTTOM_MOD_WIDTH = 1
const BOTTOM_CMD_WIDTH = 1.25
/** 空格左缘对齐 C 键、右缘对齐 M 键（C→M 共 5 个字母键） */
const BOTTOM_SPACE_WIDTH = 5

export const macbook: TKeyboardDefinition = {
  id: 'macbook',
  name: 'MacBook',
  fixedModifiers: true,
  keys: [
    // 功能行：esc 1.5u + F1-F12（各 1u）+ Touch ID 1u
    {
      code: 'Escape',
      x: 0,
      y: 0,
      w: 1.5,
      label: isMacOS ? 'esc' : 'Esc',
      textAlign: 'left',
    },
    { code: 'F1', x: 1.5, y: 0 },
    { code: 'F2', x: 2.5, y: 0 },
    { code: 'F3', x: 3.5, y: 0 },
    { code: 'F4', x: 4.5, y: 0 },
    { code: 'F5', x: 5.5, y: 0 },
    { code: 'F6', x: 6.5, y: 0 },
    { code: 'F7', x: 7.5, y: 0 },
    { code: 'F8', x: 8.5, y: 0 },
    { code: 'F9', x: 9.5, y: 0 },
    { code: 'F10', x: 10.5, y: 0 },
    { code: 'F11', x: 11.5, y: 0 },
    { code: 'F12', x: 12.5, y: 0 },
    // 右上角：真机是 Touch ID（电源键 + 指纹），不产生 KeyboardEvent；
    // 这里改用 F13 占位，使它成为可绑定书签的普通键
    { code: 'F13', x: 13.5, y: 0, w: 1 },
    // 数字行：13 个 1u + delete 1.5u
    { code: 'Backquote', x: 0, y: 1 },
    { code: 'Digit1', x: 1, y: 1 },
    { code: 'Digit2', x: 2, y: 1 },
    { code: 'Digit3', x: 3, y: 1 },
    { code: 'Digit4', x: 4, y: 1 },
    { code: 'Digit5', x: 5, y: 1 },
    { code: 'Digit6', x: 6, y: 1 },
    { code: 'Digit7', x: 7, y: 1 },
    { code: 'Digit8', x: 8, y: 1 },
    { code: 'Digit9', x: 9, y: 1 },
    { code: 'Digit0', x: 10, y: 1 },
    { code: 'Minus', x: 11, y: 1 },
    { code: 'Equal', x: 12, y: 1 },
    {
      code: 'Backspace',
      x: 13,
      y: 1,
      w: 1.5,
      label: isMacOS ? 'delete' : 'Backspace',
      textAlign: 'right',
    },
    // Q 行：tab 1.5u + 13 个 1u（末位 `\` 也是 1u）
    {
      code: 'Tab',
      x: 0,
      y: 2,
      w: 1.5,
      label: isMacOS ? 'tab' : 'Tab',
      textAlign: 'left',
    },
    { code: 'KeyQ', x: 1.5, y: 2 },
    { code: 'KeyW', x: 2.5, y: 2 },
    { code: 'KeyE', x: 3.5, y: 2 },
    { code: 'KeyR', x: 4.5, y: 2 },
    { code: 'KeyT', x: 5.5, y: 2 },
    { code: 'KeyY', x: 6.5, y: 2 },
    { code: 'KeyU', x: 7.5, y: 2 },
    { code: 'KeyI', x: 8.5, y: 2 },
    { code: 'KeyO', x: 9.5, y: 2 },
    { code: 'KeyP', x: 10.5, y: 2 },
    { code: 'BracketLeft', x: 11.5, y: 2 },
    { code: 'BracketRight', x: 12.5, y: 2 },
    { code: 'Backslash', x: 13.5, y: 2 },
    // A 行：caps lock 1.75u + 11 个 1u + return 1.75u
    {
      code: 'CapsLock',
      x: 0,
      y: 3,
      w: 1.75,
      label: isMacOS ? 'caps lock' : 'Caps Lock',
      textAlign: 'left',
    },
    { code: 'KeyA', x: 1.75, y: 3 },
    { code: 'KeyS', x: 2.75, y: 3 },
    { code: 'KeyD', x: 3.75, y: 3 },
    { code: 'KeyF', x: 4.75, y: 3 },
    { code: 'KeyG', x: 5.75, y: 3 },
    { code: 'KeyH', x: 6.75, y: 3 },
    { code: 'KeyJ', x: 7.75, y: 3 },
    { code: 'KeyK', x: 8.75, y: 3 },
    { code: 'KeyL', x: 9.75, y: 3 },
    { code: 'Semicolon', x: 10.75, y: 3 },
    { code: 'Quote', x: 11.75, y: 3 },
    {
      code: 'Enter',
      x: 12.75,
      y: 3,
      w: 1.75,
      label: isMacOS ? 'return' : 'Enter',
      textAlign: 'right',
    },
    // Z 行：左右 shift 各 2.25u + 10 个 1u
    {
      code: 'ShiftLeft',
      x: 0,
      y: 4,
      w: 2.25,
      label: isMacOS ? 'shift' : 'Shift',
      textAlign: 'left',
    },
    { code: 'KeyZ', x: 2.25, y: 4 },
    { code: 'KeyX', x: 3.25, y: 4 },
    { code: 'KeyC', x: 4.25, y: 4 },
    { code: 'KeyV', x: 5.25, y: 4 },
    { code: 'KeyB', x: 6.25, y: 4 },
    { code: 'KeyN', x: 7.25, y: 4 },
    { code: 'KeyM', x: 8.25, y: 4 },
    { code: 'Comma', x: 9.25, y: 4 },
    { code: 'Period', x: 10.25, y: 4 },
    { code: 'Slash', x: 11.25, y: 4 },
    {
      code: 'ShiftRight',
      x: 12.25,
      y: 4,
      w: 2.25,
      label: isMacOS ? 'shift' : 'Shift',
      textAlign: 'right',
    },
    // 底行：fn → ⌃ → ⌥ → ⌘ 1.25u → space 5u（对齐 C→M）→ ⌘ 1.25u → ⌥ → 方向键区 3u
    {
      code: 'Fn',
      x: 0,
      y: 5,
      w: BOTTOM_FN_WIDTH,
      label: isMacOS ? 'fn' : 'Fn',
      textAlign: 'right',
    },
    {
      code: 'ControlLeft',
      x: BOTTOM_FN_WIDTH,
      y: 5,
      w: BOTTOM_MOD_WIDTH,
      label: isMacOS ? '⌃' : 'Ctrl',
      textAlign: 'right',
    },
    {
      code: 'AltLeft',
      x: BOTTOM_FN_WIDTH + BOTTOM_MOD_WIDTH,
      y: 5,
      w: BOTTOM_MOD_WIDTH,
      label: isMacOS ? '⌥' : 'Alt',
      textAlign: 'right',
    },
    {
      code: 'MetaLeft',
      x: BOTTOM_FN_WIDTH + BOTTOM_MOD_WIDTH * 2,
      y: 5,
      w: BOTTOM_CMD_WIDTH,
      label: isMacOS ? '⌘' : 'Win',
      textAlign: 'right',
    },
    {
      code: 'Space',
      x: BOTTOM_FN_WIDTH + BOTTOM_MOD_WIDTH * 2 + BOTTOM_CMD_WIDTH,
      y: 5,
      w: BOTTOM_SPACE_WIDTH,
    },
    {
      code: 'MetaRight',
      x:
        BOTTOM_FN_WIDTH +
        BOTTOM_MOD_WIDTH * 2 +
        BOTTOM_CMD_WIDTH +
        BOTTOM_SPACE_WIDTH,
      y: 5,
      w: BOTTOM_CMD_WIDTH,
      label: isMacOS ? '⌘' : 'Win',
      textAlign: 'left',
    },
    {
      code: 'AltRight',
      x:
        BOTTOM_FN_WIDTH +
        BOTTOM_MOD_WIDTH * 2 +
        BOTTOM_CMD_WIDTH * 2 +
        BOTTOM_SPACE_WIDTH,
      y: 5,
      w: BOTTOM_MOD_WIDTH,
      label: isMacOS ? '⌥' : 'Alt',
      textAlign: 'left',
    },
    // 方向键：四个半高键组成倒 T，↑ 在 ↓ 正上方，← ↓ → 在底行下半
    {
      code: 'ArrowLeft',
      x: KEY_AREA_WIDTH - 3,
      y: 5.5,
      w: 1,
      h: 0.5,
    },
    {
      code: 'ArrowUp',
      x: KEY_AREA_WIDTH - 2,
      y: 5,
      w: 1,
      h: 0.5,
    },
    {
      code: 'ArrowDown',
      x: KEY_AREA_WIDTH - 2,
      y: 5.5,
      w: 1,
      h: 0.5,
    },
    {
      code: 'ArrowRight',
      x: KEY_AREA_WIDTH - 1,
      y: 5.5,
      w: 1,
      h: 0.5,
    },
  ],
  spaceVariants: {
    space1: [{ code: 'Space', w: BOTTOM_SPACE_WIDTH }],
    space2: [
      { code: 'Space', w: BOTTOM_SPACE_WIDTH / 2 },
      { code: 'SpaceSplit1', w: BOTTOM_SPACE_WIDTH / 2 },
    ],
    space3: [
      { code: 'Space', w: 1.75 },
      { code: 'SpaceSplit1', w: 1.5 },
      { code: 'SpaceSplit2', w: 1.75 },
    ],
  },
}
