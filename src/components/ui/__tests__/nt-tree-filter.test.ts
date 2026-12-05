/**
 * nt-tree-filter.test.ts — 树搜索过滤的「保留祖先」语义
 *
 * 背景：书签选择器靠这段过滤把树剪到匹配项，两种模式的行为不同：
 * - showIrrelevantNodes=false（默认）：只留匹配节点及其祖先，祖先本身不匹配也要留，
 *   否则匹配项会变成没有父级的孤儿节点，用户找不到它在哪个文件夹里。
 * - showIrrelevantNodes=true：一个都不删，只给匹配项打标记（`--matched`），
 *   用于「变灰但可见」的搜索体验。
 *
 * 口径：只断言渲染出来的 label 文本和标记 class，两边的数据都不含内部字段名依赖。
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import NTTree from '@/components/ui/NTTree.vue'

const DATA = [
  {
    key: 'bar',
    label: '书签栏',
    children: [
      { key: 'gh', label: 'GitHub' },
      { key: 'google', label: 'Google' },
    ],
  },
  {
    key: 'other',
    label: '其他书签',
    children: [{ key: 'zhihu', label: '知乎' }],
  },
]

const mountTree = async (
  pattern: string,
  // 组件默认是 true（标记模式），这里默认取 false 的是过滤模式
  showIrrelevantNodes = false,
): Promise<ReturnType<typeof mount>> => {
  const wrapper = mount(NTTree, {
    props: {
      data: DATA,
      pattern,
      showIrrelevantNodes,
      // 不展开的话子节点不渲染，过滤结果观察不到
      defaultExpandedKeys: ['bar', 'other'],
    },
  })
  await nextTick()
  return wrapper
}

const labels = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('.reka-tree__label').map((el) => el.text())

const matchedLabels = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('.reka-tree__item--matched .reka-tree__label')
    .map((el) => el.text())

describe('NTTree 的过滤模式（showIrrelevantNodes=false）', () => {
  it('匹配到子节点时保留其祖先，否则匹配项成了孤儿', async () => {
    const wrapper = await mountTree('git')

    expect(labels(wrapper)).toEqual(['书签栏', 'GitHub'])
  })

  it('匹配到父节点时保留它的全部子节点，方便就地选择', async () => {
    const wrapper = await mountTree('其他')

    expect(labels(wrapper)).toEqual(['其他书签', '知乎'])
  })

  it('大小写与首尾空白不参与匹配', async () => {
    const wrapper = await mountTree('  GITHUB  ')

    expect(labels(wrapper)).toEqual(['书签栏', 'GitHub'])
  })

  it('全都不匹配时渲染空树，而不是回退成原始数据', async () => {
    const wrapper = await mountTree('不存在的关键字')

    expect(labels(wrapper)).toEqual([])
  })

  it('pattern 为空时原样展示整棵树', async () => {
    const wrapper = await mountTree('')

    expect(labels(wrapper)).toEqual([
      '书签栏',
      'GitHub',
      'Google',
      '其他书签',
      '知乎',
    ])
  })
})

describe('NTTree 的标记模式（showIrrelevantNodes=true）', () => {
  it('不删除任何节点，只给匹配项打标记', async () => {
    const wrapper = await mountTree('git', true)

    expect(labels(wrapper)).toEqual([
      '书签栏',
      'GitHub',
      'Google',
      '其他书签',
      '知乎',
    ])
    expect(matchedLabels(wrapper)).toEqual(['GitHub'])
  })
})
