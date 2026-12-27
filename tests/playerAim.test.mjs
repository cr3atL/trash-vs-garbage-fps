import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { controls, Game } from '../src/game.ts'
import { exposed } from '../src/aim.ts'
import { Assembly } from '../src/fabrication.ts'
import { v, STEP } from '../src/items.ts'

await R.init()

// Put a firing lane above the port, separate from other actors and scenery.
function range(t) {
  const g = new Game('port')
  t.after(() => g.free())
  const enemy = g.actors[16]
  for (const a of g.actors) {
    if (a === g.player || a === enemy) continue
    a.hp = 0
    a.body.setEnabled(false)
  }
  const w = g.shop
  g.player.body.setTranslation(v(0, 18, 10), true)
  enemy.body.setTranslation(v(0, 18, 0), true)
  w.step()
  g.yaw = 0.045
  g.pitch = 0
  const track = (ticks, strength = 0) => {
    for (let i = 0; i < ticks; i++) {
      g.aim.update(g, false, true, strength)
      g.time += STEP
    }
  }
  return { g, w, enemy, track }
}

test('触屏辅助随力度平滑拉近准星，归零、停火收镜或超出范围不接管视角', (t) => {
  const { g, track } = range(t)
  track(4)
  assert.equal(g.yaw, 0.045)
  g.aim.update(g, false, false, 1)
  assert.equal(g.yaw, 0.045)
  track(1, 0.25)
  const light = g.yaw
  g.yaw = 0.045
  g.pitch = 0
  g.aim.update(g, true, false, 1)
  assert.ok(g.yaw > 0 && g.yaw < light && light < 0.045)
  g.yaw = 0.8
  track(3, 1)
  assert.equal(g.yaw, 0.8)
  assert.equal(g.shots, 0)
})

test('智能跟瞄逐步收敛，转动视角优先，松手后重新跟踪，越过 ±π 不绕远路', (t) => {
  const { g, w, enemy, track } = range(t)
  g.dev.aimbot = true
  g.yaw = 0.17
  track(1)
  assert.ok(g.yaw > 0.14 && g.yaw < 0.17)
  assert.equal(g.aim.target, enemy)
  g.aim.manual(g.time, 0.08, 0)
  const before = g.yaw
  track(7)
  assert.equal(g.yaw, before)
  assert.equal(g.aim.target, undefined)
  track(30)
  assert.ok(Math.abs(g.yaw) < 0.001)
  assert.equal(g.eyeRay(12).handle, enemy.collider.handle)
  enemy.body.setTranslation(v(-0.2, 18, 20), true)
  w.step()
  g.yaw = -Math.PI + 0.03
  track(1)
  assert.ok(g.yaw < -Math.PI + 0.03)
  assert.equal(g.shots, 0)
})

test('跟瞄速度可调，最高档也不会一次硬锁', (t) => {
  const { g, track } = range(t)
  g.dev.aimbot = true
  g.aim.settings.speed = 25
  track(1)
  const slow = g.yaw
  g.yaw = 0.045
  g.pitch = 0
  g.aim.target = undefined
  g.aim.settings.speed = 200
  track(1)
  assert.ok(g.yaw > 0 && g.yaw < slow && slow < 0.045)
})

test('范围圈直径按屏幕短边计算，横竖屏和开镜过渡都遵守圆形边界', (t) => {
  const { g, enemy } = range(t)
  g.dev.aimbot = true
  g.aim.settings.range = 32
  for (const aspect of [1.8, 0.5]) for (const fov of [71, 56, 40, 17]) {
    g.aim.cameraFov = fov
    for (const ratio of [1.02, 0.98]) {
      const horizontal = Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(aspect, 1) * 0.32 * ratio)
      g.yaw = horizontal
      g.pitch = Math.atan2(enemy.pos.y + 0.22 - g.eye.y, 10)
      g.aim.update(g, true, false, 0, aspect)
      assert.equal(g.aim.target, ratio < 1 ? enemy : undefined)
    }
  }
})

test('矮墙只露头时骨骼可见性分段，智能跟瞄打中露出的头部', (t) => {
  const { g, w, enemy, track } = range(t)
  w.fixed(v(0, 17.54, 5), v(4, 2, 0.2))
  w.step()
  assert.equal(exposed(g, enemy, g.eye, enemy.pos), false)
  assert.equal(exposed(g, enemy, g.eye, enemy.eye), true)
  track(10, 1)
  assert.equal(g.aim.target, undefined)
  g.dev.aimbot = true
  track(30)
  assert.equal(g.eyeRay(12).handle, enemy.collider.handle)
  assert.ok(g.eyeRay(12).at.y > enemy.pos.y + 0.45)
  g.fire()
  assert.equal(enemy.hp, 100 - g.weapon.damage * 2)
})

test('侧身露出时转向可击中的一侧，完全回到掩体后立即停止', (t) => {
  const { g, w, enemy, track } = range(t)
  g.dev.aimbot = true
  w.fixed(v(-0.945, 18, 5), v(2, 4, 0.2))
  w.step()
  track(35)
  const hit = g.eyeRay(12)
  assert.equal(hit.handle, enemy.collider.handle)
  assert.ok(hit.at.x > 0.1)
  w.fixed(v(1, 18, 5), v(2, 4, 0.2))
  w.step()
  const before = g.yaw
  track(4)
  assert.equal(g.aim.target, undefined)
  assert.equal(g.yaw, before)
  assert.equal(exposed(g, enemy, g.eye, enemy.eye), false)
})

test('烟雾、友军、无敌期、阵亡、驾驶、手持物件和时停都阻止跟瞄', (t) => {
  const { g, enemy, track } = range(t)
  g.dev.aimbot = true
  g.gear.smoke.push({ at: v(0, 18, 5), until: 3, radius: 2 })
  assert.equal(exposed(g, enemy, g.eye, enemy.pos), false)
  track(1)
  g.gear.smoke.length = 0
  enemy.team = 'blue'
  track(1)
  enemy.team = 'red'
  enemy.shield = 2
  track(1)
  enemy.shield = 0
  enemy.hp = 0
  track(1)
  enemy.hp = 100
  g.controlled = g.site.blue
  track(1)
  g.controlled = undefined
  g.shop.grip = { selected: g.site.blue }
  track(1)
  g.shop.grip = undefined
  g.garage.frozen = true
  track(1)
  assert.equal(g.yaw, 0.045)
  g.garage.frozen = false
  track(1)
  assert.equal(g.aim.target, enemy)
})

test('无敌只保护玩家，落水不扣血，关闭后伤害恢复', (t) => {
  const { g, enemy } = range(t)
  g.dev.god = true
  g.player.shield = 0
  g.hurt(g.player, 120, v())
  g.hurt(enemy, 30, v())
  assert.equal(g.player.hp, 100)
  assert.equal(enemy.hp, 70)
  g.player.body.setTranslation(v(0, -4, 0), true)
  g.tick(controls())
  assert.equal(g.player.hp, 100)
  assert.ok(g.player.pos.y > -1)
  g.dev.god = false
  g.hurt(g.player, 30, v())
  assert.equal(g.player.hp, 70)
})

test('无限弹药不改库存、不跳过射速，免冷却关闭后恢复原计时', (t) => {
  const { g } = range(t)
  g.clips[g.gun] = 0
  g.gear.rounds = 0
  g.reloading = 1
  g.dev.ammo = true
  g.tick({ ...controls(), shoot: true })
  assert.equal(g.shots, 1)
  g.fire()
  assert.equal(g.shots, 1)
  assert.equal(g.reloading, 0)
  assert.equal(g.gear.rounds, 0)
  assert.equal(g.clips[g.gun], 0)
  g.dev.ammo = false
  assert.equal(g.reserveAmmo, 0)
  g.gear.readyAt.rush = g.time + 8
  g.dev.instant = true
  assert.equal(g.gear.remaining(g, 'rush'), 0)
  g.dev.instant = false
  assert.equal(g.gear.remaining(g, 'rush'), 8)
})

test('拼装不限时允许前线零充能拼装，关闭后恢复限制', (t) => {
  const { g } = range(t)
  g.player.body.setTranslation(v(0, 1, 28), true)
  g.garage.charge = 0
  g.dev.freeze = true
  const d = new Assembly(g, g.site.blue.rig)
  d.spend(120)
  assert.equal(d.locked, false)
  assert.equal(g.garage.charge, 0)
  g.dev.freeze = false
  assert.equal(new Assembly(g, g.site.blue.rig).locked, true)
})
