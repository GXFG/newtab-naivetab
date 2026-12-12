/**
 * @module keyboard/bookmark-state
 * @description 键盘书签共享状态管理层。从原始 logic.ts 提取，供 newtab / popup /
 *   setting / components 跨层消费。包含：系统书签获取、初始化、层切换、数据刷新。
 *   不依赖任何 UI Widget 或 Vue 组件。
 *
 * 分层 keymap 是「全部已配置层常驻」的：state.systemKeymaps 持有每层一份，
 * 按键时按修饰键解析出层，再查对应层的 keymap，不需要先切层。
 * @dependencies bookmark/api.ts（getBrowserBookmark）、bookmark/parser.ts（解析）、
 *   keyboard/keymap-builder.ts（一次读树构建全部层）、bookmark/bookmark-export.ts（首次安装自动创建书签层）、
 *   keyboard/keyboard-layout.ts（键盘布局）、keyboard/keyboard-constants.ts（常量）
 * @consumers widgets/keyboardBookmark/logic.ts、components/BaseNaiveBookmarkManager.vue、
 *   components/BaseSystemBookmarkManager.vue、components/BaseBookmarkLayerTabSwitcher.vue
 * @see docs/features/bookmark.md
 */
import { ref, reactive, computed } from 'vue'
import {
  createLayerBookmarkFolders,
  exportKeymapToBrowser,
} from '@/logic/keyboard/bookmark-export'
import { padUrlHttps } from '@/logic/utils/common'
import { addVisibilityTask, addPageFocusTask } from '@/logic/task'
import { getBrowserBookmark } from '@/logic/bookmark/api'
import { extractDomainName, findFolderByPath } from '@/logic/bookmark/parser'
import {
  buildLayerKeymaps,
  saveLayerKeymaps,
  type TLayerKeymapMap,
} from '@/logic/keyboard/keymap-builder'
import { localConfig } from '@/logic/config/state'
import {
  SYSTEM_KEYMAPS_STORAGE_KEY,
  DEFAULT_LAYER_SOURCE_FOLDER,
  ACTIVE_LAYER_STORAGE_KEY,
  KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER,
} from '@/logic/keyboard/keyboard-constants'
import { BookmarkSource, LAYER_FOLDER_NAMES } from '@/common/widget-constants'
import { MSG_SWITCH_BOOKMARK_LAYER_UI } from '@/types/messages'

/**
 * 监听其他上下文（SW / popup）对分层 keymap 的修改，实时同步状态。
 *
 * 场景：popup 中修改浏览器书签绑定/顺序、SW 因书签变更重建 keymap 后，
 * 写入 chrome.storage.local，此监听器自动更新 state.systemKeymaps，无需刷新页面。
 *
 * 注意：此监听器不返回 Promise，因为运行在 newtab 页面上下文
 * （非 Service Worker），不需要通过返回值阻止页面休眠。
 */
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[SYSTEM_KEYMAPS_STORAGE_KEY]) {
    const newKeymaps = changes[SYSTEM_KEYMAPS_STORAGE_KEY].newValue as
      TLayerKeymapMap | undefined
    state.systemKeymaps = newKeymaps ?? {}
    persistKeymapToLocal(state.systemKeymaps)
    syncActiveKeymapRef()
  }

  // 书签层切换（用户手动或来自其他标签页）
  // 分层 keymap 已常驻，切层只需同步激活层这个显示/共用模式下标。
  if (areaName === 'local' && changes[ACTIVE_LAYER_STORAGE_KEY]) {
    const newLayer = changes[ACTIVE_LAYER_STORAGE_KEY].newValue as
      number | undefined
    if (typeof newLayer === 'number') {
      cachedActiveLayer.value = newLayer
      try {
        localStorage.setItem(ACTIVE_LAYER_STORAGE_KEY, String(newLayer))
      } catch {
        /* localStorage 写入失败，静默降级 */
      }
      syncActiveKeymapRef()
    }
  }
})

/** 当前激活层索引（响应式 ref，确保异步加载后 Vue 组件自动更新） */
export const cachedActiveLayer = ref(0)

export const state = reactive({
  systemBookmarks: [] as BookmarkNode[],
  isLoadPageLoading: false,
  currSelectKeyCode: '',
  /**
   * 所有已配置层的 keymap：{ [层索引]: { [键码]: entry } }。
   * 内存 state + localStorage 缓存（首屏同步读取）+ chrome.storage.local 持久化（跨上下文共享）
   */
  systemKeymaps: {} as TLayerKeymapMap,
  /** 当前激活层的 keymap。始终是 systemKeymaps[激活层] 的同一对象，UI 编辑直接落在这个引用上 */
  systemKeymap: {} as Record<string, TBookmarkEntry>,
})

/**
 * 把 state.systemKeymap 重新指向激活层那一份。
 *
 * 必须是同一个对象引用而不是拷贝：BaseSystemBookmarkManager 会直接写
 * state.systemKeymap[code] 来增删绑定，拷贝会让改动落不到 systemKeymaps 上。
 *
 * 激活层没配置时补一个空桶，UI 的写入才仍然落在 systemKeymaps 上（否则写进
 * 游离对象直接丢）；空桶随下次持久化落盘，读侧按「该层没有书签」处理。
 */
const syncActiveKeymapRef = () => {
  const key = String(cachedActiveLayer.value)
  if (!state.systemKeymaps[key]) {
    state.systemKeymaps[key] = {}
  }
  state.systemKeymap = state.systemKeymaps[key]
}

// 模块加载时从 localStorage 同步恢复缓存，确保组件首次渲染即有数据。
// localConfig 已通过 useStorageLocal 同步就绪（source=BROWSER），activeKeymap
// 在首次渲染时直接取 systemKeymaps[激活层]，不能等异步 chrome.storage.local.get。
try {
  const cached = localStorage.getItem(SYSTEM_KEYMAPS_STORAGE_KEY)
  if (cached) {
    state.systemKeymaps = JSON.parse(cached) as TLayerKeymapMap
  }
} catch {
  /* localStorage 读取失败，静默降级 */
}

try {
  const cached = localStorage.getItem(ACTIVE_LAYER_STORAGE_KEY)
  if (cached !== null) {
    cachedActiveLayer.value = JSON.parse(cached)
  }
} catch {
  /* localStorage 读取失败，静默降级 */
}

syncActiveKeymapRef()

/** 将分层 keymap 持久化到 localStorage，供下次模块加载同步读取 */
const persistKeymapToLocal = (keymaps: TLayerKeymapMap) => {
  try {
    localStorage.setItem(SYSTEM_KEYMAPS_STORAGE_KEY, JSON.stringify(keymaps))
  } catch {
    /* localStorage 读取失败，静默降级 */
  }
}

/** 初始化时从 chrome.storage.local 加载激活层 */
export const loadActiveLayer = async () => {
  const stored = await chrome.storage.local.get(ACTIVE_LAYER_STORAGE_KEY)
  if (typeof stored[ACTIVE_LAYER_STORAGE_KEY] === 'number') {
    cachedActiveLayer.value = stored[ACTIVE_LAYER_STORAGE_KEY]
    syncActiveKeymapRef()
  }
}

/** 获取当前激活层的文件夹名称 */
export const getCurrentLayerFolderTitle = (): string => {
  const { layers } = localConfig.keyboardBookmark
  if (layers?.[cachedActiveLayer.value]?.sourceFolderPath) {
    return layers[cachedActiveLayer.value].sourceFolderPath
  }
  return DEFAULT_LAYER_SOURCE_FOLDER
}

/** 取指定层的 keymap；未配置时返回空对象，调用方按"该层无书签"处理 */
export const getSystemKeymapForLayer = (layerIndex: number) =>
  state.systemKeymaps[String(layerIndex)] ?? {}

export const getSystemBookmarkForKeyboard = async () => {
  if (localConfig.keyboardBookmark.source !== BookmarkSource.BROWSER) {
    return
  }
  try {
    const base = await getBrowserBookmark()
    state.systemBookmarks = base

    const keymaps = await buildLayerKeymaps(localConfig.keyboardBookmark.layers)
    state.systemKeymaps = keymaps
    syncActiveKeymapRef()

    await saveLayerKeymaps(keymaps)
    persistKeymapToLocal(keymaps)
  } catch (e) {
    console.warn(e)
    // bookmarks 为必需权限，安装时已授予，不可能因权限问题走到这里。
    // 异常原因可能是书签树解析失败、API 异常等，
    // 静默降级到 INTERNAL 模式，与 initFirstOpenBookmarkLayers 行为一致。
    localConfig.keyboardBookmark.source = BookmarkSource.INTERNAL
  }
}

export const initKeyboardData = async () => {
  await loadActiveLayer()
  await initFirstOpenBookmarkLayers()
  getSystemBookmarkForKeyboard()
}

/**
 * 首次安装时自动创建书签层文件夹并导出默认书签到浏览器书签栏。
 * 仅在 isFirstOpen && source === BROWSER 时执行。
 * bookmarks API 异常时回退到 INTERNAL 模式（bookmarks 为必需权限，安装时已授予）。
 */
const initFirstOpenBookmarkLayers = async (): Promise<void> => {
  if (!localConfig.general.isFirstOpen) return
  if (localConfig.keyboardBookmark.source !== BookmarkSource.BROWSER) return

  try {
    const tree = await chrome.bookmarks.getTree()
    const topFolder = findFolderByPath(tree, KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER)

    // 已有 NaiveTab 文件夹（如重装场景），跳过创建和导出，仅回填 sourceFolderPath
    // 确保层切换正常工作（getCurrentLayerFolderTitle 的 fallback 仅适用于 layer1）
    if (topFolder) {
      LAYER_FOLDER_NAMES.forEach((name, i) => {
        if (localConfig.keyboardBookmark.layers[i]) {
          localConfig.keyboardBookmark.layers[i].sourceFolderPath =
            `${KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER}/${name}`
        }
      })
      return
    }

    // 全新用户：创建文件夹 → 回填路径 → 导出默认书签
    const paths = await createLayerBookmarkFolders()
    paths.forEach((path, i) => {
      if (localConfig.keyboardBookmark.layers[i]) {
        localConfig.keyboardBookmark.layers[i].sourceFolderPath = path
      }
    })
    await exportKeymapToBrowser(localConfig.keyboardBookmark.keymap)
  } catch (e) {
    console.warn('[keyboardBookmark] First-open layer init failed:', e)
    localConfig.keyboardBookmark.source = BookmarkSource.INTERNAL
  }
}

/**
 * 切换到指定层（0-3）
 *
 * 分层 keymap 已常驻，切层只改"当前显示/共用模式作用于哪一层"，不再重建 keymap。
 * 先本地乐观更新让 UI 瞬间响应，再通知 SW 写入（含 toast 反馈）。
 *
 * 数据流：UI 发消息 → SW 写 storage.local → 各端 onChanged 同步。
 */
export const switchLayer = async (layerIndex: number): Promise<void> => {
  const { layers } = localConfig.keyboardBookmark
  if (!layers?.[layerIndex]?.sourceFolderPath) {
    console.warn(`[keyboardBookmark] Layer ${layerIndex} is not configured`)
    return
  }

  // 乐观更新：立即更新本地状态，UI 瞬间响应，不等 SW 异步回调
  cachedActiveLayer.value = layerIndex
  syncActiveKeymapRef()
  try {
    localStorage.setItem(ACTIVE_LAYER_STORAGE_KEY, String(layerIndex))
  } catch {
    /* localStorage 读取失败，静默降级 */
  }

  chrome.runtime.sendMessage({
    type: MSG_SWITCH_BOOKMARK_LAYER_UI,
    layerIndex,
  })
}

/**
 * 从 URL 提取域名作为默认书签名称。
 */
export const getDefaultBookmarkNameFromUrl = extractDomainName

export const activeKeymap = computed(() => {
  if (localConfig.keyboardBookmark.source === BookmarkSource.BROWSER) {
    return getSystemKeymapForLayer(cachedActiveLayer.value)
  }
  return localConfig.keyboardBookmark.keymap
})

/**
 * 已配置 sourceFolderPath 的层索引，顺序即轮转顺序。
 *
 * 滚轮 / 鼠标侧键 / 层切换器都取它：未配置的层没有 keymap，切过去等于整层失灵。
 * 这里只收敛 newtab 侧这一个来源。SW 的 cycleBookmarkLayers 另有一份等价的内联筛选，
 * 那是刻意的——本模块是 Vue 响应式状态，SW 不能引入；两端共用的是纯函数
 * nextConfiguredLayer（layer-matcher.ts），轮转规则本身只有一份。
 */
export const configuredLayerIndexes = computed(() =>
  localConfig.keyboardBookmark.layers.reduce<number[]>((list, layer, idx) => {
    if (layer?.sourceFolderPath) list.push(idx)
    return list
  }, []),
)

export const getBookmarkConfigName = (keyCode: string) => {
  const km = activeKeymap.value
  if (!km[keyCode]) {
    return ''
  }
  return (
    (km[keyCode].name as string) ||
    getDefaultBookmarkNameFromUrl(km[keyCode].url)
  )
}

/**
 * 取键位对应的 URL。
 *
 * 默认查当前激活层；传 layerIndex 时查指定层——分层快捷键可以在不切层的情况下
 * 打开其他层的书签。内部书签源只有一份 keymap，layerIndex 对它没有意义。
 */
export const getBookmarkConfigUrl = (keyCode: string, layerIndex?: number) => {
  const km =
    localConfig.keyboardBookmark.source === BookmarkSource.BROWSER
      ? getSystemKeymapForLayer(layerIndex ?? cachedActiveLayer.value)
      : localConfig.keyboardBookmark.keymap
  const url = km[keyCode]?.url ?? ''
  return url.length > 0 ? padUrlHttps(url) : ''
}

/**
 * 页面获得焦点/可见时刷新键盘相关数据
 */
const refreshKeyboardData = () => {
  getSystemBookmarkForKeyboard()
}

addPageFocusTask('keyboardBookmark', refreshKeyboardData)

addVisibilityTask('keyboardBookmark', (hidden) => {
  if (hidden) return
  refreshKeyboardData()
})
