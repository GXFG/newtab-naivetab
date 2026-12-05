import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import FontField from '../FontField.vue'

const mountField = () =>
  mount(FontField, {
    props: {
      label: '字体',
      fontFamily: 'system',
      fontColor: '#1f2329',
      fontSize: 16,
    },
  })

describe('FontField 三件套', () => {
  /** 色片 + 字体下拉 + 字号输入是同一行，任何一件缺失都要在这里拦住 */
  it('色片、字体下拉、字号输入同时渲染', () => {
    const wrapper = mountField()
    expect(wrapper.find('.color-picker__entry').exists()).toBe(true)
    expect(wrapper.find('.reka-select__trigger').exists()).toBe(true)
    expect(wrapper.find('.reka-number-field__input').exists()).toBe(true)
  })
})
