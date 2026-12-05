<script setup lang="ts">
import NTInputNumber from '@/components/ui/NTInputNumber.vue'
import SelectFont from './SelectFont.vue'
import SettingFormItem from '@/setting/components/SettingFormItem.vue'
import CustomColorPicker from '@/components/CustomColorPicker.vue'
import { useDualThemeColor } from './useDualThemeColor'

withDefaults(
  defineProps<{
    label: string
    disabled?: boolean
    /**
     * 字号上下限，默认 5~1000（屏幕 px 时代的区间）。字号不是 px 语义的调用方
     * 必须显式传——模拟表盘的字号是 viewBox 单位（7 ≈ 直径 7%），放到 1000 会叠成一团。
     */
    sizeMin?: number
    sizeMax?: number
  }>(),
  {
    disabled: false,
    sizeMin: 5,
    sizeMax: 1000,
  },
)

const fontFamily = defineModel<string>('fontFamily')
const fontColor = defineModel<string | string[]>('fontColor')
const fontSize = defineModel<number>('fontSize')

const { currentValue, updateValue } = useDualThemeColor(
  computed(() => fontColor.value as string | string[]),
  (v) => {
    fontColor.value = v
  },
)
</script>

<template>
  <!-- 注意：不传 :disabled 给 SettingFormItem（div 不支持 disabled 属性），
       禁用状态由各子组件（CustomColorPicker / NTSelect / NTInputNumber）各自处理 -->
  <SettingFormItem :label="label">
    <CustomColorPicker
      :value="currentValue"
      :disabled="disabled"
      @update:value="updateValue"
    />
    <SelectFont
      v-model:value="fontFamily"
      size="small"
      :disabled="disabled"
    />
    <NTInputNumber
      v-model:value="fontSize"
      class="setting__num-input"
      size="small"
      :step="1"
      :min="sizeMin"
      :max="sizeMax"
      :disabled="disabled"
    />
  </SettingFormItem>
</template>
