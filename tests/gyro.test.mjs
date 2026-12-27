import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gyroDelta } from '../src/gyro.ts'

test('陀螺仪随横竖屏和反向握持转换两轴，转动相同角度的跟瞄距离一致', () => {
  const portrait = gyroDelta(10, -20, 0, 0.02)
  assert.ok(portrait.dx > 0 && portrait.dy < 0)
  for (const values of [[-20, -10, 90], [20, 10, 270], [20, 10, -90], [-10, 20, 180]]) {
    const d = gyroDelta(...values, 0.01)
    assert.ok(Math.abs(d.dx * 2 - portrait.dx) < 1e-9)
    assert.ok(Math.abs(d.dy * 2 - portrait.dy) < 1e-9)
  }
})

test('陀螺仪过滤静止漂移、异常数值和后台返回后的间隔', () => {
  for (const values of [[0.1, 0.2, 0, 0.01], [NaN, 20, 90, 0.02], [21, 1, 0, 5], [9, 9, 0, 0], [0, 2100, 0, 0.01]])
    assert.equal(gyroDelta(...values), undefined)
})
