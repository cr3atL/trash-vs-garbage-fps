import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls, HOLD, weapons } from '../src/game.ts'
import { Workshop, drivePhysics } from '../src/workshop.ts'
import { angle, forward, heading, v, STEP, ZERO, UP } from '../src/items.ts'

await R.init()

function yard(t) {
  const g = new Game()
  const c = controls()
  const w = g.shop
  t.after(() => g.free())
  function tick(n = 1) {
    for (let i = 0; i < n; i++) g.tick(c)
  }
  function look(at) {
    const d = at.clone().sub(g.eye)
    g.yaw = heading(d)
    g.pitch = Math.asin(d.y / d.length())
    return g.focus()
  }
  const events = []
  g.emit = (e) => events.push(e)
  return { g, w, c, tick, look, events, car: g.site.blue.rig, red: g.site.red.rig }
}

function near(a, b, tolerance = 0.00001) {
  assert.ok(Math.abs(a - b) < tolerance, `expected ${a} within ${tolerance} of ${b}`)
}
function valid(w) {
  let count = 0
  for (const rig of w.rigs) {
    assert.ok(rig.parts.length && rig.body.isValid())
    const data = [...rig.position.toArray(), ...rig.velocity.toArray(), ...rig.rotation.toArray(), rig.mass]
    assert.ok(data.every(Number.isFinite))
    assert.ok(rig.mass > 0)
    for (const p of rig.parts) {
      assert.equal(p.rig, rig)
      assert.equal(w.parts.get(p.id), p)
      for (const shape of [p.shape, p.cab].filter(Boolean)) {
        assert.equal(shape.parent(), rig.body)
        assert.equal(w.colliders.get(shape.handle), p)
        count++
      }
    }
  }
  assert.equal(count, w.colliders.size)
}
test('起点直接上车，驾驶、切视角、跳车和脱困', (t) => {
  const { g, c, w, tick, car } = yard(t)
  assert.equal(g.actors.length, 9)
  assert.equal(g.focus().seat, g.site.blue)
  assert.ok(car.powered)
  assert.equal(car.count('wheel'), 4)
  const before = car.position.clone()
  g.interact()
  assert.equal(g.driving, car)
  assert.ok(!g.player.body.isEnabled())
  assert.ok(g.sightline().at.distanceTo(g.eye) > 1)
  g.chase = false
  near(g.sightline().at.distanceTo(g.eye), 0)
  c.z = 1
  tick(90)
  assert.ok(before.z - car.position.z > 4)
  c.z = 0
  c.brake = true
  tick(64)
  assert.ok(car.speed < 1.45)
  car.body.setRotation(angle(0, 0, Math.PI), true)
  g.recover()
  assert.ok(UP.clone().applyQuaternion(car.rotation).y > 0.99)
  g.interact()
  assert.equal(g.driving, undefined)
  assert.ok(g.player.body.isEnabled())
  assert.ok(g.player.pos.distanceTo(car.position) > 1.6)
  valid(w)
})
test('轻触零件不拆车，拽下发动机后能原地装回', (t) => {
  const { g, w, tick, look, car } = yard(t)
  const e = car.find('engine')
  const original = e.position
  assert.equal(look(original).part, e)
  g.grab()
  tick(2)
  g.drop()
  assert.equal(e.rig, car)
  g.grab(true)
  assert.equal(w.grip.rig, car)
  assert.equal(w.grip.pull, undefined)
  g.drop(false)
  tick(3)
  look(original)
  g.grab()
  tick(36)
  assert.equal(g.detached, 1)
  assert.equal(car.powered, false)
  assert.equal(w.grip.rig, e.rig)
  assert.equal(w.grip.candidate, undefined)
  g.look(0.6, -0.17)
  tick(40)
  assert.ok(e.position.distanceTo(original) > 1.2)
  look(original)
  tick(60)
  assert.equal(w.grip.candidate?.part.rig, car)
  g.drop()
  tick()
  assert.ok(car.powered)
  assert.equal(e.rig, car)
  assert.equal(g.assembled, 1)
  valid(w)
})
test('动力按实际朝向工作，异形拼装保持零件身份、位置和旋转', (t) => {
  const w = new Workshop()
  t.after(() => w.free())
  const base = w.make('bath', v(1, 2, -5), angle(1.45, 0.12))
  const e = w.make('engine', v(1.7, 2.5, -4), angle(-0.75)).root
  const before = e.position,
    rotation = e.rotation
  w.join(e.rig, base)
  near(e.position.distanceTo(before), 0)
  near(e.rotation.angleTo(rotation), 0, 0.001)
  const vel = forward(rotation)
  drivePhysics(base, 1, 0, false, true)
  assert.ok(base.velocity.dot(vel) > 0)
  base.active = true
  const loose = w.split(e)
  assert.equal(base.active, false)
  assert.equal(loose.root, e)
  base.body.setLinvel(ZERO, true)
  drivePhysics(base, 1, 0, false, true)
  near(base.speed, 0)
  loose.body.setRotation(angle(-0.75 + Math.PI), true)
  loose.body.setLinvel(ZERO, true)
  w.join(loose, base)
  drivePhysics(base, 1, 0, false, true)
  assert.ok(base.velocity.dot(vel) < 0)
  valid(w)
})
test('移动 P 区、叠装阵营牌和拆牌会即时改变占领归属', (t) => {
  const { g, w, tick, car, red } = yard(t)
  g.plate.rig.body.setTranslation(car.position.setY(0.117), true)
  tick(330)
  assert.equal(g.owner, 'blue')
  assert.equal(g.capture, HOLD)
  assert.equal(g.result, undefined)
  const tag = red.find('tag')
  w.split(tag)
  tag.rig.body.setTranslation(car.position.add(v(0, 1.2, -1.5)), true)
  w.join(tag.rig, car)
  tick(5)
  assert.equal(g.owner, 'red')
  assert.ok(g.capture < 0.1)
  w.split(tag)
  tick(2)
  assert.equal(g.owner, 'blue')
  w.split(car.find('tag'))
  tick(2)
  assert.equal(g.owner, undefined)
  assert.equal(g.capture, 0)
  valid(w)
})
test('拆走公厕复活机并移装，阵营和出生地随实体改变', (t) => {
  const { g, w, tick } = yard(t)
  const p = [...w.parts.values()].find((p) => p.kind === 'spawn' && p.team === 'blue')
  w.split(p)
  const at = v(11, 0.9, 26)
  p.rig.body.setTranslation(at, true)
  tick(3)
  assert.ok(g.spawnLocation('blue').distanceTo(at) < 3)
  const plate = w.make('tag', v(11, 1.5, 26), angle(), 'red')
  w.join(plate, p.rig)
  assert.equal(p.rig.team, 'red')
  assert.ok(g.spawnLocation('blue').distanceTo(at) > 7)
  assert.ok([g.spawnLocation('red'), g.spawnLocation('red')].some((q) => q.distanceTo(at) < 3))
})
test('保安能打包、安装并开火，拆下放开后只恢复一个步兵', (t) => {
  const { g, w, tick, look, car, events } = yard(t)
  const guard = g.actors[1]
  tick(20)
  assert.equal(look(guard.pos).guard, guard)
  g.grab()
  tick(14)
  const piece = guard.cargo
  assert.equal(piece.kind, 'guard')
  assert.ok(!guard.alive && !guard.body.isEnabled())
  look(g.site.blue.position.add(v(1.25, 1.05, 1.45)))
  tick(41)
  assert.equal(w.grip.candidate?.part.rig, car)
  g.drop()
  assert.equal(piece.rig, car)
  const at = piece.position
  g.actors[5].body.setTranslation(v(1, 1, 14.55), true)
  tick(45)
  assert.ok(events.some((e) => e.type === 'fire' && e.at.distanceTo(at) < 0.5))
  assert.ok(Number.isFinite(piece.bearing))
  w.split(piece).body.setTranslation(v(3, 0.92, 25), true)
  tick(180)
  assert.ok(!w.parts.has(piece.id))
  assert.ok(guard.alive && guard.body.isEnabled())
  assert.equal(guard.cargo, undefined)
  valid(w)
})
test('投掷、枪械间隔、换弹和榴弹的爆炸破坏', (t) => {
  const { g, w, tick, look, events } = yard(t)
  const f = g.actors[1]
  tick(15)
  look(f.pos)
  g.grab()
  tick(17)
  g.fire()
  assert.ok(!w.grip && f.cargo.rig.speed > 18)
  tick(220)
  assert.ok(f.alive)
  const wall = w.make('wall', v(0.18, 1.3, 21))
  tick()
  for (let j = 0; j < 3; j++) {
    assert.equal(look(wall.position).part, wall.root)
    g.fire()
    g.fire()
    tick(12)
  }
  assert.equal(g.shots, 3)
  assert.ok(!w.rigs.has(wall))
  g.reload()
  tick(80)
  assert.equal(g.clips[0], weapons[0].ammo)
  const drum = w.make('drum', v(0.23, 0.63, 20))
  g.switchGun()
  tick(14)
  look(drum.position)
  g.fire()
  assert.equal(g.shells.length, 1)
  tick(65)
  assert.ok(!w.rigs.has(drum))
  assert.equal(g.shells.length, 0)
  assert.ok(events.filter((e) => e.type === 'boom').length >= 2)
  assert.equal(g.player.hp, 100)
  valid(w)
})
test('对手能自主驶入、停稳、获胜并冻结结算，留场可继续玩', (t) => {
  const { g, tick } = yard(t)
  g.battle(true)
  tick(1400)
  assert.equal(g.result, 'red')
  assert.equal(g.capture, HOLD)
  const end = g.time
  tick(36)
  assert.equal(g.time, end)
  g.battle(false)
  tick()
  assert.ok(g.time > end && !g.result)
})
test('手动驾驶和瞄准开炮能将红车顶离，停车 5 秒可获胜', (t) => {
  const { g, c, tick, car, red, events } = yard(t)
  g.battle(true)
  g.interact()
  for (let i = 0; i < 835 && !g.result; i++) {
    c.z = car.position.z - g.plate.position.z > 0.83 ? 1 : 0
    c.brake = !c.z
    if (i > 125) {
      const d = red.position.sub(g.eye.add(v(0, 0.63))).normalize()
      g.yaw = heading(d)
      g.pitch = Math.asin(d.y)
      c.shoot = true
    }
    tick()
  }
  assert.ok(events.some((e) => e.type === 'fire' && e.value === 3))
  assert.equal(g.result, 'blue')
  assert.ok(g.matchTime > HOLD)
  assert.equal(g.capture, HOLD)
})
test('双方驶入时停止计时，移走红车才重新累计', (t) => {
  const { g, tick, car, red } = yard(t)
  car.body.setTranslation(v(-1.59, 1.19, 0), true)
  red.body.setTranslation(v(1.59, 1.19, 0), true)
  tick(100)
  assert.ok(g.contested)
  assert.equal(g.capture, 0)
  red.body.setTranslation(v(3, 1.1, -23), true)
  tick(90)
  assert.ok(!g.contested && g.capture > 1)
  assert.equal(g.owner, 'blue')
})
test('持续两分钟模拟步兵、三种异变、拆装及临时物回收', (t) => {
  const { g, w, tick, car } = yard(t)
  const start = w.parts.size
  g.disrupt(0)
  tick()
  assert.equal(w.world.gravity.y, -5)
  g.disrupt(1)
  tick()
  assert.equal(w.world.gravity.y, -18)
  g.disrupt(2)
  assert.ok(w.parts.size >= start + 8)
  const motor = car.find('engine')
  for (let i = 0; i < 120; i++) {
    if (i % 11 === 1 && i < 91) g.disrupt()
    if (i % 7 === 0) {
      w.split(motor)
      w.join(motor.rig, car)
    }
    tick(60)
    valid(w)
    assert.ok(g.actors.every((f) => f.pos.toArray().every(Number.isFinite)))
  }
  assert.ok(w.parts.size < start + 14)
  near(g.time, 7202 * STEP)
})

test('单独拆出抓住的底座后，余下装置恢复重力和碰撞', (t) => {
  const { g, w, look, tick, car } = yard(t)
  const chassis = g.site.blue
  assert.equal(look(chassis.position.add(v(0.68, 0, 1.79))).part, chassis)
  const group = chassis.shape.collisionGroups()
  g.grab()
  assert.equal(w.grip.selected, chassis)
  assert.equal(car.body.gravityScale(), 0)
  g.reload()
  assert.equal(w.grip.rig.parts.length, 1)
  assert.equal(w.grip.rig.root, chassis)
  assert.notEqual(car, chassis.rig)
  assert.equal(car.body.gravityScale(), 1)
  assert.ok(car.parts.every((p) => p.shape.collisionGroups() === group))
  assert.equal(w.colliders.get(chassis.cab.handle), chassis)
  g.drop(false)
  assert.equal(chassis.cab.collisionGroups(), group)
  tick(47)
  valid(w)
})
test('加装雷达使炮塔自动开火，拆下后停止', (t) => {
  const { g, tick, w, car } = yard(t)
  const gun = car.find('turret')
  tick(4)
  g.actors[7].body.setTranslation(v(-1.5, 1, 14.67), true)
  const radar = w.fit(car, 'sight', v(-0.72, 1.65, 1.4))
  let shots = 0
  g.emit = (e) => {
    if (e.type === 'fire' && e.at.distanceTo(gun.position) < 0.032) shots++
  }
  tick(91)
  assert.ok(shots > 0 && Number.isFinite(gun.bearing))
  w.split(radar)
  const fired = shots
  tick(165)
  assert.equal(shots, fired)
})
test('阵亡后从搬走的复活点回到场内，自由模式不扣血', (t) => {
  const { g, tick, w } = yard(t)
  g.battle(true)
  const p = [...w.parts.values()].find((p) => p.kind === 'spawn' && p.team === 'blue')
  const pos = v(11, 1, 26)
  w.split(p).body.setTranslation(pos, true)
  tick(189)
  g.explode(g.player.pos)
  assert.ok(!g.player.alive && !g.player.body.isEnabled())
  tick(134)
  assert.ok(g.player.alive && g.player.body.isEnabled())
  assert.ok(g.player.pos.distanceTo(pos) < 4)
  g.battle(false)
  tick(120)
  g.explode(g.player.pos)
  assert.equal(g.player.hp, 100)
})
