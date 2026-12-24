import R from '@dimforge/rapier3d-compat'
import type { Quaternion, Vector3 } from 'three'
import { angle, clamp, copy, forward, isMotor, isSeat, quat, specs, STEP, UP, v, ZERO } from './items.ts'
import type { Kind, Team, XYZ } from './items.ts'

export const PLAYER_GROUP = 0x0002fff7
const NORMAL = 0x0001ffff,
  HELD = 0x0008fffd

export class Part {
  id: number
  kind: Kind
  team?: Team
  health: number
  // Only serviceable parts get a repair limit. A spent mine, drum or detached wreck cannot be recreated.
  serviceLimit = 0
  at: Vector3
  rot: Quaternion
  rig!: Rig
  shape!: R.Collider
  cab?: R.Collider
  bearing?: number
  constructor(id: number, kind: Kind, at: Vector3, rot: Quaternion, team?: Team) {
    this.id = id
    this.kind = kind
    this.team = team
    this.health = specs[kind].hp
    this.at = at
    this.rot = rot
  }
  get name() {
    if (this.kind === 'van' && this.rig.find('cannon')) return '装甲垃圾车'
    if (this.kind === 'van' && this.rig.team === 'red') return '红包车'
    if (this.kind === 'bath' && this.rig.find('rotor')) return '飞天浴缸'
    return specs[this.kind].name
  }
  get position() {
    return this.rig.toWorld(this.at)
  }
  get rotation() {
    return this.rig.rotation.multiply(this.rot)
  }
}

export class Rig {
  body: R.RigidBody
  parts: Part[] = []
  active = false
  anchored = false
  anchor(on: boolean) {
    this.anchored = on
    this.body.lockTranslations(on, true)
    this.body.lockRotations(on, true)
    if (on) {
      this.body.setLinvel(ZERO, true)
      this.body.setAngvel(ZERO, true)
    }
  }
  // The last fitted team plate takes priority. Pulling it off reveals the older marking.
  constructor(body: R.RigidBody) {
    this.body = body
  }
  get root() {
    return this.parts[0]
  }
  get team() {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]
      if (p.kind === 'tag' && p.team) return p.team
    }
    return this.parts.find((p) => p.team)?.team
  }
  get seat() {
    return this.parts.find((p) => isSeat(p.kind))
  }
  get powered() {
    return this.parts.some((p) => isMotor(p.kind))
  }
  get position() {
    return copy(this.body.translation())
  }
  get rotation() {
    return quat(this.body.rotation())
  }
  get velocity() {
    return copy(this.body.linvel())
  }
  get speed() {
    return this.velocity.length()
  }
  get mass() {
    return this.body.mass()
  }
  find(kind: Kind) {
    return this.parts.find((p) => p.kind === kind)
  }
  count(kind: Kind) {
    return this.parts.filter((p) => p.kind === kind).length
  }
  toWorld(p: XYZ) {
    return copy(p).applyQuaternion(this.rotation).add(this.position)
  }
  toLocal(p: XYZ) {
    return copy(p).sub(this.position).applyQuaternion(this.rotation.invert())
  }
  impulse(force: Vector3, point?: Vector3) {
    if (point) this.body.applyImpulseAtPoint(force, point, true)
    else this.body.applyImpulse(force, true)
  }
}

type Grip = {
  rig: Rig
  selected: Part
  pivot: Vector3
  targetQ: Quaternion
  range: number
  minRange: number
  pull?: Part
  candidate?: { part: Part; shift: Vector3 }
  skip?: Rig
  wait: number
}
export type Collision = { h1: number; h2: number }
export type RayHit = { handle: number; at: Vector3; normal: Vector3; distance: number; part?: Part }

function partShape(p: Part) {
  const d = specs[p.kind],
    s = d.size
  let shape: R.ColliderDesc
  if (p.kind === 'parcel') shape = R.ColliderDesc.ball(s.x / 2)
  else if (p.kind === 'magnet') shape = R.ColliderDesc.cylinder(s.y / 2, s.x / 2)
  else if (p.kind === 'wheel') shape = R.ColliderDesc.cylinder(s.x / 2, s.y / 2)
  else if (p.kind === 'drum') shape = R.ColliderDesc.cylinder(s.y / 2, s.x / 2)
  else shape = R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
  const q = p.kind === 'wheel' ? p.rot.clone().multiply(angle(0, 0, Math.PI / 2)) : p.rot
  return shape
    .setMass(d.mass)
    .setRotation(q)
    .setTranslation(p.at.x, p.at.y, p.at.z)
    .setCollisionGroups(NORMAL)
    .setFriction(0.68)
    .setRestitution(p.kind === 'parcel' ? 0.54 : 0.078)
    .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
}

export class Workshop {
  world = new R.World(v(0, -18, 0))
  events = new R.EventQueue(true)
  rigs = new Set<Rig>()
  parts = new Map<number, Part>()
  colliders = new Map<number, Part>()
  grip?: Grip
  private nextId = 1
  private disposeAfterStep: Collision[] = []
  constructor() {
    this.world.timestep = STEP
    this.world.numSolverIterations = 5
  }

  free() {
    this.events.free()
    this.world.free()
    this.parts.clear()
    this.rigs.clear()
    this.colliders.clear()
  }
  fixed(at: Vector3, size: Vector3, q = quat()) {
    return this.world.createCollider(
      R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(at.x, at.y, at.z)
        .setRotation(q)
        .setFriction(0.76)
    )
  }

  private create(at: Vector3, q: Quaternion) {
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y, at.z)
      .setRotation(q)
      .setLinearDamping(0.23)
      .setAngularDamping(1.48)
      .setCcdEnabled(true)
    const rig = new Rig(this.world.createRigidBody(desc))
    this.rigs.add(rig)
    return rig
  }

  make(kind: Kind, at: Vector3, q = quat(), team?: Team) {
    const rig = this.create(at, q)
    this.fit(rig, kind, v(), quat(), team)
    return rig
  }
  fit(rig: Rig, kind: Kind, at: Vector3, rot = quat(), team?: Team) {
    const p = new Part(this.nextId++, kind, at, rot, team)
    this.parts.set(p.id, p)
    this.mount(rig, p)
    this.tune(rig)
    return p
  }
  private mount(rig: Rig, p: Part) {
    p.rig = rig
    p.shape = this.world.createCollider(partShape(p), rig.body)
    this.colliders.set(p.shape.handle, p)
    if (p.kind === 'van') {
      const centre = v(0, 0.954, -0.23).applyQuaternion(p.rot).add(p.at)
      p.cab = this.world.createCollider(
        R.ColliderDesc.cuboid(1.035, 0.445, 0.672)
          .setTranslation(centre.x, centre.y, centre.z)
          .setRotation(p.rot)
          .setMass(0)
          .setCollisionGroups(NORMAL),
        rig.body
      )
      this.colliders.set(p.cab.handle, p)
    }
    rig.parts.push(p)
  }
  private unmount(p: Part) {
    const rig = p.rig
    rig.parts.splice(rig.parts.indexOf(p), 1)
    this.colliders.delete(p.shape.handle)
    if (p.cab) {
      this.colliders.delete(p.cab.handle)
      this.world.removeCollider(p.cab, true)
      p.cab = undefined
    }
    this.world.removeCollider(p.shape, true)
  }
  private tune(rig: Rig) {
    if (!rig.parts.length) {
      if (this.grip?.rig === rig) this.grip = undefined
      this.world.removeRigidBody(rig.body)
      this.rigs.delete(rig)
      return
    }
    const rolling = !!rig.seat || !!rig.find('wheel')
    if (!rig.powered) rig.active = false
    for (const p of rig.parts) {
      p.shape.setFriction(p.kind === 'wheel' ? 0.105 : rolling ? 0.32 : 0.69)
      p.shape.setFrictionCombineRule(
        rolling ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Average
      )
    }
    rig.body.recomputeMassPropertiesFromColliders()
    rig.body.wakeUp()
  }
  erase(p: Part) {
    if (!this.parts.has(p.id)) return
    if (this.grip?.rig === p.rig) this.release(false)
    if (this.grip?.candidate?.part === p) this.grip.candidate = undefined
    this.parts.delete(p.id)
    this.unmount(p)
    this.tune(p.rig)
  }
  remove(rig: Rig) {
    for (const p of [...rig.parts]) this.erase(p)
  }

  // A weld is a compound rigid body. Collider handles may change, part identity never does.
  join(source: Rig, target: Rig, shift = ZERO) {
    if (source === target || !this.rigs.has(source) || !this.rigs.has(target)) return
    const inv = target.rotation.invert()
    const speed = source.velocity
      .multiplyScalar(source.mass)
      .addScaledVector(target.velocity, target.mass)
      .divideScalar(source.mass + target.mass)
      .clampLength(0, 16)
    target.active ||= source.active
    for (const p of [...source.parts]) {
      const nextPos = target.toLocal(p.position.add(shift))
      const nextRot = inv.clone().multiply(p.rotation).normalize()
      this.unmount(p)
      p.at = nextPos
      p.rot = nextRot
      this.mount(target, p)
    }
    this.tune(source)
    this.tune(target)
    target.body.setLinvel(speed, true)
  }
  split(p: Part) {
    const old = p.rig
    if (old.parts.length === 1) return old
    const at = p.position,
      q = p.rotation
    const vel = old.body.velocityAtPoint(at),
      spin = old.body.angvel()
    this.unmount(p)
    p.at = v()
    p.rot = quat()
    const fresh = this.create(at, q)
    this.mount(fresh, p)
    fresh.body.setLinvel(vel, true)
    fresh.body.setAngvel(spin, true)
    this.tune(fresh)
    this.tune(old)
    return fresh
  }

  ray(
    origin: Vector3,
    dir: Vector3,
    range: number,
    ignore?: R.RigidBody,
    filter?: (c: R.Collider) => boolean
  ): RayHit | undefined {
    const line = new R.Ray(origin, dir)
    const result = this.world.castRayAndGetNormal(
      line,
      range,
      true,
      undefined,
      undefined,
      undefined,
      ignore,
      filter
    )
    if (!result) return
    const handle = result.collider.handle
    return {
      handle,
      at: copy(line.pointAt(result.timeOfImpact)),
      normal: copy(result.normal),
      distance: result.timeOfImpact,
      part: this.colliders.get(handle),
    }
  }
  private lift(selected: Part, at: Vector3, range: number, skip?: Rig) {
    const rig = selected.rig
    if (rig.anchored) rig.anchor(false)
    const minRange = clamp(0.95 + specs[rig.root.kind].size.length() * 0.22, 1.3, 3.7)
    this.grip = {
      rig,
      selected,
      pivot: rig.toLocal(at),
      targetQ: rig.rotation,
      range: clamp(range, minRange, 8.5),
      minRange,
      wait: 0,
      skip,
    }
    rig.body.setGravityScale(0, true)
    for (const p of rig.parts) {
      p.shape.setCollisionGroups(HELD)
      p.cab?.setCollisionGroups(HELD)
    }
  }
  grab(hit: RayHit, whole = false) {
    const p = hit.part
    if (!p || this.grip) return
    if (!whole && p !== p.rig.root) {
      // Wait until the hand has actually pulled away. A tap on a wheel cannot dismantle the car.
      this.grip = {
        rig: p.rig,
        selected: p,
        pull: p,
        pivot: p.rig.toLocal(hit.at),
        targetQ: p.rig.rotation,
        range: hit.distance,
        minRange: 1.1,
        wait: 0,
      }
    } else this.lift(p, hit.at, hit.distance)
  }
  turn(dx: number, dy: number, yaw: number) {
    const g = this.grip
    if (!g || g.pull) return
    const across = v(1, 0, 0).applyAxisAngle(UP, yaw)
    g.targetQ.premultiply(quat().setFromAxisAngle(across, dy)).premultiply(angle(dx)).normalize()
  }
  reach(distance: number) {
    const g = this.grip
    if (g) g.range = clamp(g.range + distance, g.minRange, 10)
  }
  detach() {
    const g = this.grip
    if (!g || g.rig.parts.length < 2) return
    const p = g.selected
    const at = g.rig.toWorld(g.pivot)
    // When pulling a base out of a lifted compound the remaining assembly must fall again.
    this.release(false)
    this.split(p)
    this.lift(p, at, g.range, g.rig)
    return p
  }
  moveHand(eye: Vector3, dir: Vector3, exclude?: Rig) {
    const g = this.grip
    if (!g) return
    g.wait += STEP
    const aim = eye.clone().addScaledVector(dir, g.range)
    if (g.pull) {
      if (g.rig.toWorld(g.pivot).distanceTo(aim) > 0.42 || g.wait > 0.48) return this.detach()
      return
    }
    const rig = g.rig
    const err = aim.sub(g.pivot.clone().applyQuaternion(g.targetQ)).sub(rig.position)
    // Critically damped hold. The target follows the selected point instead of the object's centre.
    const rate = clamp(34 - Math.log2(rig.mass + 1) * 1.8, 16, 32)
    const vel = err.multiplyScalar(rate).clampLength(0, 26)
    rig.body.setLinvel(rig.velocity.lerp(vel, 0.65), true)
    const delta = g.targetQ.clone().multiply(rig.rotation.invert()).normalize()
    const spin = v(delta.x, delta.y, delta.z)
      .multiplyScalar((delta.w < 0 ? -1 : 1) * 38)
      .clampLength(0, 16)
    rig.body.setAngvel(spin, true)
    if (g.skip && (g.wait > 0.65 || rig.position.distanceTo(g.skip.position) > 4)) g.skip = undefined
    g.candidate = undefined
    if (g.wait < 0.09) return
    let distance = 0.48
    for (const held of rig.parts) {
      const radius = specs[held.kind].size.length() * 0.5
      const pos = held.position
      for (const p of this.parts.values()) {
        if (p.rig === rig || p.rig === exclude || p.rig === g.skip) continue
        if (pos.distanceToSquared(p.position) > (radius + 0.48 + specs[p.kind].size.length() * 0.5) ** 2)
          continue
        for (const source of held.cab ? [held.shape, held.cab] : [held.shape]) {
          for (const dest of p.cab ? [p.shape, p.cab] : [p.shape]) {
            const contact = source.contactCollider(dest, distance)
            if (contact && contact.distance < distance) {
              distance = contact.distance
              g.candidate = { part: p, shift: copy(contact.normal1).multiplyScalar(contact.distance - 0.008) }
            }
          }
        }
      }
    }
  }
  release(autoJoin = true, throwDir?: Vector3) {
    const g = this.grip
    this.grip = undefined
    if (!g || g.pull) return
    const { rig, candidate } = g
    rig.body.setGravityScale(1, true)
    for (const p of rig.parts) {
      p.shape.setCollisionGroups(NORMAL)
      p.cab?.setCollisionGroups(NORMAL)
    }
    if (throwDir) {
      const speed = clamp(40 - Math.sqrt(rig.mass) * 1.56, 13, 39)
      rig.body.setLinvel(throwDir.clone().multiplyScalar(speed).addScaledVector(UP, 2.6), true)
      rig.body.setAngvel(v(-2.6, 0.8, 0.6).multiplyScalar(Math.min(2, 15 / rig.mass)), true)
    } else if (autoJoin && candidate && this.parts.has(candidate.part.id) && rig !== candidate.part.rig) {
      const name = rig.root.name
      rig.body.setLinvel(ZERO, true)
      this.join(rig, candidate.part.rig, candidate.shift)
      return [name, candidate.part.name]
    } else {
      rig.body.setLinvel(rig.velocity.multiplyScalar(0.35).clampLength(0, 6), true)
    }
  }

  step() {
    this.world.step(this.events)
    const collisions = this.disposeAfterStep
    collisions.length = 0
    this.events.drainCollisionEvents((h1, h2, started) => {
      if (started) collisions.push({ h1, h2 })
    })
    if (this.grip?.skip && !this.rigs.has(this.grip.skip)) this.grip.skip = undefined
    return collisions
  }
}

// Propulsion depends on position, orientation and combined mass. A misplaced motor really does spin the rig.
export function drivePhysics(rig: Rig, throttle: number, steer: number, brake: boolean, driven: boolean) {
  const active = driven || rig.active
  const seat = rig.seat
  if (!active && (!seat || rig.body.isSleeping())) return
  const body = rig.body
  const vel = rig.velocity,
    speed = vel.length()
  if (speed > 39) body.setLinvel(vel.clampLength(0, 39), true)
  const w = copy(body.angvel())
  if (w.lengthSq() > 576) body.setAngvel(w.clampLength(0, 24), true)
  if (active && throttle && !brake) {
    const wheels = rig.count('wheel')
    const traction = seat?.kind === 'van' ? 0.43 + 0.57 * Math.min(1, wheels / 4) : 1
    for (const p of rig.parts) {
      if (!isMotor(p.kind)) continue
      if (p.kind === 'rotor') {
        // Unpiloted rotors lift in their installed direction, even on loose furniture.
        const thrust = UP.clone().applyQuaternion(p.rotation)
        const point = p.position.lerp(copy(body.worldCom()), 0.74)
        if (rig.position.y < 13)
          rig.impulse(thrust.multiplyScalar(Math.min(6400, rig.mass * 32) * STEP), point)
        continue
      }
      const axis = forward(p.rotation)
      const force = p.kind === 'engine' ? (rig.find('cannon') ? 4450 : 2350) : 780
      const amount =
        force * traction * throttle * STEP * (1 - clamp((vel.dot(axis) * Math.sign(throttle)) / 24, 0, 0.97))
      const point = p.position.lerp(copy(body.worldCom()), seat?.kind === 'van' ? 0.84 : 0.18)
      rig.impulse(axis.multiplyScalar(amount), point)
    }
  }
  if (!seat) return
  const basis = seat.rotation
  const up = UP.clone().applyQuaternion(basis)
  const nose = forward(basis).setY(0).normalize()
  const side = v(-nose.z, 0, nose.x)
  const spin = copy(body.angvel())
  if (up.y > 0.12 && seat.position.y < 2.45) {
    const correction = up.cross(UP).multiplyScalar(39 * STEP)
    spin.x = spin.x * 0.85 + correction.x
    spin.z = spin.z * 0.85 + correction.z
    const reverse = vel.dot(nose) < -1 ? -1 : 1
    const turnSpeed = driven ? steer * reverse * (rig.powered ? 1.3 + Math.min(1.05, speed * 0.12) : 0.3) : 0
    spin.y += (turnSpeed - spin.y) * (driven ? 0.205 : 0.09)
    const drag = vel
      .clone()
      .setY(0)
      .multiplyScalar(brake ? 0.21 : !active || !throttle ? 0.031 : 0.002)
    drag.addScaledVector(side, vel.dot(side) * 0.18)
    rig.impulse(drag.multiplyScalar(-rig.mass))
  } else if (driven) spin.y += steer * STEP
  body.setAngvel(spin.clampLength(0, 9), true)
}
