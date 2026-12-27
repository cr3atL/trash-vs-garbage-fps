import type { Vector3 } from 'three'
import type { Fighter, Game } from './game.ts'
import type { Part, Rig } from './workshop.ts'
import { v } from './items.ts'

// A bot observes the target periodically. Quick changes in direction can beat the last observation.
type Sight = { target: Fighter | Part; seen: Vector3; readyAt: number; burst: number }
type Device = { part: Part; since: number }
export class BotAim {
  private sights = new WeakMap<Fighter | Part, Sight>()
  private devices: Device[] = []
  private placed = new WeakMap<Part, number>()
  private next = 0
  private crews = new Map<Rig, Fighter>()
  private scan(g: Game) {
    if (this.next > g.time) return
    this.next = g.time + 0.35
    this.devices.length = 0
    for (const [rig, a] of this.crews)
      if (!a.alive || a.mountedTarget?.rig !== rig || !g.shop.rigs.has(rig)) this.crews.delete(rig)
    const known = (part: Part) => {
      if (!part.health || !g.shop.parts.has(part.id)) return
      const r = part.rig
      const moving = r === g.shop.grip?.rig || r === g.hoist.load || r === g.driving || r.speed > 2.8
      if (moving || !this.placed.has(part)) this.placed.set(part, g.time)
      if (!moving && r.team) this.devices.push({ part, since: this.placed.get(part)! })
    }
    for (const b of g.surplus.batches) {
      if (!b.landed) continue
      for (const p of b.parts) {
        if (
          (p.kind === 'sight' && p.rig.find('turret')) ||
          (p.kind === 'camera' && p.rig.find('magnet')) ||
          p.kind === 'spawn' ||
          (p.kind === 'fridge' && p.rig.find('engine'))
        )
          known(p)
      }
    }
    for (const p of g.gear.placed) if (['spawn', 'camera', 'fridge'].includes(p.part.kind)) known(p.part)
    for (const p of g.front!.works.targets) if (g.shop.parts.has(p.id)) known(p)
  }
  // Dismantling a device is a side job for a single nearby opponent, never an order to the whole team.
  findDevice(g: Game, a: Fighter, score: number) {
    this.scan(g)
    let chosen: Part | undefined
    for (const { part, since } of this.devices) {
      if (!g.shop.parts.has(part.id)) continue
      const rig = part.rig
      if (
        !rig.team ||
        rig.team === a.team ||
        rig === g.driving ||
        rig === g.shop.grip?.rig ||
        rig === g.hoist.load
      )
        continue
      const sentry = part.kind === 'sight'
      if (!sentry && a.role !== 1) continue
      const assigned = this.crews.get(rig)
      if (assigned && assigned !== a && assigned.alive && assigned.mountedTarget?.rig === rig) continue
      if (g.time - since < 5 + (a.index % 4) * 0.53) continue
      const aim = part.position
      const d = aim.clone().sub(a.eye),
        dist = d.length()
      const rank = dist + (sentry ? 5 : 11)
      if (rank >= score || dist > (a.role === 1 ? 29 : 18) || g.gear.obscured(a.eye, aim)) continue
      const hit = g.shop.ray(a.eye, d.normalize(), dist + 0.12, a.body)
      if (hit?.part?.rig !== rig) continue
      score = rank
      chosen = part
    }
    if (chosen) this.crews.set(chosen.rig, a)
    return chosen
  }
  observe(g: Game, a: Fighter) {
    const target = a.target ?? a.mountedTarget
    if (!target) {
      this.sights.delete(a)
      return
    }
    const seen = a.target?.pos ?? a.mountedTarget!.position
    const prev = this.sights.get(a)
    if (prev?.target === target) {
      prev.seen = seen
      return
    }
    const device = a.mountedTarget && this.isDevice(a, a.mountedTarget)
    const delay = device ? 0.7 + (a.index % 5) * 0.12 : 0.14 + (a.index % 4) * 0.057
    this.sights.set(a, { target, seen, readyAt: g.time + delay, burst: 0 })
  }
  isDevice(a: Fighter, p: Part) {
    return this.crews.get(p.rig) === a
  }
  aim(g: Game, a: Fighter, at: Vector3) {
    const s = this.sights.get(a)
    if (!s || g.time < s.readyAt) return
    const part = a.mountedTarget
    const device = !!part && this.isDevice(a, part)
    if (
      device &&
      (part.rig.team === a.team ||
        part.rig === g.shop.grip?.rig ||
        part.rig === g.hoist.load ||
        part.rig === g.driving)
    )
      return
    const d = at.distanceTo(a.eye),
      t = g.time * 14.71 + a.index * 31
    const moving = Math.min(1, Math.hypot(a.body.linvel().x, a.body.linvel().z) / 6)
    const spotted = a.target && g.gear.spotted.has(a.target)
    const spread = device ? 0.37 + d * 0.034 : d * (spotted ? 0.021 : 0.029) + moving * 0.05
    const point = at.clone().lerp(s.seen, device ? 0.68 : 0.32)
    if (device) {
      s.burst++
      if (s.burst % 2 === 0) s.readyAt = g.time + 1.8 + (a.index % 3) * 0.29
    }
    return point.add(
      v(Math.sin(t) * spread, (device ? 0 : 0.1) + Math.cos(t * 2.1) * spread, Math.cos(t) * spread)
    )
  }
  // The first sighting turns the barrel. Only a later clear sighting can fire.
  track(g: Game, gun: Part, target: Fighter | Part | undefined, at?: Vector3) {
    if (!target || !at) {
      this.sights.delete(gun)
      return
    }
    let s = this.sights.get(gun)
    if (s?.target !== target) {
      s = { target, seen: at.clone(), readyAt: g.time + 0.37 + (gun.id % 5) * 0.055, burst: 0 }
      this.sights.set(gun, s)
      return
    }
    if (s.readyAt > g.time) return
    const p = at.clone().add(s.seen.clone().sub(at).multiplyScalar(0.25).clampLength(0, 1.12))
    s.seen = at.clone()
    s.readyAt = g.time
    const n = gun.id * 3.7 + g.time * 5.37,
      d = 0.09 + p.distanceTo(gun.position) * 0.029
    return p.add(v(Math.sin(n) * d, Math.cos(n * 1.43) * d, Math.sin(n * 2.3) * d))
  }
}
