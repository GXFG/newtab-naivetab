/**
 * geometry.test.ts — 纯几何计算：三针角度（含时针的分钟偏移）与刻度均分角度。
 * 无副作用，不需要 DOM 或配置。
 */

import { describe, it, expect } from 'vitest'
import { computeHandAngles, getTickAngle } from '../geometry'

/** 构造本地时间，避免 UTC 偏移影响 getHours() */
const at = (h: number, m: number, s: number, ms = 0) =>
  new Date(2026, 10, 22, h, m, s, ms)

describe('computeHandAngles', () => {
  it('零点整三针全部归零', () => {
    expect(computeHandAngles(at(0, 0, 0))).toEqual({
      hour: 0,
      minute: 0,
      second: 0,
    })
  })

  it('时针带分钟偏移，避免整点之间僵在刻度上', () => {
    // 10 点 30 分：300 + 30 * 0.5 = 315
    expect(computeHandAngles(at(10, 30, 0)).hour).toBe(315)
  })

  it('分针与秒针各自 6 度一格', () => {
    const angles = computeHandAngles(at(10, 30, 15))
    expect(angles.minute).toBe(180)
    expect(angles.second).toBe(90)
  })

  it('下午按 12 小时制角度继续累加，由 CSS 自行取模', () => {
    // 12 点 59 分 59 秒：12 * 30 + 29.5
    expect(computeHandAngles(at(12, 59, 59)).hour).toBe(389.5)
  })
})

describe('getTickAngle', () => {
  it('12 刻度每格 30 度', () => {
    expect(getTickAngle(3, 12)).toBe(90)
  })

  it('60 刻度每格 6 度', () => {
    expect(getTickAngle(1, 60)).toBe(6)
  })
})
