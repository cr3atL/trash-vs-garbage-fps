import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls, weather } from '../src/game.ts'
import { RESERVES } from '../src/front.ts'
import { plans, recipe } from '../src/surplus.ts'
import { preset } from '../src/arsenal.ts'
import { contracts } from '../src/dispatch.ts'
import { heading, v, UP, ZERO } from '../src/items.ts'
await R.init()

function port(t) {
  const g = new Game('port'),
    f = g.front,
    b = f.dispatch,
    w = g.shop,
    s = g.surplus,
    c = controls()
  g.nextEvent = Infinity
  t.after(() => g.free())
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) g.tick(c)
  }
  const move = (a, pt) => {
    a.body.setTranslation(pt, true)
    a.body.setLinvel(ZERO, true)
  }
  const aim = (pt) => {
    const d = pt.clone().sub(g.eye)
    g.yaw = heading(d)
    g.pitch = Math.asin(d.y / d.length())
  }
  const drop = (id) => {
    s.offer[0] = id
    assert.equal(s.call(g, 0), '')
    tick(105)
    const batch = s.batches.at(-1)
    assert.ok(batch.landed)
    return batch.parts[0]
  }
  const take = (mode, who = g.player) => {
    b.start(g, mode)
    g.time += 0.16
    assert.ok(b.pick(g, who))
  }
  return { g, f, b, s, w, c, tick, move, aim, drop, take }
}

test('金袋轮换只保留一个实体，在开局和收官让据点先打', (t) => {
  const { g, b, f, w, tick } = port(t)
  g.time = 21
  tick()
  assert.equal(b.mode, undefined)
  for (const mode of ['express', 'crown', 'hot']) {
    g.time = b.next
    tick()
    assert.equal(b.mode, mode)
    b.start(g, 'hot')
    assert.equal([...w.parts.values()].filter((p) => p.kind === 'parcel').length, 1)
    g.time = b.until
    tick()
    assert.equal(b.mode, undefined)
    assert.ok(![...w.parts.values()].some((p) => p.kind === 'parcel'))
    assert.ok(b.next - g.time >= 24.9)
  }
  f.reserves.red = 20
  g.time = b.next
  tick()
  assert.equal(b.mode, undefined)
})

test('金袋接力和拦截只让少数人冲刺，交战、瞄设施和结束时恢复普通步速', (t) => {
  const { g, b, f, take, tick } = port(t)
  const carrier = g.actors[19]
  take('express', carrier)
  tick()
  const runners = () => g.actors.filter((a) => b.running(a))
  assert.ok(b.running(carrier))
  assert.ok(runners().some((a) => a.team === 'blue'))
  assert.ok(runners().length <= 5)
  const at = carrier.pos
  // Hold direction fixed while testing the actual walking speed cap.
  f.destination = () => at.clone().add(v(0, 0, 30))
  let top
  g.walk = (who, v) => {
    if (who === carrier) top = v.length()
  }
  carrier.losUpdate = 1
  g.think(carrier)
  assert.ok(top > 8 && top < 10.4)
  carrier.target = g.player
  assert.ok(!b.running(carrier))
  g.think(carrier)
  assert.ok(top < 7)
  carrier.target = undefined
  carrier.mountedTarget = f.sectors[1].flag
  assert.ok(!b.running(carrier))
  carrier.mountedTarget = undefined
  g.time = b.until
  tick()
  assert.equal(runners().length, 0)
})

test('靠近接袋，按 E 抛出，自己不能刷传球，队友接力才算', (t) => {
  const { g, b, tick, move } = port(t)
  b.start(g)
  move(b.loose.rig, g.player.pos.add(v(1.65, 0.2, 0)))
  tick(10)
  assert.ok(b.isMine(g))
  assert.equal(b.loose, undefined)
  g.grab()
  assert.ok(b.loose.rig.speed > 18)
  g.time += 0.22
  assert.equal(b.pick(g, g.player), false)
  assert.ok(b.pick(g, g.actors[1]))
  assert.equal(b.passes, 1)
  b.release(g, true)
  g.time += 0.3
  assert.ok(b.pick(g, g.player))
  g.grab()
  g.time += 1
  assert.ok(b.pick(g, g.player))
  assert.equal(b.passes, 1)
  g.recover()
  assert.ok(b.loose && !b.carrier)
})

test('跨江到付可以远投进圈，搬运中的签收台不能得分，结算一次', (t) => {
  const { g, b, f, take, move, tick } = port(t)
  take('express')
  g.grab()
  move(b.loose.rig, f.sectors[4].point.add(v(-3, 1, 0)))
  f.sectors[4].moving = true
  tick()
  assert.equal(b.mode, 'express')
  f.sectors[4].moving = false
  tick(3)
  assert.equal(b.mode, undefined)
  assert.equal(b.paid.blue, contracts.express.value)
  assert.equal(f.reserves.red, RESERVES - 18)
  assert.equal(b.deliveries, 1)
})

test('金袋之王累计有效持有时间，基地、高空和松手时都停表', (t) => {
  const { g, b, take, move, tick } = port(t)
  take('crown')
  tick(10)
  move(g.player, v(0, 9, 3))
  tick(15)
  assert.equal(b.earned.blue, 0)
  move(g.player, v(0, 1, 3))
  tick(179)
  assert.equal(b.earned.blue, 0)
  tick(2)
  assert.equal(b.earned.blue, 1)
  b.release(g, false)
  move(g.player, v(0, 1, 57))
  tick(8)
  assert.equal(b.earned.blue, 1)
})

test('击鼓传包判定两岸和中线，烟雾及击飞不直接伤人', (t) => {
  const { g, b, move, tick } = port(t)
  for (const z of [21, 0, -21]) {
    b.start(g, 'hot')
    const pos = v(0, 1, z)
    move(b.loose.rig, pos)
    move(g.player, pos.clone().add(v(1.7, 0, 0)))
    g.player.shield = 0
    b.until = g.time
    tick()
    assert.equal(b.mode, undefined)
    assert.equal(b.earned.blue, z < 0 ? 14 : 0)
    assert.equal(b.earned.red, z > 0 ? 14 : 0)
    assert.equal(g.player.hp, 100)
    assert.ok(g.player.body.linvel().y > 6)
  }
  assert.equal(g.gear.smoke.length, 3)
})

test('金袋可焊在车上，活动结束只取走金袋', (t) => {
  const { g, w, b, tick } = port(t)
  b.start(g, 'hot')
  const car = g.site.blue.rig,
    n = car.parts.length
  w.join(b.loose.rig, car, car.position.sub(b.position).addScaledVector(UP, 2))
  assert.equal(b.owner(g), 'blue')
  assert.equal(b.pick(g, g.player), false)
  b.until = g.time
  tick()
  assert.equal(car.parts.length, n)
  assert.ok(car.body.isValid())
})

test('飞索拉向墙面，能手动松开且不能绕过冷却；空钩免费', (t) => {
  const { g, w, tick, aim, move } = port(t)
  move(g.player, v(0, 9, 40))
  w.fixed(v(0, 10, 21), v(14, 4, 0.5))
  w.step()
  aim(v(0, 88, 40))
  g.grapple.use(g)
  assert.equal(g.grapple.uses, 0)
  aim(v(0, 10, 21))
  g.grapple.use(g)
  assert.equal(g.grapple.line.kind, 'zip')
  tick(20)
  assert.ok(g.player.pos.z < 36)
  g.grapple.use(g)
  assert.equal(g.grapple.line, undefined)
  g.grapple.use(g)
  assert.equal(g.grapple.uses, 1)
})

test('轻件收回，途中架墙会切断飞索', (t) => {
  const { g, w, tick, aim, move } = port(t)
  move(g.player, v(0, 1, 40))
  const bin = w.make('bin', v(0, 1, 23))
  w.step()
  aim(bin.position)
  g.grapple.use(g)
  assert.equal(g.grapple.line.kind, 'reel')
  tick(13)
  assert.ok(bin.position.z > 26)
  w.fixed(v(0, 1.2, 33), v(4, 4, 0.35))
  w.step()
  tick()
  assert.equal(g.grapple.line, undefined)
  assert.equal(g.player.hp, 100)
})

test('飞索不抓队友或受保护敌人；钩中送货员会打落金袋', (t) => {
  const { g, w, b, aim, move, take } = port(t)
  const enemy = g.actors[16]
  move(g.player, v(0, 1, 40))
  move(enemy, v(0, 1, 28))
  move(g.actors[1], v(3, 1, 35))
  w.step()
  take('express', enemy)
  aim(g.actors[1].pos)
  assert.equal(g.eyeRay(39).handle, g.actors[1].collider.handle)
  g.grapple.use(g)
  enemy.shield = 1
  aim(enemy.pos)
  g.grapple.use(g)
  assert.equal(g.grapple.uses, 0)
  enemy.shield = 0
  g.grapple.use(g)
  assert.equal(g.grapple.interceptions, 1)
  assert.ok(b.loose && !b.carrier)
  assert.ok(enemy.body.linvel().z > 8)
  assert.equal(g.grapple.readyAt, g.time + 8)
})

for (const [id, plan] of plans.entries()) {
  test('拼单实物 · ' + plan.name + ' 落地且能使用，冷却时不会重复下单', (t) => {
    const { g, w, drop, tick, c, s, aim } = port(t)
    const root = drop(id),
      rig = root.rig
    assert.equal(rig.parts.length, plan.fit.length + 1)
    assert.ok(rig.body.isValid() && root.position.y > 0 && root.position.y < 3)
    assert.ok(UP.clone().applyQuaternion(rig.rotation).y > 0.94)
    assert.equal(rig.team, 'blue')
    assert.ok(s.call(g, 1))
    assert.equal(s.count, 1)
    assert.equal(s.batches.length, 1)
    if (plan.hp) {
      aim(root.position)
      g.interact()
      assert.equal(g.controlled, root)
      assert.equal(g.front.vehicle(rig).max, plan.hp)
      c.z = 1
      c.brake = g.flying
      const from = root.position
      tick(95)
      assert.ok(root.position.distanceTo(from) > 4)
    } else if (plan.root === 'gate') {
      assert.ok(g.front.radioPoint(g, rig.find('spawn'), 'blue'))
      w.erase(rig.find('spawn'))
      assert.ok(!rig.find('spawn'))
    } else assert.ok(recipe(rig))
  })
}

test('没有空地不扣单；战功只缩短当前轮，最多节约 24 秒', (t) => {
  const { g, w, s, move } = port(t)
  const home = g.player.pos
  move(g.player, v(0, 23, 100))
  assert.ok(s.call(g, 0))
  assert.equal(s.count, 0)
  assert.equal(s.remaining(g), 0)
  move(g.player, home)
  g.knockouts = 5
  assert.equal(s.call(g, 0), '')
  s.tick(g)
  assert.equal(s.remaining(g), 76)
  g.front.secured = 1
  s.tick(g)
  assert.equal(s.remaining(g), 69)
  g.knockouts = 50
  s.tick(g)
  assert.equal(s.remaining(g), 52)
  g.time = 52
  s.tick(g)
  assert.ok(s.ready)
  assert.ok(!s.offer.includes(0) && !s.offer.includes(3) && !s.offer.includes(6))
  assert.ok(w.rigs.size > 0)
})

test('借期结束保留玩家驾驶中的车，下车后只收走借来的零件', (t) => {
  const { g, w, f, s, aim, drop, tick } = port(t)
  const root = drop(0),
    rig = root.rig,
    engine = rig.find('engine')
  const other = w.make('crate', v(7, 1, 91))
  w.join(w.split(engine), other, other.position.sub(engine.position).add(v(0, 1.1, 0)))
  aim(root.position)
  g.interact()
  assert.equal(g.controlled, root)
  g.time = 91
  tick()
  assert.ok(w.parts.has(root.id))
  g.leave()
  tick(2)
  assert.equal(s.batches.length, 0)
  assert.equal(f.machines.length, 10)
  assert.ok(!w.parts.has(root.id) && !w.parts.has(engine.id))
  assert.equal(other.parts.length, 1)
  assert.ok(other.body.isValid())
})

test('临时车瘫痪会弹出驾驶员，不额外扣兵力或抢占永久车位', (t) => {
  const { g, f, s, drop, aim, tick } = port(t)
  const root = drop(0)
  aim(root.position)
  g.interact()
  const before = f.reserves.blue
  f.damage(g, root.rig, 999, g.actors[16])
  assert.equal(f.reserves.blue, before)
  assert.equal(g.controlled, undefined)
  tick(3)
  assert.equal(s.batches.length, 0)
  assert.equal(f.machines.length, 10)
})

test('老板椅可带金袋弹射，携带者在空中继续传球', (t) => {
  const { g, b, take, drop, aim, tick } = port(t)
  const seat = drop(0)
  aim(seat.position)
  g.interact()
  take('express')
  g.stunt.use(g)
  tick(44)
  assert.ok(!g.driving && b.isMine(g) && g.player.pos.y > 6)
  g.grab()
  tick(16)
  assert.ok(!b.carrier && b.loose.rig.speed > 15)
  assert.ok(g.stunt.readyAt > g.time)
})

test('煤气罐购物车发射三联袋，拆空煤气罐恢复单发', (t) => {
  const { g, w, drop, aim, tick } = port(t)
  const seat = drop(2)
  aim(seat.position)
  g.interact()
  tick(16)
  g.fire()
  assert.equal(g.shells.length, 3)
  assert.ok(g.shells.every((s) => s.split))
  assert.ok(g.cooldown > 1.4)
  for (const p of seat.rig.parts.slice()) if (p.kind === 'drum') w.split(p)
  g.shells.length = 0
  g.cooldown = 0
  g.fire()
  assert.equal(g.shells.length, 1)
  assert.equal(g.shells[0].split, false)
})

test('提前按退货只弹回来袭的两发，友军、飞远的和烟雾不受影响', (t) => {
  const { g, f, w, tick, move } = port(t)
  tick(5)
  g.interact()
  const seat = g.controlled
  assert.ok(seat)
  const rig = seat.rig
  move(rig, v(0, 10, 40))
  w.step()
  const make = (team = 'red', speed = 30, kind = 'trash') => ({
    team,
    kind,
    life: 1.6,
    vel: v(0, 0, speed),
    pos: seat.position.add(v(0, 0.1, -6)),
  })
  const shells = [make('blue'), make('red', -30), make('red', 30, 'smoke'), make(), make(), make()]
  g.shells.push(...shells)
  g.stunt.use(g)
  assert.equal(g.stunt.returns, 2)
  for (const i of [3, 4]) {
    assert.equal(shells[i].team, 'blue')
    assert.ok(shells[i].vel.z < 0)
    assert.equal(shells[i].owner, g.player)
    assert.equal(shells[i].vehicle, rig)
  }
  assert.equal(shells[5].team, 'red')
  assert.ok(shells[0].vel.z > 0 && shells[2].vel.z > 0)
  const wait = g.stunt.readyAt
  g.leave()
  g.stunt.tick(g)
  assert.ok(!g.stunt.seat)
  assert.equal(g.stunt.readyAt, wait)
  assert.ok(f.vehicle(rig))
})

test('吸尘铁幕按间隔拦截，遮挡和失去磁铁会切断拦截', (t) => {
  const { g, w, s, drop } = port(t)
  const barrier = drop(4).rig
  const magnet = barrier.find('magnet')
  const shell = {
    team: 'red',
    kind: 'trash',
    pos: magnet.position.add(v(0, 5, 0)),
    vel: v(0, -30, 0),
    life: 2,
  }
  g.shells = [shell, { ...shell }]
  g.time += 0.2
  s.tick(g)
  assert.equal(s.stopped, 1)
  g.time += 0.2
  s.tick(g)
  assert.equal(s.stopped, 1)
  const block = w.fixed(magnet.position.add(v(0, 3, 0)), v(3, 0.6, 3))
  w.step()
  g.time += 2
  s.tick(g)
  assert.equal(s.stopped, 1)
  w.world.removeCollider(block, true)
  w.split(magnet)
  w.step()
  g.time += 2
  s.tick(g)
  assert.equal(s.stopped, 1)
  assert.equal(g.shells.length, 1)
})

test('发动机配床垫向前发货；改装后敌兵也能搭便车', (t) => {
  const { g, s, move, drop } = port(t)
  const root = drop(5)
  const a = g.actors[18]
  move(a, root.position.addScaledVector(UP, 1.04))
  g.time += 0.2
  s.tick(g)
  assert.ok(a.body.linvel().y > 10)
  assert.ok(a.body.linvel().z < -20)
  assert.equal(s.launches, 1)
  assert.ok(a.knock > 0)
})

test('多个冰箱不会叠加回血也不会隔仓库补给，拆发动机会停止补给', (t) => {
  const { g, w, move, drop, s } = port(t)
  const root = drop(6),
    fridge = root.rig.find('fridge')
  const ally = g.actors[4]
  const pt = fridge.position
  move(ally, pt.clone().add(v(3, 0, 0)))
  ally.hp = 63
  g.time += 0.25
  s.tick(g)
  g.gear.resupply(g, pt, 'blue')
  assert.equal(ally.hp, 67)
  const wall = w.fixed(pt.clone().add(v(1.4, 0, 0)), v(0.22, 5, 6))
  w.step()
  g.time += 0.3
  s.tick(g)
  assert.equal(ally.hp, 67)
  w.world.removeCollider(wall, true)
  w.split(root.rig.find('engine'))
  w.step()
  g.time += 0.3
  s.tick(g)
  assert.equal(ally.hp, 67)
})

test('实墙挡爆炸，活动板墙削弱冲击，无遮挡时受伤', (t) => {
  const { g, w, move } = port(t)
  const a = g.actors[16]
  const vs = []
  for (const [i, block] of ['static', 'panel', 'none'].entries()) {
    const at = v(i * 10, 12, 20)
    move(a, at.clone().add(v(0, 0, 3)))
    a.hp = 100
    if (block === 'static') w.fixed(at.clone().add(v(0, 0, 1.5)), v(6, 5, 0.5))
    if (block === 'panel') w.make('wall', at.clone().add(v(0, 0, 1.5)))
    w.step()
    g.explode(at, g.player, 6)
    vs.push(a.hp)
  }
  assert.equal(vs[0], 100)
  assert.ok(vs[1] < 100 && vs[1] > vs[2] && vs[2] < 60)
})

test('港区六种异变共用手动冷却，停车场保留三种原规则', (t) => {
  const { g, move, tick } = port(t)
  assert.equal(weather.length, 6)
  for (let i = 0; i < 6; i++) {
    g.time = 42 * i + 0.01
    g.manualEvent()
    g.manualEvent()
    assert.equal(g.event, i)
  }
  move(g.player, v(0, 0.91, 34))
  g.disrupt(3)
  tick(3)
  assert.ok(g.player.body.linvel().y > 6)
  const yard = new Game()
  try {
    for (let i = 0; i < 7; i++) {
      yard.manualEvent()
      assert.equal(yard.event, i % 3)
    }
    assert.ok(yard.surplus.call(yard, 0))
    yard.grapple.use(yard)
    assert.ok(!yard.grapple.line)
  } finally {
    yard.free()
  }
})

test('蓝方设施首次跌到半血时才报受损，修复后再次触发，连续中弹不刷屏', (t) => {
  const { g, f, drop, aim } = port(t)
  const root = drop(3)
  const radar = root.rig.find('sight')
  const notices = () => f.reports.filter((r) => r.text === '带薪哨所 受损').length
  const hit = (n) => g.hitObject(radar, n, g.actors[20])
  hit(12)
  assert.equal(notices(), 0)
  hit(16)
  hit(11)
  assert.equal(notices(), 1)
  g.gear.issue(g, preset(1))
  aim(root.position)
  g.gear.use(g, 0)
  assert.equal(radar.health, radar.serviceLimit)
  hit(29)
  assert.equal(notices(), 2)
  f.reports.length = 0
  root.rig.find('tag').team = 'red'
  radar.health = radar.serviceLimit
  hit(32)
  assert.equal(notices(), 0)
})

test('换上红牌的大排档会给对手回血，但不算玩家补给战功', (t) => {
  const { g, s, drop, move } = port(t)
  const rig = drop(6).rig
  rig.find('tag').team = 'red'
  const red = g.actors[19]
  move(red, rig.find('fridge').position.add(v(2, 0, 0)))
  red.hp = 45
  g.time += 3
  const before = g.gear.supplies
  s.tick(g)
  assert.equal(red.hp, 49)
  assert.equal(g.gear.supplies, before)
})

test('维修胶带能隔着哨所外壳抢修雷达，不能无限刷修、复活已拆零件或维修红方', (t) => {
  const { g, w, drop, aim } = port(t)
  const root = drop(3),
    rig = root.rig,
    radar = rig.find('sight')
  g.gear.issue(g, preset(1))
  aim(root.position)
  assert.equal(g.eyeRay(12)?.part?.rig, rig)
  g.gear.use(g, 0)
  assert.equal(g.gear.repairs, 0)
  assert.equal(g.gear.remaining(g, 'tape'), 0)
  radar.health = 8
  g.gear.use(g, 0)
  assert.equal(radar.health, 55)
  assert.equal(g.gear.repairs, 1)
  radar.health = 12
  g.gear.use(g, 0)
  assert.equal(radar.health, 12)
  g.time += 8
  rig.find('tag').team = 'red'
  g.gear.use(g, 0)
  assert.equal(radar.health, 12)
  assert.equal(g.gear.repairs, 1)
  rig.find('tag').team = 'blue'
  w.erase(radar)
  g.gear.use(g, 0)
  assert.equal(rig.find('sight'), undefined)
  assert.equal(g.gear.repairs, 1)
})

test('手选营业厅需安全、落地、蓝方，敌人贴近或机器拆毁时回退自动部署', (t) => {
  const { g, w, f, drop, move } = port(t)
  const radio = drop(7).rig.find('spawn')
  f.spawn = -5
  assert.ok(f.deploymentPoint(g, -5))
  assert.ok(f.spawnPlace(g, g.player).distanceTo(radio.position) < 9)
  move(g.actors[18], radio.position.add(v(6, 0, 0)))
  assert.equal(f.deploymentPoint(g, -5), undefined)
  move(g.actors[18], v(0, 1, -80))
  assert.ok(f.deploymentPoint(g, -5))
  w.erase(radio)
  assert.equal(f.deploymentPoint(g, -5), undefined)
  assert.doesNotThrow(() => f.spawnPlace(g, g.player))
})

test('传球预览沿真实初速绘制，在实墙前停下，松手后不保留虚线', (t) => {
  const { g, b, w, move, take, tick } = port(t)
  move(g.player, v(0, 10, 0))
  g.yaw = g.pitch = 0
  w.fixed(v(0, 11, -12), v(8, 8, 0.5))
  w.step()
  take('express')
  const path = Array.from({ length: 24 }, () => v())
  const count = b.trace(g, path)
  assert.ok(count > 3 && count < 9)
  assert.ok(path[count - 1].z > -11.8 && path[count - 1].z < -10)
  g.grab()
  tick(5)
  assert.ok(path[0].distanceTo(b.position) < 0.1)
  assert.equal(b.trace(g, path), 0)
})
