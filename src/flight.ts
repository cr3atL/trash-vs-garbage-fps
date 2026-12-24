import type { Vector3 } from 'three'
import { angle, clamp, copy, forward, heading, specs, STEP, UP, v } from './items.ts'
import type { Controls } from './game.ts'
import type { Part, Rig, Workshop } from './workshop.ts'

export const CEILING = 14
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// The fitted seat is the pilot's frame of reference even if it isn't the root of the compound.
export function fly(seat: Part, c: Controls, yaw: number, gravity: number, payload = 0) {
  const rig = seat.rig
  const q = seat.rotation
  const facing = heading(forward(q))
  const leftRight = clamp(c.x, -1, 1),
    foreAft = clamp(c.z, -1, 1)
  const up = Number(c.brake || c.jump) - Number(c.sprint)
  const pos = seat.position
  const vel = rig.velocity
  const spin = copy(rig.body.angvel())
  const rotors = rig.count('rotor')
  const weight = rig.mass + payload
  const maxForce = rotors * 8500
  const efficiency = clamp(1.06 - (weight - 60) / (900 * rotors), 0.48, 1)
  const limit = 12.5 * efficiency
  const planar = v(leftRight, 0, -foreAft).clampLength(0, 1).multiplyScalar(limit).applyAxisAngle(UP, yaw)
  const rise = clamp(up * 6.8 * efficiency, -5.4, clamp((CEILING - pos.y) * 3, -5.4, 6.8))
  // Apply a bounded corrective impulse each step. Collisions and knockback are left to Rapier.
  const demand = planar.clone().sub(vel).setY(0).multiplyScalar(4.1).clampLength(0, 25)
  demand.y = clamp(gravity + (rise - vel.y) * 6, -1.4, gravity + 26)
  const capacity = Math.max(0, maxForce - gravity * payload)
  rig.impulse(demand.multiplyScalar(rig.mass).clampLength(0, capacity).multiplyScalar(STEP))
  // The tub banks towards its turn and settles level in a hover.
  const normal = UP.clone().addScaledVector(planar, 0.012).normalize()
  const torque = UP.clone()
    .applyQuaternion(q)
    .cross(normal)
    .multiplyScalar(56 * STEP)
  spin.x = spin.x * 0.78 + torque.x
  spin.z = spin.z * 0.78 + torque.z
  spin.y += (clamp(wrap(yaw - facing) * 5, -3.5, 3.5) - spin.y) * 0.19
  rig.body.setAngvel(spin.clampLength(0, 6), true)
}

const REACH = 15.6
export class Hoist {
  load?: Rig
  target?: Part
  private length = 0
  private behind = 0

  // First take whatever is under the crosshair, then look beneath the hook. Don't select through walls.
  scan(w: Workshop, hook: Part, sight: { at: Vector3; dir: Vector3 }, air: boolean) {
    this.target = undefined
    if (this.load) return
    const point = hook.position,
      rig = hook.rig
    const ray = w.ray(sight.at, sight.dir, REACH + 10, rig.body)
    const inRange = (p: Part) => p.rig !== rig && p.position.distanceToSquared(point) <= REACH * REACH
    if (ray?.part && inRange(ray.part)) {
      this.target = ray.part.rig.root
      return
    }
    let best = Infinity
    const dir = sight.dir.clone().setY(0).normalize()
    for (const other of w.rigs) {
      if (other === rig) continue
      const p = other.seat ?? other.root
      const diff = p.position.sub(point)
      if (diff.lengthSq() > REACH ** 2 || diff.y > 2.5) continue
      const vertical = -diff.y
      diff.y = 0
      const width = Math.min(3.5, specs[p.kind].size.x * 0.5)
      const ahead = diff.dot(dir)
      const range = diff.length()
      const below = range <= width + 2.55 && air
      if (!below && (ahead < 0 || ahead > 10 || range - ahead > 0.5 + width * 0.28)) continue
      const rating = below ? range - width * 0.68 : 4 + range * 0.51 + (range - ahead) * 1.7 - width * 0.35
      if (rating >= best) continue
      const delta = diff.setY(-vertical)
      const obstruction = w.ray(point, delta.clone().normalize(), delta.length() + 0.01, rig.body)
      if (obstruction && obstruction.part?.rig !== other) continue
      this.target = other.root
      best = rating
    }
  }

  latch(hook: Part, air: boolean) {
    const p = this.target
    if (!p || p.rig === hook.rig) return
    if (p.rig.anchored) p.rig.anchor(false)
    this.load = p.rig
    this.target = undefined
    const center = copy(this.load.body.worldCom())
    const radius = Math.max(
      ...this.load.parts.map(
        (item) => item.position.distanceTo(center) + specs[item.kind].size.length() * 0.37
      )
    )
    this.length = clamp(radius + 1.22, 2, 5.7)
    this.behind = air ? 0 : clamp(radius + 2, 3, 7)
    this.load.body.wakeUp()
    return p
  }

  detach(direction?: Vector3) {
    const load = this.load
    this.load = this.target = undefined
    if (!load || !load.body.isValid()) return
    if (direction) {
      const dir = direction.clone().setY(Math.max(-0.22, direction.y)).normalize()
      const impulse = dir.multiplyScalar(clamp(39 - Math.sqrt(load.mass), 17, 37))
      impulse.y += 3.7
      load.body.setLinvel(load.velocity.multiplyScalar(0.51).add(impulse), true)
      load.body.setAngvel(v(-1.8, 1.1, 0.5), true)
    }
    return load
  }

  pull(hook: Part, air: boolean, gravity: number, yaw: number) {
    const load = this.load
    if (!load) return
    if (!load.body.isValid() || load === hook.rig) {
      this.detach()
      return
    }
    const anchor = hook.position
    const center = copy(load.body.worldCom())
    if (center.distanceToSquared(anchor) > (REACH + 5) ** 2) {
      this.detach()
      return
    }
    // A soft winch lets heavy cargo swing and catch against scenery, without teleporting it.
    const room = clamp((anchor.y - this.length - 0.55) / 2, 0, 1)
    const trail = air ? (1 - room) * this.length : this.behind
    const desired = anchor.clone().addScaledVector(forward(angle(yaw)), -trail)
    desired.y = air ? Math.max(0.39, anchor.y - this.length) : Math.max(0.46, anchor.y)
    const gain = air ? 5.9 : 4.8
    const pull = desired.sub(center).multiplyScalar(gain).clampLength(0, 17)
    const goal = pull.addScaledVector(hook.rig.velocity, 0.84)
    const spring = goal.sub(load.velocity).multiplyScalar(6.1)
    if (air) spring.y += gravity
    else spring.y = clamp(spring.y, -0.5, 4.2)
    const impulse = spring
      .clampLength(0, 68)
      .multiplyScalar(load.mass * STEP)
      .clampLength(0, 13400 * STEP)
    load.impulse(impulse)
    const spin = copy(load.body.angvel()).multiplyScalar(0.915)
    const upright = UP.clone()
      .applyQuaternion((load.seat ?? load.root).rotation)
      .cross(UP)
    load.body.setAngvel(spin.addScaledVector(upright, 0.39), true)
    // A sideways drag kicks the cab, especially with a small chassis.
    const reaction = impulse
      .setY(0)
      .multiplyScalar(air ? -0.026 : -0.065)
      .clampLength(0, hook.rig.mass * 0.18)
    hook.rig.impulse(reaction)
  }
}
