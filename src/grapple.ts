import type { Vector3 } from 'three'
import type { Game } from './game.ts'
import type { Part, Rig } from './workshop.ts'
import { clamp, copy, UP, v } from './items.ts'

type Link = {
  at: Vector3
  part?: Part
  local?: Vector3
  end: number
  kind: 'zip' | 'reel' | 'yank'
  rig?: Rig
}
// The cup sticks to the surface that was actually hit, including a turning truck.
export class Grapple {
  line?: Link
  readyAt = 0
  uses = 0
  interceptions = 0
  private protected?: Rig
  private safeUntil = 0
  immune(rig: Rig, t: number) {
    return rig === this.protected && t < this.safeUntil
  }
  use(g: Game) {
    if (!g.front || !g.moving || g.driving || g.shop.grip) return
    if (this.line) {
      this.line = undefined
      return
    }
    const left = this.readyAt - g.time
    if (left > 0) {
      g.notice('皮搋飞索 · ' + Math.ceil(left) + ' 秒')
      return
    }
    const bag = g.front.dispatch
    const limit = bag.isMine(g) ? 23 : 39
    let hit = g.eyeRay(limit)
    // Give the plunger a little width against scenery. Snatching a runner always needs a direct hit.
    if (!hit) {
      const right = g.direction.cross(UP).normalize()
      for (const direction of [right, right.clone().negate(), UP, UP.clone().negate()]) {
        const ray = g.direction.addScaledVector(direction, 0.057).normalize()
        const nearby = g.shop.ray(g.eye, ray, limit, g.player.body)
        if (
          !nearby ||
          nearby.distance < 1.7 ||
          g.byHandle.has(nearby.handle) ||
          (nearby.normal.y > 0.94 && !nearby.part)
        )
          continue
        if (!hit || nearby.distance < hit.distance) hit = nearby
      }
    }
    if (!hit || hit.distance < 1.7) {
      g.notice('瞄准 ' + limit + ' 米内的墙、车或散件')
      return
    }
    const target = g.byHandle.get(hit.handle)
    const rig = hit.part?.rig
    if (target) {
      if (target.team === 'blue' || target.shield > 0 || !target.alive || hit.distance > 22) {
        g.notice('只能拉近 22 米内未受保护的敌兵')
        return
      }
      const steal = bag.carrier === target
      if (steal) {
        bag.release(g, false)
        this.interceptions++
      }
      const impulse = g.player.pos
        .sub(target.pos)
        .setY(0)
        .normalize()
        .multiplyScalar(13)
        .addScaledVector(UP, 5.1)
      target.knock = 0.33
      target.body.setLinvel(impulse, true)
      this.line = { at: hit.at, kind: 'yank', end: g.time + 0.18 }
      g.notice(steal ? '当场截胡 · 金袋掉了' : '过来吧你！')
    } else {
      const reel = !!rig && !rig.anchored && !rig.seat && rig.mass < 55 && rig.parts.length === 1
      this.line = {
        kind: reel ? 'reel' : 'zip',
        at: hit.at,
        part: hit.part,
        local: rig?.toLocal(hit.at),
        end: g.time + Math.min(2.05, hit.distance / 19 + 0.5),
        rig,
      }
      if (reel) {
        this.protected = rig
        this.safeUntil = g.time + 2.6
      }
    }
    this.readyAt = g.time + (target ? 8 : 5.5)
    this.uses++
    g.emit({ type: 'pull', at: hit.at })
  }
  cancel() {
    this.line = undefined
  }
  tick(g: Game) {
    const l = this.line
    if (!l) return
    const r = l.rig
    if (
      !g.moving ||
      g.shop.grip ||
      g.driving ||
      g.time >= l.end ||
      (r && (!g.shop.rigs.has(r) || l.part?.rig !== r || !g.shop.parts.has(l.part.id)))
    )
      return this.cancel()
    if (l.kind === 'yank') return
    if (r && l.local) l.at = r.toWorld(l.local)
    const dir = l.at.clone().sub(g.eye),
      distance = dir.length()
    if (distance > 46) return this.cancel()
    const reel = l.kind === 'reel' && r
    if (distance < (reel ? 2.3 : 1.32)) {
      if (reel) r.body.setLinvel(v(), true)
      else {
        const vel = copy(g.player.body.linvel()).clampLength(0, 9.5)
        if (dir.y > -0.45) vel.y = Math.max(vel.y, 4.8)
        g.player.body.setLinvel(vel, true)
      }
      return this.cancel()
    }
    dir.normalize()
    // Break the cable when a corner, a vehicle, or a new barricade cuts across it.
    const obstruction = g.shop.ray(
      g.eye,
      dir,
      Math.max(0.01, distance - 0.34),
      g.player.body,
      (c) => !g.byHandle.has(c.handle)
    )
    if (obstruction && (!r || obstruction.part?.rig !== r)) return this.cancel()
    if (reel) {
      if (r.parts.length !== 1 || r.anchored) return this.cancel()
      this.safeUntil = g.time + 0.6
      const speed = clamp((distance - 1.2) * 5, 4, 27)
      r.body.setLinvel(r.velocity.lerp(dir.multiplyScalar(-speed).addScaledVector(UP, 1.4), 0.31), true)
      r.body.setAngvel(copy(r.body.angvel()).multiplyScalar(0.7), true)
      return
    }
    const a = g.player
    const speed = clamp(distance * 4, 9, 27)
    const target = dir.multiplyScalar(speed)
    if (target.y > -6) target.y += distance > 5 ? 3.3 : 1.65
    const delta = target.sub(copy(a.body.linvel())).multiplyScalar(0.26).clampLength(0, 5.2)
    a.knock = Math.max(a.knock, 0.049)
    a.body.applyImpulse(delta.multiplyScalar(a.body.mass()), true)
  }
}
