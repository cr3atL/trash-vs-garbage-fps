import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game } from '../src/game.ts'
import { v, ZERO } from '../src/items.ts'
import { Assembly } from '../src/fabrication.ts'
import { kits, moduleKind, POST_WEIGHT, wirePost } from '../src/field.ts'

await R.init()

function scene(t) {
  const g = new Game('port')
  t.after(() => g.free())
  const w = g.shop, f = g.front, s = f.sectors[2]
  g.player.body.setTranslation(v(0, 1, 6), true)
  g.yaw = 0
  w.step()
  const capture = (seconds = 0.1) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
      g.time += 0.1
      f.capture(g, 0.1)
    }
  }
  const build = (kit = kits[0]) => {
    const d = new Assembly(g)
    g.garage.frozen = true
    assert.equal(d.switchTo(), '')
    assert.equal(d.retrofit(kit), '')
    const first = w.parts.size
    assert.equal(d.commit(), '')
    g.garage.frozen = false
    return Array.from(w.parts.values())[first].rig
  }
  return { g, w, f, s, capture, build }
}

test('三套战地改装使用相同的实体零件和蓝图价格，预览、撤销及余额不足不扣费', (t) => {
  const { g, w } = scene(t)
  const d = new Assembly(g)
  d.switchTo()
  const start = w.parts.size
  for (const [i, kit] of kits.entries()) {
    const cost = [9, 7, 8][i]
    assert.equal(d.previewKit(kit).cost, cost)
    assert.equal(d.retrofit(kit), '')
    assert.equal(d.state.scrap, 24 - cost)
    assert.equal(d.retrofit(kit), '已装配')
    const saved = d.blueprint(kit.name)
    d.undo()
    assert.equal(d.state.scrap, 24)
    assert.equal(d.quote(saved).cost, cost)
    assert.equal(g.garage.stock.length, 8)
  }
  d.state.scrap = 0
  assert.match(d.retrofit(kits[0]), /缺 9/)
  assert.equal(d.state.pieces.length, 0)
  assert.equal(w.parts.size, start)
})

test('车辆保留原炮和发动机，哨戒只补雷达，已有改件不重复花费', (t) => {
  const { g, w } = scene(t)
  const van = g.site.blue.rig
  g.player.body.setTranslation(van.position.add(v(0, 3, 4)), true)
  w.step()
  const d = new Assembly(g, van)
  assert.equal(d.state.base, van)
  const before = van.parts.length
  assert.equal(d.previewKit(kits[0]).cost, 3)
  assert.equal(d.retrofit(kits[0]), '')
  assert.equal(d.state.pieces.length, before + 1)
  assert.equal(d.state.pieces.at(-1).kind, 'sight')
  assert.equal(d.state.bag.length, 8)
})

test('工事停稳后逆转一对二争夺并实际夺点，叠建、无人、举起和拆机不能刷占领', (t) => {
  const { g, w, f, s, capture, build } = scene(t)
  const view = [g.yaw, g.pitch]
  const first = build()
  assert.deepEqual([g.yaw, g.pitch], view)
  assert.ok(Math.abs(first.position.x - g.player.pos.x) > 1)
  const engine = first.find('engine')
  assert.equal(moduleKind(first.parts), 'sight')
  assert.equal(first.team, 'blue')
  for (let i = 0; i < 60; i++) w.step()
  assert.ok(s.contains(engine.position))
  g.player.body.setTranslation(v(0, 1, 40), true)
  for (const i of [1, 16, 17]) g.actors[i].body.setTranslation(v(i % 3, 1, 3), true)
  capture(0.5)
  assert.equal(s.blue, 1)
  assert.ok(s.control < 0)
  capture(1.4)
  assert.equal(s.blue, 1 + POST_WEIGHT)
  assert.equal(f.works.reversals, 1)
  const spare = w.make('fridge', v(0, 1, -3))
  w.fit(spare, 'engine', v(0, 1.6, 0))
  w.fit(spare, 'tag', v(0, 1.9, 1), undefined, 'blue')
  wirePost(spare)
  capture(11)
  assert.equal(s.owner, 'blue')
  assert.equal(f.works.paid.blue, 12)
  assert.equal(f.reserves.red, 555 - 12)
  s.control = 0.98
  s.owner = undefined
  capture(0.5)
  assert.equal(s.owner, 'blue')
  assert.equal(f.works.paid.blue, 12)
  assert.equal(f.reserves.red, 555 - 12)
  assert.equal(s.blue, 1 + POST_WEIGHT)
  assert.ok(engine.health < 40 && engine.health > 20)
  assert.equal(spare.find('engine').health, 90)
  assert.ok(f.works.seconds > 5)
  w.remove(spare)
  g.shop.grip = { rig: first }
  capture()
  assert.equal(s.boost, 0)
  g.shop.grip = undefined
  capture(1.3)
  assert.equal(s.boost, POST_WEIGHT)
  g.actors[1].body.setTranslation(v(0, 1, 50), true)
  capture()
  assert.equal(s.blue, 0)
  assert.equal(s.boost, 0)
  g.actors[1].body.setTranslation(v(2, 1, 4), true)
  g.hitObject(engine, 500)
  capture()
  assert.equal(s.boost, 0)
  assert.equal(s.blue, 1)
  assert.equal(f.works.targets.includes(engine), false)
})

test('无人争夺时工事不磨损，双方进圈才计费，阵地被搬走时暂停支援', (t) => {
  const { g, w, s, capture, build } = scene(t)
  const rig = build(kits[1])
  const engine = rig.find('engine')
  for (let i = 0; i < 60; i++) w.step()
  capture(4)
  assert.equal(engine.health, 90)
  g.actors[16].body.setTranslation(v(3, 1, 1), true)
  capture(2)
  assert.equal(engine.health, 80)
  g.shop.grip = { rig: s.flag.rig }
  capture(1)
  assert.equal(s.boost, 0)
  assert.equal(engine.health, 80)
})

test('防守过载只拖延敌军夺点，消耗发动机耐久，烧毁后恢复正常推进', (t) => {
  const { g, w, s, f, build, capture } = scene(t)
  const rig = build(kits[1])
  for (let i = 0; i < 60; i++) w.step()
  const engine = rig.find('engine')
  capture(1.3)
  s.owner = 'blue'
  s.control = 1
  g.player.body.setTranslation(v(0, 1, 40), true)
  g.actors[16].body.setTranslation(v(3, 1, 0), true)
  capture(1)
  assert.equal(s.holding, 'blue')
  assert.equal(engine.health, 80)
  assert.equal(g.gear.servicePart(engine), engine)
  const loss = 1 - s.control
  assert.ok(loss > 0)
  capture(8)
  assert.ok(!w.parts.has(engine.id))
  assert.ok(Math.abs(f.works.delayed - 6) < 1e-6)
  const after = s.control
  capture(1)
  assert.equal(s.holding, undefined)
  assert.ok(Math.abs(after - s.control - 3 * loss) < 1e-6)
  assert.equal(s.boost, 0)
  capture(18)
  assert.equal(s.owner, 'red')
})

test('正前方有队友时支援装备落在侧面空地，地雷仍按准星方向放置', (t) => {
  const { g, w } = scene(t)
  g.actors[1].body.setTranslation(v(0, 1, 4.35), true)
  w.step()
  assert.equal(g.gear.place(g, 'mine', 'mine'), false)
  assert.equal(g.gear.place(g, 'fridge', 'fridge'), true)
  const fridge = g.gear.placed[0].part
  assert.ok(Math.abs(fridge.position.x) > 1)
  assert.equal(g.gear.placed.length, 1)
})

test('自由焊接的冰箱能补给，工程兵可修，搬出据点会失去占点加成', (t) => {
  const { g, w, s, capture } = scene(t)
  const fridge = w.make('fridge', v(0, 1.1, 2))
  const engine = w.make('engine', v(0, 1.1, 3.3))
  w.fit(engine, 'tag', v(0, 1, 0), undefined, 'blue')
  w.join(engine, fridge)
  assert.ok(wirePost(fridge))
  assert.equal(fridge.root.health, fridge.root.serviceLimit)
  assert.ok(fridge.root.health > 0)
  g.player.hp = 50
  w.step()
  g.surplus.tick(g)
  assert.ok(g.player.hp > 50)
  capture(1.3)
  assert.equal(s.boost, POST_WEIGHT)
  g.hitObject(fridge.root, 20)
  assert.equal(g.gear.servicePart(fridge.root), fridge.root)
  assert.ok(g.front.works.targets.includes(fridge.root))
  fridge.body.setTranslation(v(0, 1, 40), true)
  capture()
  assert.equal(s.boost, 0)
})

test('哨戒开火依赖雷达与视线，敌兵能分配拆机任务，取下雷达后停火', (t) => {
  const { g, w, build, capture } = scene(t)
  const rig = build(kits[0])
  const sight = rig.find('sight')
  const enemy = g.actors[16]
  enemy.role = 1
  enemy.body.setTranslation(v(0, 1, -6), true)
  w.step()
  capture(1.2)
  g.updateTurrets()
  g.bots.findDevice(g, enemy, Infinity)
  g.time += 7
  g.updateTurrets()
  assert.ok(enemy.hp < 100)
  const target = g.bots.findDevice(g, enemy, Infinity)
  assert.equal(target?.rig, rig)
  assert.equal(g.bots.isDevice(enemy, target), true)
  w.split(sight)
  const hp = enemy.hp
  g.time += 2
  g.updateTurrets()
  assert.equal(enemy.hp, hp)
})

test('拦截装置装好即可吸收敌方炮弹，拆掉磁铁同时失去拦截和据点加成', (t) => {
  const { g, w, s, capture, build } = scene(t)
  const rig = build(kits[2])
  for (let i = 0; i < 60; i++) w.step()
  capture(1.4)
  assert.equal(s.boost, POST_WEIGHT)
  const magnet = rig.find('magnet')
  const pos = magnet.position.add(v(1.5, 0, 0))
  const shell = () => ({ kind: 'trash', team: 'red', vel: v(-10, 0, 0), life: 1, pos: pos.clone() })
  g.shells.push(shell())
  g.surplus.tick(g)
  assert.equal(g.surplus.stopped, 1)
  w.split(magnet)
  capture(3)
  assert.equal(s.boost, 0)
  g.shells.push(shell())
  g.surplus.tick(g)
  assert.equal(g.surplus.stopped, 1)
})

test('有材料缺口时满弹也能回收战场空桶，自动补充不超过初始储量', (t) => {
  const { g, w } = scene(t)
  g.garage.scrap = 23
  g.gear.rounds = g.gear.maxRounds
  const bin = w.make('bin', g.player.pos.add(v(1, 0, 0))).root
  assert.equal(g.gear.recycle(g, bin), true)
  assert.equal(g.garage.scrap, 24)
  assert.equal(g.gear.recycled, 0)
  assert.equal(g.gear.recycle(g, bin), false)
  assert.equal(g.gear.rounds, g.gear.maxRounds)
})

test('金袋落后一单的队伍多派一名拦截员，明确下令的小队仍留守', (t) => {
  const { g, f } = scene(t)
  const bag = f.dispatch
  bag.mode = 'crown'
  bag.carrier = g.actors[18]
  bag.position.copy(ZERO)
  f.focus = f.sectors[2]
  const runners = () => g.actors.filter(a => a.team === 'blue' && bag.running(a))
  bag.selectRunners(g)
  assert.equal(runners().length, 2)
  bag.paid.red = 14
  bag.selectRunners(g)
  assert.equal(runners().length, 3)
  assert.ok(runners().every(a => a.index % 4 !== 3))
  bag.paid.blue = 15
  bag.selectRunners(g)
  assert.equal(runners().length, 2)
})
