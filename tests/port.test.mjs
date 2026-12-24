import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls } from '../src/game.ts'
import { weapons, preset, restoreChoices, slots, sameKit, gunFor } from '../src/arsenal.ts'
import { RESERVES, PER_SIDE, TIME_LIMIT } from '../src/front.ts'
import { HQ, PORT, positions, inRiver } from '../src/port.ts'
import { PortRoutes } from '../src/navigation.ts'
import { angle, heading, v, UP, ZERO } from '../src/items.ts'
await R.init()

function port(t) {
  const g = new Game('port'),
    f = g.front,
    c = controls(),
    w = g.shop
  t.after(() => g.free())
  g.nextEvent = Infinity
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) g.tick(c)
  }
  const look = (at) => {
    const d = at.clone().sub(g.eye)
    g.pitch = Math.asin(d.y / d.length())
    g.yaw = heading(d)
    return g.focus()
  }
  const move = (a, at) => {
    a.body.setTranslation(at, true)
    a.body.setLinvel(ZERO, true)
  }
  const events = []
  g.emit = (e) => events.push(e)
  return { g, f, c, w, tick, look, move, events }
}

test('港区布置、起点与交通线能直接投入交战', (t) => {
  const { g, f, c, w, tick } = port(t)
  assert.equal(g.actors.length, PER_SIDE * 2)
  assert.equal(g.actors.filter((a) => a.team === 'blue').length, 16)
  assert.equal(f.machines.length, 10)
  assert.equal(f.site.fleet.filter((p) => p.kind === 'bath').length, 2)
  assert.deepEqual(
    f.sectors.map((s) => s.owner),
    ['blue', undefined, undefined, undefined, 'red']
  )
  assert.ok(w.parts.size > 180)
  assert.equal(g.focus().seat, g.site.blue)
  assert.equal(g.weapon.name, '易拉罐突突机')
  g.interact()
  c.z = 1
  tick(425)
  assert.ok(g.controlled.position.z < 34)
  assert.ok(g.driving.speed > 4)
  assert.ok(f.site.fleet.filter((s) => s.kind === 'van').every((s) => Math.abs(s.position.z) < 80))
  g.leave()
  assert.ok(g.player.body.isEnabled())
  assert.ok(g.player.pos.distanceTo(HQ) > 55)
})
test('四个兵种各自记住选择，坏档不会提供越权工具', (t) => {
  const { g, tick, move } = port(t)
  const options = restoreChoices(null)
  assert.deepEqual(
    options.sets.map((k) => k.primary),
    [2, 3, 5, 4]
  )
  assert.deepEqual(
    options.sets.map((k) => slots(k)[0]),
    ['rush', 'tape', 'fridge', 'camera']
  )
  const draft = structuredClone(options)
  draft.role = 1
  Object.assign(draft.sets[1], { primary: 4, backup: 1, extra: 'mine', grenade: 'smoke' })
  assert.deepEqual(restoreChoices(JSON.stringify(draft)), draft)
  assert.deepEqual(restoreChoices('{bad'), options)
  assert.deepEqual(restoreChoices('{"role":9,"sets":[{"primary":99,"extra":"emp"}]}'), options)
  g.gear.choose(g, draft.sets[1])
  assert.equal(g.gun, 4)
  g.switchGun(3)
  assert.equal(g.gun, 4)
  g.switchGun()
  assert.equal(g.gun, 1)
  move(g.player, v(-12, 1, 36))
  g.gear.choose(g, preset(2))
  assert.equal(g.gear.active.role, 1)
  assert.equal(g.gear.queued.role, 2)
  move(g.player, HQ)
  tick(20)
  assert.equal(g.gear.queued, undefined)
  assert.equal(g.gun, 5)
})
test('改件兼容旧存档，按兵种和主武器独立保存，备选枪上的改动不触发重装', () => {
  const stock = preset(0)
  const saved = restoreChoices(
    JSON.stringify({ role: 1, sets: [{ primary: 2, mods: [2, 3, 3, 5, 8, '4', 0] }, { primary: 3 }] })
  )
  assert.deepEqual(saved.sets[0].mods, [2, 3, 5])
  assert.deepEqual(saved.sets[1].mods, [])
  assert.equal(gunFor(saved.sets[0]).ammo, 45)
  assert.equal(gunFor(saved.sets[0], 0).ammo, 12)
  assert.equal(gunFor(saved.sets[1]).range, 27)
  assert.ok(sameKit(stock, { ...stock, mods: [5] }))
  assert.ok(!sameKit(stock, { ...stock, mods: [2] }))
  assert.deepEqual(restoreChoices(JSON.stringify(saved)), saved)
})
test('奶粉罐换弹、冰箱补给、阵亡重生和拆下改件使用一致容量', (t) => {
  const { g, tick, move } = port(t)
  move(g.player, v(103, 1, 94))
  const kit = { ...preset(2), primary: 2, mods: [2] }
  g.gear.issue(g, kit)
  tick(10)
  assert.equal(g.clips[2], 45)
  assert.equal(g.gear.rounds, 135)
  g.fire()
  g.reload()
  assert.equal(g.reloading, 2.25)
  tick(110)
  assert.equal(g.clips[2], 44)
  tick(28)
  assert.equal(g.clips[2], 45)
  assert.equal(g.gear.rounds, 134)
  g.gear.use(g, 0)
  assert.equal(g.gear.placed[0].tool, 'fridge')
  g.clips[2] = 10
  tick(14)
  assert.equal(g.clips[2], 45)
  assert.equal(g.gear.rounds, 135)
  g.player.hp = 0
  g.player.respawn = 0.01
  g.player.body.setEnabled(false)
  tick()
  assert.ok(g.player.alive)
  assert.equal(g.clips[2], 45)
  assert.equal(g.gear.rounds, 135)
  g.gear.issue(g, { ...kit, mods: [] })
  assert.equal(g.clips[2], 30)
  assert.equal(g.gear.rounds, 90)
})
test('长管收束到六枚瓶盖，切砖器装八块半砖，变压器四发短路', (t) => {
  const { g, f, w, events, tick, move, look } = port(t)
  const red = f.vehicle(g.site.red.rig)
  move(g.player, v(103, 1, 94))
  move(red.seat.rig, v(103, 0.93, 83))
  w.step()
  const issue = (id) => {
    g.gear.issue(g, { ...preset(0), primary: id, mods: [id] })
    tick(10)
  }
  issue(3)
  g.pitch = -0.87
  g.fire()
  assert.equal(events.filter((e) => e.value === 5 && e.end).length, 6)
  assert.equal(g.weapon.range, 42)
  issue(4)
  assert.equal(g.clips[4], 8)
  assert.equal(g.weapon.damage, 54)
  g.fire()
  assert.equal(g.cooldown, 0.52)
  issue(5)
  for (let i = 0; i < 4; i++) {
    assert.ok(red.jammedUntil <= g.time)
    look(red.seat.position)
    g.fire()
    tick(8)
  }
  assert.ok(red.jammedUntil > g.time)
})
test('按住开火实测改件射速，切砖器近两倍，变压器慢约三成', (t) => {
  const { g, c, tick } = port(t)
  function interval(primary, modified) {
    g.gear.issue(g, { ...preset(0), primary, mods: modified ? [primary] : [] })
    tick(12)
    g.pitch = 1.2
    const shots = []
    c.shoot = true
    for (let step = 0; step < 210 && shots.length < 4; step++) {
      const before = g.shots
      tick()
      if (g.shots > before) shots.push(step)
    }
    c.shoot = false
    assert.equal(shots.length, 4)
    return (shots[3] - shots[0]) / 3
  }
  assert.ok(Math.abs(interval(4, false) / interval(4, true) - 2) < 0.05)
  assert.ok(Math.abs(interval(5, false) / interval(5, true) - 0.7) < 0.03)
})
test('在桥南发射两枚煤气罐，步兵与车辆绕行，再用胶带修桥', (t) => {
  const { g, f, w, tick, move, look } = port(t)
  const start = v(-66, 1, -23)
  const routes = [new PortRoutes(), new PortRoutes(true)]
  const costs = () =>
    routes.map((route) => {
      route.refresh(f.site.relays, f.deck)
      return route.distance(start, 1)
    })
  const before = costs()
  g.gear.issue(g, preset(1))
  move(g.player, v(-66, 1, 7))
  tick(3)
  const bridge = f.site.bridge
  assert.equal(look(bridge.position).part, bridge)
  g.gear.use(g, 1)
  g.gear.use(g, 1)
  assert.equal(g.shells.length, 1)
  tick(65)
  assert.ok(bridge.health > 0 && bridge.health < 145)
  g.gear.readyAt.rocket = 0
  g.gear.use(g, 1)
  tick(45)
  assert.ok(!w.parts.has(bridge.id))
  assert.equal(f.deck, false)
  assert.ok(inRiver(-66, 0, f.deck))
  assert.ok(costs().every((d, i) => d > before[i] + 80))
  look(f.bridgeAt)
  g.gear.use(g, 0)
  assert.ok(f.deck && f.site.bridge.rig.anchored)
  assert.equal(g.gear.repairs, 1)
  assert.deepEqual(costs(), before)
})
test('飞天浴缸在空中吊起据点，搬运时暂停计分，松钩后占领区与出生位置跟随', (t) => {
  const { g, f, c, tick, move, look } = port(t)
  const s = f.sectors[0],
    old = s.point
  assert.equal(look(g.site.flyer.position).seat, g.site.flyer)
  g.interact()
  c.brake = true
  tick(114)
  assert.ok(g.flying && g.controlled.position.y > 8)
  c.brake = false
  g.yaw = 0
  g.pitch = -1.35
  move(g.controlled.rig, old.clone().setY(10))
  tick(7)
  g.grab()
  assert.ok(g.hoist.load === s.flag.rig)
  assert.equal(g.hoist.load.anchored, false)
  c.x = -1
  tick(125)
  c.x = 0
  tick(47)
  assert.ok(s.moving)
  assert.equal(f.held.blue, 0)
  assert.ok(s.point.distanceTo(old) > 15)
  g.grab()
  tick(160)
  assert.equal(g.hoist.load, undefined)
  assert.equal(s.moving, false)
  assert.equal(f.held.blue, 1)
  assert.ok(!s.contains(old))
  f.spawn = 0
  assert.ok(f.spawnPlace(g, g.player).distanceTo(s.point) < 9)
  g.leave()
  assert.equal(g.flying, false)
})
test('拿下第三个据点开始消耗敌方兵力，双方同时进入会争夺', (t) => {
  const { g, f, move } = port(t)
  const s = f.sectors[2]
  f.sectors[1].control = 1
  f.sectors[1].owner = 'blue'
  move(g.player, s.point.add(v(0, 0.2, 3)))
  for (let i = 0; i < 360; i++) f.tick(g)
  assert.equal(s.owner, 'blue')
  assert.equal(f.held.blue, 3)
  assert.equal(f.secured, 1)
  assert.ok(f.reserves.red < RESERVES)
  for (const a of g.actors.slice(16, 21)) move(a, s.point.add(v(0, 0.3, -5)))
  for (let i = 0; i < 73; i++) f.tick(g)
  assert.ok(s.contested && s.pressured && s.control < 1)
  f.spawn = 2
  assert.ok(!s.contains(f.spawnPlace(g, g.player)))
  f.setOrder(g, 4)
  assert.equal(f.focus, f.sectors[4])
})
test('真实弹药、反弹线、瓶盖散射与回收空桶', (t) => {
  const { g, c, tick, events, move, w } = port(t)
  move(g.player, v(32, 1, 86))
  g.pitch = -1.03
  tick(6)
  g.fire()
  assert.equal(g.clips[2], 29)
  assert.ok(events.some((e) => e.type === 'ricochet' && e.end))
  tick(7)
  g.reload()
  tick(99)
  assert.equal(g.gear.rounds, 89)
  const bin = w.make('bin', g.player.pos.clone().add(v(1.2, 0, 0))).root
  assert.ok(g.gear.recycle(g, bin))
  assert.equal(g.gear.rounds, 90)
  g.gear.issue(g, preset(1))
  const start = events.length
  tick(9)
  g.fire()
  assert.equal(events.slice(start).filter((e) => e.value === 5 && e.end).length, 9)
  g.clips[3] = 0
  g.gear.rounds = 0
  c.shoot = false
  tick(40)
  assert.equal(g.gun, 0)
  assert.equal(g.reserveAmmo, Infinity)
})
test('按住开火耗尽最后一发主武器备弹后自动拔出副武器继续打', (t) => {
  const { g, c, tick, move, events } = port(t)
  move(g.player, v(102, 1, 87))
  g.gear.issue(g, { ...preset(1), mods: [3] })
  g.clips[g.gun] = 1
  g.gear.rounds = 0
  c.shoot = true
  tick(85)
  assert.equal(g.gun, 0)
  assert.ok(g.clips[0] < weapons[0].ammo)
  assert.equal(events.filter((e) => e.text?.includes('主武器打空了')).length, 1)
})
test('突击咖啡与弹簧床垫会加速换弹并真正弹起玩家', (t) => {
  const { g, c, tick, move } = port(t)
  tick(4)
  g.gear.use(g, 0)
  g.clips[2] = 20
  g.reload()
  assert.ok(g.reloading < weapons[2].reload * 0.6)
  g.gear.use(g, 1)
  const bed = g.gear.placed[0].part
  assert.equal(bed.kind, 'spring')
  assert.ok(g.gear.remaining(g, 'spring') > 15)
  tick(31)
  move(g.player, bed.position.addScaledVector(UP, 1.15))
  c.jump = false
  tick(34)
  assert.ok(g.player.pos.y > 5)
})
test('支援可救回同一个队友并退还兵力，冰箱随物件补给', (t) => {
  const { g, f, tick, move } = port(t)
  g.gear.issue(g, preset(2))
  tick(2)
  const ally = g.actors[1]
  move(ally, g.player.pos.add(v(3, 0, 0)))
  g.hurt(ally, 121, v())
  assert.ok(!ally.alive)
  assert.equal(f.reserves.blue, RESERVES - 1)
  g.gear.use(g, 1)
  assert.equal(g.gear.revives, 1)
  assert.ok(ally.alive && ally.body.isEnabled() && ally.hp === 100)
  assert.equal(f.reserves.blue, RESERVES)
  g.gear.use(g, 0)
  const fridge = g.gear.placed[0].part
  move(fridge.rig, v(33, 1.2, 86))
  move(g.player, v(32, 1, 86))
  g.gear.rounds = 0
  g.player.hp = 30
  f.lastDamage = g.time
  tick(22)
  assert.ok(g.player.hp > 30)
  assert.equal(g.gear.rounds, g.gear.maxRounds)
})
test('救援按双方相同规则返还兵力，工程兵会停下来修车', (t) => {
  const { g, f, w, tick, move } = port(t)
  const med = g.actors.find((a) => a.team === 'blue' && a.role === 2)
  const redMed = g.actors.find((a) => a.team === 'red' && a.role === 2)
  const enemy = g.actors.find((a) => a.team === 'red' && a.role === 0)
  const engineer = g.actors.find((a) => a.team === 'blue' && a.role === 1)
  const car = f.vehicle(g.site.blue.rig)
  assert.deepEqual(
    g.actors
      .filter((a) => a.index < 16 && a.index % 4 === 3)
      .map((a) => a.role)
      .sort(),
    [0, 1, 2, 3]
  )
  move(engineer, v(-4, 0.92, 99.25))
  move(g.player, v(103, 1, 76))
  move(med, v(101, 1, 76))
  move(enemy, v(-103, 1, -76))
  move(redMed, v(-101, 1, -76))
  w.step()
  car.hp = 150
  g.player.shield = 0
  for (const actor of [g.player, enemy]) g.hurt(actor, 135, v())
  tick(18)
  assert.ok(f.aid.helping(g.player) && f.aid.helping(car) && f.aid.helping(enemy))
  assert.deepEqual(f.reserves, { blue: RESERVES - 1, red: RESERVES - 1 })
  tick(70)
  assert.ok(g.player.alive && enemy.alive && g.player.body.isEnabled() && g.player.shield > 0)
  assert.ok(g.player.pos.distanceTo(v(103, 1, 76)) < 3)
  assert.equal(car.hp, 265)
  assert.deepEqual(f.reserves, { blue: RESERVES, red: RESERVES })
  assert.deepEqual(f.aid.revivals, { blue: 1, red: 1 })
  assert.equal(f.aid.repairs.blue, 1)
  assert.equal(g.gear.revives, 0)
})
test('搭电会被墙体与倒地打断，不会重复复活', (t) => {
  const { g, f, w, tick, move } = port(t)
  const med = g.actors.find((a) => a.team === 'blue' && a.role === 2)
  move(g.player, v(103, 1, 76))
  move(med, v(99, 1, 76))
  w.fixed(v(101, 2, 76), v(1, 4, 12))
  w.step()
  g.player.shield = 0
  g.hurt(g.player, 135, v())
  tick(37)
  assert.ok(!f.aid.helping(g.player))
  move(med, v(103, 1, 78))
  tick(22)
  assert.ok(f.aid.helping(g.player))
  g.hurt(med, 135, v())
  tick(87)
  assert.ok(!g.player.alive && !f.aid.helping(g.player))
  assert.equal(f.reserves.blue, RESERVES - 2)
  assert.equal(f.aid.revivals.blue, 0)
})
test('侦察监控标出敌人，烟幕切断视线，前置打卡机参与重生', (t) => {
  const { g, f, tick, move } = port(t)
  g.gear.issue(g, preset(3))
  tick(3)
  g.gear.use(g, 0)
  const camera = g.gear.placed[0].part
  const enemy = g.actors[19]
  move(enemy, camera.position.add(v(4, 0, 1)))
  tick(15)
  assert.ok(g.gear.spotted.has(enemy))
  g.gear.use(g, 2)
  assert.equal(g.shells[0].kind, 'smoke')
  tick(119)
  assert.ok(g.gear.smoke.length > 0)
  const center = g.gear.smoke[0].at
  assert.ok(g.gear.obscured(center.clone().add(v(0, 0, 10)), center.clone().add(v(0, 0, -10))))
  assert.equal(g.gear.obscured(v(92, 0, 85), v(94, 0, 97)), false)
  g.yaw = -1.35
  g.gear.use(g, 1)
  const radio = g.gear.placed.find((a) => a.tool === 'beacon').part
  move(radio.rig, v(2, 0.8, 15))
  f.order = 2
  assert.ok(f.spawnPlace(g, g.player).distanceTo(radio.position) < 11)
})
test('瞄准标记敌车，烟雾清除旧标记，失去视线的监控不能看穿墙体', (t) => {
  const { g, f, c, tick, move, look, w } = port(t)
  const target = f.vehicle(g.site.red.rig)
  g.gear.issue(g, preset(3))
  move(g.player, v(103, 1, 94))
  move(target.seat.rig, v(103, 0.93, 82))
  w.step()
  look(target.seat.position)
  c.aim = true
  tick(15)
  assert.ok(g.gear.tracked.has(target))
  const at = target.seat.position
  g.gear.smoke.push({ at, radius: 4, until: g.time + 1 })
  tick(15)
  assert.ok(!g.gear.tracked.has(target))
  c.aim = false
  g.gear.use(g, 0)
  assert.equal(g.gear.placed[0].tool, 'camera')
  tick(66)
  assert.ok(g.gear.tracked.has(target))
  w.fixed(v(103, 3, 86), v(12, 6, 1))
  w.step()
  tick(143)
  assert.ok(!g.gear.tracked.has(target))
})
test('短路敌车、载具瘫痪、维修与强制弹出驾驶员', (t) => {
  const { g, f, tick, look, move, w } = port(t)
  const blue = f.vehicle(g.site.blue.rig),
    red = f.vehicle(g.site.red.rig)
  g.gear.issue(g, preset(1))
  g.interact()
  assert.ok(g.driving)
  f.damage(g, g.driving, 1000, undefined, 'red')
  assert.equal(g.driving, undefined)
  assert.ok(blue.disabled > 0)
  tick(8)
  look(blue.seat.position)
  g.gear.use(g, 0)
  assert.ok(blue.hp > 0 && !blue.disabled)
  move(g.player, v(103, 1, 94))
  move(red.seat.rig, v(103, 0.93, 83))
  w.step()
  g.gear.issue(g, preset(2))
  look(red.seat.position)
  assert.ok(g.eyeRay(20)?.part?.rig === red.seat.rig)
  tick(10)
  for (let i = 0; i < 8; i++) {
    g.fire()
    tick(5)
  }
  assert.ok(red.jammedUntil > g.time)
  g.gear.issue(g, { ...preset(3), extra: 'emp' })
  g.gear.use(g, 1)
  assert.ok(red.jammedUntil > g.time + 6.8)
})
test('落水上岸与最后结算均不会破坏角色状态', (t) => {
  const { g, f, tick, move } = port(t)
  move(g.player, v(31, -2, 1))
  tick(2)
  assert.equal(g.player.hp, 82)
  assert.ok(!inRiver(g.player.pos.x, g.player.pos.z, f.deck))
  f.reserves.red = 1
  g.matchTime = TIME_LIMIT - 0.01
  tick()
  assert.equal(g.result, 'blue')
  const after = g.time
  tick(80)
  assert.equal(g.time, after)
})
test('全场长局推进、空中支援与终局，无持续增长的刚体', (t) => {
  const { g, f, w, tick, events } = port(t)
  const old = Math.random
  t.after(() => {
    Math.random = old
  })
  let seed = 68
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  g.nextEvent = 56
  const start = f.site.fleet.map((p) => p.position)
  const changes = new Set(),
    names = positions.map((s) => s.key)
  let last = f.sectors.map((s) => s.owner),
    support = false,
    changed = 0
  for (let second = 0; second < TIME_LIMIT && !g.result; second++) {
    tick(60)
    if (second === 4) assert.ok(start[0].distanceTo(f.site.fleet[0].position) > 6)
    if (f.site.fleet.some((p) => p.kind === 'bath' && p.position.y > 6)) support = true
    const now = f.sectors.map((s) => s.owner)
    for (const [i, owner] of now.entries())
      if (owner !== last[i]) {
        changes.add(names[i])
        changed++
      }
    last = now
    if (second % 15 === 0) {
      assert.ok(g.actors.every((a) => Number.isFinite(a.pos.length()) && Math.abs(a.pos.x) < PORT.x + 3))
      assert.ok(w.parts.size < 280)
      for (const p of w.parts.values())
        assert.ok(w.rigs.has(p.rig) && p.rig.body.isValid() && w.colliders.get(p.shape.handle) === p)
    }
    events.length = 0
  }
  t.diagnostic(
    '结束 ' +
      Math.round(g.matchTime) +
      ' 秒，' +
      g.result +
      '，归属变化 ' +
      changed +
      ' 次，救援 ' +
      JSON.stringify(f.aid.revivals) +
      '，维修 ' +
      JSON.stringify(f.aid.repairs)
  )
  assert.ok(support && changes.size >= 4 && changed > 9)
  assert.ok(g.result && g.matchTime >= 200 && g.matchTime <= TIME_LIMIT + 0.1)
  assert.ok(Math.min(f.reserves.red, f.reserves.blue) === 0 || g.matchTime > 599)
})

test('失去多数据点后，夜班复活机引导侧翼反攻，拆掉机器后落点消失', (t) => {
  const { g, f, w, tick } = port(t)
  g.time = 60
  g.matchTime = 60
  for (const s of f.sectors.slice(1)) {
    s.control = -1
    s.owner = 'red'
  }
  for (let i = 0; i < 560; i++) f.tick(g)
  assert.ok(f.flanks.blue)
  const radio = f.flanks.blue.radio
  tick(121)
  f.spawn = -3
  assert.ok(f.spawnPlace(g, g.player).distanceTo(radio.position) < 8)
  w.erase(radio)
  assert.equal(f.deploymentPoint(g, -3), undefined)
  assert.doesNotThrow(() => f.spawnPlace(g, g.player))
  tick(9)
  assert.equal(f.flanks.blue, undefined)
  assert.equal(f.spawn, -1)
})
test('手选打卡机会跟车移动，吊运、夺牌和摧毁后自动让出落点', (t) => {
  const { g, f, w, tick, move } = port(t)
  g.gear.issue(g, preset(3))
  g.yaw = 1.55
  tick(5)
  g.gear.use(g, 1)
  const beacon = g.gear.placed[0].part
  f.spawn = -4
  assert.ok(f.deploymentPoint(g, -4))
  const truck = g.site.blue.rig
  move(beacon.rig, truck.position.add(v(0, 1, 3)))
  w.join(beacon.rig, truck)
  move(truck, v(102, 1.2, 41))
  assert.ok(f.spawnPlace(g, g.player).distanceTo(beacon.position) < 9)
  g.hoist.load = truck
  assert.equal(f.deploymentPoint(g, -4), undefined)
  g.hoist.load = undefined
  const tag = w.make('tag', truck.position, angle(), 'red').root
  w.join(tag.rig, truck)
  assert.equal(f.deploymentPoint(g, -4), undefined)
  w.erase(tag)
  assert.ok(f.deploymentPoint(g, -4))
  w.erase(beacon)
  assert.equal(f.deploymentPoint(g, -4), undefined)
  assert.ok(f.spawnPlace(g, g.player).distanceTo(truck.position) > 20)
})
test('电饭煲只对敌车引爆，机枪与遥控器不能穿过货柜', (t) => {
  const { g, f, tick, move, w, look } = port(t)
  g.gear.issue(g, { ...preset(1), extra: 'mine' })
  tick(12)
  g.gear.use(g, 1)
  const mine = g.gear.placed[0].part
  tick(32)
  assert.ok(w.parts.has(mine.id))
  const m = f.vehicle(g.site.red.rig)
  move(m.seat.rig, mine.position.add(v(2, 0.5, -0.13)))
  tick(22)
  assert.ok(!w.parts.has(mine.id) && m.hp < m.max)
  move(g.player, v(47, 1, 94))
  move(m.seat.rig, v(47, 0.93, 79))
  w.step()
  const health = m.hp
  look(m.seat.position)
  g.gear.issue(g, { ...preset(3), extra: 'emp' })
  g.gear.use(g, 1)
  assert.equal(m.jammedUntil, 0)
  g.cooldown = 0
  g.fire()
  assert.equal(m.hp, health)
})
test('垃圾车抛出黑袋，弹体有独立轨迹且爆炸后消失', (t) => {
  const { g, tick, events } = port(t)
  g.interact()
  g.pitch = -0.215
  tick(16)
  g.fire()
  assert.equal(g.shells[0].kind, 'trash')
  const at = g.shells[0].pos.clone()
  tick(9)
  assert.ok(g.shells[0].pos.distanceTo(at) > 5)
  tick(170)
  assert.equal(g.shells.length, 0)
  assert.ok(events.some((e) => e.type === 'boom' && e.value))
})
