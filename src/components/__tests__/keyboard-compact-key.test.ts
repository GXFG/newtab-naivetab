import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from '@vue/compiler-sfc'

/**
 * keyboard-compact-key.test.ts — 半高键（笔记本配列的倒 T 方向键）靠父级 `:deep()`
 * 覆盖子组件内部的 label / 图标区 / 名称。` :deep()` 必须编译成
 * `父选择器[data-v-x] 子选择器`；一旦水印落到子选择器上（`:deep` 写成嵌套或
 * 用了 `:global`），规则会永不匹配，而且没有任何报错。
 */

const SFC_PATH = resolve(import.meta.dirname, '../KeyboardLayout.vue')

const compileScopedStyle = () => {
  const source = readFileSync(SFC_PATH, 'utf8')
  const { descriptor } = parse(source, { filename: SFC_PATH })
  const style = descriptor.styles.find((s) => s.scoped)
  if (!style) throw new Error('KeyboardLayout 缺少 scoped 样式块')

  return compileStyle({
    source: style.content,
    id: 'data-v-test',
    scoped: true,
    filename: SFC_PATH,
  }).code
}

describe('半高键的紧凑渲染', () => {
  const css = compileScopedStyle()

  it('stage 居中规则作用于 slot 内容而不是本组件元素', () => {
    // :deep 生效时，水印挂在父选择器（wrapper）上，子选择器保持干净
    expect(css).toContain(
      '.keyboard-layout__keycap-wrap--compact[data-v-test] .keycap__stage',
    )
    // 反例：水印落到 .keycap__stage 上时永远不会命中，样式会静默失效
    expect(css).not.toMatch(
      /--compact[^{,]*\.keycap__stage\[data-v-test\][^{]*\{/,
    )
  })

  it('半高键隐藏图标区与书签名称', () => {
    expect(css).toMatch(
      /--compact\[data-v-test\] \.keycap__icon-area,\s*\n?[^{]*\.keycap__name/,
    )
  })
})
