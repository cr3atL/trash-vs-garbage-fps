// Reproducible trends only. One player stays at HQ or follows orders with a very simple aim policy.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Game, controls } from '../src/game.ts'
import { Assembly } from '../src/fabrication.ts'
import { kits } from '../src/field.ts'
import { heading, UP, clamp } from '../src/items.ts'

// Pair the exact same route and equipment policy with either fast or slower reactions.
const strategies = ['push', 'gear', 'builder', 'courier', 'rush', 'field']
function buildPost(g, state) {
  const sector = g.front.inside
  if (!sector || sector.moving || sector.posts.blue || sector.owner === 'blue' && !sector.pressured ||
      g.time < state.next || g.garage.scrap < 4 || g.garage.charge < 3 || g.garage.blocked(g)) return
  state.next = g.time + 3
  const plan = kits[state.built % kits.length]
  const draft = new Assembly(g)
  g.garage.frozen = true
  try {
    if (draft.switchTo() || draft.retrofit(plan)) return
    draft.spend(3)
    if (draft.commit()) return
    state.built++
    state.next = g.time + 35
  } finally {
    g.garage.frozen = false
  }
}
function player(g, c, step, policy, attention) {
  const me = g.player
  c.shoot = false
  c.x = c.z = 0
  if (!me.alive) return
  const here = me.pos,
    eye = me.eye
  const bag = g.front.dispatch
  const cautious = policy === 'casual' || policy.startsWith('casual-')
  const strategy = policy === 'casual' ? 'push' : policy.replace(/^casual-/, '')
  const equipped = strategy !== 'push'
  const experimental = ['rush', 'courier'].includes(strategy)
  const support = ['rush', 'builder', 'field'].includes(strategy)
  if (strategy === 'field' && step % 4 === 0) buildPost(g, attention)
  let goal = g.front.destination(g, me, here).sub(here).setY(0)
  if (equipped) {
    const chase = experimental && bag.mode && !bag.isMine(g)
    if (chase) goal = g.front.routes.towards(here, 5, bag.position.clone(), me.index).sub(here).setY(0)
    if (bag.isMine(g) && bag.mode === 'hot' && bag.danger === 'red') goal.set(0, 0, 0)
    if (support && !g.surplus.remaining(g) && step % 4 === 0) g.surplus.call(g, 1 + (g.surplus.count % 2))
    if (step % 24 === 0) g.gear.use(g, 0)
    if (step % 44 === 0) g.gear.use(g, 2)
    if (support && step % 176 === 16) g.manualEvent()
  }
  let nearest = cautious ? 30 : 43,
    aim,
    victim
  for (const enemy of g.actors) {
    if (!enemy.alive || enemy.team === me.team || enemy.shield > 0) continue
    const d = enemy.pos.sub(eye)
    const n = d.length()
    if (n >= nearest || g.gear.obscured(eye, enemy.pos)) continue
    if (g.shop.ray(eye, d.clone().normalize(), n + 0.1, me.body)?.handle !== enemy.collider.handle) continue
    if (cautious && Math.cos(heading(d) - g.yaw) < 0.14) continue
    nearest = n
    victim = enemy
    aim = d
  }
  const dir = aim || goal
  g.yaw = heading(dir) + (aim ? 0.022 * Math.sin(0.74 * step) : 0)
  g.pitch = Math.asin(clamp(dir.y / Math.max(0.01, dir.length()), -1, 1))
  c.shoot = !!aim
  if (cautious) {
    if (attention.id !== victim?.index) {
      attention.id = victim?.index
      attention.ready = step + 2
    }
    const angle = g.yaw - attention.yaw
    attention.yaw += clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.59, 0.59)
    g.yaw = attention.yaw + (aim ? 0.045 * Math.sin(0.93 * step) : 0)
    if (aim) g.pitch += 0.035 * Math.cos(0.74 * step)
    c.shoot = !!aim && attention.ready <= step && Math.cos(angle) > 0.92
  }
  c.sprint = !aim
  const move = goal.applyAxisAngle(UP, -g.yaw).clampLength(0, 1)
  c.x = move.x
  c.z = -move.z
  c.jump = step % 10 === 0
  if (experimental) {
    if (
      bag.isMine(g) &&
      ((bag.mode === 'hot' && bag.remaining(g) <= 3) ||
        (bag.mode === 'express' && here.distanceTo(g.front.sectors[4].point) < 25))
    ) {
      g.yaw = bag.mode === 'hot' ? 0 : heading(g.front.sectors[4].point.sub(here))
      g.pitch = 0.21
      g.grab()
    } else if (!g.grapple.line && g.time >= g.grapple.readyAt && step % 3 === 0) {
      const ray = g.eyeRay(32)
      if (ray && (ray.distance > 9 || ray.part?.kind === 'parcel')) g.grapple.use(g)
    }
  }
}
async function match({ seed, policy }) {
  await R.init()
  let rnd = seed
  Math.random = () => (rnd = (Math.imul(1664525, rnd) + 1013904223) >>> 0) / 4294967296
  const g = new Game('port'),
    f = g.front,
    c = controls()
  const attention = { yaw: g.yaw, built: 0, next: 0 }
  let last = f.sectors.map((s) => s.owner),
    swaps = 0,
    maxParts = 0,
    peak = 0,
    lead = 0,
    turns = 0,
    locked = 0
  try {
    for (let i = 0; i < 36001 && !g.result; i++) {
      if (policy !== 'idle' && i % 15 === 0) player(g, c, i / 15, policy, attention)
      g.tick(c)
      if (i % 60 !== 0) continue
      const now = f.sectors.map((s) => s.owner)
      swaps += now.filter((t, k) => t !== last[k]).length
      last = now
      const delta = f.reserves.blue - f.reserves.red
      if (Math.abs(delta) > 12 && Math.sign(delta) !== lead) {
        if (lead) turns++
        lead = Math.sign(delta)
      }
      if (Math.max(f.held.red, f.held.blue) >= 4) locked++
      maxParts = Math.max(maxParts, g.shop.parts.size)
      peak = Math.max(peak, Math.abs(delta))
      assert.ok(g.actors.every((a) => Number.isFinite(a.pos.lengthSq())))
    }
    assert.ok(g.result)
    return {
      seed,
      policy,
      winner: g.result,
      t: Math.round(g.matchTime),
      gap: Math.round(f.reserves.blue - f.reserves.red),
      swaps,
      maxParts,
      peak: Math.round(peak),
      turns,
      locked,
      kills: g.knockouts,
      deaths: f.losses,
      blueBag: Math.round(f.dispatch.paid.blue),
      redBag: Math.round(f.dispatch.paid.red),
      events: f.dispatch.index,
      pickups: f.dispatch.pickups,
      deliveries: f.dispatch.deliveries,
      orders: g.surplus.count,
      hooks: g.grapple.uses,
      built: attention.built,
      fieldPaid: Math.round(f.works.paid.blue),
      supportSeconds: Math.round(f.works.seconds),
      delayed: Math.round(f.works.delayed),
      reversals: f.works.reversals,
    }
  } finally {
    g.free()
  }
}
if (!isMainThread) {
  parentPort.postMessage(await match(workerData))
} else {
  const n = Math.min(60, Math.max(1, Number(process.argv[2]) || 4))
  const policies = process.argv[3] ? process.argv[3].split(',') : ['idle', 'push', 'rush']
  const valid = new Set(['idle', 'casual', ...strategies, ...strategies.map((p) => 'casual-' + p)])
  assert.ok(
    policies.every((p) => valid.has(p)),
    'Available policies: ' + [...valid].join(', ')
  )
  const jobs = Array.from({ length: n }, (_, i) => 68 + i * 7309).flatMap((seed) =>
    policies.map((policy) => ({ seed, policy }))
  )
  const results = []
  async function next() {
    while (jobs.length) {
      const result = await new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: jobs.shift() })
        w.on('message', resolve)
          .on('error', reject)
          .on('exit', (code) => {
            if (code) reject(new Error('Worker ' + code))
          })
      })
      results.push(result)
      console.log(JSON.stringify(result))
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs.length, 4) }, next))
  for (const policy of policies) {
    const rows = results.filter((r) => r.policy === policy)
    const summary = {
      policy,
      n: rows.length,
      blue: rows.filter((x) => x.winner === 'blue').length,
      shortest: Math.min(...rows.map((x) => x.t)),
      longest: Math.max(...rows.map((x) => x.t)),
    }
    for (const k of [
      't',
      'gap',
      'swaps',
      'maxParts',
      'turns',
      'locked',
      'kills',
      'deaths',
      'blueBag',
      'redBag',
      'events',
      'pickups',
      'deliveries',
      'orders',
      'hooks',
      'built',
      'fieldPaid',
      'supportSeconds',
      'delayed',
      'reversals',
    ])
      summary[k] = Math.round((10 * rows.reduce((s, r) => s + r[k], 0)) / rows.length) / 10
    console.log(JSON.stringify(summary))
  }
}
