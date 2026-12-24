import * as T from 'three'
import { angle, clamp, copy, forward, isMotor, specs, UP, v } from './items.ts'
import { textures } from './art.ts'
import { FieldFX } from './fieldFX.ts'
import { gunModel, prop, worker } from './models.ts'
import { accessory, payload, scrapWeapon } from './scrap.ts'
import { fitted, primaries } from './arsenal.ts'
import { ToolPose } from './toolModels.ts'
import { harbour } from './harbour.ts'
import { Patrol, pilot } from './patrol.ts'
import { colors } from './front.ts'
import { inRiver } from './port.ts'
import { neighbourhood } from './street.ts'
import type { Controls, Effect, Game } from './game.ts'
import type { Part } from './workshop.ts'

function lights(g: T.Scene) {
  const sun = new T.DirectionalLight(0xffedc6, 2.45)
  sun.position.set(23, 40, 17)
  g.add(sun, new T.HemisphereLight(0xe2f1ff, 0xffd5ad, 1.82))
  return sun
}

const rayZ = v(0, 0, 1)
const cube = new T.BoxGeometry()
const smokeShape = new T.IcosahedronGeometry(0.5, 0)

const mats = new Map<number, T.MeshBasicMaterial>()
function glow(color: number) {
  if (!mats.has(color)) mats.set(color, new T.MeshBasicMaterial({ color }))
  return mats.get(color)!
}
type Particle = {
  obj: T.Mesh
  elapsed: number
  life: number
  velocity: T.Vector3
  length: number
  gravity: number
  fade: boolean
}

export class View {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  private field = new FieldFX(this.scene)
  camera = new T.PerspectiveCamera(65, 1, 0.041, 165)
  hands = new T.Scene()
  private action = new ToolPose(this.hands)
  handCam = new T.PerspectiveCamera(57, 1, 0.037, 8)
  weapons = [gunModel(), gunModel(true), ...primaries.map((id) => scrapWeapon(id))]
  private fittings = new Map<number, T.Group>()
  private patrol?: Patrol
  private pilots = new Map<Part, T.Group>()
  private yard?: T.Group
  private port?: T.Group
  private active?: T.Group
  private sea?: (t: number) => void
  private zones: {
    ring: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>
    flag: T.Mesh<T.BoxGeometry, T.MeshLambertMaterial>
  }[] = []
  private crews = new Map<number, ReturnType<typeof worker>>()
  parts = new Map<Part, T.Group>()
  movers = new Map<Part, T.Mesh>()
  fighters: ReturnType<typeof worker>[] = []
  particles: Particle[] = []
  private projectiles = new Map<Game['shells'][number], T.Group>()
  private fogBanks: T.Group[] = []
  private waste: { obj: T.Group; velocity: T.Vector3; life: number; gravity: number }[] = []
  anchor = new T.Group()
  selection = new T.LineSegments(
    new T.EdgesGeometry(cube),
    new T.LineBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.85, depthTest: false })
  )
  handLine = new T.Mesh(cube, glow(0x68f8ff))
  flash = new T.Mesh(smokeShape, glow(0xffdb46))
  shadows = new T.Group()
  private stamps = new Map<T.Object3D, T.Mesh>()
  private decal = new T.MeshBasicMaterial({
    color: 0x100d08,
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
  })
  private disc = new T.CircleGeometry(1, 14)
  private t = 0
  private sway = 0
  private kick = 0
  private weight = 0
  private aimed = 0
  private shake = 0
  private prevYaw = 0
  private lag = 0
  private bob = 0
  private parked = false
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private resScale = 1
  private sun: T.DirectionalLight
  private shown = new Map<Part, string>()
  constructor(canvas: HTMLCanvasElement) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    }))
    renderer.autoClear = false
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    this.scene.background = new T.Color(0x8bc2f6)
    this.scene.fog = new T.Fog(0xcfe0e5, 27, 101)
    const sun = (this.sun = lights(this.scene))
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
    sun.shadow.camera.left = -43
    sun.shadow.camera.right = 43
    sun.shadow.camera.top = 43
    sun.shadow.camera.bottom = -43
    sun.shadow.camera.far = 112
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.00022
    sun.shadow.normalBias = 0.043
    sun.shadow.radius = 2
    this.scene.add(this.shadows, this.selection, this.handLine, sun.target)
    this.selection.renderOrder = 20
    this.selection.visible = this.handLine.visible = false
    const h = lights(this.hands)
    h.position.set(-2, 4, 0.5)
    this.hands.add(this.anchor, this.flash)
    this.anchor.add(...this.weapons)
    this.anchor.scale.setScalar(0.82)
    this.resize()
  }
  async load() {
    const sky = await textures()
    await document.fonts.load('72px Smiley').catch(() => {})
    this.scene.background = sky
    this.scene.backgroundRotation.y = 0.725
    this.scene.backgroundIntensity = 1.08
  }
  private arena(game: Game) {
    if (game.front && !this.port) {
      this.port = new T.Group()
      this.sea = harbour(this.port)
      this.patrol = new Patrol(this.port, game)
      this.scene.add(this.port)
      for (const s of game.front.sectors) {
        const ring = new T.Mesh(
          new T.RingGeometry(s.radius - 0.18, s.radius, 68),
          new T.MeshBasicMaterial({ color: 0xddddcc, transparent: true, opacity: 0.73, depthWrite: false })
        )
        ring.rotation.x = -Math.PI * 0.5
        const flag = new T.Mesh(cube, new T.MeshLambertMaterial({ color: 0xe7e3ce }))
        flag.scale.set(2.21, 1.13, 0.057)
        this.port.add(ring, flag)
        this.zones.push({ ring, flag })
      }
    } else if (!game.front && !this.yard) {
      this.yard = new T.Group()
      neighbourhood(this.yard)
      this.scene.add(this.yard)
    }
    const current = (game.front ? this.port : this.yard)!
    if (this.active !== current) {
      if (this.active) this.active.visible = false
      this.active = current
      current.visible = true
      this.camera.far = game.front ? 432 : 165
      this.scene.fog = game.front ? new T.Fog(0xc2d6dc, 43, 252) : new T.Fog(0xcfe0e5, 27, 101)
      this.sun.shadow.needsUpdate = true
      this.renderer.shadowMap.needsUpdate = true
    }
    const center = this.sun.target.position
    if (game.front) {
      this.sea?.(this.t)
      const pos = this.camera.position
      const facing = this.camera.getWorldDirection(v()).multiplyScalar(16)
      center.set(Math.round((pos.x + facing.x) / 4) * 4, 0, Math.round((pos.z + facing.z) / 4) * 4)
      for (const s of game.front.sectors) {
        const { flag, ring } = this.zones[s.id]
        const at = s.point
        const tone = colors[s.owner ?? 'neutral']
        ring.visible = !s.moving
        ring.position.copy(at).setY(0.052)
        ring.material.color.set(tone)
        flag.material.color.set(tone)
        flag.quaternion.copy(s.flag.rotation)
        flag.rotateY(0.41 + Math.sin(this.t * 2.74 + at.x) * 0.15)
        flag.position
          .copy(at)
          .add(v(0.479, 2.83, 0.151).applyQuaternion(s.flag.rotation))
          .add(v(1.12, 0, 0).applyQuaternion(flag.quaternion))
      }
    } else center.set(0, 0, 0)
    this.sun.position.copy(center).add(v(23, 40, 17))
  }
  resize(scale = this.resScale) {
    this.resScale = scale
    const canvas = this.renderer.domElement
    const w = canvas.clientWidth || innerWidth,
      h = canvas.clientHeight || innerHeight
    const cap = matchMedia('(pointer: coarse)').matches ? 1.5 : 1.65
    this.renderer.setPixelRatio(Math.min(cap, devicePixelRatio, Math.sqrt(2400000 / (w * h))) * scale)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = this.handCam.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.handCam.updateProjectionMatrix()
  }
  quality(low: boolean) {
    this.renderer.shadowMap.enabled = !low
    this.renderer.shadowMap.needsUpdate = true
    this.sun.castShadow = !low
    this.resize(low ? 0.78 : 1)
  }
  private shadow(obj: T.Object3D, p: T.Vector3, w: number, d: number, turn: number) {
    let m = this.stamps.get(obj)
    if (!m) {
      m = new T.Mesh(this.disc, this.decal)
      this.stamps.set(obj, m)
      this.shadows.add(m)
    }
    m.visible = obj.visible && p.y < 4.5 && !(this.port?.visible && inRiver(p.x, p.z, true))
    m.rotation.set(-Math.PI / 2, turn, 0, 'YXZ')
    m.position.set(p.x, 0.029, p.z)
    const scale = clamp(1 - (p.y - 1) * 0.16, 0.4, 1)
    m.scale.set(w * scale, d * scale, 1)
    return m
  }
  private discard(g: T.Group) {
    this.scene.remove(g)
    const m = this.stamps.get(g)
    if (m) {
      this.shadows.remove(m)
      this.stamps.delete(g)
    }
  }
  clear() {
    for (const g of this.parts.values()) this.discard(g)
    this.parts.clear()
    this.shown.clear()
    for (const m of this.movers.values()) this.scene.remove(m)
    this.movers.clear()
    for (const pilot of this.pilots.values()) this.scene.remove(pilot)
    this.pilots.clear()
    // Both arenas share a pool of articulated models, split by uniform.
    for (const f of this.fighters) {
      f.g.visible = false
      const stamp = this.stamps.get(f.g)
      if (stamp) stamp.visible = false
    }
    this.fighters = []
    for (const p of this.particles) this.scene.remove(p.obj)
    this.particles = []
    for (const p of this.waste) this.scene.remove(p.obj)
    this.waste = []
    for (const p of this.projectiles.values()) this.scene.remove(p)
    this.projectiles.clear()
    this.shake = this.kick = this.weight = this.lag = this.aimed = 0
  }

  project(at: T.Vector3) {
    const local = at.clone().applyMatrix4(this.camera.matrixWorldInverse)
    const pos = at.clone().project(this.camera)
    return { x: pos.x, y: pos.y, behind: local.z > -0.02, dist: local.length(), left: local.x < 0 }
  }

  private renderEntities(game: Game, dt: number, menu: boolean) {
    const { scene } = this
    for (const [p, o] of this.parts) {
      if (!game.shop.parts.has(p.id)) {
        this.discard(o)
        this.parts.delete(p)
        this.shown.delete(p)
        const m = this.movers.get(p)
        if (m) {
          scene.remove(m)
          this.movers.delete(p)
        }
      }
    }
    for (const p of game.shop.parts.values()) {
      let o = this.parts.get(p)
      const team = p.kind === 'tag' ? p.team : p.rig.team
      if (!o || (team ?? '') !== this.shown.get(p)) {
        if (o) this.discard(o)
        o = prop(p.kind, team, !!game.front && p.kind === 'van')
        this.parts.set(p, o)
        this.shown.set(p, team ?? '')
        scene.add(o)
      }
      const pos = p.position
      o.position.copy(pos)
      o.quaternion.copy(p.rotation)
      const weapon = p.kind === 'turret' || p.kind === 'cannon'
      o.visible = !(
        p.rig === game.driving &&
        !game.chase &&
        (weapon || p.kind === 'sight' || p.kind === 'rotor')
      )
      if (p.kind === 'rotor' && (p.rig.active || p.rig === game.driving || game.front?.isDriving(p.rig)))
        o.children[o.children.length - 1].rotation.y += dt * 23
      if (p.kind === 'wheel' || p.kind === 'fan') {
        o.userData.spin ??= 0
        if (p.kind === 'wheel' && p.rig.seat)
          o.userData.spin += p.rig.velocity.dot(forward(p.rig.seat.rotation)) * dt * 1.94
        if (p.kind === 'fan' && (p.rig.active || p.rig === game.driving)) o.userData.spin += dt * 14
        if (p.kind === 'wheel') o.rotateX(-o.userData.spin)
        else o.rotateZ(o.userData.spin)
      }
      if (weapon && p.rig === game.driving) {
        o.quaternion.copy(angle(game.yaw, clamp(game.pitch, -0.4, 0.7)))
      } else if (
        p.bearing !== undefined &&
        p.rig !== game.shop.grip?.rig &&
        (p.kind === 'guard' || (weapon && (p.rig.find('sight') || game.front?.isDriving(p.rig))))
      ) {
        const last = o.userData.aim as T.Quaternion | undefined
        if (game.front) {
          const aim = last ?? p.rotation
          aim.rotateTowards(angle(p.bearing), dt * 6.7)
          o.userData.aim = aim
          o.quaternion.copy(aim)
        } else o.quaternion.copy(angle(p.bearing))
      }
      if (p === p.rig.root && p.kind !== 'plate' && p.kind !== 'wall' && p.kind !== 'deck') {
        const sz = specs[p.kind].size
        const dir = forward(p.rotation)
        this.shadow(o, pos, 0.645 * sz.x, 0.647 * sz.z, Math.atan2(dir.x, dir.z))
      } else {
        const m = this.stamps.get(o)
        if (m) m.visible = false
      }
      if (isMotor(p.kind)) {
        const running =
          p.rig.active ||
          (p.rig === game.driving && p.rig.speed > 0.87) ||
          (game.redDriving && p.rig === game.site.red.rig) ||
          !!game.front?.isDriving(p.rig)
        let flame = this.movers.get(p)
        if (!flame) {
          flame = new T.Mesh(smokeShape, glow(0xffac1b))
          this.movers.set(p, flame)
          scene.add(flame)
        }
        flame.visible = running && p.kind === 'engine'
        if (flame.visible) {
          const dir = forward(p.rotation).negate()
          flame.position.copy(pos).addScaledVector(dir, 1)
          flame.quaternion.copy(p.rotation)
          flame.scale.set(0.52, 0.52, 0.97 + Math.sin(this.t * 37) * 0.24)
        }
      }
    }
    for (const model of this.pilots.values()) model.visible = false
    for (const p of game.shop.parts.values()) {
      if (
        p.kind !== 'bath' ||
        !p.rig.find('rotor') ||
        !((p === game.controlled && game.chase) || game.front?.isDriving(p.rig))
      )
        continue
      let rider = this.pilots.get(p)
      if (!rider) {
        rider = pilot(p.rig.team ?? 'blue')
        this.scene.add(rider)
        this.pilots.set(p, rider)
      }
      rider.visible = true
      rider.position.copy(p.position)
      rider.quaternion.copy(p.rotation)
    }
    if (game.front)
      for (const m of game.front.machines) {
        if (m.hp < m.max * 0.29 && Math.random() < dt * (m.hp > 0 ? 3 : 7)) {
          const at = m.seat.position.add(v(0.14, 0.86, 0.4))
          this.puff(
            at,
            m.hp ? 0x7a7c77 : 0x4a4542,
            0.6 + Math.random() * 0.69,
            v(0.74, 1.77 + Math.random(), 0.21),
            2.56
          )
          if (!m.hp && Math.random() < 0.48) this.puff(at, 0xff8c0c, 0.63, v(0.1, 2.3, 0), 0.42)
        }
      }

    for (let i = 1; i < game.actors.length; i++) {
      const a = game.actors[i]
      const slot = game.front ? i : -i
      let model = this.crews.get(slot)
      if (!model) {
        model = worker(a.team, a.role)
        this.crews.set(slot, model)
        scene.add(model.g)
      }
      this.fighters[i - 1] = model
      const { g, torso, legs } = model
      g.visible = a.alive
      const pos = a.pos
      g.position.copy(pos)
      g.rotation.y = a.yaw
      const amount = menu ? 0.2 : Math.min(1, copy(a.body.linvel()).setY(0).length() * 0.33)
      const phase = Math.sin(this.t * 10.4 + i * 8)
      for (let j = 0; j < 2; j++) legs[j].rotation.x = 0.66 * amount * (j ? phase : -phase)
      const helping = game.front?.aid.target(a)
      torso.rotation.x = a.flash > 0 ? 0.4 : helping ? -0.59 : -0.06 * amount
      torso.rotation.z = phase * 0.087 * amount
      torso.position.y =
        Math.abs(phase) * amount * 0.074 + Math.sin(this.t * 2.7 + i) * 0.015 - (helping ? 0.19 : 0)
      this.shadow(g, pos, 0.593, 0.396, a.yaw)
    }
    for (const [s, obj] of this.projectiles) {
      if (!game.shells.includes(s)) {
        scene.remove(obj)
        this.projectiles.delete(s)
      }
    }
    for (const s of game.shells) {
      let obj = this.projectiles.get(s)
      if (!obj) {
        obj = payload(s.kind)
        this.projectiles.set(s, obj)
        scene.add(obj)
      }
      obj.position.copy(s.pos)
      obj.quaternion.setFromUnitVectors(v(0, 0, -1), s.vel.clone().normalize())
      if (s.kind !== 'rocket') obj.rotateX(this.t * 9)
      if (Math.random() < 0.58)
        this.puff(
          s.pos,
          s.kind === 'rocket' ? 0xccccbc : s.kind === 'soda' ? 0xffec91 : 0x9ba16b,
          s.kind === 'rocket' ? 0.42 : 0.14,
          v(0, 0.5),
          0.31
        )
    }
    for (let i = 0; i < game.gear.smoke.length; i++) {
      const cloud = game.gear.smoke[i]
      let bank = this.fogBanks[i]
      if (!bank) {
        bank = new T.Group()
        for (let n = 0; n < 14; n++) {
          const fog = new T.Mesh(
            smokeShape,
            new T.MeshLambertMaterial({
              color: n % 3 === 2 ? 0xb7babb : 0xcdd0ca,
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
              side: T.DoubleSide,
            })
          )
          fog.scale.setScalar(0.97 + (n % 3) * 0.2)
          fog.position.set(Math.sin(2.4 * n) * 0.61, Math.sin(n) * 0.315, Math.cos(2.4 * n) * 0.61)
          bank.add(fog)
        }
        this.fogBanks.push(bank)
        scene.add(bank)
      }
      bank.visible = true
      bank.position.copy(cloud.at)
      bank.scale.setScalar(cloud.radius)
      bank.rotation.y = this.t * 0.15
      for (const puff of bank.children as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[])
        puff.material.opacity = 0.76 * clamp(cloud.until - game.time, 0, 1)
    }
    for (let i = game.gear.smoke.length; i < this.fogBanks.length; i++) this.fogBanks[i].visible = false
  }

  private puff(pos: T.Vector3, tint: number, size: number, speed: T.Vector3, life: number, gravity = 0) {
    if (this.particles.length >= 150) return
    const obj = new T.Mesh(gravity ? cube : smokeShape, glow(tint))
    obj.position.copy(pos)
    obj.scale.setScalar(size)
    this.scene.add(obj)
    this.particles.push({ obj, life, velocity: speed, elapsed: 0, gravity, length: size, fade: true })
  }
  private segment(m: T.Mesh, start: T.Vector3, end: T.Vector3, thickness: number) {
    const vec = end.clone().sub(start)
    m.position.copy(start).lerp(end, 0.5)
    m.scale.set(thickness, thickness, vec.length())
    m.quaternion.setFromUnitVectors(rayZ, vec.normalize())
  }
  effect(e: Effect, game: Game) {
    if (e.type === 'fire' || e.type === 'ricochet') {
      if (e.type === 'fire' && e.value !== 0) {
        this.kick = e.value === 4 ? 0.61 : e.value === 7 ? 0.46 : e.value === 1 ? 0.71 : 1
        this.shake += e.value === 4 ? 0.004 : e.value === 2 ? 0.027 : 0.012
      }
      if (e.at && e.end) {
        const line = new T.Mesh(cube, glow(e.tint ?? 0xffdd39))
        const start = e.at.clone()
        if (e.value === 1 || (e.value && e.value >= 4)) {
          start
            .addScaledVector(game.direction, 1.18)
            .add(v(0.181 * (1 - this.aimed), -0.165, 0).applyQuaternion(angle(game.yaw, game.pitch)))
          if (e.value >= 4 && e.value <= 7) {
            const kind = e.value === 4 ? 'can' : e.value === 5 ? 'cap' : e.value === 6 ? 'brick' : 'cell'
            const delta = e.end.clone().sub(start)
            const travel = clamp(delta.length() / 117, 0.062, 0.34)
            const obj = payload(kind)
            obj.position.copy(start)
            this.scene.add(obj)
            this.waste.push({ obj, life: travel, velocity: delta.divideScalar(travel), gravity: 0 })
          }
        } else if (!e.value) start.lerp(e.end, Math.min(0.48, 1 / Math.max(1, start.distanceTo(e.end))))
        this.segment(
          line,
          start,
          e.end,
          e.value === 5 ? 0.008 : e.value === 4 || e.value === 7 ? 0.013 : e.value ? 0.038 : 0.019
        )
        this.scene.add(line)
        this.particles.push({
          obj: line,
          elapsed: 0,
          life: e.value === 4 ? 0.041 : e.value ? 0.068 : 0.073,
          length: 0,
          velocity: v(),
          gravity: 0,
          fade: false,
        })
      }
    }
    if (e.type === 'hurt') this.shake = 0.04
    if (!e.at) return
    const explosion = e.type === 'boom'
    if (explosion && e.value && e.at.distanceToSquared(this.camera.position) < 66 ** 2) {
      for (let i = 0; i < 10; i++) {
        const obj = payload(i % 3 === 0 ? 'can' : i % 3 === 1 ? 'cap' : 'cell')
        obj.position.copy(e.at)
        obj.scale.multiplyScalar(1.6)
        this.scene.add(obj)
        this.waste.push({
          obj,
          life: 0.84 + Math.random() * 0.38,
          velocity: v(Math.random() - 0.5, Math.random() * 0.55 + 0.23, Math.random() - 0.5).multiplyScalar(
            12
          ),
          gravity: 18,
        })
      }
    }
    if (explosion || e.type === 'spark' || e.type === 'pull') {
      if (explosion) {
        this.shake += clamp(1 - e.at.distanceTo(this.camera.position) / 23, 0, 1) * 0.14
        this.puff(e.at, 0xffed77, 3.46, v(0, 2), 0.28)
      }
      const n = explosion ? 29 : e.value ? 14 : 5
      for (let i = 0; i < n; i++) {
        const dir = v(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize()
        const color = explosion ? [0xff6818, 0xffbc1b, 0x434144, 0x726358][i % 4] : (e.tint ?? 0x77efff)
        this.puff(
          e.at,
          color,
          explosion ? 0.43 + Math.random() * 0.935 : e.value ? 0.23 : 0.105,
          dir.multiplyScalar(2 + Math.random() * (explosion ? 10 : 5)),
          explosion ? 0.66 + Math.random() * 0.4 : 0.2 + Math.random() * 0.19,
          explosion ? 7 : 12
        )
      }
    }
  }

  private advanceFX(dt: number) {
    this.shake = Math.min(0.18, this.shake) * Math.exp(-dt * 10)
    this.kick *= Math.exp(-dt * 15)
    for (let i = this.waste.length - 1; i >= 0; i--) {
      const p = this.waste[i]
      p.life -= dt
      if (p.life <= 0) {
        this.scene.remove(p.obj)
        this.waste.splice(i, 1)
        continue
      }
      p.velocity.y -= p.gravity * dt
      p.obj.position.addScaledVector(p.velocity, dt)
      p.obj.rotation.x += dt * 26
      p.obj.rotation.z += dt * 18
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.elapsed += dt
      if (p.elapsed >= p.life) {
        this.scene.remove(p.obj)
        this.particles.splice(i, 1)
        continue
      }
      if (p.fade) {
        p.velocity.y -= dt * p.gravity
        p.obj.position.addScaledVector(p.velocity, dt)
        p.obj.scale.setScalar(p.length * (1 - p.elapsed / p.life))
        p.obj.rotation.x += dt * 7
        p.obj.rotation.y += dt * 5
      }
    }
  }

  private pose(game: Game, dt: number, c: Controls, menu: boolean) {
    const { camera, handCam } = this
    const a = camera.aspect
    const narrow = a < 0.95
    if (menu && game.front) {
      const drift = this.reduced ? 0 : Math.sin(this.t * 0.126)
      camera.position.set(-22 + drift * 1.6, 14.7 + drift * 0.7, 28)
      camera.lookAt(narrow ? v(1, 3, -4) : v(9.5, 3.92, -12))
      camera.fov = narrow ? 63 : clamp(85 / a, 42, 66)
      camera.updateProjectionMatrix()
      this.parked = true
      return
    }
    if (menu) {
      const at = game.site.blue.position
      const drift = this.reduced ? 0 : Math.sin(this.t * 0.24) * 0.075
      const offset = angle(0.62 + drift)
      const focus = at.clone().add(v(0, 0.441, 0))
      const towards = v(0, 0, -1).applyQuaternion(offset)
      const side = v(-1, 0, 0).applyQuaternion(offset)
      const distance = narrow ? 6.72 / a ** 0.57 : 7.76 + Math.max(0, 1.25 - a) * 2.45
      camera.position
        .copy(focus)
        .addScaledVector(towards, distance)
        .addScaledVector(UP, narrow ? 1.44 : 0.94)
      const target = focus.clone().addScaledVector(side, narrow ? 0 : -clamp(1.29 * a, 2.09, 2.69))
      target.y += narrow ? 0.24 : 0.2
      camera.lookAt(target)
      camera.fov = narrow ? 53 : clamp(78 / a, 39, 67)
      camera.updateProjectionMatrix()
      this.parked = true
      return
    }
    const ads = c.aim && !game.shop.grip && (!game.driving || !!game.driving.find('cannon'))
    const zoom = ads ? (game.driving ? 40 : game.weapon.zoom) : game.driving ? 68 : 71
    camera.fov = this.parked
      ? zoom
      : T.MathUtils.lerp(camera.fov, zoom + (a < 0.8 ? 8 : 0), 1 - Math.exp(-dt * 16))
    this.parked = false
    const q = angle(game.yaw, game.pitch)
    const actor = game.player
    const speed = copy(actor.body.linvel()).setY(0).length()
    this.sway = T.MathUtils.lerp(this.sway, Math.min(speed / 7, 1), 1 - Math.exp(-dt * 9))
    this.bob += dt * (c.sprint ? 14 : 10)
    this.lag = T.MathUtils.lerp(this.lag, clamp(game.yaw - this.prevYaw, -0.08, 0.08), 0.24)
    this.prevYaw = game.yaw
    camera.quaternion.copy(q)
    if (!actor.alive) {
      camera.position.copy(actor.pos).add(v(0, 2.75, 3))
      camera.lookAt(actor.pos)
    } else if (game.driving && game.chase) {
      camera.position.copy(game.sightline().at)
    } else {
      camera.position.copy(game.eye)
      if (!this.reduced && !game.driving) camera.position.y += Math.sin(this.bob * 2) * this.sway * 0.026
    }
    if (!this.reduced) {
      camera.position.x += (Math.random() - 0.5) * this.shake
      camera.position.y += (Math.random() - 0.5) * this.shake
    }
    camera.updateProjectionMatrix()
    const g = game.shop.grip
    this.weight = T.MathUtils.lerp(this.weight, g ? 1 : 0, 1 - Math.exp(-dt * 18))
    const reloading = game.reloading > 0 ? Math.sin((game.reloading / game.reloadDuration) * Math.PI) : 0
    const mult = this.reduced ? 0 : 1
    this.aimed = T.MathUtils.lerp(this.aimed, ads ? 1 : 0, this.reduced ? 1 : 1 - Math.exp(-dt * 22))
    const x = T.MathUtils.lerp(narrow ? 0.187 : 0.337, 0, this.aimed)
    handCam.fov = narrow ? 69 : 55
    handCam.updateProjectionMatrix()
    this.anchor.position.set(
      x + this.lag * mult,
      -0.285 - reloading * 0.19 - this.weight * 0.46,
      -0.525 + this.kick * 0.088
    )
    this.anchor.position.x += Math.sin(this.bob) * this.sway * 0.016 * mult
    this.anchor.position.y +=
      Math.cos(this.bob * 2) * this.sway * 0.012 * mult + Math.sin(this.t * 2.6) * 0.004
    this.anchor.rotation.set(
      0.075 + this.kick * 0.121 - reloading * 0.9,
      (1 - this.aimed) * 0.17 + this.lag,
      -reloading * 0.64
    )
    const fit = narrow ? clamp(a + 0.22, 0.61, 0.92) : 1
    this.anchor.scale.setScalar((game.gun >= 2 ? 0.67 : 0.82) * T.MathUtils.lerp(fit, 1, this.aimed))
    if (game.gun >= 2) {
      this.anchor.rotation.x *= 1 - this.aimed * 0.94
      this.anchor.position.y +=
        (game.gun === 3 ? 0.094 : 0.119) * this.aimed - (narrow ? 0.087 : 0.041) * (1 - this.aimed)
      this.anchor.position.z -= 0.225 * (1 - this.aimed * 0.29)
      this.anchor.position.x += (narrow ? -0.011 : 0.056) * (1 - this.aimed)
      this.anchor.rotation.z -= (1 - this.aimed) * 0.054
      this.anchor.position.x *= 1 - this.aimed
      this.anchor.rotation.y *= 1 - this.aimed
    }
    const pose =
      this.reduced || g || ads || game.driving || game.reloading || c.shoot ? undefined : game.gear.lastUse
    const lift = this.action.draw(pose, game.time, narrow)
    this.anchor.position.y -= lift * 0.45
    this.anchor.rotation.x -= lift * 0.36
    this.weapons.forEach((weapon, i) => (weapon.visible = i === game.gun))
    const installed = fitted(game.gear.active, game.gun)
    let mod = this.fittings.get(game.gun)
    if (installed && !mod) {
      mod = accessory(game.gun)
      this.weapons[game.gun].add(mod)
      this.fittings.set(game.gun, mod)
    }
    if (mod) mod.visible = installed
    this.flash.visible = this.kick > 0.36 && !this.reduced
    this.flash.scale.setScalar(this.kick * 0.219)
    this.flash.position
      .copy(this.anchor.position)
      .add(
        v(0, 0.03, game.gun === 3 && installed ? -1.37 : game.gun === 2 ? -1.113 : -1.152).applyQuaternion(
          this.anchor.quaternion
        )
      )
  }

  private select(game: Game, menu: boolean, focus?: Part) {
    const hand = game.shop.grip
    const held = hand?.pull ?? hand?.rig.root
    const hook = game.hook,
      load = game.hoist.load
    const thing = game.hoist.target ?? hand?.candidate?.part ?? held ?? focus
    this.selection.visible = !!thing && !menu && game.moving && (!game.driving || !!game.hoist.target)
    if (thing && this.selection.visible) {
      this.selection.position.copy(thing.position)
      this.selection.quaternion.copy(thing.rotation)
      this.selection.scale.copy(specs[thing.kind].size).addScalar(0.041)
      this.selection.material.color.set(hand?.candidate ? 0x68ff7d : hand ? 0x52e9ff : 0xffdf37)
    }
    this.handLine.visible = !!(hand || (load && hook)) && !menu
    if (hook && load) this.segment(this.handLine, hook.position, copy(load.body.worldCom()), 0.066)
    if (hand) {
      const from = this.camera.position
        .clone()
        .add(v(0.224, -0.216, -0.477).applyQuaternion(this.camera.quaternion))
      this.segment(this.handLine, from, hand.rig.toWorld(hand.pivot), 0.013)
    }
  }

  render(game: Game, dt: number, c: Controls, menu: boolean, focus?: Part) {
    this.t += dt
    this.advanceFX(dt)
    this.pose(game, dt, c, menu)
    this.arena(game)
    this.patrol?.show(menu && !!game.front, this.camera, this.reduced ? 0 : this.t)
    this.renderEntities(game, dt, menu)
    this.field.render(game, menu, this.camera, c.aim)
    this.select(game, menu, focus)
    const renderer = this.renderer
    if (renderer.shadowMap.autoUpdate === menu) {
      renderer.shadowMap.autoUpdate = !menu
      renderer.shadowMap.needsUpdate = true
    }
    renderer.clear()
    renderer.render(this.scene, this.camera)
    if (!menu && !game.driving && game.player.alive && this.weight < 0.96 && !(game.gun === 4 && c.aim)) {
      renderer.clearDepth()
      renderer.render(this.hands, this.handCam)
    }
  }
}
