# 书签系统架构

## 概述

书签系统实现键盘 Widget 对浏览器书签的绑定、导航与执行。核心包含两个数据源模式：
- **source = 1**：读取浏览器原生书签树（需要 `bookmarks` 权限）。**首次安装默认使用此模式**，自动创建 `NaiveTab/layer1-4` 书签文件夹并初始化默认书签。权限被拒则自动回退到 source=2。
- **source = 2**：使用自定义 keymap（key code → URL 映射），数据持久化在 localStorage + chrome.storage.sync

---

## 数据流架构

```
┌─────────────────────────────────────────────────────────────────────┐
│  浏览器原生书签 (chrome.bookmarks API)                               │
│  (需要 "bookmarks" 可选权限)                                          │
└──────────────────┬──────────────────────────────────────────────────┘
                   │ getBrowserBookmark()
                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│  keyboardBookmark/logic.ts                                          │
│  state.systemBookmarks: BookmarkNode[]（内存缓存）                   │
└──────────────────┬──────────────────────────────────────────────────┘
                   │
         ┌─────────┴─────────┐
         ▼                   ▼
┌──────────────────┐  ┌──────────────────────────────────────────────┐
│ localStorage         │  │ chrome.storage.sync（云同步）                  │
│ key: c-keyboardBookmark│  │ key: naive-tab-keyboardBookmark              │
│ Bookmark         │  │ 格式: {syncTime, syncId, appVersion, data}    │
└──────────────────┘  └──────────────────────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────────┐
                    │ Service Worker 缓存  │
                    │ config/cache.ts        │
                    │（零延迟读取）          │
                    └─────────────────────┘
```

---

## 类型定义

### 基础类型（`src/types/bookmark.d.ts`）

```ts
type KeycapVisualType = 'gmk' | 'dsa' | 'flat'

interface TBookmarkEntry {
  url: string
  name?: string
}

interface BookmarkItem {
  key: string
  url: string
  name?: string
}
```

### Widget 配置（`src/newtab/widgets/keyboardBookmark/config.ts`）

```ts
{
  enabled: true,                              // Widget 是否启用
  source: 2,                                  // 1=浏览器书签, 2=自定义 keymap
  isEnabled: true,                            // 总开关（newtab + CS）
  isGlobalShortcutEnabled: true,              // CS 端开关（关闭后仅 newtab 可用）
  shortcutInInputElement: true,               // 输入框内是否触发
  globalShortcutModifiers: ['alt'],           // 共用模式下的修饰键
  perLayerModifiers: false,                   // 每层独立修饰键开关
  urlBlacklist: string[],                     // URL 黑名单
  isNewTabOpen: false,                        // 始终在新标签页打开
  layers: [                                   // source=1 时最多 4 层，每层绑定一个浏览器书签文件夹
    { sourceFolderPath: 'layer1', modifiers: ['alt'] },  // modifiers 仅 perLayerModifiers=true 时生效
    { sourceFolderPath: '', modifiers: [] },
    { sourceFolderPath: '', modifiers: [] },
    { sourceFolderPath: '', modifiers: [] },
  ],
  keymap: Record<string, TBookmarkEntry>,     // key code → {url, name?}
  layout: { ... }                             // 页面位置
}
```

**PRESERVE_FIELDS** = `['source', 'isEnabled', 'isGlobalShortcutEnabled', 'noModifierMode', 'perLayerModifiers', 'shortcutInInputElement', 'globalShortcutModifiers', 'urlBlacklist', 'keymap', 'layers']` — 快速重置时保护用户数据。

---

## 核心 API

详见各模块顶部 `@module` 注释。此处仅列关键函数名：

| 模块 | 关键函数 |
|------|---------|
| `bookmark/api.ts` | `getChromeBookmark`、`getBrowserBookmark`、`getFaviconFromUrl` |
| `bookmark/parser.ts` | `parseBookmarkTitle`、`findFolderByPath`、`findBookmarkByUrl`、`extractDomainName`、`parseBookmarkFolder` |
| `bookmark/mutations.ts` | `swapBookmarksInSourceFolder`、`removeBookmarkFromSourceFolder` |
| `keyboard/bookmark-state.ts` | `getSystemBookmarkForKeyboard`、`initKeyboardData`、`switchLayer`、`refreshKeyboardData` |
| `keyboard/bookmark-export.ts` | `exportKeymapToBrowser`、`addBookmarkToSourceFolder`、`updateBookmarkInSourceFolder`、`createLayerBookmarkFolders` |

**`keyboardBookmark/logic.ts`** 已瘦身为 Widget 展示层，仅保留键帽名称/URL 解析、页面导航、按键视觉反馈。

### 书签管理 UI（`src/components/BaseNaiveBookmarkManager.vue`）

| 方法 | 作用 |
|------|------|
| `ensureKeymapEntry(code)` | 延迟创建 keymap 条目（防止空条目污染） |
| `selectKey(code)` | 选择待编辑的键位 |
| `onDeleteBookmark()` | 从 keymap 删除书签 |
| `handleCommit()` | 强制同步到 chrome.storage.sync（popup 场景） |

### 书签绑定管理 UI（`src/components/BaseSystemBookmarkManager.vue`）

用于 source=1 键位绑定模式下的可视化书签绑定管理。用户通过键盘预览点击键帽选择待编辑键位，在表单区编辑 URL/名称或选择浏览器书签：

> **URL 输入无 `maxlength` 限制**：source=1 的数据存储在浏览器原生书签中，不受 `chrome.storage.sync` 单 key 8KB 限制。这与 source=2 的 `BaseNaiveBookmarkManager` 不同（后者 URL 受 `KEYBOARD_URL_MAX_LENGTH=200` 限制，因为数据需云同步到 storage.sync）。
>
> **名称上限两种数据源共用 `KEYBOARD_NAME_MAX_LENGTH=20`，读、写、显示三处都收敛**：source=2 的 `getCurrKeymapName` / `setCurrKeymapName` 都过 `clampName`（`maxlength` 只管敲入字数，管不住已存在的值与显示值），上传前再兜一层；source=1 同样走 `clampName`，输入框显示与写回书签标题都是 20。键帽与新标签键盘的 `title` 仍展示书签原始标题——那是「这条书签本身叫什么」，截断反而丢信息。
>
> 20 是「可读性 vs 同步配额」的折中，不是算出来恰好不超的值：104 键全绑时名称本身约 6.2KB，而上传判的是**压缩后**的 `finalBytes`（`SYNC_SIZE_LIMIT=8000`），URL 与 JSON 开销另计；超限由上传前拦截并保留本地数据。

| 方法 | 作用 |
|------|------|
| `selectKey(code)` | 选择待编辑的键位（同步中禁止切换） |
| `onOpenBookmarkPicker()` | 打开浏览器书签选择器 |
| `onSelectBookmark(payload)` | 绑定书签到选中键位 |
| `onUnbind()` | 解绑选中键位的书签 |
| `onHandleSetUrl(value)` | 编辑 URL（去空格、触发防抖同步） |
| `onHandleSetName(value)` | 编辑名称（收敛到 20 字后写回书签标题、触发防抖同步） |
| `syncBookmark()` | 同步 Chrome 书签（区分新建/更新/删除） |
| `scheduleDebouncedSync()` | 防抖同步入口（仅 popup 场景生效） |
| `onHandleInputBlur()` | 失焦立即同步，清除待执行的防抖 timer |

**同步策略：**

- **popup 场景**（`immediateSync=true`）：输入时 300ms 防抖同步 + 失焦立即同步，防止用户改完直接关闭导致数据丢失
- **setting 场景**（`immediateSync=false`）：仅失焦时同步，不触发防抖

**`originUrl` 机制：** `selectKey` 时记录键位的原始 URL，`syncBookmark` 据此判断操作类型：有原始 URL → 更新，无原始 URL → 新建。`isSyncing` 守卫确保同步进行中不允许切换键帽，避免状态污染。

**拖拽交换逻辑：** 统一由 `useKeycapDrag` 组合式函数提供。两个组件共用同一套交互模式，差异仅在 `swapData` 回调中：
- `BaseNaiveBookmarkManager`（source=2）：直接交换 `localConfig.keyboardBookmark.keymap` 中的数据
- `BaseSystemBookmarkManager`（source=1）：交换 `systemKeymap` + Chrome 书签。前缀（如 `[Digit1]`）保持不变，只交换名称和 URL；`swapBookmarksInSourceFolder` 通过删除+重建实现，删除按索引从大到小、创建按从小到大，确保相邻索引交换时位置正确。

### 键帽拖拽组合式函数（`src/composables/useKeycapDrag.ts`）

封装 HTML5 拖拽交互的通用逻辑。调用方实现三个回调：

| 回调 | 作用 |
|------|------|
| `canDrag(code)` | 判断键帽是否可作为拖拽源 |
| `swapData(source, target)` | 交换两个键位的数据 |
| `onAfterSwap?(target)` | 交换完成后的回调（如更新选中、刷新数据） |

### 书签树选择器（`src/components/BrowserBookmarkPicker.vue`）

支持搜索的树形选择器组件，props: `show`, `width`, `selectType`（`'bookmark'` | `'folder'`）。

---

## 双模式运行机制

### source = 2（自定义 keymap）
- 使用 `localConfig.keyboardBookmark.keymap`
- 每个 key code 映射到 `{url, name?}`
- 数据持久化在 localStorage + chrome.storage.sync

### source = 1（浏览器书签驱动）

#### 书签层

用户通过在书签管理器中维护一个**专用文件夹**（默认 `NaiveTab`，可自定义）来控制键盘展示。支持**多层书签**：最多 4 层，每层绑定一个独立的浏览器书签文件夹。层切换由鼠标滚轮/侧键、`switchBookmarkLayer1-4` 命令完成；层激活状态（`activeLayer`）设备级持久化（`chrome.storage.local`），不云同步；`layers` 配置跨设备同步（`chrome.storage.sync`）。

**每层可以有自己的修饰键**（`keyboardBookmark.perLayerModifiers`，默认关闭）：

| 模式 | 语义 |
|---|---|
| 关闭（默认） | 所有层共用 `globalShortcutModifiers`，按键作用于**当前显示层** |
| 打开 | 每层配自己的修饰键，按键直接打开**该层**书签，与当前显示层无关；未分配修饰键的层键盘不响应 |

`noModifierMode` 优先于分层修饰键：没有修饰键就没有选层依据，该模式下按键恒定作用于当前激活层，分层组合键不触发（设置面板会隐藏修饰键配置行并给出提示，配置值保留，关闭模式后恢复）。

修饰键按位掩码**精确相等**匹配（`layer-matcher.ts`）：`Alt`、`Alt+Shift`、`Ctrl+Alt+Shift` 三种组合互不干扰，但少按/多按一个修饰键就不会命中任何层。设置面板会标出重复修饰键（只有层序号最小的生效）与和指令键盘冲突的层。

冲突判定只比较**当前生效**的修饰键（`shortcut/utils.ts#modifiersCollide`）：任一方开启 `noModifierMode` 时该方修饰键不占通道，两者是互斥的两条通道（无修饰键 / 组合键），不会互相抢键，因此不提示冲突。

全部分层的 keymap 同时常驻 `chrome.storage.local`，所以切层只写一个下标、不重建 keymap，也不存在"切层瞬间读到旧层"的窗口。

键盘 UI 只渲染当前显示层（键帽名/图标取激活层），因此**跨层触发不做键帽高亮**：高亮激活层的同名键会与真正打开的书签不符。

书签名以 `[标准Code]` 前缀精确绑定到对应键位：

```
📁 书签栏
  📁 NaiveTab                    ← 数据源根文件夹（名称可自定义）
    🔗 [KeyQ] Google             ← 精确绑定到 Q 键
    🔗 [KeyW] GitHub             ← 精确绑定到 W 键
    🔗 [F1] 日历                 ← 精确绑定到 F1 键
    📁 工作                      ← 子文件夹名任意，仅作管理分组
      🔗 [KeyE] 精确到 E          ← 精确绑定
      🔗 Notion                  ← 无前缀 → 忽略
    📁 _archive                  ← _ 开头，隐藏不展示
      🔗 旧书签
```

拖拽两个已绑定键帽交换时，**前缀（如 `[KeyQ]`）保持不变**，只交换书签名称和 URL：

```
拖拽前: 位置0 → [KeyQ] Google · google.com    位置1 → [KeyW] GitHub · github.com
拖拽后: 位置0 → [KeyQ] GitHub · github.com    位置1 → [KeyW] Google · google.com
```

#### 解析规则

| 规则 | 行为 |
|------|------|
| 书签名以 `_` 开头 | 隐藏，不参与任何模式解析 |
| 文件夹名以 `_` 开头 | 整个文件夹跳过 |
| 子文件夹 | 名称不参与布局，仅作书签管理分组，递归遍历所有子节点 |

#### 前缀格式

`[X]` 中的 `X` 必须使用标准键盘事件 code（`KeyboardEvent.code`），例如 `KeyQ`、`Digit1`、`F1`、`Escape` 等。导出功能也使用相同格式（`[KeyQ]`），保持导入导出完全对称。

完整 code 列表见 [MDN KeyboardEvent.code 值](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values)。设置面板可视化绑定时自动使用标准 code，无需手动编写。

#### 解析流程

```
chrome.bookmarks.getTree()   ← 所有层共用这一次读取
    │
    ▼
1. 逐层取 layers[i].sourceFolderPath（未配置的层跳过）
   │
   ▼
2. 深度优先遍历所有子节点
   ├─ 文件夹名以 _ 开头 → 跳过
   ├─ 书签名以 _ 开头   → 跳过
   └─ 书签
      └─ 有 [X] 前缀 → 精确绑定到对应键位；无前缀 → 忽略
   │
   ▼
3. 生成 { [层索引]: keymap }（内存）+ 写入 chrome.storage.local（供 CS/SW 跨上下文共享） + 写入 localStorage（供 newtab 首屏同步读取，避免异步 API 导致键帽空白）
```

#### 首次安装自动初始化

`bookmarks` 为必需权限，安装时即授予。首次安装（`isFirstOpen === true`）且 source 为 BROWSER 时，`initKeyboardData()` 会自动执行 `initFirstOpenBookmarkLayers()`：

1. 检查书签树中是否已有 `NaiveTab` 文件夹
2. 已存在（如重装场景）→ 仅回填 `layers[i].sourceFolderPath`，跳过创建和导出
3. 不存在 → 在书签栏创建 `NaiveTab/layer1-4` 文件夹 → 回填路径 → 导出默认 keymap（baidu/google/bing → Digit1/2/3）到 layer1
4. bookmarks API 异常时回退到 INTERNAL 模式

该逻辑仅执行一次（`isFirstOpen` 由 `handleFirstOpen` 关闭）。

#### 全局快捷键（source=1）

分层 keymap 存储在 `chrome.storage.local`（key: `SYSTEM_KEYMAPS_STORAGE_KEY`，定义于 `src/logic/keyboard/keyboard-constants.ts`），结构为 `{ [层索引]: keymap }`，不触发云同步。SW 和 CS 根据 `config.source === 1` 决定读取 `systemKeymaps` 而非 `keymap`。

按键解析链路：`matchLayerShortcut`（`src/logic/shortcut/matcher.ts`）过滤重复按键/输入框/黑名单后，交给 `resolveBookmarkLayer`（`src/logic/keyboard/layer-matcher.ts`）算出目标层，再查该层 keymap。CS 把 `layerIndex` 随按键消息发给 SW，SW 按层开标签页；缺 `layerIndex` 的老消息回退到当前激活层。

keymap 重建时机：SW 启动时若 storage 无数据、书签发生任何变更（`onCreated/onRemoved/onChanged/onMoved/onChildrenReordered`，300ms 防抖）、`keyboardBookmark` 配置变更。重建不写空结果覆盖旧数据——解析异常时保留上一次的 keymap。

写入方有两个，但内容等价：除 SW 外，newtab 在页面聚焦/可见、`initKeyboardData`、Popup 打开、设置面板改层配置与书签编辑后都会调 `getSystemBookmarkForKeyboard()`，用同一份 `buildLayerKeymaps()` 重建并整份写入。不构成回环——SW 只监听 sync 配置变更与书签事件，不监听 `storage.local` 的这份 keymap。

newtab 页面额外维护一份 `localStorage` 缓存：模块加载时同步读取（避免 `chrome.storage.local.get` 异步导致首屏空白），每次 `systemKeymaps` 变更时同步刷新。详见 `src/logic/keyboard/bookmark-state.ts` 中的 `persistKeymapToLocal` 和模块顶层读取逻辑。

#### 模式切换行为

| 切换场景 | keymap 变化 |
|---------|------------|
| source=2 → source=1 | 被解析结果覆盖 |
| source=1 → source=2 | 恢复 source=2 在 localStorage 中保留的旧 keymap |

---

## 同步机制

### 上传（本地 → 云端）

防抖自动上传（2s delay, 5s maxWait），详见 [storage.md](../architecture/storage.md#防抖写入)。

强制同步：`flushConfigSync(field)` — 跳过防抖，popup 场景用。

`uploadConfigFn` 关键步骤：
1. 清理 `keyboardBookmark` 数据：移除空 URL、截断过长 URL/名称
2. 计算 SHA-256 内容指纹 — 若 `syncId` 未变则跳过上传（去重）
3. Payload > 4000 字节时 gzip 压缩
4. 检查 8KB 单 key 限制（7KB 时预警）
5. 写入 `chrome.storage.sync`，key 为 `naive-tab-keyboardBookmark`
6. 成功：更新 `syncTime`、`syncId`、清除 `dirty`

### 下载（云端 → 本地）

版本感知合并流程见 [storage.md](../architecture/storage.md#版本感知同步)。页面启动按 `handleStateResetAndUpdate` → `loadRemoteConfig` → `handleMissedUploadConfig` → `handleWatchLocalConfigChange` → `setupKeyboardSyncListener` 顺序执行。

### 跨设备/跨标签页同步
- `chrome.storage.onChanged`：其他标签页/popup 修改时实时更新 `localConfig.keyboardBookmark`
- `localStorage` `storage` 事件：同设备 options/newtab 之间同步

书签相关的 `onChanged` 监听器有三处：`keyboard/bookmark-state.ts`（newtab）、`background/config/cache.ts`（SW）、`widgets/keyboardBookmark/logic.ts`（Widget）。

**这不是重复注册，不要合并。** newtab / SW / CS 是三个独立进程，无法共享内存，各自必须监听 storage 变更刷新本地缓存；每个监听器只处理自己关心的 key，过滤条件不同是设计意图。

### Service Worker 缓存（`src/background/config/cache.ts`）

Service Worker 无法使用 Vue 响应式，维护纯对象缓存：
```ts
getCachedKeyboardBookmarkConfig()        // ~0ms 读取，无需解压
loadAndCacheKeyboardBookmarkConfig()     // 启动加载，5s 超时
getIsKeyboardBookmarkConfigReady()       // 配置是否真的读到了：读取失败时 cache 停在默认值
getCachedKeyboardBookmarkLayers()        // 层配置（source=1 重建 keymap 用）
getCachedSystemKeymapForLayer(layerIndex) // 分层 keymap 按层取
getCachedActiveLayer()                   // 激活层，共用模式下按键作用于它
```

通过 `chrome.storage.onChanged` 监听器自动更新缓存。

---

## 后台脚本书签快捷键（`src/background/messaging/port-manager.ts`）

```ts
handleBookmarkShortcutKeydown(key: string, _tabId: number, layerIndex?: number): void
  1. 读取缓存配置（无 I/O）
  2. 检查 isEnabled（SW 端只检查总开关，isGlobalShortcutEnabled 由 CS 端负责拦截）
  3. source=1 时取该层 keymap（layerIndex 由 CS 解析，缺省回退当前激活层）；source=2 用 config.keymap
  4. 查找 keymap[key].url
  5. chrome.tabs.create({ url: padUrlHttps(entry.url) })
```

**冷启动保护：** SW 冷启动期间（配置未加载前），keydown 消息排队在 `pendingMessages` 中，`waitInitialized()` 完成后处理。

---

## 错误处理与边界情况

| 场景 | 处理方式 |
|------|----------|
| `chrome.bookmarks` API 不可用（无权限） | `getChromeBookmark` reject；UI 显示授权对话框 |
| Firefox vs Chrome 根节点结构差异 | `isFirefox ? root[1] : root[0]` 处理不同根索引 |
| favicon URL 无效 | `try/catch` 返回空字符串，`console.warn` |
| keymap 中 URL 为空 | 上传时跳过；`getKeycapUrl` 返回 `''`；`openPage` 提前返回 |
| URL/名称过长 | 名称两种数据源都收敛到 20（见上）；URL 仅 source=2 受 `KEYBOARD_URL_MAX_LENGTH=200` 限制 |
| 名称长于键帽可见宽度 | 键帽是单行 `text-overflow: ellipsis`（默认字号下约 4 个汉字），全名通过 `title` 悬停提示查看 |
| 同步配额超限（8KB） | 上传拦截，显示错误，本地数据保留 |
| 同步写入频率接近限制（80/120 每分钟） | 显示警告 |
| 云端数据解析失败 | 回退到普通 `JSON.parse` 兼容旧格式；仍失败则跳过 |
| 上传期间页面刷新导致遗漏 | `handleMissedUploadConfig` 下次加载时重试 |
| Port 快速导航断开 | 仅当 `currentPort === port` 时删除 `portMap[tabId]`，防止误删新 Port |

---

## 缓存与优化策略

1. **Gzip 压缩 / 内容指纹去重 / 防抖写入**：详见 [storage.md](../architecture/storage.md)
2. **SW 内存缓存**：`config/cache.ts` 启动时缓存配置，keydown 读取 ~0ms
3. **延迟创建 keymap**：`ensureKeymapEntry` 仅在用户实际修改时创建条目
4. **页面焦点/可见性刷新**：`addPageFocusTask` 和 `addVisibilityTask` 在用户返回时刷新书签

---

## 注意事项

- **`database.ts`（IndexedDB）不用于书签**。它仅存储背景图。书签数据存储在 `localStorage`（`c-keyboardBookmark`）和 `chrome.storage.sync`（`naive-tab-keyboardBookmark`）。
- popup 修改书签后必须在 `handleCommit` 中调用 `flushConfigSync` 强制同步（跳过 2s 防抖）
