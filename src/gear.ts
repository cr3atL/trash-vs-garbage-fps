import R from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import type { Fighter, Game } from './game.ts'
import { angle, forward, specs, STEP, TINT, UP, v, ZERO } from './items.ts'
import type { Kind } from './items.ts'
import type { Part } from './workshop.ts'
import { HQ } from './port.ts'
import { RESERVES } from './front.ts'
import type { Machine } from './front.ts'
import { canAssist } from './squad.ts'
import { gunFor, preset, sameKit, slots, tools, weapons } from './arsenal.ts'
import type { Kit, Tool } from './arsenal.ts'

export type Cloud = { at: Vector3; until: number; radius: number }
type Placement = { part: Part; tool: Tool; until: number }
const pieces: Partial<Record<Tool, Kind>> = {
  spring: 'spring',
  sofa: 'sofa',
  camera: 'camera',
  mine: 'mine',
  fridge: 'fridge',
  beacon: 'spawn',
}
const down = v(0, -1, 0)

export class Gear {
  active = preset(0)
  queued?: Kit
  readyAt: Partial<Record<Tool, number>> = {}
  lastUse?: { tool: Tool; start: number }
  placed: Placement[] = []
  spotted = new Map<Fighter, number>()
  tracked = new Map<Machine, number>()
  smoke: Cloud[] = []
  repairs = 0
  revives = 0
  scans = 0
  supplies = 0
  rounds: number = weapons[2].ammo * 3
  recycled = 0
  rushing = 0
  private update = 0
  private issued = 0
  private served = new Map<number, number>()
  private hops = new Map<number, number>()
  private spot<T extends Fighter | Machine>(g: Game, marks: Map<T, number>, a: T, length: number) {
    const until = marks.get(a) ?? 0
    if (until <= g.time) this.scans++
    marks.set(a, Math.max(g.time + length, until))
  }
  private covered(at: Vector3) {
    return this.smoke.some((c) => c.at.distanceToSquared(at) <= c.radius ** 2)
  }
  private survey(g: Game, source: Part, a: Fighter | Machine) {
    const machine = 'seat' in a
    const pos = machine ? a.seat.position : a.pos
    const at = source.position
    const dir = pos.clone().sub(at)
    if (dir.lengthSq() > 36 ** 2 || this.covered(pos) || this.obscured(at, pos)) return
    const distance = dir.length()
    const hit = g.shop.ray(
      at,
      dir.normalize(),
      distance + 0.1,
      source.rig.body,
      (c) => !g.byHandle.has(c.handle)
    )
    if (hit && !(machine && hit.part?.rig === a.seat.rig)) return
    if (machine) this.spot(g, this.tracked, a, 2.1)
    else this.spot(g, this.spotted, a, 2.1)
  }
  get activeSlots() {
    return slots(this.active)
  }
  get maxRounds() {
    return gunFor(this.active).ammo * 3
  }
  private topUp(g: Game) {
    g.clips = weapons.map((_, i) => gunFor(this.active, i).ammo)
  }
  recycle(g: Game, part: Part) {
    const a = g.player
    if (
      !a.alive ||
      g.driving ||
      g.shop.grip ||
      part.rig === g.hoist.load ||
      part.rig.parts.length > 1 ||
      part.kind !== 'bin'
    )
      return false
    const scrap = g.garage.scrap < 24
    if ((!scrap && this.rounds >= this.maxRounds) || part.position.distanceToSquared(a.pos) > 2.6 ** 2) return false
    const amount = Math.min(this.maxRounds - this.rounds, gunFor(this.active).ammo)
    this.rounds += amount
    if (amount) this.recycled++
    if (scrap) g.garage.scrap++
    const reward = [amount ? '弹药 +' + amount : '', scrap ? '废铁 +1' : ''].filter(Boolean).join(' · ')
    g.emit({ type: 'swap', text: '回收空桶 · ' + reward, at: part.position })
    return true
  }
  remaining(g: Game, tool: Tool) {
    if (g.dev.instant) return 0
    return Math.max(0, (this.readyAt[tool] ?? 0) - g.time)
  }
  atSupply(g: Game) {
    if (!g.front || !g.player.alive || g.driving || g.shop.grip) return false
    const pos = g.player.pos
    return (
      pos.distanceToSquared(HQ) < 19 ** 2 ||
      g.front.sectors.some((s) => s.owner === 'blue' && !s.moving && !s.pressured && s.contains(pos))
    )
  }
  issue(g: Game, kit: Kit) {
    this.active = { ...kit, mods: [...kit.mods] }
    this.queued = undefined
    this.lastUse = undefined
    g.gun = kit.primary
    this.rounds = this.maxRounds
    g.reloading = 0
    g.cooldown = 0.14
    this.topUp(g)
    this.rushing = 0
  }
  choose(g: Game, kit: Kit) {
    if (sameKit(this.active, kit)) {
      this.queued = undefined
      return
    }
    if (this.atSupply(g)) {
      this.issue(g, kit)
      g.emit({ type: 'swap', text: '已换装 · ' + g.weapon.name })
    } else {
      this.queued = { ...kit, mods: [...kit.mods] }
      g.notice('下次部署时换装')
    }
  }
  // Smoke occludes the whole sight segment, not just the target endpoint.
  obscured(a: Vector3, b: Vector3) {
    if (!this.smoke.length) return false
    const ray = b.clone().sub(a),
      len = Math.max(0.0001, ray.lengthSq())
    if (len < 7) return false
    for (const cloud of this.smoke) {
      const t = Math.max(0, Math.min(1, cloud.at.clone().sub(a).dot(ray) / len))
      if (a.clone().addScaledVector(ray, t).distanceToSquared(cloud.at) < cloud.radius ** 2) return true
    }
    return false
  }
  private place(g: Game, tool: Tool, kind: Kind) {
    const size = specs[kind].size
    const origin = g.eye
    const rotation = angle(g.yaw)
    // Keep deliberate mine placement on-axis. Try either shoulder for a blocked support device.
    const locations = [[2.65, 0], [1.86, 0], [3.56, 0]]
    if (kind !== 'mine') locations.push([2.65, 0.53], [2.65, -0.53], [3.56, 0.82], [3.56, -0.82])
    for (const [distance, turn] of locations) {
      const forwardDir = forward(angle(g.yaw + turn))
      const start = origin.clone().addScaledVector(forwardDir, distance)
      if (g.shop.ray(origin, forwardDir, distance, g.player.body)) continue
      const hit = g.shop.ray(start, down, 3.67, g.player.body)
      if (!hit || hit.normal.y < 0.76 || g.byHandle.has(hit.handle)) continue
      const at = hit.at.addScaledVector(UP, size.y * 0.5 + 0.061)
      const free = !g.shop.world.intersectionWithShape(
        at,
        rotation,
        new R.Cuboid(size.x * 0.5, size.y * 0.5, size.z * 0.5)
      )
      if (!free) continue
      const rig = g.shop.make(kind, at, rotation, 'blue')
      if (!rig.root.health) rig.root.health = kind === 'sofa' ? 250 : 145
      if (kind === 'spawn') rig.root.health = 115
      if (kind !== 'mine') rig.root.serviceLimit = rig.root.health
      this.placed.push({ tool, part: rig.root, until: g.time + (kind === 'spawn' ? 180 : 52) })
      // One radio/camera or two pieces of other gear can be maintained at a time.
      // Fabricated copies have no class deployment timer and do not occupy a loadout slot.
      const previous = this.placed.filter((p) => p.tool === tool && Number.isFinite(p.until) && g.shop.parts.has(p.part.id))
      if (previous.length > (kind === 'spawn' || kind === 'camera' ? 1 : 2)) previous[0].until = g.time
      g.emit({ type: 'join', at, text: tools[tool].name + ' 已部署' })
      return true
    }
    g.notice('前面放不下，换块空地')
    return false
  }
  servicePart(aim?: Part) {
    if (!aim || aim.rig.team !== 'blue') return
    const damaged = (p: Part) => p.health > 0 && p.health < p.serviceLimit
    if (damaged(aim)) return aim
    return aim.rig.parts.find(damaged)
  }
  private used(g: Game, tool: Tool) {
    this.readyAt[tool] = g.time + tools[tool].cool
    this.lastUse = { tool, start: g.time }
  }
  use(g: Game, index: number) {
    const f = g.front
    if (!f || !g.moving || g.driving || g.shop.grip) return
    const tool = this.activeSlots[index]
    if (!tool) return
    const spec = tools[tool]
    const left = this.remaining(g, tool)
    if (left > 0) {
      g.notice(spec.name + '　' + Math.ceil(left) + ' 秒')
      return
    }
    const piece = pieces[tool]
    if (piece) {
      if (!this.place(g, tool, piece)) return
    } else if (tool === 'rush') {
      this.rushing = g.time + 8
      g.emit({ type: 'event' })
    } else if (tool === 'revive') {
      const a = this.closestAlly(g)
      if (!a) {
        g.notice('15 米内没有能搭电的队友')
        return
      }
      this.reviveInPlace(g, a)

      this.revives++
      g.emit({ type: 'respawn', at: a.pos, text: '搭电成功 · ' + a.name + ' 归队' })
    } else if (tool === 'tape' || tool === 'emp') {
      const repair = tool === 'tape'
      if (repair && f.rebuildBridge(g)) {
        this.repairs++
        this.used(g, tool)
        return
      }
      const ray = g.eyeRay(repair ? 12 : 94)
      const m = f.vehicle(ray?.part?.rig)
      if (repair && ray?.part && (!m || (m.hp === m.max && m.jammedUntil <= g.time))) {
        const part = this.servicePart(ray.part)
        if (part) {
          const added = Math.min(95, part.serviceLimit - part.health)
          part.health += added
          this.repairs++
          this.used(g, tool)
          g.emit({ type: 'join', at: part.position, text: '抢修 · ' + part.name + ' +' + Math.ceil(added) })
          g.emit({ type: 'spark', at: part.position, tint: TINT.blue, value: 2 })
          return
        }
        if (ray.part.rig.team === 'blue' && ray.part.rig.parts.some((p) => p.serviceLimit > 0)) {
          g.notice('连个划痕都没有')
          return
        }
      }
      if (!m || m.seat.rig.team !== (repair ? 'blue' : 'red')) {
        g.notice(repair ? '对准 12 米内的蓝方载具或设施' : '对准敌方载具')
        return
      }
      if (repair) {
        if (m.hp === m.max && m.jammedUntil <= g.time) {
          g.notice('连个划痕都没有')
          return
        }
        m.disabled = 0
        m.jammedUntil = 0
        m.hp = Math.min(m.max, m.hp + 215)
        this.repairs++
      } else {
        if (!m.hp) {
          g.notice('目标已经瘫痪')
          return
        }
        m.jammedUntil = g.time + 7
      }
      g.emit({
        type: 'join',
        at: m.seat.position,
        text: repair ? '修好了 · ' + m.seat.name : '断电 7 秒 · ' + m.seat.name,
      })
      g.emit({ type: 'spark', at: ray!.at, tint: TINT.blue, value: 2 })
    } else {
      g.launch(tool === 'rocket' ? 'rocket' : tool === 'smoke' ? 'smoke' : 'bag')
    }
    this.used(g, tool)
  }
  closestAlly(g: Game) {
    let best = 15,
      ally: Fighter | undefined
    for (const a of g.actors) {
      if (a === g.player || a.team !== 'blue' || a.cargo || !a.respawn) continue
      const d = a.pos.distanceTo(g.player.pos)
      if (d < best && canAssist(g, g.player, a, a.pos, 15.1)) {
        best = d
        ally = a
      }
    }
    return ally
  }
  tick(g: Game, aiming: boolean) {
    const f = g.front
    if (!f) return
    for (let j = this.smoke.length - 1; j >= 0; j--) {
      const c = this.smoke[j]
      c.radius = Math.min(7.4, c.radius + STEP * 9)
      if (g.time >= c.until) this.smoke.splice(j, 1)
    }
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const p = this.placed[i]
      if (!g.shop.parts.has(p.part.id)) {
        this.placed.splice(i, 1)
        continue
      }
      if (p.until <= g.time) {
        if (p.part.rig !== g.driving && p.part.rig !== g.shop.grip?.rig && p.part.rig !== g.hoist.load) {
          g.shop.erase(p.part)
          this.placed.splice(i, 1)
        }
        continue
      }
      if (p.tool !== 'spring' || p.part.rig.find('engine')) continue
      const at = p.part.position
      for (const a of g.actors) {
        if (!a.alive || (g.driving && a === g.player) || (this.hops.get(a.index) ?? 0) > g.time) continue
        const d = a.pos.sub(at)
        if (d.y < 0.65 || d.y > 1.48 || d.x * d.x + d.z * d.z > 1.75 || a.body.linvel().y > 1) continue
        const velocity = a.body.linvel()
        a.body.setLinvel(v(velocity.x, 15.6, velocity.z), true)
        a.knock = 0.17
        this.hops.set(a.index, g.time + 1.4)
        g.emit({ type: 'jump', at: a.pos })
      }
    }
    if (g.time < this.update) return
    this.update = g.time + 0.18
    for (const [a, end] of this.spotted)
      if (end < g.time || !a.alive || this.covered(a.pos)) this.spotted.delete(a)
    for (const [m, end] of this.tracked)
      if (end < g.time || !m.hp || m.seat.rig.team !== 'red' || this.covered(m.seat.position))
        this.tracked.delete(m)
    if (aiming && this.active.role === 3 && g.moving && !g.driving) {
      const h = g.eyeRay(180)
      const a = h && g.byHandle.get(h.handle)
      if (a?.alive && a.team === 'red' && !this.covered(a.pos) && !this.obscured(g.eye, a.eye))
        this.spot(g, this.spotted, a, 6.5)
      const m = f.vehicle(h?.part?.rig)
      if (
        m?.hp &&
        m.seat.rig.team === 'red' &&
        !this.covered(m.seat.position) &&
        !this.obscured(g.eye, m.seat.position)
      )
        this.spot(g, this.tracked, m, 6.5)
    }
    for (const p of this.placed) {
      if (!g.shop.parts.has(p.part.id)) continue
      const at = p.part.position
      if (p.tool === 'camera') {
        for (const a of g.actors) if (a.team === 'red' && a.alive) this.survey(g, p.part, a)
        for (const m of f.machines) if (m.hp && m.seat.rig.team === 'red') this.survey(g, p.part, m)
      } else if (p.tool === 'mine') {
        if (
          f.machines.some(
            (m) => m.hp && m.seat.rig.team === 'red' && m.seat.position.distanceToSquared(at) < 4.15 ** 2
          )
        ) {
          g.shop.erase(p.part)
          g.explode(at, g.player, 7.4, 2)
        }
      } else if (p.tool === 'fridge') {
        this.resupply(g, at, p.part.rig.team ?? 'blue')
      }
    }
    if (this.atSupply(g)) this.rounds = this.maxRounds
    if (this.queued && this.atSupply(g)) {
      this.issue(g, this.queued)
      g.emit({ type: 'swap', text: '已换装 · ' + g.weapon.name })
    }
  }
  resupply(g: Game, at: Vector3, team: 'blue' | 'red') {
    for (const a of g.actors) {
      if (
        a.team !== team ||
        !a.alive ||
        (a === g.player && g.driving) ||
        a.pos.distanceToSquared(at) > 8.5 ** 2 ||
        (this.served.get(a.index) ?? 0) > g.time
      )
        continue
      const to = a.pos.sub(at),
        dist = to.length()
      if (
        dist > 0.4 &&
        g.shop.ray(
          at,
          to.normalize(),
          dist,
          undefined,
          (c) => !g.byHandle.has(c.handle) && !g.shop.colliders.has(c.handle)
        )
      )
        continue
      this.served.set(a.index, g.time + 0.16)
      if (team === 'blue' && a.hp < 100 && a !== g.player && this.issued < g.time) {
        this.supplies++
        this.issued = g.time + 2
      }
      a.hp = Math.min(100, a.hp + 4)
      if (a === g.player) {
        this.rounds = this.maxRounds
        if (!g.reloading && !g.cooldown) this.topUp(g)
        for (const id of this.activeSlots)
          if (id !== 'fridge' && this.remaining(g, id) > 0) this.readyAt[id]! -= 0.32
      }
    }
  }
  // Revivals return the same fighter and collider to the place they fell.
  reviveInPlace(g: Game, a: Fighter) {
    if (a.alive || !a.respawn || a.cargo) return
    const pos = a.pos
    if (g.front) g.front.reserves[a.team] = Math.min(RESERVES, g.front.reserves[a.team] + 1)
    a.body.setTranslation(g.safePoint(pos, 0.48, a.body, Math.max(1, pos.y + 0.16), g.time), true)
    a.body.setLinvel(ZERO, true)
    a.body.setEnabled(true)
    a.respawn = a.knock = 0
    a.hp = 100
    a.target = a.mountedTarget = undefined
    a.shield = 1.46
  }
}
