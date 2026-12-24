import R from '@dimforge/rapier3d-compat'
import type { Game } from './game.ts'
import type { Part } from './workshop.ts'
import { angle, UP } from './items.ts'

// The driver carries the cooldown across vehicles. The chair only ejects with an engine fitted.
export class Stunt {
  readyAt = 0
  seat?: Part
  until = 0
  returns = 0
  launches = 0
  private blocked = 0
  canEject(g: Game) {
    return g.controlled?.kind === 'chair' && !g.flying && !!g.driving?.find('engine')
  }
  label(g: Game) {
    if (g.time < this.readyAt) return Math.ceil(this.readyAt - g.time) + 's'
    return this.canEject(g) ? '弹射' : '退货'
  }
  use(g: Game) {
    const seat = g.controlled
    if (!g.front || !g.moving || !seat) return
    if (g.time < this.readyAt) {
      g.notice('还需 ' + Math.ceil(this.readyAt - g.time) + ' 秒')
      return
    }
    const rig = seat.rig
    if ((g.front.vehicle(rig)?.jammedUntil ?? 0) > g.time) {
      g.notice('断电中')
      return
    }
    if (this.canEject(g)) {
      const at = seat.position.addScaledVector(UP, 1.86)
      const blocked =
        g.shop.world.intersectionWithShape(at, angle(), new R.Capsule(0.55, 0.38)) ||
        g.shop.ray(seat.position, UP, 3.6, rig.body)
      if (blocked) {
        g.notice('上面有东西，开到空地再弹射')
        return
      }
      const travel = rig.velocity
        .setY(0)
        .multiplyScalar(0.42)
        .clampLength(0, 7)
        .addScaledVector(g.direction.setY(0).normalize(), 13)
        .setY(g.gravity < 10 ? 9 : 15)
      g.leave()
      g.player.body.setTranslation(at, true)
      g.player.body.setLinvel(travel, true)
      g.player.knock = 0.68
      g.player.shield = Math.min(0.23, g.player.shield)
      rig.impulse(travel.clone().multiplyScalar(-0.28 * rig.mass), seat.position)
      this.readyAt = g.time + 11
      this.launches++
      g.emit({ type: 'jump', at, text: '老板先走一步！' })
      g.emit({ type: 'spark', at: seat.position, tint: 0xffca1e, value: 3 })
      return
    }
    this.readyAt = g.time + 13
    this.seat = seat
    this.until = g.time + 0.85
    this.blocked = 0
    g.emit({ type: 'horn', at: seat.position, text: '拒收！' })
    // The wave also bats light debris and the parcel away. It never launches people or welded contraptions.
    const center = seat.position
    for (const part of g.shop.rigs) {
      if (
        part === rig ||
        part.parts.length !== 1 ||
        part.seat ||
        part.anchored ||
        part.mass >= 44 ||
        part === g.hoist.load
      )
        continue
      const delta = part.position.sub(center),
        d = delta.length()
      if (d > 9 || d < 0.01) continue
      const hit = g.shop.ray(center, delta.clone().normalize(), d, rig.body)
      if (hit && hit.part?.rig !== part) continue
      const parcel = part.root.kind === 'parcel'
      if (parcel) g.front.dispatch.lastTeam = 'blue'
      const impulse = delta
        .setY(0)
        .normalize()
        .multiplyScalar(parcel ? 22 : 17 - d)
        .addScaledVector(UP, parcel ? 6.2 : 4.5)
      part.body.setLinvel(impulse, true)
    }
    this.tick(g)
  }
  tick(g: Game) {
    if (!this.seat) return
    if (
      g.time >= this.until ||
      this.seat !== g.controlled ||
      (g.front?.vehicle(g.driving)?.jammedUntil ?? 0) > g.time
    ) {
      this.seat = undefined
      return
    }
    const pos = this.seat.position,
      rig = this.seat.rig
    for (const s of g.shells) {
      if (this.blocked >= 2) break
      if ((s.team ?? s.owner?.team) !== 'red' || s.kind === 'smoke') continue
      const d = s.pos.clone().sub(pos)
      if (d.lengthSq() > 11 ** 2 || d.dot(s.vel) >= 0) continue
      if (g.shop.ray(pos, d.clone().normalize(), d.length(), rig.body, (c) => !g.byHandle.has(c.handle)))
        continue
      const from =
        s.vehicle && g.shop.rigs.has(s.vehicle)
          ? (s.vehicle.find('cannon')?.position ?? s.vehicle.position)
          : s.owner?.pos
      const aim = from ? from.sub(s.pos) : s.vel.clone().negate()
      const speed = Math.max(26, s.vel.length()),
        distance = aim.length()
      s.vel.copy(aim).normalize().multiplyScalar(speed)
      s.vel.y += ((Math.min(65, distance) * g.gravity) / (2 * speed)) * (s.kind === 'rocket' ? 0.08 : 1)
      s.owner = g.player
      s.vehicle = rig
      s.team = 'blue'
      s.life = Math.max(1.8, s.life)
      s.split = true
      this.returns++
      this.blocked++
      g.emit({ type: 'ricochet', at: pos, end: s.pos.clone(), tint: 0xffea26, text: '原路退回！' })
      g.emit({ type: 'spark', at: s.pos.clone(), tint: 0xffea26, value: 2 })
    }
  }
}
