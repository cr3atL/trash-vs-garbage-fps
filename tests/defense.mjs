// Place one object at C. Test both leaving the scene and staying in the line of fire.
// Crossfire and moving vehicles remain active throughout the observation window.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls } from '../src/game.ts'
import { v, ZERO } from '../src/items.ts'
import { preset } from '../src/arsenal.ts'
import { plans } from '../src/surplus.ts'
await R.init()
const format = (n) => Math.round(n * 10) / 10
function sample(wave, id, stay) {
  const random = Math.random
  const g = new Game('port'),
    f = g.front,
    w = g.shop,
    a = g.player,
    c = controls()
  const at = [12, 23, 41][wave],
    x = [-5, 0, 6][wave]
  let seed = 68 + wave * 7309
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  try {
    for (let i = 0; i < at * 60; i++) g.tick(c)
    const home = a.pos
    a.body.setTranslation(g.safePoint(v(x, 1, 7), 0, a.body), true)
    a.body.setLinvel(ZERO, true)
    g.yaw = g.pitch = 0
    w.step()
    let device, root
    if (id < 3) {
      g.gear.issue(g, preset(id === 0 ? 2 : 3))
      g.gear.use(g, id === 2 ? 1 : 0)
      device = root = g.gear.placed.at(-1)?.part
    } else {
      g.surplus.offer = [id]
      if (!g.surplus.call(g, 0)) {
        const parts = g.surplus.batches[0].parts
        root = parts[0]
        device = parts.find((p) => p.kind === (id === 3 ? 'sight' : 'camera'))
      }
    }
    if (!device) return { at, id, skipped: '落点被占用' }
    const label = id < 3 ? device.name : plans[id].name
    const full = device.health
    if (!stay) a.body.setTranslation(home, true)
    a.body.setLinvel(ZERO, true)
    const row = {
      at,
      label,
      hpAt5: full,
      firstHit: null,
      firstTargeted: null,
      attackers: 0,
      survived: true,
      lifetime: 26,
    }
    for (let i = 0; i < 26 * 60; i++) {
      g.tick(c)
      if (i % 6 === 0) {
        // Count actual targets independently of the AI's assignment map.
        const directed = g.actors.filter((b) => b.alive && b.mountedTarget?.rig === device.rig).length
        if (directed && row.firstTargeted === null) row.firstTargeted = format(i / 60)
        row.attackers = Math.max(row.attackers, directed)
      }
      if (i === 299) row.hpAt5 = format(device.health)
      if (row.firstHit === null && device.health < full) row.firstHit = format(i / 60)
      if (!w.parts.has(device.id) || !w.parts.has(root.id) || !device.rig.team) {
        row.lifetime = format(i / 60)
        row.survived = false
        break
      }
    }
    assert.ok(row.attackers <= 1)
    assert.ok(row.firstTargeted === null || row.firstTargeted >= 5)
    assert.ok(f.sectors.length === 5)
    return row
  } finally {
    Math.random = random
    g.free()
  }
}
for (const stay of [false, true]) {
  console.log(stay ? '布设后留在原地' : '布设后退出火线')
  const data = Array.from({ length: 15 }, (_, i) => sample(Math.floor(i / 5), i % 5, stay))
  console.table(data)
  assert.equal(data.filter((r) => r.skipped).length, 0, '所有测试点都应能部署')
  assert.ok(
    data.some((r) => r.attackers === 1),
    '至少有一次部署引起了主动攻击'
  )
  console.log(
    '有效部署',
    data.filter((r) => !r.skipped).length,
    '存续 26 秒',
    data.filter((r) => r.survived).length,
    '前 5 秒受击',
    data.filter((r) => r.firstHit !== null && r.firstHit < 5).length
  )
}
