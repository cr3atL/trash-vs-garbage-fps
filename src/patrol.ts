import * as T from 'three'
import { group, iron, line } from './art.ts'
import { prop, worker } from './models.ts'
import { v } from './items.ts'
import type { Game } from './game.ts'
import type { Team } from './items.ts'
import type { Part } from './workshop.ts'

export function pilot(team: Team) {
  const seat = group()
  const f = worker(team)
  seat.add(f.g)
  f.g.position.set(0, 0.5, -0.07)
  f.g.scale.setScalar(0.77)
  f.torso.rotation.x = 0.119
  for (const leg of f.legs) leg.rotation.x = 1.08
  return seat
}
function staged(host: T.Group, parts: Part[]) {
  for (const p of parts) {
    const mesh = prop(p.kind, p.rig.team, p.kind === 'van')
    mesh.position.copy(p.at)
    mesh.quaternion.copy(p.rot)
    mesh.name = p.kind
    host.add(mesh)
  }
}

// Menu vignette using the same tub, functional radio and portable loo as the live map.
// Neither the preview nor the menu clock runs the real match.
export class Patrol {
  readonly root = group()
  private tub = group(this.root)
  private sling = group(this.root, 0, -0.89, 0)
  private cabin = group(this.sling, 0, -3.78, 0)
  private rotor: T.Object3D
  private watchers: ReturnType<typeof worker>[] = []
  private truck = group()
  constructor(arena: T.Group, g: Game) {
    arena.add(this.root, this.truck)
    staged(this.tub, g.site.flyer.rig.parts)
    this.rotor = this.tub.getObjectByName('blades')!
    this.tub.add(pilot('blue'))
    const radio = [...g.shop.parts.values()].find((p) => p.kind === 'booth' && p.rig.team === 'red')!
    staged(this.cabin, radio.rig.parts)
    this.cabin.rotation.y = -0.49
    for (const side of [-1, 1])
      for (const j of [-1, 1]) {
        const pt = v(1.02 * side, -2.36, 0.97 * j).applyQuaternion(this.cabin.quaternion)
        line(this.sling, [0, 0, 0], pt.toArray(), 0.032, iron)
      }
    staged(this.truck, g.site.blue.rig.parts)
    this.truck.position.set(2.58, 0.88, 17.8)
    this.truck.rotation.y = 0.34
    for (const [x, z, team] of [
      [0.35, 14, 'blue'],
      [-4, 17, 'blue'],
      [4.32, 15, 'blue'],
      [-1.7, 11, 'blue'],
      [0.18, -2, 'red'],
      [3.06, -5, 'red'],
      [-4, 1, 'red'],
    ] as const) {
      const soldier = worker(team, this.watchers.length % 4)
      soldier.g.position.set(x, 0.88, z)
      soldier.g.rotation.y = team === 'blue' ? 0.061 : Math.PI - 0.17
      this.watchers.push(soldier)
      arena.add(soldier.g)
    }
  }
  show(visible: boolean, cam: T.PerspectiveCamera, time: number) {
    this.root.visible = this.truck.visible = visible
    for (const f of this.watchers) f.g.visible = visible
    if (!visible) return
    const portrait = cam.aspect < 0.95
    const t = time * 0.94
    const size = Math.tan((cam.fov * Math.PI) / 360)
    const distance = (portrait ? 9.22 : 6.47) / size
    const x = (portrait ? 0.01 : 0.555) * cam.aspect * size * distance
    this.root.position
      .copy(
        v(
          x + (portrait ? 0.22 : 0.56) * Math.sin(t * 0.61),
          size * distance * (portrait ? 0.092 : 0.247) + 0.142 * Math.cos(t * 1.3),
          -distance + 0.273 * Math.cos(t * 0.61)
        ).applyQuaternion(cam.quaternion)
      )
      .add(cam.position)
    this.tub.rotation.set(
      0.06 + 0.019 * Math.cos(t),
      1.57 + 0.116 * Math.sin(t * 0.61),
      0.058 * Math.sin(t * 0.61),
      'YXZ'
    )
    this.rotor.rotation.y = time * 17
    this.sling.rotation.set(
      0.062 * Math.sin(t * 0.87),
      0.135 * Math.sin(0.62 * t),
      -0.123 + 0.107 * Math.cos(1.26 * t)
    )
    this.watchers.forEach((f, i) => {
      f.torso.rotation.y = Math.sin(t * 1.52 + i) * 0.21
      f.torso.rotation.x = 0.053 + 0.03 * Math.sin(t * 2.2 + i)
      f.legs[0].rotation.x = 0.28
      f.legs[1].rotation.x = -0.28
    })
  }
}
