import type { Vector3 } from 'three'
import type { Fighter, Game } from './game.ts'
import { clamp, heading, STEP, UP, v } from './items.ts'

// A drawn hand can extend outside the collision capsule. Only a real hit counts for aiming.
export function exposed(g: Game, a: Fighter, eye: Vector3, point: Vector3, requireHit = false) {
  if (g.gear.obscured(eye, point)) return false
  const ray = point.clone().sub(eye)
  const distance = ray.length()
  if (distance < 0.001) return false
  const hit = g.shop.ray(eye, ray.divideScalar(distance), distance, g.driving?.body ?? g.player.body)
  return hit ? hit.handle === a.collider.handle : !requireHit
}

// Sample inside the actual capsule, including its rounded ends and the edges of both shoulders.
const samples = [[0, 0.22], [0, 0.64], [-0.28, 0.25], [0.28, 0.25], [0, -0.32],
  [-0.22, 0.59], [0.22, 0.59], [-0.23, -0.45], [0.23, -0.45], [0, -0.73], [0, 0.79]]
const precision = [samples[1], samples[0], ...samples.slice(2)]

function aimPoint(g: Game, a: Fighter, eye: Vector3, pos: Vector3) {
  if (!g.dev.aimbot) {
    const chest = pos.clone().addScaledVector(UP, 0.22)
    return exposed(g, a, eye, chest, true) ? chest : undefined
  }
  const side = v(eye.z - pos.z, 0, pos.x - eye.x).normalize()
  for (const [x, y] of g.gun === 4 ? precision : samples) {
    const point = pos.clone().addScaledVector(UP, y).addScaledVector(side, x)
    if (exposed(g, a, eye, point, true)) return point
  }
}

// Both modes steer the camera. Shots still use the weapon's own trace, recoil and cooldown.
export class PlayerAim {
  settings = { speed: 100, range: 68 }
  cameraFov?: number
  target?: Fighter
  private yieldUntil = 0
  private tracking = 0

  manual(time: number, dx: number, dy: number) {
    if (Math.hypot(dx, dy) > 0.009) this.yieldUntil = time + 0.14
  }

  update(g: Game, shooting: boolean, ads: boolean, touchStrength: number, aspect = 1) {
    const last = this.target
    this.target = undefined
    const smart = g.dev.aimbot
    if ((!smart && !touchStrength) || !(shooting || ads) || !g.moving || g.driving || g.shop.grip ||
        g.garage.frozen || g.time < this.yieldUntil)
      return

    const eye = g.eye, forward = g.direction
    // Match a circle measured as a fraction of the shorter screen axis, even during scope transitions.
    const fov = this.cameraFov ?? (ads ? g.weapon.zoom : 71)
    const fraction = smart ? this.settings.range / 100 : 0.19
    const cone = Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(aspect, 1) * fraction)
    const cutoff = Math.cos(cone)
    let best = Infinity, yaw = 0, pitch = 0
    for (const a of g.actors) {
      if (a.team === g.player.team || !a.alive || a.shield > 0) continue
      const pos = a.pos
      const ray = pos.clone().addScaledVector(UP, 0.22).sub(eye)
      const distance = ray.length()
      if (distance < 0.01 || distance > g.weapon.range) continue
      ray.divideScalar(distance)
      const dot = ray.dot(forward)
      if (dot < cutoff && (!smart || dot < Math.cos(cone + Math.atan2(0.98, distance)))) continue
      // Prefer the current target until a different one is clearly closer to the reticle.
      const bias = a === last ? 0.65 : 1
      if (!smart && (1 - dot) * bias >= best) continue
      const point = aimPoint(g, a, eye, pos)
      if (!point) continue
      ray.copy(point).sub(eye).normalize()
      const alignment = ray.dot(forward)
      const score = (1 - alignment) * bias
      if (alignment < cutoff || score >= best) continue
      if (g.gun === 1 && smart) {
        // Compensate for the soda launcher's upward kick and ballistic drop.
        let flight = distance / 32
        for (let i = 0; i < 4; i++) {
          ray.copy(point).sub(eye).addScaledVector(UP, flight * (g.gravity * (flight + STEP) / 2 - 2.8))
          flight = ray.length() / 32
        }
        if (flight > 2) continue
        ray.normalize()
      }
      best = score
      this.target = a
      yaw = heading(ray)
      pitch = Math.asin(clamp(ray.y, -1, 1))
    }
    if (!this.target) return
    const delta = g.yaw - yaw
    const dx = Math.atan2(Math.sin(delta), Math.cos(delta)), dy = g.pitch - pitch
    this.tracking = last === this.target ? Math.min(1, this.tracking + STEP * 10) : 0.2
    const error = Math.hypot(dx, dy)
    const speed = this.settings.speed / 100
    const pull = smart
      ? this.tracking * Math.min(1 - 0.69 ** speed, (3.4 * STEP * speed) / error)
      : clamp(touchStrength, 0, 1) * Math.min(0.24, (1.8 * STEP) / error)
    g.look(dx * pull, dy * pull)
  }
}
