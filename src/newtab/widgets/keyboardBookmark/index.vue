<script setup lang="ts">
import { addKeydownTask, removeKeydownTask } from '@/logic/task'
import { isDragMode } from '@/logic/moveable'
import {
  currKeyboardConfig,
  keyboardCurrentModelAllKeyList,
} from '@/logic/keyboard/keyboard-layout'
import { localConfig } from '@/logic/config/state'
import { state as keyboardState } from '@/logic/keyboard/bookmark-state'
import { openPage, getKeycapUrl } from '@/newtab/widgets/keyboardBookmark/logic'
import { getIsWidgetRender } from '@/logic/store/style'
import { matchLayerShortcut } from '@/logic/shortcut/matcher'
import {
  cachedActiveLayer,
  getSystemKeymapForLayer,
} from '@/logic/keyboard/bookmark-state'
import { BookmarkSource } from '@/common/widget-constants'
import WidgetWrap from '../WidgetWrap.vue'
import KeyboardLayout from '@/components/KeyboardLayout.vue'
import KeyboardKeycapWidget from './KeyboardKeycapWidget.vue'
import { WIDGET_CODE } from './config'
import { useKeyboardLayerWheel } from '@/composables/useKeyboardLayerWheel'
import { useKeyboardLayerMouseButtons } from '@/composables/useKeyboardLayerMouseButtons'

const isRender = getIsWidgetRender(WIDGET_CODE)

/**
 * 键盘书签 keydown 处理，作为命令快捷键的兜底处理书签。
 * 使用 matchLayerShortcut 统一匹配（自动处理 isInInputElement、urlBlacklist、e.repeat），
 * 并解析出本次按键属于哪一层。通过 task 显式优先级保证命令(0)先于书签(10)执行。
 *
 * isEnabled 为总开关，isGlobalShortcutEnabled 仅控制 CS（普通网页）端是否拦截，
 * newtab 页面内只需检查 isEnabled。
 *
 * keyboardCurrentModelAllKeyList 前置过滤：限定只有当前键盘布局中"可见"的键才能
 * 触发书签快捷键。这是有意设计——newtab 页面有可视化键盘 UI，快捷键行为应与 UI 展示
 * 的按键一致（如 key61 布局不包含 F13，按 F13 不应触发书签）。
 * CS 页面注入到普通网页无 UI 约束，因此不使用此过滤，改用 ALLOWED_SET 白名单。
 */
const keyboardTask = (e: KeyboardEvent) => {
  if (isDragMode.value) return
  // 限定当前 layout 可见按键（newtab 端特有，与虚拟键盘 UI 保持一致）
  if (!keyboardCurrentModelAllKeyList.value.includes(e.code)) return

  const bookmark = matchLayerShortcut(e, {
    isEnabled: localConfig.keyboardBookmark.isEnabled,
    layers: localConfig.keyboardBookmark.layers,
    // 内部书签源没有分层文件夹，分层修饰键对它无意义
    perLayerModifiers:
      localConfig.keyboardBookmark.perLayerModifiers &&
      localConfig.keyboardBookmark.source === BookmarkSource.BROWSER,
    activeLayer: cachedActiveLayer.value,
    globalModifiers: localConfig.keyboardBookmark.globalShortcutModifiers,
    shortcutInInputElement: localConfig.keyboardBookmark.shortcutInInputElement,
    urlBlacklist: localConfig.keyboardBookmark.urlBlacklist,
    hostname: location.hostname,
    noModifierMode: localConfig.keyboardBookmark.noModifierMode,
  })
  if (!bookmark) return

  // 检查按键是否真正绑定了 URL（未绑定的层不应吞掉按键）
  const keymap =
    localConfig.keyboardBookmark.source === BookmarkSource.BROWSER
      ? getSystemKeymapForLayer(bookmark.layerIndex)
      : localConfig.keyboardBookmark.keymap
  if (!keymap[bookmark.code]?.url) return

  // 只有打开当前显示层的书签才做键帽高亮。键帽的名字/图标取的是激活层，
  // 跨层触发时高亮激活层的同名键会给"高亮了 A、打开了 B"的错误反馈。
  if (bookmark.layerIndex === cachedActiveLayer.value) {
    keyboardState.currSelectKeyCode = bookmark.code
  }
  openPage(
    getKeycapUrl(bookmark.code, bookmark.layerIndex),
    false,
    false,
    bookmark.code,
  )
  return true
}

watch(
  isRender,
  (value) => {
    if (!value) {
      removeKeydownTask(WIDGET_CODE)
      return
    }
    addKeydownTask(WIDGET_CODE, keyboardTask, 10)
  },
  { immediate: true },
)

const containerClass = computed(() => ({
  'keyboardBookmark__container--drag': isDragMode.value,
  'keyboardBookmark__container--hover': !isDragMode.value,
}))

const { handleWheel } = useKeyboardLayerWheel()
const { handleMouseDown: handleMouseLayerBtn } = useKeyboardLayerMouseButtons()

/** 拖拽模式下禁止滚轮切层 */
const onWheel = (e: WheelEvent) => {
  if (isDragMode.value) return
  handleWheel(e)
}

/** 拖拽模式下禁止鼠标按键切层 */
const onMouseDown = (e: MouseEvent) => {
  if (isDragMode.value) return
  handleMouseLayerBtn(e)
}
</script>

<template>
  <WidgetWrap :widget-code="WIDGET_CODE">
    <KeyboardLayout
      unit="vmin"
      :keys="currKeyboardConfig.keys"
      :extra-class="containerClass"
      class="keyboardBookmark__container"
      @wheel="onWheel"
      @mousedown="onMouseDown"
    >
      <template #keycap="{ code }">
        <KeyboardKeycapWidget
          :key-code="code"
          :keys="currKeyboardConfig.keys"
        />
      </template>
    </KeyboardLayout>
  </WidgetWrap>
</template>

<style>
#keyboardBookmark {
  user-select: none;

  .keyboardBookmark__container {
    z-index: var(--nt-z-index);
    position: absolute;
    overflow: hidden;
  }

  .keyboardBookmark__container--hover {
    cursor: pointer;
  }

  .keyboardBookmark__container--drag {
    background-color: transparent !important;
    &:hover {
      background-color: var(--nt-bg-moveable-widget-main) !important;
    }

    /* 拖拽模式下禁用键帽 hover 抬起/滤镜效果 */
    .row__keycap:hover,
    .row__keycap--active,
    .row__keycap--move {
      filter: none !important;
      transform: none !important;
    }
  }
}
</style>
