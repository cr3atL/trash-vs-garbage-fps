import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls } from '../src/game.ts'
import { Assembly, encode, decode, fitting, FREEZE, stacks } from '../src/fabrication.ts'
import { angle, v, ZERO } from '../src/items.ts'
await R.init()

function scene(t, map = 'port') {
  const g = new Game(map)
  t.after(() => g.free())
  const build = (rig = g.site.blue.rig) => {
    g.garage.frozen = true
    return new Assembly(g, rig)
  }
  const tick = (n) => {
    const c = controls()
    for (let i = 0; i < n; i++) g.tick(c)
  }
  return { g, w: g.shop, pack: g.garage, build, tick }
}

test('前线时停冻结物理、子弹、兵力和计时，到点只能确认，恢复后按战斗时间充能', (t) => {
  const { g, pack, build, tick } = scene(t)
  g.player.body.setTranslation(v(0, 1, 28), true)
  const d = build()
  assert.equal(d.safe, false)
  const positions = g.actors.map((a) => a.pos.toArray())
  const score = { ...g.front.reserves }
  const ammo = g.clips.slice()
  assert.equal(d.add('engine'), '')
  d.spend(5)
  for (let i = 0; i < 120; i++) g.tick({ ...controls(), z: 1, shoot: true })
  assert.equal(g.matchTime, 0)
  assert.deepEqual(g.clips, ammo)
  assert.deepEqual(g.actors.map((a) => a.pos.toArray()), positions)
  assert.deepEqual(g.front.reserves, score)
  d.spend(6)
  assert.equal(d.locked, true)
  assert.ok(d.add('tag'))
  assert.equal(d.commit(), '')
  assert.ok(d.commit())
  pack.frozen = false
  tick(120)
  assert.ok(Math.abs(pack.charge - 1) < 0.001)
  assert.ok(g.matchTime > 1.99)
})

test('基地和试验场不限时，不能带包、驾车或倒地打开拼装台', (t) => {
  for (const map of ['yard', 'port']) {
    const { g, pack, build } = scene(t, map)
    const d = build()
    d.spend(600)
    assert.equal(pack.charge, FREEZE)
    assert.equal(pack.blocked(g), '')
    g.controlled = g.site.blue
    assert.ok(pack.blocked(g))
    g.controlled = undefined
    if (g.front) {
      g.front.dispatch.carrier = g.player
      assert.ok(pack.blocked(g))
      g.front.dispatch.carrier = undefined
    }
    g.player.hp = 0
    assert.ok(pack.blocked(g))
  }
})

test('吸附对齐座椅坐标，四轮对称，发动机在车尾，吊扇朝上，换面和转向可撤销', (t) => {
  const { g, build } = scene(t)
  const d = build()
  assert.equal(d.switchTo(), '')
  for (const k of ['chair', 'wheel', 'wheel', 'wheel', 'wheel', 'engine', 'rotor']) assert.equal(d.add(k), '')
  const [, l, r, lb, rb, e, up] = d.state.pieces
  assert.ok(l.at.x === -r.at.x && lb.at.x === -rb.at.x && l.at.z === -lb.at.z && lb.at.z > 0)
  assert.ok(e.at.z > 1 && e.rot.w === 1 && up.at.y > 1)
  assert.equal(d.adjust(6, 2, 1), '')
  assert.ok(d.state.pieces[6].at.x < 0 && d.state.pieces[6].rot.y > 0.7)
  d.undo()
  assert.deepEqual(d.state.pieces[6], up)
  assert.equal(d.commit(), '')
  const rig = [...g.shop.rigs].at(-1)
  assert.equal(rig.count('wheel'), 4)
  assert.equal(rig.seat.kind, 'chair')
  assert.ok(g.front.vehicle(rig))
  assert.ok(rig.powered)
  assert.ok(fitting(d.state.pieces, { kind: 'magnet' }).piece.at.y < 0)
})

test('改装既有车辆保留原车和旧零件身份，可继续按原方法拆开、自由焊接', (t) => {
  const { g, w, build, tick, pack } = scene(t)
  const seat = g.site.blue, r = seat.rig, engine = r.find('engine')
  const d = build()
  assert.equal(d.state.base, r)
  assert.equal(d.add('rotor'), '')
  assert.equal(r.find('rotor'), undefined)
  assert.equal(d.commit(), '')
  assert.equal(r.find('engine'), engine)
  assert.equal(seat.rig, r)
  const rotor = r.find('rotor')
  const loose = w.split(rotor)
  loose.body.setRotation(angle(0.7, 0.4, 0.3), true)
  w.join(loose, r)
  assert.equal(rotor.rig, r)
  pack.frozen = false
  tick(30)
  assert.equal(w.colliders.get(rotor.shape.handle), rotor)
  assert.ok(Number.isFinite(r.position.length()))
})

test('回收散件保留耐久，六格叠放上限、回炉和取消均不复制物资', (t) => {
  const { g, pack, w, build } = scene(t)
  const loose = w.make('armor', g.eye.add(v(0, 0, -2))).root
  loose.health = 74
  w.grab({ part: loose, at: loose.position, distance: 2 })
  pack.collect(g)
  assert.equal(w.parts.has(loose.id), false)
  assert.equal(w.grip, undefined)
  assert.equal(stacks(pack.stock).length, 6)
  const spare = w.make('drum', g.eye.add(v(0, 0, -3))).root
  w.grab({ part: spare, at: spare.position, distance: 3 })
  pack.collect(g)
  assert.ok(w.parts.has(spare.id))
  g.drop(false)
  const a = build()
  assert.equal(a.melt('armor'), '')
  assert.equal(a.state.scrap, 26)
  assert.equal(pack.scrap, 24)
  assert.equal(pack.stock.at(-1).health, 74)
  const b = build()
  assert.equal(b.add('armor'), '')
  assert.equal(b.state.pieces.at(-1).health, 74)
  assert.equal(b.commit(), '')
  assert.equal(g.site.blue.rig.parts.at(-1).health, 74)
  assert.equal(stacks(pack.stock).length, 5)
})

test('附近一键安装会消耗对应实物，撤销与放弃草稿不会删除物件', (t) => {
  const { g, build, w, pack } = scene(t)
  const d = build()
  const p = d.nearby.find((part) => part.kind === 'engine')
  assert.ok(p)
  assert.equal(d.take(p), '')
  assert.ok(d.take(p))
  assert.equal(pack.stock.length, 8)
  assert.equal(d.state.bag.length, 9)
  assert.ok(w.parts.has(p.id))
  d.undo()
  assert.equal(d.add(p), '')
  assert.equal(d.commit(), '')
  assert.equal(w.parts.has(p.id), false)
  assert.equal(g.site.blue.rig.count('engine'), 2)
  assert.equal(pack.stock.length, 8)
})

test('试验场自由焊接的蓝图跨地图复刻，保留偏移、旋转、阵营，优先用背包件', (t) => {
  const yard = scene(t, 'yard'), port = scene(t)
  const r = yard.g.site.blue.rig
  yard.w.fit(r, 'fan', v(-1.4, 0.24, 0.6), angle(0.75, 0.5, -0.65))
  r.body.setRotation(angle(1.2, 0.09, 0.43), true)
  const saved = yard.build().blueprint('跨江货运')
  const [plan] = decode(encode([saved]))
  const d = port.build()
  const { cost, bag } = d.quote(plan)
  assert.ok(cost > 0 && cost <= 24)
  assert.equal(bag.length, 2)
  assert.equal(d.print(plan), '')
  assert.equal(d.commit(), '')
  const result = [...port.w.rigs].at(-1)
  assert.equal(result.team, 'blue')
  assert.equal(port.pack.scrap, 24 - cost)
  assert.equal(port.pack.stock.length, 2)
  assert.equal(result.parts.length, r.parts.length)
  for (const [i, p] of result.parts.entries()) {
    assert.equal(p.kind, r.parts[i].kind)
    assert.ok(p.at.distanceTo(r.parts[i].at) < 0.00001)
    assert.ok(p.rot.angleTo(r.parts[i].rot) < 0.00001)
  }
  port.pack.frozen = false
  port.tick(80)
  assert.ok(port.g.front.vehicle(result))
})

test('废铁不足、没有空地时不扣材料，不生成半成品', (t) => {
  const { pack, w, build, g } = scene(t)
  pack.scrap = 0
  const d = build()
  const plan = d.blueprint('大车')
  assert.ok(d.print(plan))
  pack.scrap = 24
  const next = build()
  assert.equal(next.print(plan), '')
  const count = w.parts.size
  w.fixed(g.player.pos, v(42, 12, 42))
  w.step()
  assert.ok(next.commit())
  assert.equal(pack.scrap, 24)
  assert.equal(pack.stock.length, 8)
  assert.equal(w.parts.size, count)
})

test('任务物件和借用部件不可入包，坏档和特殊物件不能从蓝图生成', (t) => {
  const { g, w, pack, build } = scene(t)
  const marker = g.front.sectors[0].flag
  assert.equal(pack.canCollect(g, marker), false)
  assert.equal(g.surplus.call(g, 0), '')
  const p = g.surplus.batches[0].parts.find((a) => a.kind === 'wheel')
  w.split(p)
  p.rig.body.setLinvel(ZERO, true)
  assert.equal(pack.canCollect(g, p), false)
  assert.ok(!build().targets.includes(marker.rig))
  assert.deepEqual(decode('invalid'), [])
  for (const kind of ['guard', 'deck', 'parcel', 'relay', 'plate', 'mine', '__proto__', 'nonsense']) {
    assert.deepEqual(decode(JSON.stringify([{ name: '无效', parts: [[kind, 0, 0, 0, 0, 0, 0, 1]] }])), [])
  }
})

test('背包和废铁跟随玩家复活，换局恢复初始物资', (t) => {
  const { g, pack, build, tick } = scene(t)
  const d = build()
  assert.equal(d.melt('rotor'), '')
  assert.equal(d.commit(), '')
  pack.frozen = false
  g.player.shield = 0
  g.hurt(g.player, 110, v())
  assert.ok(!g.player.alive)
  tick(303)
  assert.ok(g.player.alive)
  assert.equal(pack.stock.length, 7)
  assert.equal(pack.scrap, 25)
  assert.equal(scene(t).pack.scrap, 24)
})

test('部署冰箱存成蓝图后仍能补给，撤销制造不会提前激活设备', (t) => {
  const a = scene(t), b = scene(t)
  assert.ok(a.g.gear.place(a.g, 'fridge', 'fridge'))
  const fridge = a.g.gear.placed[0].part
  const [plan] = decode(encode([a.build(fridge.rig).blueprint('路边补给')]))
  const d = b.build()
  assert.equal(d.print(plan), '')
  assert.equal(b.g.gear.placed.length, 0)
  d.undo()
  assert.equal(b.g.gear.placed.length, 0)
  assert.equal(d.print(plan), '')
  assert.equal(d.commit(), '')
  assert.equal(b.g.gear.placed.length, 1)
  const p = b.g.gear.placed[0].part
  assert.equal(p.kind, 'fridge')
  b.g.player.hp = 50
  b.g.front.lastDamage = 0
  b.pack.frozen = false
  b.tick(3)
  assert.ok(b.g.player.hp > 50)
})
