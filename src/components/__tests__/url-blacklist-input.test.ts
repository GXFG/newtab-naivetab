/**
 * url-blacklist-input.test.ts — 黑名单输入的「上限即值域」契约
 *
 * 背景：这个组件是唯一把用户输入转成 `urlBlacklist` 配置的入口。它有两条硬上限
 * （单条 100 字 / 最多 20 条）和一次归一化（去协议、去路径、去 www、转小写、去重）。
 * 这些规则如果只写在源码里，改一处就悄悄失效：用户会看到「输进去的东西被吃掉一半」
 * 却没有任何提示。
 *
 * 口径：全部从 UI 交互触发（textarea 失焦才提交），不 mock 组件内部，也不直接调用
 * parseLines —— 它没有导出，行为只能从 v-model 的输出来观察。
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import UrlBlacklistInput from '@/components/UrlBlacklistInput.vue'

const MAX_COUNT = 20
const MAX_LENGTH = 100

/** 输入多行文本并失焦，返回组件最后一次提交的域名数组 */
const commit = async (text: string, initial: string[] = []) => {
  const wrapper = mount(UrlBlacklistInput, {
    props: { modelValue: initial },
  })
  await wrapper.get('textarea').setValue(text)
  await wrapper.get('textarea').trigger('blur')
  await nextTick()

  const emitted = wrapper.emitted('update:modelValue')
  return {
    wrapper,
    value: (emitted?.at(-1)?.[0] ?? []) as string[],
  }
}

describe('UrlBlacklistInput 的解析与归一化', () => {
  it('每行一个域名，空行和首尾空白被丢弃', async () => {
    const { value } = await commit('  google.com  \n\n\n  github.com ')

    expect(value).toEqual(['google.com', 'github.com'])
  })

  it('粘贴完整 URL 时只保留主机名', async () => {
    const { value } = await commit(
      'https://docs.google.com/document/123?foo=bar\nhttp://www.example.com:8080/path',
    )

    expect(value).toEqual(['docs.google.com', 'example.com'])
  })

  it('归一化后重复的域名只留一条（协议/大小写/路径不同也算重复）', async () => {
    const { value } = await commit(
      'google.com\nhttps://google.com/search\nwww.Google.com\ngoogle.com/',
    )

    expect(value).toEqual(['google.com'])
  })

  it(`单条超过 ${MAX_LENGTH} 字被截断`, async () => {
    const { value } = await commit('a'.repeat(MAX_LENGTH + 40))

    expect(value).toHaveLength(1)
    expect(value[0]).toHaveLength(MAX_LENGTH)
  })

  it(`超过 ${MAX_COUNT} 行只保留前 ${MAX_COUNT} 条`, async () => {
    const lines = Array.from({ length: MAX_COUNT + 5 }, (_, i) => `d${i}.com`)
    const { value } = await commit(lines.join('\n'))

    expect(value).toHaveLength(MAX_COUNT)
    expect(value[0]).toBe('d0.com')
    expect(value.at(-1)).toBe(`d${MAX_COUNT - 1}.com`)
  })

  it('全部是空白行时提交空数组，而不是保留上一次的值', async () => {
    const { value } = await commit('   \n\t\n  ', ['old.com'])

    expect(value).toEqual([])
  })
})

describe('UrlBlacklistInput 的折叠与预览', () => {
  it('标题显示「当前条数/上限」，随 v-model 变化', async () => {
    const wrapper = mount(UrlBlacklistInput, {
      props: { modelValue: ['a.com', 'b.com'] },
    })

    expect(wrapper.get('.toggle__count').text()).toBe(`(${2}/${MAX_COUNT})`)

    await wrapper.setProps({ modelValue: ['a.com'] })
    expect(wrapper.get('.toggle__count').text()).toBe(`(${1}/${MAX_COUNT})`)
  })

  it('点击标题切换展开状态', async () => {
    const wrapper = mount(UrlBlacklistInput, {
      props: { modelValue: [] },
    })
    const content = () => wrapper.get('.blacklist__content')

    expect(content().classes()).toContain('blacklist__content--collapsed')

    await wrapper.get('.blacklist__toggle').trigger('click')
    expect(content().classes()).not.toContain('blacklist__content--collapsed')
  })

  it('已保存的域名渲染成可关闭标签，关闭即从 v-model 移除', async () => {
    const wrapper = mount(UrlBlacklistInput, {
      props: { modelValue: ['a.com', 'b.com'] },
    })

    const tags = wrapper.findAll('.reka-tag')
    expect(tags.map((t) => t.text())).toEqual(['a.com', 'b.com'])

    await tags[0].get('.reka-tag__close').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toEqual(['b.com'])
  })
})
