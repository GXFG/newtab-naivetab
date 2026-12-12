# 0010. 书签层改为「每层独立修饰键 + 全层 keymap 常驻」

- 状态：已采纳
- 日期：2026-12-08
- 相关代码：`src/logic/keyboard/layer-matcher.ts`、`src/logic/keyboard/keymap-builder.ts`、`src/background/commands/layer-keymap-builder.ts`、`src/background/config/cache.ts`

## 背景

旧模型里"层"是全局单例：`chrome.storage.local` 只存一份当前层的 keymap，修饰键也只有一份。想用第 2 层的书签必须先切层，而切层 = 重新解析书签树 + 原子写入 keymap，期间存在读到旧 keymap 的窗口，于是又用 `isBuildingLayerKeymap` 标志位把整个异步期拦掉（ADR 0004）。用户实际感受是：切层有延迟、切层期间快捷键失灵、每个层都要额外配一个切层命令。

## 决策

1. **修饰键归属到层**：`TLayerConfig` 增加 `modifiers`，`keyboardBookmark.perLayerModifiers` 控制是否启用。启用后按修饰键掩码**精确相等**选中层，直接打开该层书签，与当前显示层无关；未分配修饰键的层键盘不响应。
2. **全层 keymap 常驻**：存储键从 `naive-tab-systemKeymap`（一份）改为 `naive-tab-systemKeymaps`（`{ [层索引]: keymap }`）。构建时只读一次书签树，逐层切分。
3. **切层退化**：`switchLayer` 只写 `ACTIVE_LAYER_STORAGE_KEY`，不再重建 keymap。
4. **删除冷却机制**：keymap 与 activeLayer 不再有"必须一起更新"的约束，`isBuildingLayerKeymap` / `isInLayerSwitchCooldown` / `buildLayerKeymapComplete` 及其 7 个守护用例整体移除（ADR 0004 的前提消失）。
5. **重建触发改为事件驱动**：书签变更（`onCreated/onRemoved/onChanged/onMoved/onChildrenReordered`，300ms 防抖）与 `keyboardBookmark` 配置变更都会触发重建。旧模型没有这些监听，改了书签要等下次切层才生效。

## 被否的方案

**惰性构建（首次按到某层再解析）**：第一次按键要等 100~500ms 的树解析，而 CS 无法先 `preventDefault` 再决定是否打开，体验上等同于"按了没反应"。全层常驻的内存/存储代价很小（4 层 × ≤120 键 ≈ 60KB），不值得为此引入异步路径。

**真 MO 键（按住空格之类切层）**：需要 keydown/keyup 状态机、焦点丢失清理、tap/hold 双角色的判定延迟（tap 必须等 keyup 才能确定不是长按），且 CS 与 newtab 各自维护一份状态。修饰键本身已经是瞬时的（按住 Alt 就在那一层，松开即退出），加状态机没有额外收益。

**每层一个默认修饰键**：`Ctrl+Alt` 在欧洲键盘等于 AltGr、`Shift+Alt` 是 Windows 默认输入法切换键、`Meta+字母` 在内容脚本里拦不住。默认只给第 1 层预填原全局值，其余留空由用户自行分配。

## 后果

- **书签事件监听是硬要求**：没有它，"改完书签不切层不生效"会从"延迟生效"退化成"永远不生效"。
- **存储格式是破坏性变更**：新 key 不复用旧 key，旧 CS 会把层映射当键映射查、静默失灵。SW 启动时会 `reinjectContentScripts()`，但版本必须整体升级。
- **精确匹配会放大误按**：`Alt` / `Alt+Shift` / `Ctrl+Alt+Shift` 嵌套时，少按一个修饰键就落到上一层、多按一个完全不响应。设置面板要明确展示每层组合键，重复修饰键必须高亮。
- **跨设备同步**：旧版本客户端会把 `perLayerModifiers` 与 `layers[].modifiers` 当未知字段剥掉再写回 sync，升级前需所有设备同步升级。
- `noModifierMode` 与分层修饰键互斥：没有修饰键就没有选层依据，该模式恒定作用于当前激活层。
