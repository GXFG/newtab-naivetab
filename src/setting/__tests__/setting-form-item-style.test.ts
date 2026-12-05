import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from '@vue/compiler-sfc'

// 用 import.meta.dirname 定位：vitest 的 root 是 src/，process.cwd() 依赖启动目录，不可靠
const SFC_PATH = resolve(
  import.meta.dirname,
  '../components/SettingFormItem.vue',
)

/** 编译该组件唯一的 scoped 样式块，返回编译后的 CSS */
const compileScopedStyle = () => {
  const source = readFileSync(SFC_PATH, 'utf8')
  const { descriptor } = parse(source, { filename: SFC_PATH })
  const style = descriptor.styles.find((s) => s.scoped)
  if (!style) throw new Error('SettingFormItem 缺少 scoped 样式块')

  return compileStyle({
    source: style.content,
    id: 'data-v-test',
    scoped: true,
    filename: SFC_PATH,
  }).code
}

/**
 * 取出所有声明了指定属性的规则：`{ 选择器, 声明体 }`。
 * 只做「单层花括号」匹配，够用且不依赖嵌套形态。
 */
const rulesWithDeclaration = (css: string, declaration: RegExp) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => declaration.test(m[2]!))
    .map((m) => ({ selector: m[1]!.trim(), body: m[2]! }))

describe('SettingFormItem 控件区布局', () => {
  /**
   * `.reka-popover__trigger` 是 NTPopover 的内部节点，不带本组件 data-v。若把
   * `flex-shrink: 0` 写成嵌套的 `:deep()`，会编译成
   * `.form-item__control [data-v-x] .reka-popover__trigger`，永远匹配不到。
   * 只断言失效条件：水印要贴在祖先选择器上，不能成为后代选择器。
   */
  it('popover 触发器的禁止收缩规则能命中子组件 DOM', () => {
    const rules = rulesWithDeclaration(
      compileScopedStyle(),
      /flex-shrink:\s*0/,
    ).filter((r) => r.selector.includes('.reka-popover__trigger'))

    expect(rules.length).toBeGreaterThan(0)
    for (const { selector } of rules) {
      expect(
        selector,
        `选择器 "${selector}" 的 scope 水印没贴到 .form-item__control 上，无法命中子组件内部节点`,
      ).toContain('.form-item__control[data-v-test]')
      expect(
        selector,
        `选择器 "${selector}" 把 scope 水印写成了后代选择器，永远匹配不到`,
      ).not.toMatch(/\.form-item__control\s+\[data-v-test\]/)
    }
  })

  /** 控件间距靠 gap；字号输入另带 8px margin，视觉上是 16px */
  it('控件区用 gap 提供控件间距', () => {
    const rules = rulesWithDeclaration(
      compileScopedStyle(),
      /gap:\s*var\(--space-2\)/,
    ).filter((r) => r.selector.includes('.form-item__control'))

    expect(rules.length).toBeGreaterThan(0)
  })
})
