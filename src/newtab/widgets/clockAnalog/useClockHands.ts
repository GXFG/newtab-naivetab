/**
 * @module clockAnalog/useClockHands
 * @description 表盘的时间推进与回绕动画。回绕留在宿主：秒针到 60 要「正转到 360
 *   再归零」，否则倒转一圈；延时还依赖 transition 时长，表盘侧只收 handTransition。
 * @dependencies logic/task（定时与可见性）、logic/store/style（渲染开关）、./geometry
 * @consumers clockAnalog/index.vue
 * @pitfalls
 *   - 注册/注销挂 `watch(isRender)`，不是 onUnmounted：禁用时组件不卸载
 *   - DISABLE 延时必须大于指针 transition（当前 0.3s）
 */

import { addVisibilityTask, addTimerTask, removeTimerTask } from '@/logic/task'
import { getIsWidgetRender } from '@/logic/store/style'
import { computeHandAngles } from './geometry'
import type { AnalogHandAngles, AnalogHandTransition } from './types'

/** 关闭动画的延时：需要大于指针 transition 的 0.3s */
const DISABLE_ANIMATION_DELAY_TIME = 350
/** 恢复动画的延时：给回绕归零留出时间，避免恢复瞬间补播动画 */
const ENABLE_ANIMATION_DELAY_TIME = 500

export const useClockHands = (widgetCode: WidgetCodes) => {
  const state = reactive({
    isAnimationEnable: true,
    isHourAnimationEnable: true,
    isMinuteAnimationEnable: true,
    isSecondAnimationEnable: true,
    hourDeg: 0,
    minuteDeg: 0,
    secondDeg: 0,
  })

  const updateTime = () => {
    const now = new Date()
    const angles = computeHandAngles(now)

    // 只在值变化时更新状态，减少不必要的渲染
    if (state.secondDeg !== angles.second) {
      state.secondDeg = angles.second
    }
    if (state.minuteDeg !== angles.minute) {
      state.minuteDeg = angles.minute
    }
    if (state.hourDeg !== angles.hour) {
      state.hourDeg = angles.hour
    }

    // 秒针走到 60 秒：先把角度补到 360 完成整圈，再关动画归零
    if (now.getSeconds() === 0) {
      handleFullRotation(now.getMinutes(), now.getHours())
    }
  }

  /**
   * 指针整圈：先置 360 让视觉继续正转，延时后关 transition 归零（0 与 360 重合，不可见）。
   * 刻意不登记 timer：只改数字状态、最长 500ms；只清一半会留下
   * `isAnimationEnable=false`，指针从此无动画硬跳。
   */
  const handleFullRotation = (minute: number, hour: number) => {
    state.secondDeg = 360
    setTimeout(() => {
      state.isSecondAnimationEnable = false
      state.secondDeg = 0
    }, DISABLE_ANIMATION_DELAY_TIME)
    setTimeout(() => {
      state.isSecondAnimationEnable = true
    }, ENABLE_ANIMATION_DELAY_TIME)

    // 分钟为 0 时，分针也完成一圈
    if (minute === 0) {
      state.minuteDeg = 360
      setTimeout(() => {
        state.isMinuteAnimationEnable = false
        state.minuteDeg = 0
      }, DISABLE_ANIMATION_DELAY_TIME)
      setTimeout(() => {
        state.isMinuteAnimationEnable = true
      }, ENABLE_ANIMATION_DELAY_TIME)

      // 小时为 0 时，时针也完成一圈
      if (hour === 0) {
        state.hourDeg = 360
        setTimeout(() => {
          state.isHourAnimationEnable = false
          state.hourDeg = 0
        }, DISABLE_ANIMATION_DELAY_TIME)
        setTimeout(() => {
          state.isHourAnimationEnable = true
        }, ENABLE_ANIMATION_DELAY_TIME)
      }
    }
  }

  const isRender = getIsWidgetRender(widgetCode)

  watch(
    isRender,
    (value) => {
      if (!value) {
        removeTimerTask(widgetCode)
        return
      }
      addTimerTask(widgetCode, updateTime)
    },
    { immediate: true },
  )

  // 页面切到后台时关掉动画，避免切回来时补播大量指针动画
  addVisibilityTask(widgetCode, (hidden) => {
    if (hidden) {
      state.isAnimationEnable = false
    } else {
      setTimeout(() => {
        state.isAnimationEnable = true
      }, ENABLE_ANIMATION_DELAY_TIME)
    }
  })

  const hands = computed<AnalogHandAngles>(() => ({
    hour: state.hourDeg,
    minute: state.minuteDeg,
    second: state.secondDeg,
  }))

  const handTransition = computed<AnalogHandTransition>(() => ({
    hour: state.isAnimationEnable && state.isHourAnimationEnable,
    minute: state.isAnimationEnable && state.isMinuteAnimationEnable,
    second: state.isAnimationEnable && state.isSecondAnimationEnable,
  }))

  return { hands, handTransition }
}
