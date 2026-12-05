/**
 * @module clockAnalog/geometry
 * @description 表盘的纯几何计算，不依赖 Vue / DOM / 配置。
 *   坐标约定 `viewBox="-50 -50 100 100"`（圆心 0,0、半径 50），于是 `rotate()`
 *   天然绕表心，几何值就是「距圆心的距离」。
 * @consumers useClockHands.ts、ClockDial.vue、parts/*
 * @pitfalls
 *   - 角度是「顺时针度数」，0 度指向 12 点（SVG rotate 正值即顺时针）
 *   - 数字刻度要「先转到位置、再转回来」，否则数字跟着倾斜
 */
import type { AnalogHandAngles } from './types'

/**
 * 由时刻算出三针角度。时针带分钟偏移（30°/时 + 0.5°/分），否则整点之间会僵住；
 * 分针与秒针取整分/整秒角度——表盘是跳秒的，CSS transition 负责「扫过去」的观感。
 */
export const computeHandAngles = (date: Date): AnalogHandAngles => {
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()
  return {
    hour: hour * 30 + minute * 0.5,
    minute: minute * 6,
    second: second * 6,
  }
}

/** 第 index 个刻度相对 12 点的角度 */
export const getTickAngle = (index: number, count: number): number =>
  (index * 360) / count
