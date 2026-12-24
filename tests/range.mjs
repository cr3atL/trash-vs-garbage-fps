// Compare identical sight lines between builds. Normal target selection and raycasts remain active.
// Only damage is disabled so the target can repeat the same run for every shooter.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game } from '../src/game.ts'
import { v, STEP, ZERO } from '../src/items.ts'
await R.init()
const g = new Game('port')
const dummy = g.player
const shooters = g.actors.filter((a) => a.team === 'red')

function run(distance, speed) {
  let shots = 0,
    hits = 0
  const delays = []
  for (const a of shooters) {
    const start = g.time
    for (const b of [dummy, a]) {
      b.body.setEnabled(true)
      b.hp = 100
      b.shield = 0
    }
    a.losUpdate = a.knock = a.shootCooldown = a.yaw = 0
    let fired = false
    g.emit = (e) => {
      if (e.type !== 'fire') return
      if (!fired) delays.push(g.time - start)
      fired = true
      shots++
    }
    g.strike = (hit) => {
      if (hit.handle === dummy.collider.handle) hits++
    }
    for (let i = 0; i < 14 / STEP; i++) {
      // Above the port terrain. The target changes direction once per second.
      const x = speed * (Math.abs(1 - ((i / 60) % 2)) - 0.5)
      a.body.setTranslation(v(0, 17, distance), true)
      a.body.setLinvel(ZERO, true)
      dummy.body.setTranslation(v(x, 17, 0), true)
      dummy.body.setLinvel(ZERO, true)
      g.shop.step()
      a.shootCooldown = Math.max(0, a.shootCooldown - STEP)
      g.think(a)
      g.time += STEP
    }
    a.hp = 0
    a.target = a.mountedTarget = undefined
    a.body.setEnabled(false)
    g.bots.observe(g, a)
  }
  assert.equal(delays.length, shooters.length)
  assert.ok(shots > 0 && hits <= shots)
  return {
    distance,
    speed,
    shots,
    hits,
    percent: Math.round((hits * 1000) / shots) / 10,
    firstShotMs: Math.round((delays.reduce((a, b) => a + b, 0) * 1000) / delays.length),
  }
}
try {
  g.time = g.matchTime = 10
  for (const a of g.actors) {
    a.hp = 0
    a.body.setEnabled(false)
  }
  const data = [8, 15, 25, 39].flatMap((d) => [run(d, 0), run(d, 6)])
  console.table(data)
} finally {
  g.free()
}
