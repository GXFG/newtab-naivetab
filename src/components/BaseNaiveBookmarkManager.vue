<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, computed, nextTick } from 'vue'
import { flushConfigSync } from '@/logic/config/sync/upload'
import {
  KEYBOARD_URL_MAX_LENGTH,
  KEYBOARD_NAME_MAX_LENGTH,
} from '@/logic/keyboard/keyboard-constants'
import { currKeyboardConfig } from '@/logic/keyboard/keyboard-layout'
import { localConfig } from '@/logic/config/state'
import { customPrimaryColor, colorMixWithAlpha } from '@/logic/store/style'
import { useKeyboardStyle } from '@/composables/useKeyboardStyle'
import { useKeycapDrag } from '@/composables/useKeycapDrag'
import { requestPermission } from '@/logic/utils/permission'
import { truncateChars } from '@/logic/utils/common'
import {
  getBookmarkConfigName,
  getBookmarkConfigUrl,
  getDefaultBookmarkNameFromUrl,
} from '@/logic/keyboard/bookmark-state'
import { getFaviconFromUrl } from '@/logic/bookmark/api'
import BrowserBookmarkPicker from '@/components/BrowserBookmarkPicker.vue'
import KeyboardLayout from '@/components/KeyboardLayout.vue'
import { Icon } from '@iconify/vue/offline'
import { ICONS } from '@/logic/constants/icons'

const primaryBorder = computed(() =>
  colorMixWithAlpha(customPrimaryColor.value, 0.55),
)
const dragHighlightBg = computed(() =>
  colorMixWithAlpha(customPrimaryColor.value, 0.12),
)

const cssVars = computed(() => ({
  '--nt-bookmark-primary-border': primaryBorder.value,
  '--nt-bookmark-drag-highlight-bg': dragHighlightBg.value,
}))

// ── Props ─────────────────────────────────────────────────────────────────────
const props = withDefaults(
  defineProps<{
    /** 键盘基准尺寸（px） */
    baseSize?: number
    /** 是否立即同步到 chrome.storage.sync（popup 为 true，newtab 已有 debounce watch 为 false） */
    immediateSync?: boolean
  }>(),
  {
    baseSize: 30,
    immediateSync: false,
  },
)

// ── 键帽样式 ──────────────────────────────────────────────────────────────
const keyboardStyle = useKeyboardStyle('px', props.baseSize)
const {
  getCustomLabel,
  getKeycapStageStyle,
  getKeycapTextStyle,
  getKeycapIconStyle,
  getEmphasisStyle,
  keycapCssVars,
} = keyboardStyle

// ── 键帽可见性配置 ────────────────────────────────────────────────────────
const keycapVisualType = computed(() => localConfig.keyboardCommon.keycapType)
const isKeycapBorderEnabled = computed(
  () => localConfig.keyboardCommon.isKeycapBorderEnabled,
)
const isCapKeyVisible = computed(
  () => localConfig.keyboardCommon.isCapKeyVisible,
)
const isNameVisible = computed(() => localConfig.keyboardCommon.isNameVisible)
const isFaviconVisible = computed(
  () => localConfig.keyboardCommon.isFaviconVisible,
)
const isTactileBumpsVisible = computed(
  () => localConfig.keyboardCommon.isTactileBumpsVisible,
)

// ── 当前标签页 URL ────────────────────────────────────────────────────────
const pendingUrl = ref('')

onMounted(() => {
  chrome.tabs.query({ currentWindow: true, active: true }, (tabs) => {
    const url = tabs[0]?.url
    if (url && /^https?:\/\//.test(url)) {
      pendingUrl.value = url.slice(0, KEYBOARD_URL_MAX_LENGTH)
    }
  })
})

// ── 状态 ──────────────────────────────────────────────────────────────────
const bookmarkState = reactive({
  keyCode: '',
  isBookmarkModalVisible: false,
  isBookmarkDragEnabled: true,
})

// ── 延迟创建 keymap entry ───────────────────────────────────────────────
// 仅在用户真正修改 URL 或名称时才创建 entry，避免点击键帽即产生空 entry 污染数据
const ensureKeymapEntry = (code: string) => {
  if (!localConfig.keyboardBookmark.keymap[code]) {
    localConfig.keyboardBookmark.keymap[code] = { url: '', name: '' }
  }
}

// ── 选中键帽 ──────────────────────────────────────────────────────────────
const selectKey = (code: string) => {
  bookmarkState.keyCode = code
}

// ── 当前键帽的 keymap entry ──────────────────────────────────────────────
// 有选中的键帽时总是渲染表单，entry 可能为空（用户尚未配置）
const currKeymapEntry = computed(() => {
  const code = bookmarkState.keyCode
  if (!code) return null
  return localConfig.keyboardBookmark.keymap[code] ?? null
})

// 表单是否可见：有选中的键帽就渲染表单（即使尚未配置）
const isFormVisible = computed(() => bookmarkState.keyCode !== '')

// ── 表单字段 getter/setter ──────────────────────────────────────────────
const getCurrKeymapUrl = () => currKeymapEntry.value?.url ?? ''
const setCurrKeymapUrl = (v: string) => {
  if (bookmarkState.keyCode) {
    ensureKeymapEntry(bookmarkState.keyCode)
    const entry = localConfig.keyboardBookmark.keymap[bookmarkState.keyCode]
    entry.url = v.replaceAll(' ', '')
  }
}
/**
 * 名称在读、写两端都收敛到 `KEYBOARD_NAME_MAX_LENGTH`（与 source=1 的 `clampName` 对称）。
 * 只靠输入框 maxlength 不够：它管的是「敲进去的字数」，显示与写回的值不会被它改，
 * 于是手改/导入的 30 字名称会先显示 30 字、一编辑跳成 20 字。
 */
const clampName = (name: string) =>
  truncateChars(name ?? '', KEYBOARD_NAME_MAX_LENGTH)

const getCurrKeymapName = () => clampName(currKeymapEntry.value?.name ?? '')
const setCurrKeymapName = (v: string) => {
  if (bookmarkState.keyCode) {
    ensureKeymapEntry(bookmarkState.keyCode)
    const entry = localConfig.keyboardBookmark.keymap[bookmarkState.keyCode]
    entry.name = clampName((v ?? '').trim())
  }
}

// ── 键帽渲染辅助 ─────────────────────────────────────────────────────────
const getKeycapName = (code: string) => getBookmarkConfigName(code)

const getKeycapIconSrc = (code: string) => {
  const url = getBookmarkConfigUrl(code)
  return url ? getFaviconFromUrl(url) : ''
}

// 键帽只能显示约 4 个汉字，全名靠 tooltip（与 BaseSystemBookmarkManager 格式一致）
const getKeycapTitle = (code: string) => {
  const name = getKeycapName(code)
  if (!name) return ''
  const url = getBookmarkConfigUrl(code)
  return url ? `${name} · ${url}` : name
}

// ── 书签选择器 ───────────────────────────────────────────────────────────
const onOpenBookmarkPicker = async () => {
  const granted = await requestPermission('bookmarks')
  if (!granted) return
  bookmarkState.isBookmarkModalVisible = true
}

const onSelectBookmark = (payload: { title: string; url?: string }) => {
  if (!bookmarkState.keyCode) return
  ensureKeymapEntry(bookmarkState.keyCode)
  const entry = localConfig.keyboardBookmark.keymap[bookmarkState.keyCode]
  entry.url = (payload.url || '').slice(0, KEYBOARD_URL_MAX_LENGTH)
  entry.name = clampName(payload.title || '')
  bookmarkState.isBookmarkModalVisible = false
}

// ── 删除书签 ─────────────────────────────────────────────────────────────
const onDeleteBookmark = () => {
  if (bookmarkState.keyCode.length === 0) return
  delete localConfig.keyboardBookmark.keymap[bookmarkState.keyCode]
  // bookmarkState.keyCode = ''  // 删除后保持选中状态，用户可以继续为该键帽选择新的书签
}

// ── 拖拽交换 ─────────────────────────────────────────────────────────────
const { isDropTarget, handleDragStart, handleDragOver, handleDragEnd } =
  useKeycapDrag({
    canDrag: (code) => !!localConfig.keyboardBookmark.keymap[code],
    swapData: (source, target) => {
      const targetData = localConfig.keyboardBookmark.keymap[target]
      localConfig.keyboardBookmark.keymap[target] =
        localConfig.keyboardBookmark.keymap[source]
      if (targetData) {
        localConfig.keyboardBookmark.keymap[source] = targetData
      } else {
        delete localConfig.keyboardBookmark.keymap[source]
      }
    },
    onAfterSwap: (target) => {
      bookmarkState.keyCode = target
    },
  })

// ── 操作 loading ────────────────────────────────────────────────────────
const isCommitLoading = ref(false)

const handleCommit = async () => {
  if (!bookmarkState.keyCode) return
  isCommitLoading.value = true
  try {
    await flushConfigSync('keyboardBookmark')
  } catch (e) {
    console.error('[BaseNaiveBookmarkManager] flushConfigSync failed:', e)
  } finally {
    isCommitLoading.value = false
  }
}

// 暴露给父组件：是否有待同步的数据（网络请求中）
const hasPendingSync = computed(() => isCommitLoading.value)
defineExpose({ hasPendingSync })

// popup 场景中用户可能改完直接关闭，等不到 blur 事件
// 用一个 300ms 的 debounce 在输入过程中自动同步，给用户关闭 popup 留出时间
let pendingFlushTimer: ReturnType<typeof setTimeout> | null = null

const scheduleDebouncedFlush = () => {
  if (!props.immediateSync) return
  if (pendingFlushTimer) clearTimeout(pendingFlushTimer)
  pendingFlushTimer = setTimeout(() => {
    pendingFlushTimer = null
    handleCommit()
  }, 300)
}

onUnmounted(() => {
  if (pendingFlushTimer) {
    clearTimeout(pendingFlushTimer)
    pendingFlushTimer = null
  }
})

// ── 当前标签页 URL 填入 ───────────────────────────────────────────────────
const currKeymapUrl = computed(() => getCurrKeymapUrl())
const isOverwritingUrl = computed(() => currKeymapUrl.value.length > 0)

const wrapSync = async (fn: () => void) => {
  fn()
  await nextTick()
  if (props.immediateSync) {
    await handleCommit()
  }
}

const onHandleApplyCurrentTabUrl = () =>
  wrapSync(() => setCurrKeymapUrl(pendingUrl.value))
const onHandleSelectBookmark = (payload: { title: string; url?: string }) =>
  wrapSync(() => onSelectBookmark(payload))
const onHandleDragEnd = async () => {
  await handleDragEnd()
  if (props.immediateSync) {
    await handleCommit()
  }
}
const onHandleDeleteKey = () => wrapSync(() => onDeleteBookmark())

// URL/name 输入：修改本地状态 短 debounce 同步
const onHandleSetUrl = (v: string) => {
  setCurrKeymapUrl(v)
  scheduleDebouncedFlush()
}

const onHandleSetName = (v: string) => {
  setCurrKeymapName(v)
  scheduleDebouncedFlush()
}

// URL/name 输入失焦时提交（popup 场景：确保关闭前数据已同步，避免 debounce 丢失）
const onHandleInputBlur = () => {
  if (pendingFlushTimer) {
    clearTimeout(pendingFlushTimer)
    pendingFlushTimer = null
  }
  if (props.immediateSync) {
    handleCommit()
  }
}
</script>

<template>
  <BrowserBookmarkPicker
    v-model:show="bookmarkState.isBookmarkModalVisible"
    @select="onHandleSelectBookmark"
  />

  <div
    class="base-naive-bookmark-manager"
    :style="cssVars"
  >
    <!-- 键盘区域 -->
    <div class="naive-bookmark-manager-keyboard">
      <KeyboardLayout
        unit="px"
        :base-size="baseSize"
        :keys="currKeyboardConfig.keys"
      >
        <template #keycap="{ code }">
          <div
            class="naive-bookmark-manager-keycap-drag-wrap"
            :class="{
              'naive-bookmark-manager-keycap-drag-wrap--drag-target':
                isDropTarget(code),
            }"
            :draggable="bookmarkState.isBookmarkDragEnabled"
            @dragstart="handleDragStart(code)"
            @dragover="handleDragOver($event, code)"
            @dragend="onHandleDragEnd()"
          >
            <KeyboardKeycapDisplay
              :key-code="code"
              :label="getCustomLabel(code)"
              :name="getKeycapName(code)"
              :visual-type="keycapVisualType"
              :icon-src="getKeycapIconSrc(code)"
              :stage-style="getKeycapStageStyle(code)"
              :text-style="getKeycapTextStyle(code)"
              :icon-style="getKeycapIconStyle(code)"
              :img-draggable="bookmarkState.isBookmarkDragEnabled"
              :is-selected="code === bookmarkState.keyCode"
              :is-border-enabled="isKeycapBorderEnabled"
              :show-cap-key="isCapKeyVisible"
              :show-name="isNameVisible"
              :show-favicon="isFaviconVisible"
              :show-tactile-bumps="isTactileBumpsVisible"
              :style="[keycapCssVars, getEmphasisStyle(code)]"
              :title="getKeycapTitle(code)"
              @click="selectKey(code)"
            />
          </div>
        </template>
      </KeyboardLayout>
    </div>

    <!-- 表单区域 -->
    <div class="naive-bookmark-manager-form">
      <template v-if="isFormVisible">
        <div class="form__config">
          <!-- URL/名称输入（popup 失焦时同步，newtab 不触发同步） -->
          <div class="form__field form__field--url">
            <NTInput
              size="small"
              :value="getCurrKeymapUrl()"
              :placeholder="$t('keyboardCommon.urlLabel')"
              :maxlength="KEYBOARD_URL_MAX_LENGTH"
              show-count
              clearable
              @update:value="onHandleSetUrl"
              @blur="onHandleInputBlur"
            />
          </div>

          <div class="form__field form__field--name">
            <NTInput
              size="small"
              :value="getCurrKeymapName()"
              :placeholder="
                getDefaultBookmarkNameFromUrl(getCurrKeymapUrl()) ||
                $t('keyboardCommon.nameLabel')
              "
              :maxlength="KEYBOARD_NAME_MAX_LENGTH"
              show-count
              clearable
              @update:value="onHandleSetName"
              @blur="onHandleInputBlur"
            />
          </div>

          <!-- 操作按钮 -->
          <div class="form__field form__field--actions">
            <!-- 填入当前标签页 URL（仅在拿到有效 http/https URL 时显示） -->
            <template v-if="pendingUrl">
              <NTPopconfirm
                v-if="isOverwritingUrl"
                @positive-click="onHandleApplyCurrentTabUrl"
              >
                <template #trigger>
                  <NTButton
                    variant="ghost"
                    size="small"
                  >
                    <Icon
                      :icon="ICONS.currentLocation"
                      class="btn__icon"
                    />
                  </NTButton>
                </template>
                {{ $t('generalSetting.overwriteUrlConfirm') }}
              </NTPopconfirm>
              <NTButton
                v-else
                variant="ghost"
                size="small"
                @click="onHandleApplyCurrentTabUrl"
              >
                <Icon
                  :icon="ICONS.currentLocation"
                  class="btn__icon"
                />
              </NTButton>
            </template>

            <NTButton
              variant="ghost"
              size="small"
              @click="onOpenBookmarkPicker()"
            >
              <Icon
                :icon="ICONS.bookmarkPlus"
                class="btn__icon"
              />
            </NTButton>

            <NTPopconfirm @positive-click="onHandleDeleteKey">
              <template #trigger>
                <NTButton
                  type="error"
                  variant="ghost"
                  size="small"
                  :disabled="
                    !bookmarkState.keyCode ||
                    !getBookmarkConfigUrl(bookmarkState.keyCode)
                  "
                >
                  <Icon :icon="ICONS.deleteBin" />
                </NTButton>
              </template>
              {{ $t('common.delete') }}
              {{ getCustomLabel(bookmarkState.keyCode) }}？
            </NTPopconfirm>
          </div>
        </div>
      </template>

      <div
        v-else
        class="form__placeholder"
      >
        {{ $t('keyboardBookmark.selectKeycapTip') }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.base-naive-bookmark-manager {
  display: flex;
  flex-direction: column;

  /* ── 键盘区域 ── */
  .naive-bookmark-manager-keyboard {
    display: flex;
    justify-content: center;
  }

  .naive-bookmark-manager-keycap-drag-wrap {
    width: 100%;
    height: 100%;
    transition: outline var(--transition-fast);
    outline: 2px solid transparent;
    outline-offset: 2px;
    border-radius: 4px;
  }

  .naive-bookmark-manager-keycap-drag-wrap--drag-target {
    outline: 3px solid var(--nt-bookmark-primary-border);
    outline-offset: 3px;
    background-color: var(--nt-bookmark-drag-highlight-bg);
    border-radius: 6px;
    transform: scale(1.06);
  }

  /* ── 表单区域 ── */
  .naive-bookmark-manager-form {
    padding: 25px 18px;
    height: 80px;
    box-sizing: border-box;
    .form__config {
      display: flex;
      gap: 12px;
      align-items: center;
      .form__field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        .btn__icon {
          font-size: 16px;
        }
      }
    }

    .form__field--url {
      flex: 1;
      min-width: 0;
    }

    .form__field--name {
      flex: 0 0 auto;
      width: 180px;
    }

    .form__field--actions {
      flex-direction: row;
      flex: 0 0 auto;
      align-self: flex-end;
      display: flex;
      gap: 2px;
    }
  }

  .form__placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--nt-text-tertiary);
    font-size: 13px;
    user-select: none;
  }
}
</style>
