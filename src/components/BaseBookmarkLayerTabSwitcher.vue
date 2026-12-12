<script setup lang="ts">
/**
 * @module BaseBookmarkLayerTabSwitcher
 * @description 书签层切换标签（pill tabs），用于 Popup 和 Setting 面板中切换 bookmark layer
 */
import { computed } from 'vue'
import { localConfig } from '@/logic/config/state'
import {
  cachedActiveLayer,
  configuredLayerIndexes,
  switchLayer,
} from '@/logic/keyboard/bookmark-state'
import Tips from '@/components/Tips.vue'

/**
 * 有配置的层列表（sourceFolderPath 非空）。
 * "哪些层可切"统一取 configuredLayerIndexes，这里只补 UI 需要的文件夹名。
 *
 * 末尾 filter 只挡"路径以 / 结尾"这类异常值：那时 title 为空，
 * 不挡会渲染成一个点不动的空白标签。
 */
const configuredLayers = computed(() =>
  configuredLayerIndexes.value
    .map((index) => ({
      index,
      title:
        (localConfig.keyboardBookmark.layers[index]?.sourceFolderPath || '')
          .split('/')
          .pop() || '',
    }))
    .filter((l) => l.title),
)
</script>

<template>
  <div
    v-if="configuredLayers.length > 1"
    class="layer-tab-switcher"
  >
    <span
      v-for="layer in configuredLayers"
      :key="layer.index"
      class="layer-tab"
      :class="{ 'layer-tab--active': layer.index === cachedActiveLayer }"
      @click="switchLayer(layer.index)"
    >
      {{ layer.title }}
    </span>
    <Tips :content="$t('keyboardBookmark.layerWheelTip')" />
  </div>
</template>

<style>
.layer-tab-switcher {
  display: flex;
  gap: 6px;
  align-items: center;
  line-height: 1;

  .layer-tab {
    font-size: 12px;
    padding: 8px 10px;
    border-radius: 6px;
    cursor: pointer;
    color: var(--nt-text-tertiary);
    font-weight: 600;
    transition: all 0.15s ease;
    white-space: nowrap;
    max-width: 80px;
    overflow: hidden;
    text-overflow: ellipsis;
    user-select: none;

    &:hover {
      background-color: var(--nt-gray-light);
      color: var(--nt-text-primary);
    }

    &:active {
      transform: scale(0.96);
    }

    &.layer-tab--active {
      color: var(--nt-primary-color);
      background-color: color-mix(
        in srgb,
        var(--nt-primary-color) 15%,
        transparent
      );
      animation: layer-tab-active-pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }
}

@keyframes layer-tab-active-pop {
  0% {
    transform: scale(0.85);
  }
  100% {
    transform: scale(1);
  }
}
</style>
