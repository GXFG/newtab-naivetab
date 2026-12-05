<script setup lang="ts">
import { computed } from 'vue'
import { localConfig, localState } from '@/logic/config/state'
import {
  SettingFormWrap,
  SettingFormSection,
  SettingFormItem,
} from '@/setting/components'
import {
  NumberField,
  SwitchField,
  FontField,
  ColorField,
} from '@/setting/fields'
import {
  BEZEL_WIDTH,
  NUMBER_SCALE_FONT_SIZE,
  NUMBER_SCALE_RADIUS,
  SCALABLE_FIELDS,
} from '@/newtab/widgets/clockAnalog/config'
import type { TClockColorField } from '@/newtab/widgets/clockAnalog/config'
import {
  CLOCK_PRESETS,
  matchPresetId,
} from '@/newtab/widgets/clockAnalog/presets'
import type { ClockPreset } from '@/newtab/widgets/clockAnalog/presets'
import type { AnalogPalette } from '@/newtab/widgets/clockAnalog/types'
import ClockPresetThumb from './ClockPresetThumb.vue'

/**
 * 取当前主题那一档颜色。兜底必须与宿主 index.vue 的 `resolvedColor` 保持一致：
 * 非数组原样返回（存档被手改成字符串）、缺档退回另一档（否则 undefined 进 SVG 变黑）。
 * 下面的 ColorField 走 useDualThemeColor，不经过这里——单档数组时它会显示空值而
 * 表盘退回第 0 档。仅手改/导入的半截数据可达，不影响选中态比对（那段用的就是本函数）。
 */
const tier = (colors: string[]) =>
  Array.isArray(colors)
    ? (colors[localState.value.currAppearanceCode] ?? colors[0])
    : colors

const currentPalette = computed<AnalogPalette>(() => ({
  dial: tier(localConfig.clockAnalog.dialColor),
  mark: tier(localConfig.clockAnalog.markColor),
  hand: tier(localConfig.clockAnalog.handColor),
  second: tier(localConfig.clockAnalog.secondColor),
  text: tier(localConfig.clockAnalog.numberScaleFontColor),
}))

/** 当前档匹配到的预设；不持久化 id，靠颜色比对（微调后就不属于任何预设） */
const activePresetId = computed(() => matchPresetId(currentPalette.value))

/**
 * 写当前主题那一档。非数组先重建成两档同值——直接按下标赋值会抛
 * `Cannot assign to read only property`（存档被手改成字符串时可达）。
 */
const writeTier = (field: TClockColorField, value: string) => {
  const colors = localConfig.clockAnalog[field]
  if (!Array.isArray(colors)) {
    localConfig.clockAnalog[field] = [value, value]
    return
  }
  colors[localState.value.currAppearanceCode] = value
}

/** 选中预设：只写当前主题那一档，五个颜色一起写（数字颜色也必须跟着走） */
const applyPreset = (preset: ClockPreset) => {
  writeTier('dialColor', preset.colors.dial)
  writeTier('markColor', preset.colors.mark)
  writeTier('handColor', preset.colors.hand)
  writeTier('secondColor', preset.colors.second)
  writeTier('numberScaleFontColor', preset.colors.text)
}

const showSecondHand = computed(() => localConfig.clockAnalog.showSecondHand)
const numberScaleMode = computed(() => localConfig.clockAnalog.numberScaleMode)
const hasNumberScale = computed(() => numberScaleMode.value !== 'none')

/**
 * 枚举选项与 types.ts 的联合类型、ClockDial 的 CASE_* 映射是同一份枚举的三处投影：
 * 新增一项要同时改，漏改不报错（面板少按钮 / 绘制侧回退）。数组顺序即 UI 排序。
 */
const CASE_STYLES = ['auto', 'silver', 'steel', 'gold', 'graphite'] as const

/** 表面处理 */
const CASE_FINISHES = ['polished', 'brushed', 'matte'] as const

/** 表圈纹样 */
const BEZEL_PATTERNS = ['none', 'ticks', 'coin', 'fluted'] as const
</script>

<template>
  <SettingFormWrap widget-code="clockAnalog">
    <SettingFormSection section-key="common.appearance">
      <SettingFormItem :label="$t('clock.preset')">
        <div class="preset__grid">
          <!-- 缩略图没有可见文字：title 供鼠标悬停、aria-label 供读屏，两者同值是刻意的，
               删掉任一个都会丢一路信息 -->
          <button
            v-for="preset in CLOCK_PRESETS"
            :key="preset.id"
            type="button"
            class="preset__item"
            :class="{ 'preset__item--active': preset.id === activePresetId }"
            :title="$t(preset.labelKey)"
            :aria-label="$t(preset.labelKey)"
            :aria-pressed="preset.id === activePresetId"
            @click="applyPreset(preset)"
          >
            <ClockPresetThumb
              :palette="preset.colors"
              :size="46"
            />
          </button>
        </div>
      </SettingFormItem>

      <ColorField
        v-model="localConfig.clockAnalog.dialColor"
        :label="$t('clock.dialColor')"
      />
      <ColorField
        v-model="localConfig.clockAnalog.markColor"
        :label="$t('clock.markColor')"
      />
      <ColorField
        v-model="localConfig.clockAnalog.handColor"
        :label="$t('clock.handColor')"
      />
      <ColorField
        v-model="localConfig.clockAnalog.secondColor"
        :label="$t('clock.secondColor')"
        :disabled="!showSecondHand"
      />
    </SettingFormSection>

    <SettingFormSection section-key="common.case">
      <SwitchField
        v-model="localConfig.clockAnalog.showBezel"
        :label="$t('clock.showBezel')"
      />

      <template v-if="localConfig.clockAnalog.showBezel">
        <SettingFormItem :label="$t('clock.caseStyle')">
          <NTRadioGroup
            v-model:value="localConfig.clockAnalog.caseStyle"
            direction="horizontal"
            class="case-style__group"
          >
            <NTRadio
              v-for="style in CASE_STYLES"
              :key="style"
              :value="style"
            >
              {{ $t(`clock.caseStyleOption.${style}`) }}
            </NTRadio>
          </NTRadioGroup>
        </SettingFormItem>

        <SettingFormItem :label="$t('clock.caseFinish')">
          <NTRadioGroup
            v-model:value="localConfig.clockAnalog.caseFinish"
            direction="horizontal"
            class="three-option__group"
          >
            <NTRadio
              v-for="finish in CASE_FINISHES"
              :key="finish"
              :value="finish"
            >
              {{ $t(`clock.caseFinishOption.${finish}`) }}
            </NTRadio>
          </NTRadioGroup>
        </SettingFormItem>

        <NumberField
          v-model="localConfig.clockAnalog.bezelWidth"
          :label="$t('clock.bezelWidth')"
          :min="BEZEL_WIDTH.min"
          :max="BEZEL_WIDTH.max"
          :step="1"
          show-slider
        />

        <SettingFormItem :label="$t('clock.bezelPattern')">
          <NTRadioGroup
            v-model:value="localConfig.clockAnalog.bezelPattern"
            direction="horizontal"
            class="pattern__group"
          >
            <NTRadio
              v-for="pattern in BEZEL_PATTERNS"
              :key="pattern"
              :value="pattern"
            >
              {{ $t(`clock.bezelPatternOption.${pattern}`) }}
            </NTRadio>
          </NTRadioGroup>
        </SettingFormItem>
      </template>
    </SettingFormSection>

    <SettingFormSection section-key="common.dial">
      <SwitchField
        v-model="localConfig.clockAnalog.showSecondHand"
        :label="$t('clock.showSecondHand')"
      />

      <SettingFormItem :label="$t('clock.tickDensity')">
        <NTRadioGroup
          v-model:value="localConfig.clockAnalog.tickDensity"
          direction="horizontal"
          class="tick-density__group"
        >
          <NTRadio value="minutes">
            {{ $t('clock.tickDensityOption.minutes') }}
          </NTRadio>
          <NTRadio value="hours">
            {{ $t('clock.tickDensityOption.hours') }}
          </NTRadio>
        </NTRadioGroup>
      </SettingFormItem>

      <SettingFormItem :label="$t('clock.numberScale')">
        <NTRadioGroup
          v-model:value="localConfig.clockAnalog.numberScaleMode"
          direction="horizontal"
          class="three-option__group"
        >
          <NTRadio value="none">{{ $t('clock.numberScaleMode.none') }}</NTRadio>
          <NTRadio value="arabic">
            {{ $t('clock.numberScaleMode.arabic') }}
          </NTRadio>
          <NTRadio value="roman">{{
            $t('clock.numberScaleMode.roman')
          }}</NTRadio>
        </NTRadioGroup>
      </SettingFormItem>

      <Transition name="setting-slide">
        <div
          v-if="hasNumberScale"
          class="number-scale-group"
        >
          <NumberField
            v-model="localConfig.clockAnalog.numberScaleRadius"
            :label="$t('clock.numberScalePosition')"
            :min="NUMBER_SCALE_RADIUS.min"
            :max="NUMBER_SCALE_RADIUS.max"
            :step="1"
            show-slider
          />

          <!-- 颜色/字体/字号同一行。字号是 viewBox 单位，必须传窄区间（默认 5~1000 是 px 口径） -->
          <FontField
            v-model:font-family="localConfig.clockAnalog.numberScaleFontFamily"
            v-model:font-color="localConfig.clockAnalog.numberScaleFontColor"
            v-model:font-size="localConfig.clockAnalog.numberScaleFontSize"
            :label="$t('clock.numberScaleFont')"
            :size-min="NUMBER_SCALE_FONT_SIZE.min"
            :size-max="NUMBER_SCALE_FONT_SIZE.max"
          />
        </div>
      </Transition>
    </SettingFormSection>

    <SettingFormSection section-key="common.size">
      <!-- 区间与拖拽缩放共用 SCALABLE_FIELDS，避免「面板能填 800、拖拽只到 500」 -->
      <NumberField
        v-model="localConfig.clockAnalog.width"
        :label="$t('common.width')"
        :min="SCALABLE_FIELDS.width.min"
        :max="SCALABLE_FIELDS.width.max"
        :step="1"
        show-slider
      />
    </SettingFormSection>
  </SettingFormWrap>
</template>

<style scoped>
.preset__grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  width: 100%;
}

.preset__item {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.preset__item:hover {
  background-color: var(--nt-gray-minimal);
}

.preset__item--active {
  border-color: var(--nt-primary-color);
}

/* 三选一的单选组等分列（数字刻度形态 / 表面处理共用），避免文字长短不一导致排布跳动。
   改这条会同时影响两处——它们只是碰巧都是三选一，不是同一维度 */
:deep(.three-option__group) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}

/* 表壳材质是五选一，文字都很短，五列刚好 */
:deep(.case-style__group) {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

/* 刻度密度只有两档 */
:deep(.tick-density__group) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

/* 表圈纹样四选一 */
:deep(.pattern__group) {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
</style>
