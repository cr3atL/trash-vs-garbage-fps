import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game } from '../src/game.ts'
import { angle, heading, v, STEP } from '../src/items.ts'
await R.init()

// Isolate the actual aim, shot trace and damage code from traffic and crossfire.
// Keep the targets in place so a miss cannot be attributed to them falling over.
function range(t, distance = 9, n = 1) {
  const g = new Game('port')
  t.after(() => g.free())
  const w = g.shop,
    at = v(0, 12, 0)
  const machine = w.make('spawn', at, angle(), 'blue').root
  machine.health = 110
  machine.rig.anchor(true)
  g.gear.placed.push({ tool: 'beacon', part: machine, until: 100 })
  const ids = [20, 17, 23, 26, 29].slice(0, n)
  const attackers = ids.map((id, i) => {
    const a = g.actors[id]
    a.body.setTranslation(v(i * 1.6, 12.35, distance), true)
    a.yaw = heading(at.clone().sub(a.pos))
    a.role = 1
    return a
  })
  for (const a of g.actors)
    if (!attackers.includes(a)) {
      a.hp = 0
      a.body.setEnabled(false)
    }
  w.step()
  const shots = [],
    hits = []
  let peak = 0
  g.emit = (e) => {
    if (e.type === 'fire') shots.push(g.time)
  }
  const simulate = (seconds) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      const before = machine.health
      for (const a of attackers) {
        a.shootCooldown = Math.max(0, a.shootCooldown - STEP)
        g.think(a)
      }
      peak = Math.max(peak, attackers.filter((a) => a.mountedTarget === machine).length)
      if (machine.health < before) hits.push(g.time)
      g.time += STEP
    }
    return { shots, hits, peak }
  }
  return { g, w, at, machine, attackers, simulate }
}

test('五个工程兵同时看见复活机，先观察、至多一人主动拆，两发后停顿', (t) => {
  const { w, machine, simulate } = range(t, 9, 5)
  assert.equal(simulate(5).shots.length, 0)
  assert.equal(machine.health, 110)
  const { shots, hits, peak } = simulate(7)
  assert.equal(peak, 1)
  assert.ok(shots.length >= 3)
  assert.ok(shots[0] >= 5.6)
  assert.ok(shots[2] - shots[1] >= 1.78)
  assert.ok(hits.length < shots.length)
  assert.ok(machine.health > 0)
  simulate(30)
  assert.equal(w.parts.has(machine.id), false, '无人看守且持续暴露，最终会被拆掉')
})

test('烟雾和墙会中断瞄准，重新看见设施必须重新瞄准', (t) => {
  const { g, w, simulate } = range(t)
  const cloud = { at: v(0, 12, 4), until: 20, radius: 2.1 }
  g.gear.smoke.push(cloud)
  assert.equal(simulate(10).shots.length, 0)
  g.gear.smoke.length = 0
  assert.equal(simulate(0.55).shots.length, 0)
  const n = simulate(2).shots.length
  assert.ok(n > 0)
  w.fixed(v(0, 12, 4), v(5, 4, 0.28))
  w.step()
  assert.equal(simulate(6).shots.length, n)
})

test('长距离的工程兵不主动锁设施，移动部署会重新获得观察时间', (t) => {
  const { w, machine, attackers, simulate } = range(t, 35)
  assert.equal(simulate(10).shots.length, 0)
  attackers[0].body.setTranslation(v(0, 12.35, 12), true)
  machine.rig.anchor(false)
  machine.rig.body.setLinvel(v(0, 0, 6), true)
  w.step()
  assert.equal(simulate(1).shots.length, 0)
  machine.rig.anchor(true)
  assert.equal(simulate(4).shots.length, 0)
  assert.ok(simulate(4).shots.length > 0)
})

test('目标突然横移时，枪口会落在上一次观察的位置和当前位置之间', (t) => {
  const { g, at, attackers } = range(t, 15)
  const a = attackers[0]
  a.target = g.player
  g.player.body.setTranslation(at, true)
  g.bots.observe(g, a)
  g.time += 0.36
  const next = at.clone().add(v(1.8, 0, 0))
  g.player.body.setTranslation(next, true)
  const moving = g.bots.aim(g, a, next)
  // Sample again at the same instant so the distance and the shot's dispersion do not change.
  g.bots.observe(g, a)
  const caughtUp = g.bots.aim(g, a, next)
  assert.ok(caughtUp.x - moving.x > 0.2 && caughtUp.x - moving.x < 1.8)
})

test('工程兵看见近处交战的敌人会中断拆除，交战结束再重新瞄准设施', (t) => {
  const { g, w, at, attackers, machine, simulate } = range(t, 12)
  const a = attackers[0]
  simulate(8)
  assert.equal(a.mountedTarget, machine)
  const player = g.player
  player.hp = 100
  player.shield = 0
  player.body.setEnabled(true)
  player.body.setTranslation(at.clone().add(v(3, 0, 4)), true)
  w.step()
  g.matchTime = 12
  simulate(0.42)
  assert.equal(a.target, player)
  assert.equal(a.mountedTarget, undefined)
  player.body.setEnabled(false)
  player.hp = 0
  w.step()
  const count = simulate(0).shots.length
  assert.equal(simulate(0.6).shots.length, count)
  assert.equal(a.mountedTarget, machine)
  assert.ok(simulate(2).shots.length > count)
})

test('视野背后的敌人需要转身，不能在第一帧开火', (t) => {
  const { g, w, at, attackers, simulate } = range(t)
  const a = attackers[0]
  const player = g.player
  player.hp = 100
  player.shield = 0
  player.body.setEnabled(true)
  player.body.setTranslation(at.clone().add(v(0, 0, 3)), true)
  w.step()
  g.matchTime = 12
  a.losUpdate = 0
  a.yaw = heading(player.pos.sub(a.pos)) + Math.PI
  assert.equal(simulate(0.48).shots.length, 0)
  assert.ok(simulate(0.92).shots.length > 0)
})

test('自动炮转向后才射击，换目标和丢失视线重新计时', (t) => {
  const { g, w, at } = range(t)
  const gun = w.make('turret', at.clone().add(v(0, 0, 16))).root
  const [one, two] = g.actors
  const lock = () => g.bots.track(g, gun, one, at)
  assert.equal(lock(), undefined)
  g.time += 0.3
  assert.equal(lock(), undefined)
  g.time += 0.6
  const point = lock()
  assert.ok(point && point.distanceTo(at) > 0.04)
  assert.equal(g.bots.track(g, gun, two, at), undefined)
  g.bots.track(g, gun, undefined)
  g.time += 3
  assert.equal(g.bots.track(g, gun, two, at), undefined)
})
