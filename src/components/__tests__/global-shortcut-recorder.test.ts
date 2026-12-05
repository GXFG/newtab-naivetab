/**
 * global-shortcut-recorder.test.ts — 修饰键录制的状态机
 *
 * 背景：这里的 `lastModifierSnapshot`、100ms debounce、keyup 立即落盘三条逻辑
 * 都是为了修真实 bug 加的（松手时集合被清空会丢选择 / 持续按住会连写配置）。
 * 它们互相耦合，改动任意一条都会让「按住 Ctrl 再松开」录不到值，而这种现象
 * 只能在真机上偶发复现。
 *
 * 口径：
 * - 用 fake timers 精确控制 debounce，不靠 sleep。
 * - 事件必须 dispatch 到 window：组件用 capture 阶段挂在 window 上，挂在
 *   wrapper 元素上测不到。
 * - 只断言 v-model 的输出来判断「落盘 / 没落盘」，不断言内部 ref。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import GlobalShortcutRecorder from '@/components/GlobalShortcutRecorder.vue'

vi.mock('@/common/toast', () => ({
  showToast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}))

/** 模板里的 $t 走全局管道，测试里只要不抛错、返回 key 即可 */
const mountRecorder = (props: Record<string, unknown> = {}) =>
  mount(GlobalShortcutRecorder, {
    props: { modelValue: [], ...props },
    global: { mocks: { $t: (key: string) => key } },
    attachTo: document.body,
  })

const pressKey = (
  type: 'keydown' | 'keyup',
  code: string,
  modifiers: Partial<KeyboardEventInit> = {},
) => window.dispatchEvent(new KeyboardEvent(type, { code, ...modifiers }))

/** 开始录制（第二次点击是取消，这里只负责开） */
const startRecording = async (wrapper: ReturnType<typeof mountRecorder>) => {
  await wrapper.get('.recorder__toggle-btn').trigger('click')
}

const lastModel = (wrapper: ReturnType<typeof mountRecorder>) =>
  wrapper.emitted('update:modelValue')?.at(-1)?.[0]

describe('GlobalShortcutRecorder 的落盘时机', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    // iconify 的 Icon 在测试环境没注册图标、渲染为空，Vue 会抱怨 class 无处透传。
    // 与本组件状态机无关，只过滤这一条，其它告警照常输出。
    const originalWarn = console.warn
    warnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation((...args: unknown[]) => {
        if (String(args[0]).includes('Extraneous non-props attributes')) return
        originalWarn(...args)
      })
  })

  afterEach(() => {
    vi.useRealTimers()
    warnSpy.mockRestore()
  })

  it('按下修饰键后静止 100ms 自动落盘', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    // debounce 未到，此刻不应该写 v-model
    expect(lastModel(wrapper)).toBeUndefined()

    await vi.advanceTimersByTimeAsync(100)
    expect(lastModel(wrapper)).toEqual(['ctrl'])
  })

  it('松开修饰键立即落盘，不等 debounce', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    pressKey('keyup', 'ControlLeft', { ctrlKey: false })

    // 没有推进计时器，说明是 keyup 分支直接保存的
    expect(lastModel(wrapper)).toEqual(['ctrl'])
  })

  it('组合键按 ctrl → shift → alt → meta 固定顺序输出（要与 matchShortcut 的集合比较兼容）', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    // 故意用「meta 先按下」的顺序，输出仍必须是注册顺序
    pressKey('keydown', 'MetaLeft', {
      metaKey: true,
      altKey: true,
      shiftKey: true,
      ctrlKey: true,
    })
    await vi.advanceTimersByTimeAsync(100)

    expect(lastModel(wrapper)).toEqual(['ctrl', 'shift', 'alt', 'meta'])
  })

  it('持续按住时每次都重置计时器，只在松手后写一次', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(60)
    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(60)

    // 第一次的计时器已被重置，累计 120ms 仍不该落盘
    expect(lastModel(wrapper)).toBeUndefined()

    await vi.advanceTimersByTimeAsync(40)
    expect(lastModel(wrapper)).toEqual(['ctrl'])
  })
})

describe('GlobalShortcutRecorder 的取消与边界', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    const originalWarn = console.warn
    warnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation((...args: unknown[]) => {
        if (String(args[0]).includes('Extraneous non-props attributes')) return
        originalWarn(...args)
      })
  })

  afterEach(() => {
    vi.useRealTimers()
    warnSpy.mockRestore()
  })

  it('Escape 取消录制，且不写入 v-model', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    pressKey('keydown', 'Escape', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(200)

    expect(lastModel(wrapper)).toBeUndefined()
  })

  it('没有修饰键的按键不提交，也不阻止录制继续', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)

    pressKey('keydown', 'KeyA')
    await vi.advanceTimersByTimeAsync(200)
    expect(lastModel(wrapper)).toBeUndefined()

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(100)
    expect(lastModel(wrapper)).toEqual(['ctrl'])
  })

  it('再次点击按钮取消录制，之后按键不再落盘', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)
    await wrapper.get('.recorder__toggle-btn').trigger('click')

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(200)

    expect(lastModel(wrapper)).toBeUndefined()
  })

  it('disabled 时点击不进入录制', async () => {
    const wrapper = mountRecorder({ disabled: true })

    await startRecording(wrapper)
    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(200)

    expect(lastModel(wrapper)).toBeUndefined()
  })

  it('卸载时停止监听，残留按键不会写已销毁组件的 v-model', async () => {
    const wrapper = mountRecorder()
    await startRecording(wrapper)
    wrapper.unmount()

    pressKey('keydown', 'ControlLeft', { ctrlKey: true })
    await vi.advanceTimersByTimeAsync(200)

    expect(lastModel(wrapper)).toBeUndefined()
  })

  it('已有值渲染成可读修饰键文案', () => {
    const wrapper = mountRecorder({ modelValue: ['ctrl', 'shift'] })

    expect(wrapper.get('.recorder__capture').text()).toContain('Ctrl + Shift')
  })
})
