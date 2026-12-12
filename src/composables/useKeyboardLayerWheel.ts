import {
  cachedActiveLayer,
  configuredLayerIndexes,
  switchLayer,
} from '@/logic/keyboard/bookmark-state'
import { nextConfiguredLayer } from '@/logic/keyboard/layer-matcher'

/**
 * 键盘滚轮切换书签层。
 *
 * - 同向连续滚动 → 只切一层，后续事件锁住
 * - 方向改变 → 立即解锁 + 切换
 * - 事件流停止 120ms → 自动解锁（同向新手势可再次触发）
 *
 * 通过 |deltaY| > |deltaX| 过滤横向手势。
 */
export function useKeyboardLayerWheel() {
  let lastSign = 0
  let switched = false
  let endTimer: ReturnType<typeof setTimeout> | null = null

  const handleWheel = (e: WheelEvent) => {
    const configured = configuredLayerIndexes.value
    if (configured.length <= 1) return

    // 忽略横向手势
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return

    e.preventDefault()

    // 微小偏移（回弹）不影响状态
    if (Math.abs(e.deltaY) < 5) return

    const currentSign = Math.sign(e.deltaY)

    // 持续有事件到来 → 重置手势结束计时器
    clearTimeout(endTimer as ReturnType<typeof setTimeout>)
    endTimer = setTimeout(() => {
      switched = false
    }, 120)

    // 方向改变 → 立即解锁
    if (currentSign !== lastSign) {
      switched = false
    }
    lastSign = currentSign

    // 同向已切过 → 忽略
    if (switched) return

    const next = nextConfiguredLayer(
      configured,
      cachedActiveLayer.value,
      currentSign > 0 ? 1 : -1,
    )
    if (next === null) return

    switchLayer(next)
    switched = true
  }

  return { handleWheel }
}
