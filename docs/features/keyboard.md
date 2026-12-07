# 键盘系统架构

## 概述

键盘系统负责在 NaiveTab 新标签页中渲染可定制的虚拟键盘，提供多套布局定义、键帽视觉风格与主题预设。键盘与书签 Widget（`keyboardBookmark`）和全局命令快捷键共享视觉渲染逻辑。

数量的唯一来源是代码：布局见 `layouts/index.ts` 的导出，主题见 `themes/index.ts` 的 `KEYCAP_PREINSTALL_GROUPS`，默认值见 `KEYBOARD_COMMON_CONFIG`。本文不重复这些清单。

**业务范围：** 本文档描述通用键盘引擎（布局、渲染、主题、拖拽）。Widget 专属内容（书签绑定、keymap、层切换）见 [bookmark.md](bookmark.md)。

---

## 配置命名空间

| 命名空间 | 配置文件 | 用途 |
|----------|----------|------|
| `keyboardCommon` | `src/logic/config/defaults.ts` | 键盘视觉样式（布局、键帽、外壳、配色） |
| `keyboardBookmark` | `src/newtab/widgets/keyboardBookmark/config.ts` | Widget 业务数据（keymap、位置、来源模式） |

另有 `keyboardCommand` 配置在 `src/logic/shortcut/shortcut-command.ts` 中——**不是可视 Widget**，是全局命令快捷键系统。

---

## 键盘布局系统

### 文件

- `src/logic/keyboard/keyboard-layout.ts` — 布局定义与运行时转换（WKL/Mac 替换/空格分割）
- `src/logic/keyboard/keyboard-constants.ts` — 按键默认配置（label/size/textAlign）、强调键集合、`ALL_KEYBOARD_CODES`
- `src/logic/config/defaults.ts` — `KEYBOARD_COMMON_CONFIG` 默认配置
- `src/logic/keyboard/themes/` — 键帽主题预设，按系列分组导出，见 `themes/index.ts`
- `src/logic/keyboard/keyboard-options.ts` — UI 选择器选项（键盘类型、空格拆分、键帽类型、禁用按键列表）
- `src/logic/bookmark/api.ts` — 浏览器书签读取 API 封装（`getBrowserBookmark`、`getFaviconFromUrl`）
- `src/logic/bookmark/parser.ts` — 书签解析器（解析 chrome.bookmarks 构建 keymap、`findFolderByPath`）
- `src/logic/bookmark/mutations.ts` — 书签变更操作（`swapBookmarksInSourceFolder`、`removeBookmarkFromSourceFolder`）
- `src/logic/keyboard/bookmark-export.ts` — 书签导出模块（`exportKeymapToBrowser`、`addBookmarkToSourceFolder`）
- `src/logic/keyboard/layouts/` — 键盘布局定义，统一导出自 `layouts/index.ts`

### 可用布局

唯一来源是 `layouts/index.ts` 的导出；默认布局是 `KEYBOARD_COMMON_CONFIG.keyboardType`（`src/logic/config/defaults.ts`）。

### 布局数据结构

```ts
// 单个键位定义（坐标系统）
interface TKeyDefinition {
  code: string            // KeyboardEvent.code（如 'Escape', 'KeyA'）
  x: number               // 水平坐标（以 1u 键宽为单位）
  y: number               // 垂直坐标（以 1u 键高为单位）
  w?: number              // 宽度，默认 1（支持 1.5, 2.25 等分数/小数）
  h?: number              // 高度，默认 1
  label?: string          // 显示标签，回退到 KEYBOARD_CODE_TO_DEFAULT_CONFIG
  textAlign?: 'left' | 'center' | 'right'  // 文字对齐
}

// 完整键盘布局定义
interface TKeyboardDefinition {
  id: string                              // 布局唯一标识（如 'key67'）
  name: string                            // 布局名称（如 '67'）
  keys: TKeyDefinition[]                  // 所有键位的坐标数组
  emphasisOneCodes?: string[]             // 强调色组 1（修饰键、功能键等）
  emphasisTwoCodes?: string[]             // 强调色组 2（Escape、Enter、方向键等）
  fixedModifiers?: boolean                // 修饰键由物理布局决定（笔记本配列），跳过 WKL 与 macOS 交换
}
```

**核心变化（v2.3.0）：** 布局从 `list: string[][]`（二维行数组 + flex 渲染）改为 `keys: TKeyDefinition[]`（坐标数组 + 绝对定位）。优势：
- 支持跨行/跨列键位（如 104 键大回车、数字键盘 0 键）
- 每个键独立控制位置、宽高、标签、对齐
- 为未来自定义名牌和拖拽建键盘奠定基础
- 消除 flex 布局的转换层，预设直接手写坐标定义

旧版 `list` 和 `custom` 字段已被移除，所有读取逻辑直接基于 `keys` 数组。

### 运行时转换

1. **强调键注入**：所有布局自动注入 `emphasisOneCodes` 和 `emphasisTwoCodes`（来自 `keyboard-constants.ts`）
2. **WKL 模式**：`localConfig.keyboardCommon.keyboardWklMode` 为 `true` 时，移除最后一行的 Win/Meta 键
3. **Mac 自动替换**：非 WKL 模式且用户为 macOS 时，交换最后一行 `AltLeft <-> MetaLeft` 和 `AltRight <-> MetaRight` 的 code 与 label（不动 x/y/w/h，避免 Meta/Alt 宽度不同的布局错位）
4. **笔记本配列保护**：布局声明 `fixedModifiers: true` 时跳过 2、3 两步——它的物理修饰键顺序（⌃ ⌥ ⌘）本身就是目标顺序，WKL 会删掉 ⌘、macSwap 会把 ⌘ 移到 ⌥ 外侧，两者都会让配列与真机相反。设置面板据此禁用 WKL 开关并给出提示，避免「点了没反应」的静默失效
5. **空格分割**：`localConfig.keyboardCommon.splitSpace` 为 `'space2'` 或 `'space3'` 时，删除最后一行原有 `Space` 相关键，插入新的 `Space`/`SpaceSplit1`/`SpaceSplit2` 坐标定义

### 核心导出

```ts
/** 当前布局的完整坐标定义（结构化深拷贝，避免修改冻结的默认配置） */
const currKeyboardConfig: ComputedRef<TKeyboardDefinition>
// 返回值示例：
// {
//   id: 'key67',
//   name: '67',
//   keys: [
//     { code: 'Escape', x: 0, y: 0, w: 1, label: 'Esc', textAlign: 'left' },
//     { code: 'Digit1', x: 1, y: 0 },
//     ...
//   ],
//   emphasisOneCodes: [...],
//   emphasisTwoCodes: [...],
// }

/** 当前布局所有按键的 code 数组 */
const keyboardCurrentModelAllKeyList: ComputedRef<string[]>
```

---

## 按键映射与标签

### `KEYBOARD_CODE_TO_DEFAULT_CONFIG`（`keyboard-constants.ts`）

将每个 `KeyboardEvent.code` 映射到 `{ label, textAlign, size }`：

- **OS 感知标签**：Mac 显示小写 `esc`/`delete`/`return`/`caps lock`/`shift`/`control`/`fn`，Windows 显示大写 `Esc`/`Delete`/`Enter`/`Caps Lock`/`Shift`/`Ctrl`/`Fn`
- **Mac 修饰键符号**：`control` → `^`，`MetaLeft` → `⌘`，`AltLeft` → `⌥`
- 部分按键有 `alias` 属性（如 `ShiftLeft.alias = 'LShift'`）
- `size` 表示按键宽度（相对于标准 1u 键）

### 自定义覆盖解析（`useKeyboardStyle.ts`）

```ts
getCustomLabel(code)     // custom[code]?.label ?? KEYBOARD_CODE_TO_DEFAULT_CONFIG[code].label
getCustomTextAlign(code) // custom[code]?.textAlign ?? KEYBOARD_CODE_TO_DEFAULT_CONFIG[code].textAlign
getKeycapWidthValue(code) // custom[code]?.size ?? KEYBOARD_CODE_TO_DEFAULT_CONFIG[code].size
```

### 键盘 Widget 屏蔽的按键

修饰键（Shift、Ctrl、Meta、Alt）与 Space 没有键位事件或由系统接管，这些键透传给浏览器默认行为。Fn 键帽真实存在、允许绑定，但浏览器不产生 `Fn` 的 KeyboardEvent，书签只能鼠标点击触发。`parseBookmarkFolder` 的键位白名单分两处，**两份都必须覆盖渲染虚拟码（Fn / SpaceSplit1 / SpaceSplit2）**：newtab 前端解析用当前布局键位列表（天然包含这些键帽）；SW 端切层构建 keymap 用 `KEYMAP_PARSE_CODES`（`ALL_KEYBOARD_CODES` + `VIRTUAL_KEY_CODES`）。SW 写出的 keymap 会整份覆盖 newtab 的 `state.systemKeymap`（收到 storage 变更只替换、不重解析），白名单漏掉虚拟码就会表现为「切层后 SpaceSplit 键帽上的书签消失，只剩标准 Space」。

---

## 键帽渲染系统

### 三层组件架构

```
KeyboardLayout（容器）
  └── KeyboardKeycapWidget（单键包装，使用 useKeyboardStyle）
        └── KeyboardKeycapDisplay（纯展示组件）
```

#### 1. KeyboardKeycapDisplay（纯展示）

`src/components/KeyboardKeycapDisplay.vue`

Props: `keyCode`, `label`, `name`, `visualType`, `iconSrc`, 样式字符串, 可见性开关。

**视觉层次（从外到内）：**
```
row__keycap（基础边框/阴影，按类型差异化：flat/gmk/dsa）
  keycap__stage（顶面，类型差异化渐变/内阴影）
    keycap__label  （键位标识，如 'A' / 'Enter'）
    keycap__img    （favicon）
    keycap__name   （书签名称）
```

#### 2. 三种键帽视觉类型（KeycapVisualType）

| 类型 | 特征 |
|------|------|
| `gmk` | Cherry 轮廓模拟——非对称边框（底部更厚）、多层内阴影、顶面负边距收窄 |
| `dsa` | 球形等高——四面均匀边框、径向渐变顶面、圆角 +2px |
| `flat` | 极简——微妙内渐变、顶部高光线、标准边框 |

**按下动画**：`row__keycap--active` 应用 `translateY(var(--nt-kb-active-translate-y))`（约 4.3%）+ `brightness(0.92)`，GMK 阴影从 3px 降至 1px。

#### 3. KeyboardLayout（容器）

`src/components/KeyboardLayout.vue`

**渲染架构：** 使用绝对定位渲染所有键位。每个键位通过 `getLayoutKeyStyle(keyDef)` 计算 `{ left, top, width, height }`，绑定到 `.keyboard-layout__keycap-wrap` 的 `:style`。

**Shell 尺寸计算：** 容器尺寸 = 键位范围 + 2 × shell padding + 2px（border 补偿），确保开启外壳时键盘整体居中于容器内。
- 键位 left/top 包含 shell padding 偏移，不会紧贴外壳边缘
- Shell 有 1px 四边 border，`box-sizing: border-box` 下 border 吃掉 content-box 空间，需在容器尺寸中补回 2px
- vmin 模式下 padding 和 border 按 `keycapSize` 比例缩放

渲染三层视觉结构：
- **Shell**：外壳，玻璃模糊、渐变高光、顶部高光线、投影
- **Plate**：内板（PCB 底板），在键帽间可见，延伸 `platePadding` 超出键帽边界，`z-index: -1`
- **Keycaps**：通过 `#keycap` 插槽渲染，调用方决定内容

暴露 `#keycap` 插槽，参数 `{ code, rowIndex }`。

#### 4. useKeyboardStyle（可组合函数）

`src/composables/useKeyboardStyle.ts`

```ts
function useKeyboardStyle(unit: 'vmin' | 'px', baseSizeOverride?: number)
```

**返回值：**
| 返回值 | 作用 |
|--------|------|
| `base: ComputedRef<number>` | 根据 `keycapSize` 计算（vmin 模式）或使用覆盖值（px 模式） |
| `keycapCssVars` / `layoutCssVars` | CSS 变量名 → 值的映射对象 |
| `getCustomLabel(code)` | 解析标签文本（优先 `keys[].label`，回退到默认配置） |
| `getCustomTextAlign(code)` | 解析文字对齐（优先 `keys[].textAlign`，回退到默认配置） |
| `getKeycapWidthValue(code)` | 获取键帽宽度原始数值（优先 `keys[].w`，回退到默认 `size`） |
| `getKeycapStageStyle(code)` | GMK/DSA 立体偏移（含纵向扩展键高度适配） |
| `getKeycapTextStyle(code)` | text-align + 条件 padding |
| `getKeycapIconStyle(code)` | justify-content + 条件 padding |
| `getEmphasisGroup(code)` | 返回 0/1/2（普通/强调1/强调2） |
| `getEmphasisStyle(code)` | 强调背景 + 字体颜色内联样式 |
| `getLayoutKeyStyle(keyDef)` | 计算单个键的绝对定位样式 `{ left, top, width, height }` |

**单位转换**：`toUnit(value, unit)` — vmin 模式乘以 0.1，px 模式追加 'px'。约定 `1vmin ~ 10px`（1000px 视口）。

### 纵向扩展键帽渲染（h > 1）

部分布局（如 `key104`、`key96`、`key98`）中小键盘的 `+`、`Enter` 等按键高度为 `h: 2`（占两行）。`getLayoutKeyStyle` 已正确设置 wrapper 高度为 `h × base`，但 `getKeycapStageStyle` 中 GMK/DSA 型别的 stage 高度原本使用固定值（`gmkStageHeightCss` ≈ `0.76 × base`），不会自动跟随 h 倍率。

**处理逻辑：** `getKeycapStageStyle` 通过 `findKey(code)?.h` 检测 `isVerticallyExpanded = true` 时，stage 高度改为 `calc(100% + margin补偿)`，撑满 wrapper 全部高度。宽度计算与普通键一致（保留 GMK/DSA 的立体收窄效果）。

**CSS 变量前缀**：所有键盘变量使用 `--nt-kb-*` 前缀。

### 半高键渲染（h < 1）

笔记本配列（`macbook`）的倒 T 方向键是半高键（`h: 0.5`）。三处固定值会破坏它：

- **立体边缘**：GMK 的四边边缘（顶 0.03 × base、底 0.21 × base、左右 0.18 × base）与 DSA 的 0.18 × base 都是绝对值，在 0.66u × 0.5u 的小键里会吃掉大半个键帽。`getLayoutKeyStyle` 对 `h < 0.6` 的键内联覆盖 `--nt-kb-gmk-top-border` / `--nt-kb-gmk-bot-border` / `--nt-kb-gmk-h-border` / `--nt-kb-dsa-border`，四边统一按 `h` 收缩（`scale = min(1, h)`）。这四个变量的默认值声明在 `layoutCssVars`（KeyboardLayout 容器）而非 `keycapCssVars`——后者绑定在键帽组件根元素上，正是消费边框的元素；元素自身的内联声明会遮蔽从 wrap 继承来的紧凑覆盖，默认值必须放在容器层才能被覆盖穿透。
- **顶面尺寸**：绝对尺寸要经过「布局 w → base」两次换算，与键位盒的换算一旦有分毫差异，在小键上就是肉眼可见的偏移，GMK 的负 margin 还会放大它。因此 `getKeycapStageStyle` 对 `h < 0.6` 提前返回统一表达式：`width/height: calc(100% - 边距)` + `margin: 半边缘值 auto`，顶面完全跟随键位盒并居中。
- **内容与文字**：label / favicon / 名称在半键高里放不下。`KeyboardLayout` 给这类键加 `--compact` 类，用 `:deep()` 隐藏图标区与名称、把 label 字号缩到 `calc(var(--nt-kb-key-font-size) * 0.78)`（否则 `↓` 字形向下延伸会被 GMK 顶面的 `overflow: hidden` 裁掉）；顶面同时内联 `overflow: visible`。因此半高键**只渲染键位标识**：已绑定的书签仍可通过键帽点击与键盘快捷键触发，只是不再展示图标与名称。

`useKeyboardStyle` 暴露 `isCompactKey(code)` 供调用方判断（阈值 `COMPACT_KEY_HEIGHT = 0.6`）。

**键帽尺寸单位约定**：配置值以 **px 量级**存储（如 `keycapSize: 58`）。vmin 模式下 `value / keycapSize * base * 0.1` 生成比例 vmin 值，确保所有维度随 `keycapSize` 等比缩放。

---

## 键帽主题预设

`src/logic/keyboard/themes/` 按系列分组导出，分组与各自的主题清单见 `themes/index.ts` 的 `KEYCAP_PREINSTALL_GROUPS`。新增主题时往对应的 `KEYCAP_*_MAP` 追加即可，无需改动其他文件。

每个主题定义 7 个颜色字段：`shellColor`, `mainFontColor`, `mainBackgroundColor`, `emphasisOneFontColor`, `emphasisOneBackgroundColor`, `emphasisTwoFontColor`, `emphasisTwoBackgroundColor`。

**注意：** 主题为单色（非双主题数组）。`PresetThemeDrawer` 设置组件写入双主题数组的 `[0]`（浅色）和 `[1]`（深色）索引。

---

## keyboardCommon 配置字段

字段与默认值的唯一来源是 `KEYBOARD_COMMON_CONFIG`（`src/logic/config/defaults.ts`）。迁移与合并时受 `PRESERVE_FIELDS` 保护，机制见 [config.md](../architecture/config.md)。

---

## moveable 拖拽系统

详见 [moveable.md](../architecture/moveable.md)。

---

## 重要设计模式与避坑

1. **计算属性深拷贝**：`currKeyboardConfig` 使用 `structuredClone(target)` 避免修改冻结的默认配置。直接修改返回值无效。

2. **Mac 自动替换的条件执行**：Alt/Meta 交换仅在非 WKL 模式下执行；WKL 模式下直接移除 Win 键，不触发交换。`fixedModifiers` 布局（笔记本配列）两步都跳过。

3. **CSS 变量 TDZ**：`--nt-kb-*` CSS 变量由 `useKeyboardStyle` 的计算引用驱动，必须在键帽组件挂载前可用（在 setup 时调用 composable 保证）。

4. **强调覆盖优先级**：`emphasisKeyOverrides`（用户自定义）优先于布局定义的 `emphasisOneCodes`/`emphasisTwoCodes`。

5. **空格分割坐标替换**：启用 `splitSpace` 时，删除最后一行原有 Space 相关键（`Space`/`SpaceSplit1`/`SpaceSplit2`），从 Space 原始 x 起点依次插入变体键。变体键的 x 坐标由运行时累加计算，非预设值。

6. **KeyboardLayout 内板渲染**：内板 div（`keyboard-layout__keycap-plate`）渲染在每个 `__keycap-wrap` 内部，而非单个横跨元素。因此仅覆盖单个键帽区域。

7. **拖拽坐标系统**：Widget 位置使用 `vw`/`vh` 百分比，非像素。这使它们对视口变化具有响应性。

8. **KeyboardKeycapDisplay 是纯组件**：所有样式通过 CSS 变量和内联样式传入。不包含业务逻辑（URL 获取、事件分发）。

9. **键帽尺寸单位约定**：配置值以 px 等效整数存储（如 `keycapSize: 58`）。`toUnit()` 转换：`58 * 0.1 = 5.8vmin`。1000px 视口下 5.8vmin = 58px。修改 `keycapSize` 会等比缩放所有派生维度（padding、border-width、font-size 等）。

10. **绝对定位 + shell padding 居中**：仅外壳可见时，键位 left/top = `坐标 × base + padding 偏移`；外壳隐藏时 padding 偏移为 0。容器宽度 = `键位范围 + 2 × padding（外壳可见时） + 2px border 补偿`。vmin 模式下 padding 和 border 补偿需按 `keycapSize` 比例缩放，避免 `parseFloat` 剥离单位导致的尺寸偏差。

11. **纵向扩展键帽（h > 1）stage 高度**：小键盘 `+`/`Enter` 等 `h: 2` 键的 wrapper 高度为 `2 × base`，但 GMK/DSA 的 stage 原本使用固定高度（`0.76 × base` / `0.694 × base`），不会自动撑满。`getKeycapStageStyle` 中通过 `findKey(code)?.h` 检测纵向扩展键，将高度改为 `calc(100% + margin补偿)`。宽度计算与普通键一致，保留立体收窄效果。
