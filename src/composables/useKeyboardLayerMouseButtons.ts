import {
  cachedActiveLayer,
  configuredLayerIndexes,
  switchLayer,
} from '@/logic/keyboard/bookmark-state'
import { nextConfiguredLayer } from '@/logic/keyboard/layer-matcher'

/**
 * 鼠标前进/后退键切换书签层。
 *
 * - 后退键（button 3）→ 下一层
 * - 前进键（button 4）→ 上一层
 */
export function useKeyboardLayerMouseButtons() {
  const handleMouseDown = (e: MouseEvent) => {
    const configured = configuredLayerIndexes.value
    if (configured.length <= 1) return

    const step = e.button === 3 ? 1 : e.button === 4 ? -1 : null
    if (step === null) return

    const next = nextConfiguredLayer(configured, cachedActiveLayer.value, step)
    if (next === null) return

    e.preventDefault()
    switchLayer(next)
  }

  return { handleMouseDown }
}
