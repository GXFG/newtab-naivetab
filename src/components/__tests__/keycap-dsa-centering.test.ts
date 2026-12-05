import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from '@vue/compiler-sfc'

/**
 * keycap-dsa-centering.test.ts — DSA 顶面必须由布局引擎居中：过去靠负 margin 配平，
 * 默认尺寸就偏上、换 keycapSize / 键宽还会倒向另一侧。这里锁住 flex 方案。
 * compileStyle 保留 `&[data-v]` 嵌套语法，所以按源码区块断言。
 */

const SFC_PATH = resolve(import.meta.dirname, '../KeyboardKeycapDisplay.vue')

const compileScopedStyle = () => {
  const source = readFileSync(SFC_PATH, 'utf8')
  const { descriptor } = parse(source, { filename: SFC_PATH })
  const style = descriptor.styles.find((s) => s.scoped)
  if (!style) throw new Error('KeyboardKeycapDisplay 缺少 scoped 样式块')

  return compileStyle({
    source: style.content,
    id: 'data-v-test',
    scoped: true,
    filename: SFC_PATH,
  }).code
}

/**
 * 截取从 `from` 到 `to` 之前的 CSS 区块。`to` 必须排在 `from` 之后——写成前面的
 * 选择器时 indexOf 会命中后面的嵌套写法（如 `--active { &.row__keycap-flat }`）。
 */
const styleRegion = (css: string, from: string, to: string) => {
  const start = css.indexOf(from)
  expect(start, `未找到样式块 ${from}`).toBeGreaterThan(-1)
  const end = css.indexOf(to, start + from.length)
  expect(end, `样式块 ${from} 之后找不到 ${to}，区块边界失效`).toBeGreaterThan(
    -1,
  )
  return css.slice(start, end)
}

describe('DSA 键帽顶面居中', () => {
  const css = compileScopedStyle()
  // 终点取 dsa 之后最近的一个顶层选择器，断言只覆盖 dsa 块本身
  const dsaRegion = styleRegion(css, '.row__keycap-dsa', '.row__keycap--move')

  it('DSA 底座用 flex 居中顶面', () => {
    expect(dsaRegion).toContain('display: flex')
    expect(dsaRegion).toContain('align-items: center')
    expect(dsaRegion).toContain('justify-content: center')
  })

  it('DSA 顶面不允许被 flex 压缩（否则边框变厚、键面变小）', () => {
    expect(dsaRegion).toMatch(/flex:\s*0 0 auto/)
  })

  it('DSA 顶面不再用负 margin 摆位置', () => {
    expect(dsaRegion).not.toMatch(/margin:\s*-/)
  })
})
