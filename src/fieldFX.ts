import * as T from 'three'
import { group, black, cyl, beam, bake, gold, ivory, red } from './art.ts'
import { prop } from './models.ts'
import { v, UP, angle } from './items.ts'
import type { Game } from './game.ts'

// These are all small reusable meshes. No per-delivery texture or geometry allocation.
function parachute() {
  const g = group()
  for (let j = 0; j < 8; j++) {
    const yaw = (j * Math.PI) / 4
    const pos = v(1.75 * Math.cos(yaw), 3.02, 1.75 * Math.sin(yaw))
    beam(g, v(0.62 * pos.x, 0.57, 0.62 * pos.z), pos, 0.016, black)
    const panel = new T.Mesh(
      new T.SphereGeometry(1.79, 6, 6, -yaw, Math.PI / 4, 0, Math.PI * 0.486),
      new T.MeshLambertMaterial({ color: j % 2 ? ivory : 0xff5824, side: T.DoubleSide })
    )
    panel.position.y = 2.98
    panel.scale.y = 0.63
    g.add(panel)
  }
  cyl(g, 0.23, 0.32, 0.15, black, 0, 4.05, 0, 12)
  bake(g)
  return g
}
function plug() {
  const g = group()
  cyl(g, 0.21, 0.13, 0.145, red, 0, 0.025, 0)
  cyl(g, 0.22, 0.22, 0.035, black, 0, 0.113, 0)
  cyl(g, 0.073, 0.05, 0.12, red, 0, -0.1, 0)
  cyl(g, 0.036, 0.036, 0.24, gold, 0, -0.228, 0)
  bake(g)
  return g
}
export class FieldFX {
  private sack?: T.Group
  private chute?: T.Group
  private arc = Array.from({ length: 24 }, () => v())
  private dots = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.09, 0),
    new T.MeshBasicMaterial({ color: 0xffde32, opacity: 0.84, transparent: true, depthWrite: false }),
    this.arc.length
  )
  private spot = new T.Matrix4()
  private tip = plug()
  private cable = new T.Mesh(
    new T.CylinderGeometry(0.018, 0.018, 1, 7),
    new T.MeshBasicMaterial({ color: 0xffcb2d })
  )
  private ring = new T.Mesh(
    new T.RingGeometry(1.03, 1.19, 36),
    new T.MeshBasicMaterial({
      color: 0xffcf12,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
    })
  )
  private beacon = new T.Mesh(
    new T.CylinderGeometry(0.19, 0.55, 3.65, 12, 1, true),
    new T.MeshBasicMaterial({
      color: 0xffbd00,
      transparent: true,
      opacity: 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    })
  )
  private stamp = new T.Mesh(
    new T.RingGeometry(1.98, 2.1, 40),
    new T.MeshBasicMaterial({ color: 0x8dffdb, transparent: true, opacity: 0.86, depthWrite: false })
  )
  private wave = new T.Mesh(
    new T.SphereGeometry(1, 18, 9),
    new T.MeshBasicMaterial({
      color: 0xffdd24,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
  )
  private scene: T.Scene
  constructor(scene: T.Scene) {
    this.scene = scene
    this.ring.rotation.x = this.stamp.rotation.x = -Math.PI / 2
    this.dots.frustumCulled = false
    scene.add(this.dots, this.wave, this.ring, this.beacon, this.stamp, this.cable, this.tip)
  }
  render(g: Game, menu: boolean, camera: T.Camera, aiming: boolean) {
    const wave = g.stunt
    this.wave.visible = !menu && !!wave.seat && g.controlled === wave.seat && g.time < wave.until
    if (this.wave.visible) {
      const time = 1 - (wave.until - g.time) / 0.85
      this.wave.position.copy(wave.seat!.position)
      this.wave.scale.setScalar(Math.min(11, 3 + time * 14))
      this.wave.rotation.y = time * 0.72
      this.wave.material.opacity = 0.38 * (1 - time)
    }
    const parcel = g.front?.dispatch
    const active = !!parcel?.mode && !menu
    this.dots.visible = !!active && !!parcel?.isMine(g) && !aiming && g.cooldown <= 0
    if (this.dots.visible && parcel) {
      const count = parcel.trace(g, this.arc)
      for (let i = 0; i < count; i++) {
        const scale = i === count - 1 ? 1.96 : 0.48 + i * 0.065
        this.dots.setMatrixAt(i, this.spot.makeScale(scale, scale, scale).setPosition(this.arc[i]))
      }
      this.dots.count = count
      this.dots.instanceMatrix.needsUpdate = true
    }
    if (active && !this.sack) {
      this.sack = prop('parcel')
      this.scene.add(this.sack)
    }
    if (this.sack) {
      const carrier = parcel?.carrier
      this.sack.visible = active && !!carrier && (carrier !== g.player || (!!g.driving && g.chase))
      if (this.sack.visible && carrier) {
        const car = carrier === g.player && g.controlled
        const yaw = car ? g.yaw : carrier.yaw
        this.sack.position.copy(parcel!.position)
        this.sack.position.add(
          v(0, car ? (car.kind === 'van' ? 2.95 : 1.8) : 1.66, car ? 0.6 : 0.18).applyQuaternion(angle(yaw))
        )
        this.sack.position.y += Math.cos(g.time * 6) * 0.055
        this.sack.rotation.set(0.03, yaw, Math.sin(g.time * 6) * 0.11)
        this.sack.scale.setScalar(car ? 1.07 : 0.84)
      }
    }
    this.ring.visible = this.beacon.visible = active && !!parcel?.loose
    if (this.ring.visible && parcel) {
      const tone =
        parcel.mode === 'hot' && parcel.remaining(g) <= 7 && Math.cos(g.time * 14) > 0 ? 0xff4a28 : 0xffda19
      this.ring.material.color.set(tone)
      this.beacon.material.color.set(tone)
      this.ring.position.copy(parcel.position).addScaledVector(UP, -0.48)
      this.beacon.position.copy(parcel.position).addScaledVector(UP, 1.84)
      this.ring.scale.setScalar(1 + Math.sin(g.time * 6) * 0.11)
    }
    const last = g.surplus.batches.at(-1)
    this.stamp.visible = !!last && !last.landed && !menu && g.shop.parts.has(last.parts[0].id)
    if (this.chute) this.chute.visible = false
    if (this.stamp.visible && last) {
      const root = last.parts[0]
      this.stamp.position.copy(last.at)
      this.stamp.position.y = 0.08
      this.stamp.scale.setScalar(1 + 0.08 * Math.cos(g.time * 8))
      if (last.drop > 3.3) {
        if (!this.chute) {
          this.chute = parachute()
          this.scene.add(this.chute)
        }
        this.chute.visible = true
        this.chute.position.copy(root.position)
        this.chute.rotation.y = g.yaw * 0.2
        this.chute.scale.y = 0.96 + 0.07 * Math.sin(g.time * 6)
      }
    }
    this.cable.visible = this.tip.visible = !menu && !!g.grapple.line
    const tether = g.grapple.line
    if (tether && !menu) {
      const start = camera.position.clone().add(v(-0.195, -0.171, -0.42).applyQuaternion(camera.quaternion))
      const dir = tether.at.clone().sub(start)
      const dist = dir.length()
      this.cable.position.copy(start).lerp(tether.at, 0.5)
      this.cable.scale.y = dist
      this.cable.quaternion.setFromUnitVectors(UP, dir.normalize())
      this.tip.position.copy(tether.at).addScaledVector(dir, -0.11)
      this.tip.quaternion.copy(this.cable.quaternion)
    }
  }
}
