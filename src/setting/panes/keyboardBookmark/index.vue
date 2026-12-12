<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { requestPermission } from '@/logic/utils/permission'
import { Icon } from '@iconify/vue/offline'
import { ICONS } from '@/logic/constants/icons'
import {
  getSystemBookmarkForKeyboard,
  cachedActiveLayer,
} from '@/logic/keyboard/bookmark-state'
import { localConfig } from '@/logic/config/state'
import { getSettingKeyboardSize } from '@/logic/store/style'
import { modifiersCollide, toModifierMask } from '@/logic/shortcut/utils'
import { getGlobalModifierTip } from '@/common/i18n'
import {
  exportKeymapToBrowser,
  EXPORT_FOLDER_PATH,
  createLayerBookmarkFolders,
} from '@/logic/keyboard/bookmark-export'
import { findFolderByPath } from '@/logic/bookmark/parser'
import { KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER } from '@/logic/keyboard/keyboard-constants'
import BaseNaiveBookmarkManager from '@/components/BaseNaiveBookmarkManager.vue'
import BaseSystemBookmarkManager from '@/components/BaseSystemBookmarkManager.vue'
import BaseBookmarkLayerTabSwitcher from '@/components/BaseBookmarkLayerTabSwitcher.vue'
import BrowserBookmarkPicker from '@/components/BrowserBookmarkPicker.vue'
import GlobalShortcutRecorder from '@/components/GlobalShortcutRecorder.vue'
import UrlBlacklistInput from '@/components/UrlBlacklistInput.vue'
import {
  SettingFormWrap,
  SettingFormItem,
  SettingFormSection,
} from '@/setting/components'
import { SwitchField } from '@/setting/fields'
import { showToast } from '@/common/toast'
import { BookmarkSource } from '@/common/widget-constants'

const bookmarkSourceList = computed(() => [
  {
    label: window.$t('keyboardBookmark.systemBrowser'),
    value: BookmarkSource.BROWSER,
  },
  {
    label: window.$t('keyboardBookmark.thisExtension'),
    value: BookmarkSource.INTERNAL,
  },
])

/**
 * Setting 面板打开时加载系统书签，确保下拉列表有数据；
 * 同时补齐老配置缺失的 layers[].modifiers（数组不参与 mergeState 深合并）
 */
onMounted(() => {
  localConfig.keyboardBookmark.layers.forEach((layer) => {
    if (!Array.isArray(layer.modifiers)) layer.modifiers = []
  })
  if (localConfig.keyboardBookmark.source === BookmarkSource.BROWSER) {
    getSystemBookmarkForKeyboard()
  }
})

const handleBookmarkSourceChange = async (source: number) => {
  if (source === BookmarkSource.INTERNAL) {
    return
  }
  const granted = await requestPermission('bookmarks')
  if (!granted) {
    localConfig.keyboardBookmark.source = BookmarkSource.INTERNAL
    return
  }
  getSystemBookmarkForKeyboard()
}

// options 页面更宽，使用更大的键盘基准尺寸
const keyboardBaseSize = computed(() => getSettingKeyboardSize())

/**
 * source=2 时，keymap 序列化大小接近 5KB 则提示切换浏览器书签
 */
const showBrowserBookmarkSuggestion = computed(() => {
  if (localConfig.keyboardBookmark.source !== BookmarkSource.INTERNAL)
    return false
  const keymap = localConfig.keyboardBookmark.keymap
  const size = new Blob([JSON.stringify(keymap)]).size
  return size > 5000
})

const handleSwitchToBrowserBookmark = async () => {
  const granted = await requestPermission('bookmarks')
  if (!granted) return
  localConfig.keyboardBookmark.source = BookmarkSource.BROWSER
  getSystemBookmarkForKeyboard()
}

/**
 * source=BookmarkSource.BROWSER 时，layers 变化需重新解析书签
 */
watch(
  () => localConfig.keyboardBookmark.layers.map((l) => l.sourceFolderPath),
  () => {
    if (localConfig.keyboardBookmark.source === BookmarkSource.BROWSER) {
      getSystemBookmarkForKeyboard()
    }
  },
  { deep: true },
)

/**
 * 修饰键冲突警告：书签与指令键盘使用同一修饰键时提示。
 * 只描述共用模式；分层模式下逐层判断（layerModifierWarnings），且承载本警告的行整体隐藏。
 *
 * 按生效值比较：任一方开启无修饰键模式时该方修饰键不占通道，此时不构成冲突。
 *
 * 指令面板里有一条镜像的警告（各自解释自己这一侧），不要抽成共享组件或去重：
 * 用户只打开其中一个面板，缺了哪条都少一半信息。文案用「可能导致冲突」是准确的——
 * 掩码相同只说明抢同一个组合键前缀，两边是否真的绑了同一个键取决于两份 keymap。
 */
const modifierConflictWarning = computed(() => {
  const hasConflict = modifiersCollide(
    {
      modifiers: localConfig.keyboardBookmark.globalShortcutModifiers,
      noModifierMode: localConfig.keyboardBookmark.noModifierMode,
    },
    {
      modifiers: localConfig.keyboardCommand.modifiers,
      noModifierMode: localConfig.keyboardCommand.noModifierMode,
    },
  )
  return hasConflict ? window.$t('keyboardBookmark.modifierConflict') : ''
})

/** 是否启用"每层独立修饰键"。内部书签源没有分层文件夹，对它无意义 */
const useLayerModifiers = computed(
  () =>
    localConfig.keyboardBookmark.source === BookmarkSource.BROWSER &&
    localConfig.keyboardBookmark.perLayerModifiers,
)

const layerModifierMask = (idx: number) =>
  toModifierMask(localConfig.keyboardBookmark.layers[idx]?.modifiers ?? [])

/** 层行的修饰键列是否出现：分层模式且未开无修饰键模式 */
const showLayerModifierColumn = computed(
  () => useLayerModifiers.value && !localConfig.keyboardBookmark.noModifierMode,
)

/**
 * 与其他层重复的层索引。
 *
 * 重复属于非法配置：按键只能落到其中一层（取索引最小者），
 * 另一层的组合键等于被静默吃掉，必须提示出来。
 */
const duplicateModifierLayers = computed(() => {
  if (!useLayerModifiers.value) return [] as number[]
  const byMask = new Map<number, number[]>()
  localConfig.keyboardBookmark.layers.forEach((layer, idx) => {
    const mask = toModifierMask(layer.modifiers ?? [])
    if (mask === 0) return
    byMask.set(mask, [...(byMask.get(mask) ?? []), idx])
  })
  const duplicated: number[] = []
  for (const list of byMask.values()) {
    if (list.length > 1) duplicated.push(...list)
  }
  return duplicated
})

/**
 * 「每层独立修饰键」开关的提示：所有层都没分配修饰键，或同时开了无修饰键模式
 * （该模式优先于选层，分层组合键不会触发）。
 */
const perLayerModifierWarnings = computed(() => {
  if (!useLayerModifiers.value) return []
  const warnings: string[] = []
  const hasAny = localConfig.keyboardBookmark.layers.some(
    (layer) => toModifierMask(layer.modifiers ?? []) !== 0,
  )
  if (!hasAny) {
    warnings.push(window.$t('keyboardBookmark.layerModifierAllEmpty'))
  }
  if (localConfig.keyboardBookmark.noModifierMode) {
    warnings.push(window.$t('keyboardBookmark.layerModifierNoModifierMode'))
  }
  return warnings
})

const layerModifierWarnings = (idx: number) => {
  const warnings: string[] = []
  // 两种模式下 layers[].modifiers 都不参与匹配：共用模式选层只看 globalShortcutModifiers，
  // 无修饰键模式优先于选层。这两种情况下录制器已隐藏，残留值不该产生告警
  // （否则会与「该模式优先于选层」的提示互相矛盾）
  if (!useLayerModifiers.value || localConfig.keyboardBookmark.noModifierMode) {
    return warnings
  }
  const mask = layerModifierMask(idx)
  if (mask === 0) {
    // 选了文件夹却没录修饰键：掩码 0 不参与选层匹配，该层书签在键盘上完全打不开。
    // 没配文件夹的层不提示——它还没进入使用状态，且层行本身已显示「未配置」
    if (localConfig.keyboardBookmark.layers[idx]?.sourceFolderPath) {
      warnings.push(window.$t('keyboardBookmark.layerModifierEmpty'))
    }
    return warnings
  }
  if (duplicateModifierLayers.value.includes(idx)) {
    warnings.push(window.$t('keyboardBookmark.layerModifierDuplicate'))
  }
  // 层的失效来自书签键盘的模式，所以把键盘级的 noModifierMode 注入层配置
  if (
    modifiersCollide(
      {
        modifiers: localConfig.keyboardBookmark.layers[idx]?.modifiers,
        noModifierMode: localConfig.keyboardBookmark.noModifierMode,
      },
      {
        modifiers: localConfig.keyboardCommand.modifiers,
        noModifierMode: localConfig.keyboardCommand.noModifierMode,
      },
    )
  ) {
    warnings.push(window.$t('keyboardBookmark.layerModifierConflictCmd'))
  }
  return warnings
}

const clearLayerModifier = (idx: number) => {
  localConfig.keyboardBookmark.layers[idx].modifiers = []
}

/**
 * 无修饰键冲突警告：两者都开时提示。
 * 挂在 noModifierMode 开关上——全局修饰键那一行在分层模式下隐藏，会把它一起藏掉。
 */
const noModifierConflictWarning = computed(() => {
  if (
    !localConfig.keyboardBookmark.noModifierMode ||
    !localConfig.keyboardCommand.noModifierMode
  ) {
    return ''
  }
  return window.$t('keyboardBookmark.noModifierConflictGeneral')
})

/**
 * 无修饰键模式 + 输入框中触发：建议关闭输入框触发
 */
const noModifierInInputWarning = computed(() => {
  if (
    !localConfig.keyboardBookmark.noModifierMode ||
    !localConfig.keyboardBookmark.shortcutInInputElement
  ) {
    return ''
  }
  return window.$t('keyboardBookmark.noModifierInInputWarning')
})

/**
 * 文件夹选择器控制：-1 = 关闭，0-3 = 打开对应层
 */
const layerFolderPickerIndex = ref(-1)

const showLayerFolderPicker = (idx: number) => {
  layerFolderPickerIndex.value = idx
}

const onSelectLayerFolder = (option: BookmarkNode) => {
  const idx = layerFolderPickerIndex.value
  if (idx < 0) return
  localConfig.keyboardBookmark.layers[idx].sourceFolderPath =
    (option as any).path || option.title
  layerFolderPickerIndex.value = -1
  if (idx === cachedActiveLayer.value) {
    getSystemBookmarkForKeyboard()
  }
}

const onClearLayerFolder = (idx: number) => {
  localConfig.keyboardBookmark.layers[idx].sourceFolderPath = ''
  if (idx === cachedActiveLayer.value) {
    getSystemBookmarkForKeyboard()
  }
}

/** 取文件夹路径最后一段作为 UI 展示 */
const displayFolderName = (path: string) => path.split('/').pop() || path

/**
 * 是否展示"一键创建层"按钮
 * 条件：所有 layer 均未配置 sourceFolderPath
 */
const showCreateLayerButton = computed(() => {
  if (localConfig.keyboardBookmark.source !== BookmarkSource.BROWSER)
    return false
  return localConfig.keyboardBookmark.layers.every((l) => !l.sourceFolderPath)
})

/**
 * 一键创建 4 个书签层
 */
const handleCreateLayerFolders = async () => {
  try {
    const paths = await createLayerBookmarkFolders()
    // 将创建的路径绑定到对应 Layer
    paths.forEach((path: string, idx: number) => {
      localConfig.keyboardBookmark.layers[idx].sourceFolderPath = path
    })
    showToast.success(window.$t('keyboardBookmark.createLayerFoldersSuccess'))
  } catch {
    showToast.error(window.$t('keyboardBookmark.createLayerFoldersFailed'))
  }
}

/**
 * 导出书签到浏览器
 */
/** NTPopconfirm 显示状态——文件夹已存在时需用户确认 */
const showExportConfirm = ref(false)

/** 导出确认提示内容 */
const exportConfirmContent = computed(() => {
  const exportPath = `${KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER}/layer1`
  return (
    window
      .$t('keyboardBookmark.exportFolderExists')
      .replace('__folder__', exportPath) +
    '\n' +
    window
      .$t('keyboardBookmark.exportClearConfirm')
      .replace('__folder__', exportPath)
  )
})

const handleExportToBrowser = async () => {
  const keymap = localConfig.keyboardBookmark.keymap

  const bookmarkCount = Object.values(keymap).filter((e) => e?.url).length
  if (bookmarkCount === 0) {
    showToast.warning(window.$t('keyboardBookmark.exportNoBookmarks'))
    return
  }

  const granted = await requestPermission('bookmarks')
  if (!granted) return

  const tree = await chrome.bookmarks.getTree()
  const existingFolder = findFolderByPath(tree, `${EXPORT_FOLDER_PATH}/layer1`)

  if (existingFolder && existingFolder.children?.length) {
    showExportConfirm.value = true
  } else {
    await doExport(keymap)
  }
}

const doExport = async (keymap: Record<string, TBookmarkEntry>) => {
  showExportConfirm.value = false
  try {
    const count = Object.values(keymap).filter((e) => e?.url).length
    await exportKeymapToBrowser(keymap)
    const successMsg = window
      .$t('keyboardBookmark.exportSuccess')
      .replace('__count__', String(count))
      .replace('__folder__', `${KEYBOARD_BOOKMARK_TOP_LEVEL_FOLDER}/layer1`)
    showToast.success(successMsg)
  } catch (e) {
    console.error('[Export] failed:', e)
    showToast.error(window.$t('keyboardBookmark.exportFailed'))
  }
}
</script>

<template>
  <SettingFormWrap widget-code="keyboardBookmark">
    <!-- 功能配置 -->
    <SettingFormSection
      :title="$t('bookmarkFolder.sectionBookmark')"
      :icon="ICONS.folderOutline"
    >
      <SettingFormItem
        :label="$t('keyboardBookmark.bookmarkSource')"
        :tip-content="$t('keyboardBookmark.bookmarkSourceTips')"
      >
        <NTRadioGroup
          v-model:value="localConfig.keyboardBookmark.source"
          direction="horizontal"
          @update:value="handleBookmarkSourceChange"
        >
          <NTRadio
            v-for="item in bookmarkSourceList"
            :key="item.value"
            :value="item.value"
          >
            {{ item.label }}
          </NTRadio>
        </NTRadioGroup>
      </SettingFormItem>

      <SettingFormItem
        v-if="showBrowserBookmarkSuggestion"
        class="setting-hint-card"
      >
        <span class="setting-hint info">
          <Icon
            :icon="ICONS.info"
            class="hint__icon"
          />
          {{ $t('keyboardBookmark.browserBookmarkSuggestion') }}
        </span>
        <NTButton
          size="tiny"
          variant="secondary"
          round
          @click="handleSwitchToBrowserBookmark"
        >
          {{ $t('keyboardBookmark.switchToBrowser') }}
        </NTButton>
      </SettingFormItem>

      <SwitchField
        v-model="localConfig.keyboardBookmark.isNewTabOpen"
        :label="$t('generalSetting.newTabOpen')"
      />

      <template
        v-if="localConfig.keyboardBookmark.source === BookmarkSource.INTERNAL"
      >
        <SettingFormItem
          :label="$t('keyboardBookmark.exportToBrowserBookmark')"
          :tip-content="$t('keyboardBookmark.exportToBrowserBookmarkDesc')"
        >
          <NTPopconfirm
            v-if="showExportConfirm"
            :show="true"
            :positive-text="$t('keyboardBookmark.exportClearAndRebuild')"
            :negative-text="$t('keyboardBookmark.exportCancel')"
            @positive-click="doExport(localConfig.keyboardBookmark.keymap)"
            @negative-click="showExportConfirm = false"
          >
            <template #trigger>
              <NTButton
                type="primary"
                size="tiny"
                variant="secondary"
                round
              >
                <Icon :icon="ICONS.exportFile" />
                {{ $t('common.export') }}
              </NTButton>
            </template>
            {{ exportConfirmContent }}
          </NTPopconfirm>
          <NTButton
            v-else
            type="primary"
            size="tiny"
            variant="secondary"
            round
            @click="handleExportToBrowser"
          >
            <Icon :icon="ICONS.exportFile" />
            {{ $t('common.export') }}
          </NTButton>
        </SettingFormItem>
      </template>
    </SettingFormSection>

    <template
      v-if="localConfig.keyboardBookmark.source === BookmarkSource.BROWSER"
    >
      <!-- 4 个书签层配置 -->
      <!-- 层相关配置分两处：此处只管文件夹与修饰键，键位绑定在下方键盘区（带层切换器）。
           不为每层各渲染一套键盘——四份键盘既占空间又要各自处理尺寸，不是遗漏。 -->
      <SettingFormSection
        :title="$t('keyboardBookmark.layerFolders')"
        :icon="ICONS.folderOutline"
        :tip-content="$t('keyboardBookmark.layerFoldersTip')"
      >
        <!-- 放在本区最前：开关决定下方层行是否出现修饰键录制器，位置在其上方才能看到即时反馈 -->
        <SwitchField
          v-model="localConfig.keyboardBookmark.perLayerModifiers"
          :label="$t('keyboardBookmark.perLayerModifiers')"
          :tip-content="$t('keyboardBookmark.perLayerModifiersTips')"
          :warning-message="perLayerModifierWarnings"
        />

        <SettingFormItem v-if="showCreateLayerButton">
          <NTButton
            type="primary"
            size="tiny"
            variant="secondary"
            round
            @click="handleCreateLayerFolders"
          >
            <Icon :icon="ICONS.add" />
            {{ $t('keyboardBookmark.createLayerFolders') }}
          </NTButton>
        </SettingFormItem>

        <SettingFormItem
          v-for="(layer, idx) in localConfig.keyboardBookmark.layers"
          :key="idx"
          :label-width="55"
          :label="
            $t('keyboardBookmark.layerN').replace('__n__', String(idx + 1))
          "
          :warning-message="layerModifierWarnings(idx)"
        >
          <!-- 文件夹与修饰键排同一行：两者是同一层的两个属性，分两行会让 4 层占 8 行、
               把下方键盘推得太远。分隔线用来区分并列的两个 ✕ 各清哪个字段。 -->
          <div
            class="layer-cell"
            :class="{ 'layer-cell--single': !showLayerModifierColumn }"
          >
            <div class="layer-cell__folder">
              <span
                class="layer-folder-name"
                @click="showLayerFolderPicker(idx)"
              >
                <template v-if="displayFolderName(layer.sourceFolderPath)">
                  {{ displayFolderName(layer.sourceFolderPath) }}
                </template>
                <span
                  v-else
                  class="layer-folder-name--placeholder"
                >
                  {{ $t('keyboardBookmark.notConfigured') }}
                </span>
              </span>
              <NTButton
                size="small"
                variant="text"
                :disabled="!layer.sourceFolderPath"
                :title="$t('keyboardBookmark.clearFolder')"
                @click="onClearLayerFolder(idx)"
              >
                <Icon :icon="ICONS.closeCircleLine" />
              </NTButton>
            </div>

            <!-- 分层修饰键：留空表示该层不响应键盘。无修饰键模式优先于选层，
                 该模式下整块隐藏（录进去也不会生效，值保留待关闭模式后恢复） -->
            <div
              v-if="showLayerModifierColumn"
              class="layer-cell__modifier"
            >
              <GlobalShortcutRecorder v-model="layer.modifiers" />
              <NTButton
                size="small"
                variant="text"
                :disabled="!layer.modifiers?.length"
                :title="$t('keyboardBookmark.clearModifier')"
                @click="clearLayerModifier(idx)"
              >
                <Icon :icon="ICONS.closeCircleLine" />
              </NTButton>
            </div>
          </div>
        </SettingFormItem>
      </SettingFormSection>
    </template>

    <!-- 快捷键设置 -->
    <SettingFormSection
      :title="$t('bookmarkFolder.sectionShortcut')"
      :icon="ICONS.keyboardCmdKey"
    >
      <SwitchField
        v-model="localConfig.keyboardBookmark.isEnabled"
        :label="$t('keyboardBookmark.enableShortcut')"
      />

      <template v-if="localConfig.keyboardBookmark.isEnabled">
        <SwitchField
          v-model="localConfig.keyboardBookmark.isGlobalShortcutEnabled"
          :label="$t('keyboardBookmark.listenBackgroundKeystrokes')"
          :tip-content="$t('keyboardBookmark.shortcutNote')"
        />

        <SwitchField
          v-model="localConfig.keyboardBookmark.shortcutInInputElement"
          :label="$t('keyboardBookmark.shortcutInInputElement')"
          :tip-content="$t('keyboardBookmark.shortcutInInputElementTips')"
          :warning-message="noModifierInInputWarning"
        />

        <SettingFormItem
          :label="$t('keyboardBookmark.urlBlacklist')"
          :tip-content="$t('generalSetting.urlBlacklistTips')"
          align-items="flex-start"
        >
          <UrlBlacklistInput
            v-model="localConfig.keyboardBookmark.urlBlacklist"
          />
        </SettingFormItem>

        <SwitchField
          v-model="localConfig.keyboardBookmark.noModifierMode"
          :label="$t('keyboardBookmark.noModifierMode')"
          :tip-content="$t('keyboardBookmark.noModifierModeDesc')"
          :warning-message="noModifierConflictWarning"
        />

        <!-- 无修饰键模式下修饰键配置不生效，整行隐藏（值保留，关闭模式后恢复） -->
        <SettingFormItem
          v-if="
            !useLayerModifiers && !localConfig.keyboardBookmark.noModifierMode
          "
          :label="$t('keyboardBookmark.globalModifier')"
          :tip-content="getGlobalModifierTip()"
          :warning-message="modifierConflictWarning"
        >
          <GlobalShortcutRecorder
            v-model="localConfig.keyboardBookmark.globalShortcutModifiers"
          />
        </SettingFormItem>
      </template>
    </SettingFormSection>

    <template
      v-if="localConfig.keyboardBookmark.source === BookmarkSource.BROWSER"
    >
      <div class="layer-switcher-wrap">
        <BaseBookmarkLayerTabSwitcher />
      </div>
      <BaseSystemBookmarkManager :base-size="keyboardBaseSize" />
    </template>

    <BaseNaiveBookmarkManager
      v-if="localConfig.keyboardBookmark.source === BookmarkSource.INTERNAL"
      :base-size="keyboardBaseSize"
    />

    <!-- 文件夹选择器弹窗 -->
    <BrowserBookmarkPicker
      :show="layerFolderPickerIndex >= 0"
      selectType="folder"
      @select="onSelectLayerFolder"
      @update:show="
        (v) => {
          if (!v) layerFolderPickerIndex = -1
        }
      "
    />
  </SettingFormWrap>
</template>

<style>
.flip-list-move {
  transition: transform 0.8s ease;
}

.setting-hint {
  font-size: 12px;
  padding: 4px 0;
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.setting-hint.info {
  color: rgba(108, 108, 120, 0.9);
}

.setting-hint.info .hint__icon {
  color: rgba(108, 108, 120, 0.9);
}

.hint__icon {
  font-size: 14px;
  flex-shrink: 0;
}

.setting-hint-card .form-item__control {
  justify-content: flex-start;
}

/**
 * 两栏等宽：文件夹与修饰键是同一层的两个并列字段，谁都不比谁"更需要宽度"。
 * 等分后分割线落在正中，两列各自把 ✕ 推到列右缘，行间天然对齐；
 * 若让文件夹按内容吃满剩余空间，短文件夹名后面会拖出一片空白，右侧反被压窄。
 *
 * 修饰键列不出现时（共用模式 / 无修饰键模式）退化成单列，让文件夹吃满整行。
 */
.layer-cell {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.layer-cell--single {
  grid-template-columns: minmax(0, 1fr);
}

.layer-cell__folder {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.layer-cell__modifier {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding-left: 8px;
  border-left: 1px solid var(--nt-gray-medium);

  /*
   * 让录制器撑满列宽：否则它是内容宽度，各行的组合键文案长短不同
   * （"Shift + Opt" vs "按下修饰键录制"），录制按钮和后面的 ✕ 会逐行横向漂移，
   * 看着就是"每行按钮不在同一列"。
   * 命中的是子组件根节点（GlobalShortcutRecorder 的 .recorder__row），不是内部文案块。
   */
  > :first-child {
    flex: 1 1 0;
    min-width: 0;
  }

  /*
   * 文案改为左对齐（组件默认居中）：居中会让长短不一的文案左边缘参差，
   * 两列对齐的效果就没了。
   *
   * 这里能直接写子组件内部类名，是因为整个样式块没有 scoped——不要"顺手"给它加
   * scoped，也不要改成 deep 穿透语法：非 scoped 下那套语法不被编译，lightningcss 会报错。
   * 多写一层 .recorder__row 是为了压过组件内 .recorder__capture[data-v-xxx] 的同权重规则，
   * 不依赖样式注入顺序。
   */
  .recorder__row .recorder__capture {
    justify-content: flex-start;
  }
}

.layer-folder-name {
  display: block;
  font-size: 14px;
  line-height: 24px;
  color: var(--nt-text-primary);
  flex: 1;
  min-width: 0;
  /* 必须省略而不是换行：合并成一行后换行会把整行行高顶起来 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  transition: all 0.15s ease;
}

.layer-folder-name:hover {
  background-color: var(--nt-gray-light);
  color: var(--nt-text-primary);
}

.layer-folder-name:active {
  transform: scale(0.98);
  background-color: var(--nt-gray-light);
}

.layer-folder-name--placeholder {
  color: var(--nt-text-tertiary);
}

.layer-switcher-wrap {
  display: flex;
  justify-content: center;
  margin-bottom: 12px;
}
</style>
