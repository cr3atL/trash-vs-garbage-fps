import R from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import { angle, clamp, copy, forward, heading, STEP, TEAM_NAME, TINT, UP, v, WORLD, ZERO } from './items.ts'
import type { Team } from './items.ts'
import { drivePhysics, Part, PLAYER_GROUP, Rig, Workshop } from './workshop.ts'
import type { RayHit } from './workshop.ts'
import { home, populate, upright } from './lot.ts'
import { fly, Hoist } from './flight.ts'
import { callSign, Front, PER_SIDE, spawnLine } from './front.ts'
import { duty } from './squad.ts'
import { HQ, inRiver, PORT, populatePort } from './port.ts'

const DOWN = v(0, -1, 0)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const HOLD = 5
import { fitted, gunFor, weapons } from './arsenal.ts'
import { Gear } from './gear.ts'
import { Grapple } from './grapple.ts'
import { Stunt } from './stunt.ts'
import { BotAim } from './botAim.ts'
import { PlayerAim } from './aim.ts'
import { wirePost } from './field.ts'
import { recipe, Surplus } from './surplus.ts'
import { FREEZE, Garage } from './fabrication.ts'
export { weapons }
export const weather = ['低重力', '大风预警', '家具空投', '全港蹦迪', '废铁磁暴', '超级击飞']
export const names = [
  '我',
  '保安队长',
  '热心业主',
  '物业老李',
  '开锁师傅',
  '隔壁老王',
  '负二楼车神',
  '倒车请注意',
  '临时工',
]
export function controls() {
  return { x: 0, z: 0, sprint: false, jump: false, shoot: false, aim: false, brake: false }
}
export type Controls = ReturnType<typeof controls>
export type EffectKind =
  | 'fire'
  | 'spark'
  | 'ricochet'
  | 'boom'
  | 'hit'
  | 'kill'
  | 'hurt'
  | 'notice'
  | 'join'
  | 'pull'
  | 'throw'
  | 'horn'
  | 'respawn'
  | 'jump'
  | 'reload'
  | 'swap'
  | 'event'
  | 'finish'
  | 'engine'
  | 'shake'
export type Effect = {
  type: EffectKind
  at?: Vector3
  end?: Vector3
  text?: string
  tint?: number
  value?: number
  target?: Fighter | Part
}
export class Fighter {
  index: number
  team: Team
  body: R.RigidBody
  collider: R.Collider
  hp = 100
  yaw = 0
  respawn = 0
  shield = 0
  shootCooldown = 0
  knock = 0
  mood = 0
  flash = 0
  lastPos = v()
  steer = 0
  target?: Fighter
  mountedTarget?: Part
  callsign?: string
  role = -1
  losUpdate = 0
  hurtCooldown = 0
  bounceAt = 0
  cargo?: Part
  unpack = 0
  constructor(w: Workshop, index: number, team: Team, at: Vector3) {
    this.index = index
    this.team = team
    this.yaw = team === 'blue' ? 0 : Math.PI
    this.body = w.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(...at.toArray())
        .lockRotations()
        .setCcdEnabled(true)
        .setLinearDamping(0.26)
    )
    const c = R.ColliderDesc.capsule(0.52, 0.37)
      .setMass(58)
      .setFriction(0)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min)
    if (index === 0) c.setCollisionGroups(PLAYER_GROUP)
    this.collider = w.world.createCollider(c, this.body)
    this.mood = 0.4 + index * 0.137
    this.losUpdate = 0.13 * index
  }
  get pos() {
    return copy(this.body.translation())
  }
  get alive() {
    return this.hp > 0 && !this.cargo
  }
  get eye() {
    return this.pos.addScaledVector(UP, 0.67)
  }
  get name() {
    return this.callsign ?? names[this.index]
  }
}

export type ShellKind = 'soda' | 'rocket' | 'bag' | 'smoke' | 'trash'
type Shell = {
  kind: ShellKind
  pos: Vector3
  vel: Vector3
  life: number
  owner?: Fighter
  vehicle?: Rig
  split?: boolean
  team?: Team
}
export type Focus = { hit?: RayHit; part?: Part; seat?: Part; guard?: Fighter; distance: number }
export class Game {
  dev = { aimbot: false, circle: false, esp: false, god: false, ammo: false, instant: false, freeze: false }
  aim = new PlayerAim()
  shop = new Workshop()
  garage = new Garage()
  gear = new Gear()
  grapple = new Grapple()
  stunt = new Stunt()
  bots = new BotAim()
  private lastExit = -10
  surplus = new Surplus()
  nextManual = 0
  site: ReturnType<typeof populate>
  front?: Front
  bounds: { x: number; z: number } = WORLD
  actors: Fighter[] = []
  byHandle = new Map<number, Fighter>()
  player: Fighter
  yaw = 0.052
  pitch = -0.028
  time = 0
  controlled?: Part
  chase = true
  hoist = new Hoist()
  deliveries = 0
  gun = 0
  clips: number[] = weapons.map((w) => w.ammo)
  cooldown = 0
  reloading = 0
  reloadDuration = 0
  shots = 0
  knockouts = 0
  assembled = 0
  detached = 0
  inMatch = false
  matchTime = 0
  capture = 0
  owner?: Team
  parking = false
  contested = false
  result?: Team
  event = -1
  eventLeft = 0
  nextEvent = 0
  shells: Shell[] = []
  emit: (e: Effect) => void = () => {}
  private broken = new Map<Part, number>()
  private turrets = new Map<Part, number>()
  private impact = new Map<Rig, number>()
  private respawnIndex = 0
  private rescue = 0
  private redWait = 9
  private redShot = 0
  private redStuck = 0
  private redBack = 0
  private onDuty = true
  private parkRewarded = false
  private enemyDriver = true

  constructor(map: 'port' | 'yard' = 'yard') {
    if (map === 'port') {
      this.front = new Front(populatePort(this.shop))
      this.site = this.front.site
      this.bounds = PORT
      this.player = this.addFighter('blue', HQ)
      this.player.shield = 3
      for (let i = 1; i < PER_SIDE * 2; i++) {
        const team = i < PER_SIDE ? 'blue' : 'red'
        const a = this.addFighter(team, spawnLine(i, team))
        a.callsign = callSign(i)
        a.role = duty(i)
        a.losUpdate = (i % 6) * 0.049
        a.mood = 0.35 + (i % 4) * 0.13
      }
      this.onDuty = false
      this.inMatch = true
      this.nextEvent = 56
      this.gun = 2
      this.shop.step()
      return
    }
    this.site = populate(this.shop)
    this.player = this.addFighter('blue', home)
    for (let i = 0; i < 8; i++) {
      const d = i < 4 ? 1 : -1
      const at =
        i === 0 ? v(2.21, 0.91, 20.59) : v([-11, -4, 5.2, 11][i % 4] * d, 1.1, (8.4 + (i % 2) * 2.2) * d)
      this.addFighter(d === 1 ? 'blue' : 'red', at)
    }
    this.actors[1].yaw = heading(home.clone().sub(this.actors[1].pos))
    this.shop.step()
  }
  private addFighter(team: Team, at: Vector3) {
    const f = new Fighter(this.shop, this.actors.length, team, at)
    this.actors.push(f)
    this.byHandle.set(f.collider.handle, f)
    return f
  }
  free() {
    this.shop.free()
  }
  get driving() {
    return this.controlled?.rig
  }
  get flying() {
    return !!this.driving?.find('rotor')
  }
  get hook() {
    return this.driving?.find('magnet')
  }
  get eye() {
    if (!this.controlled) return this.player.eye
    const seat = this.controlled
    const at = seat.position.addScaledVector(UP, seat.kind === 'van' ? 1.78 : 1.25)
    if (!this.chase && seat.kind === 'van') at.addScaledVector(forward(seat.rotation), 0.46)
    return at
  }
  get direction() {
    return forward(angle(this.yaw, this.pitch))
  }
  // The reticle and weapon trace share the same viewpoint, including in chase view.
  sightline() {
    const dir = this.direction
    const at = this.eye
    if (this.driving && this.chase) {
      const back = dir.clone().negate()
      const airborne = this.flying
      const range = airborne ? 9.1 : 7.5
      at.y += airborne ? clamp(0.28 - (at.y - 1.8) * 0.34, -3.95, 0.28) : 0.63
      const obstruction = this.shop.ray(
        at,
        back,
        range + 0.14,
        this.driving.body,
        this.hoist.load ? (c) => c.parent() !== this.hoist.load?.body : undefined
      )
      at.addScaledVector(back, clamp((obstruction?.distance ?? range + 0.14) - 0.14, 0, range))
    }
    return { at, dir }
  }
  get moving() {
    return !!this.player.alive && !this.result
  }
  get weapon() {
    return gunFor(this.gear.active, this.gun)
  }
  get limited() {
    return !this.dev.ammo && !!this.front && this.gear.active.primary === this.gun
  }
  get reserveAmmo() {
    return this.limited ? this.gear.rounds : Infinity
  }
  get plate() {
    return this.front?.sectors[this.front.order].flag ?? this.site.plate
  }
  get gravity() {
    return this.event === 0 && this.eventLeft > 0 ? 5 : 18
  }
  get redDriving() {
    return (
      !this.front &&
      this.enemyDriver &&
      this.inMatch &&
      !this.result &&
      this.matchTime > this.redWait &&
      this.hoist.load !== this.site.red.rig &&
      this.site.red.rig.team === 'red' &&
      this.driving !== this.site.red.rig
    )
  }
  notice(text: string) {
    this.emit({ type: 'notice', text })
  }

  battle(value: boolean) {
    if (this.front) return
    this.inMatch = value
    this.result = undefined
    this.matchTime = 0
    this.capture = 0
    this.owner = undefined
    this.parking = false
    this.parkRewarded = false
    this.enemyDriver = true
    this.redStuck = 0
    this.redBack = 0
    this.contested = false
    this.redWait = this.driving ? 1.5 : 9
    this.redShot = 0
    this.eventLeft = 0
    this.event = -1
    this.nextEvent = 7
    if (!this.player.alive) this.respawn(this.player)
    this.player.hp = 100
    if (value) {
      this.onDuty = false
      this.player.shield = 3
      this.notice('把蓝方车停在 P 上，稳住 5 秒')
    }
  }
  look(dx: number, dy: number, rotate = false) {
    if (!this.moving) return
    if (rotate && this.shop.grip) {
      this.shop.turn(-dx, -dy, this.yaw)
      return
    }
    this.yaw = wrap(this.yaw - dx)
    this.pitch = clamp(this.pitch - dy, -1.48, 1.44)
  }
  eyeRay(range = 6.8, ignoreHeld = false) {
    const body = this.driving?.body ?? this.shop.grip?.rig.body
    return this.shop.ray(
      this.eye,
      this.direction,
      range,
      this.player.body,
      body && (ignoreHeld || this.driving) ? (c) => c.parent() !== body : undefined
    )
  }
  focus(): Focus {
    if (this.driving || this.shop.grip || !this.moving) return { distance: 0 }
    const hit = this.eyeRay()
    const part = hit?.part
    const guard = hit && this.byHandle.get(hit.handle)
    if (hit && guard?.alive && guard !== this.player) return { hit, guard, distance: hit.distance }
    let seat = part?.rig.seat
    const at = this.player.pos
    if (!seat && !part) {
      // Use the same reach as the grab ray when a just-welded car rolls slightly off the reticle.
      let nearest = 6.8
      for (const rig of this.shop.rigs) {
        const p = rig.seat
        if (!p) continue
        const d = p.position.distanceTo(at)
        if (d < nearest && (d < 2.45 || this.direction.dot(p.position.sub(at).normalize()) > 0.84)) {
          nearest = d
          seat = p
        }
      }
    }
    return { hit, part, seat, distance: hit?.distance ?? 0 }
  }
  grab(whole = false) {
    if (!this.moving || this.shop.grip) return
    this.grapple.cancel()
    if (this.front?.dispatch.isMine(this)) {
      this.front.dispatch.release(this, true)
      return
    }
    if (this.driving) {
      const hook = this.hook
      if (!hook) {
        this.notice('装上强磁吊钩就能拖车')
        return
      }
      if (this.hoist.load) {
        const payload = this.hoist.detach()
        if (payload === this.front?.site.bridge.rig && this.front?.secureBridge(this)) return
        this.emit({ type: 'pull', at: hook.position, text: '已松钩' })
      } else {
        this.hoist.scan(this.shop, hook, this.sightline(), this.flying)
        const grabbed = this.hoist.latch(hook, this.flying)
        if (grabbed) {
          this.deliveries++
          this.emit({ type: 'join', at: grabbed.position, text: '吊住了' + grabbed.name })
        } else this.notice('靠近一点，对准要吊的东西')
      }
      return
    }
    const { hit, guard } = this.focus()
    if (hit && guard) {
      if (guard.index === 1) this.onDuty = false
      // One actor, one collider. Use a loose part while carried, then restore the walker on release.
      guard.body.setEnabled(false)
      guard.cargo = this.shop.make('guard', guard.pos, angle(guard.yaw), guard.team).root
      guard.cargo.health = guard.hp
      guard.unpack = 0
      hit.part = guard.cargo
      this.notice(guard.name + '已打包')
    }
    if (!hit?.part) {
      this.notice('靠近一点，对准要拿的东西')
      return
    }
    if (!whole && hit.part.kind === 'parcel' && this.front?.dispatch.pick(this, this.player)) return
    this.shop.grab(hit, whole)
    this.reloading = 0
    this.emit({ type: 'pull', at: hit.at })
  }
  drop(auto = true, toss = false) {
    const g = this.shop.grip
    if (!g) return
    if (g.pull && toss) this.splitGrip()
    const combo = this.shop.release(auto, toss ? this.direction : undefined)
    if (!toss && !combo && this.front && g.rig === this.front.site.bridge.rig) this.front.secureBridge(this)
    if (combo) {
      this.assembled++
      const built = this.front && recipe(g.selected.rig)
      const post = this.front && wirePost(g.selected.rig)
      this.emit({ type: 'join', text: post ? '工事就绪 · 停进圈，步兵占点 +1.5'
        : built ? '拼装成功 · ' + built : combo[0] + '  +  ' + combo[1] })
    } else if (toss) this.emit({ type: 'throw' })
    this.cooldown = Math.max(this.cooldown, 0.16)
  }
  private splitGrip() {
    const piece = this.shop.detach()
    if (piece) this.onDetached(piece)
  }
  private onDetached(piece: Part) {
    this.detached++
    this.emit({ type: 'pull', at: piece.position, text: '拆下了' + piece.name })
  }
  interact() {
    if (!this.moving) return
    if (this.driving) {
      this.leave()
      return
    }
    if (this.shop.grip) {
      this.drop(false)
      return
    }
    const { seat, part } = this.focus()
    if (seat) {
      const machine = this.front?.vehicle(seat.rig)
      if (machine?.disabled) {
        this.notice('载具维修中 · ' + Math.ceil(machine.disabled) + ' 秒')
        return
      }
      this.front?.claim(seat.rig)
      if (seat.rig === this.site.red.rig) this.enemyDriver = false
      this.grapple.cancel()
      this.controlled = seat
      this.reloading = 0
      this.player.body.setEnabled(false)
      this.yaw = heading(forward(seat.rotation))
      this.pitch = this.flying ? -0.54 : -0.168
      if (this.inMatch) this.redWait = Math.min(this.redWait, this.matchTime + 1.5)
      this.chase = true
      this.cooldown = 0.2
      this.emit({ type: 'horn' })
      if (!this.drivingPower()) this.notice('缺发动机，先装一台')
      else if (!seat.rig.find('tag')) this.notice('这辆车没有阵营牌')
      else if (this.front && seat.rig.team === 'red') this.notice('红牌车会替敌方占点，拆掉红牌再换蓝牌')
    } else this.switchMotor(part)
  }
  drivingPower() {
    return this.controlled?.rig.powered
  }
  switchMotor(part?: Part) {
    const rig = this.driving ?? this.shop.grip?.rig ?? part?.rig ?? this.focus().part?.rig
    if (!rig?.powered) {
      this.notice('对准发动机或动力装置')
      return
    }
    rig.active = !rig.active
    rig.body.wakeUp()
    this.emit({ type: 'engine', text: rig.active ? '持续推力已开' : '持续推力已关' })
  }
  safePoint(at: Vector3, radius: number, ignore?: R.RigidBody, height = 1, seed = 0) {
    const check = new R.Capsule(0.53, 0.39)
    for (let i = 0; i < (this.front ? 35 : 14); i++) {
      const dist = radius + Math.floor(i / 7) * 1.15
      const pt = at.clone().add(v(Math.cos(seed + i * 2.4) * dist, 0, Math.sin(seed + i * 2.4) * dist))
      if (Math.abs(pt.x) > this.bounds.x - 0.6 || Math.abs(pt.z) > this.bounds.z - 1) continue
      if (this.front && height < 2 && inRiver(pt.x, pt.z, this.front.deck)) continue
      pt.y = height
      const blockage = this.shop.world.intersectionWithShape(
        pt,
        angle(),
        check,
        undefined,
        undefined,
        undefined,
        ignore
      )
      if (!blockage) return pt
    }
    return this.front ? v(0.25, 2.1, 105 * Math.sign(at.z || 1)) : v(0, 2.65, 31)
  }
  leave() {
    if (!this.controlled) return
    this.hoist.detach()
    const seat = this.controlled
    this.front?.freeCrew(seat.rig)
    const air = this.flying && seat.position.y > 2.6
    const at = this.safePoint(seat.position, 2.5, this.player.body, air ? seat.position.y + 0.7 : 1)
    this.controlled = undefined
    const b = this.player.body
    b.setEnabled(true)
    b.setTranslation(at, true)
    b.setLinvel(air ? seat.rig.velocity : ZERO, true)
    this.pitch = -0.16
    this.player.shield = !this.front || this.time - this.lastExit >= 4 ? 0.85 : 0
    this.lastExit = this.time
    this.cooldown = 0.2
  }
  recover() {
    if (!this.moving || this.rescue > 0) return
    this.rescue = 0.7
    this.grapple.cancel()
    if (this.front?.dispatch.isMine(this)) this.front.dispatch.release(this, false)
    if (this.controlled) {
      this.hoist.detach()
      upright(this.controlled.rig, this.yaw)
      this.notice('已扶正')
    } else {
      this.drop(false)
      const at = this.safePoint(this.front ? HQ : home, 1.3, this.player.body)
      this.player.body.setTranslation(at, true)
      this.player.body.setLinvel(ZERO, true)
      this.yaw = 0.16
      this.pitch = -0.04
      this.notice(this.front ? '已回到南方基地' : '已回到车库')
    }
  }
  switchGun(
    index = this.front
      ? this.gun === this.gear.active.primary
        ? this.gear.active.backup
        : this.gear.active.primary
      : this.gun === 0
        ? 1
        : 0
  ) {
    if (!this.moving || this.shop.grip || this.driving || index === this.gun || !weapons[index]) return
    if (this.front && index !== this.gear.active.primary && index !== this.gear.active.backup) return
    this.gun = index
    this.reloading = 0
    this.cooldown = 0.17
    this.emit({ type: 'swap' })
  }
  reload() {
    if (!this.moving) return
    if (this.driving) {
      this.recover()
      return
    }
    if (this.shop.grip) {
      this.splitGrip()
      return
    }
    if (this.dev.ammo || this.reloading > 0 || this.clips[this.gun] >= this.weapon.ammo) return
    if (!this.reserveAmmo) {
      if (!this.cooldown) this.notice('靠近空桶回收弹药，或切换副武器')
      this.cooldown = 0.38
      return
    }
    this.reloadDuration = this.weapon.reload * (this.gear.rushing > this.time ? 0.5 : 1)
    this.reloading = this.reloadDuration
    this.emit({ type: 'reload' })
  }
  private emptyClip() {
    if (this.reserveAmmo > 0) {
      this.reload()
      return
    }
    this.switchGun()
    this.notice('主武器打空了 · 靠近空桶补弹')
  }
  fire() {
    if (!this.moving || this.cooldown > 0 || this.reloading > 0) return
    if (this.shop.grip) {
      this.drop(false, true)
      return
    }
    const driving = this.driving
    if (driving) {
      if (this.hoist.load) {
        this.hoist.detach(this.direction)
        this.cooldown = 0.48
        this.emit({ type: 'throw' })
        return
      }
      const turret = driving.find('cannon') ?? driving.find('turret')
      if (!turret) {
        this.emit({ type: 'horn' })
        this.cooldown = 0.5
        return
      }
      if ((this.front?.vehicle(driving)?.jammedUntil ?? 0) > this.time) return
      this.cooldown = turret.kind === 'cannon' ? (driving.find('drum') ? 1.53 : 0.712) : 0.38
      const { at, dir } = this.sightline()
      const hit = this.shop.ray(at, dir, 155, driving.body)
      this.cannon(turret, hit?.at ?? at.addScaledVector(dir, 155), true)
      this.shots++
      return
    }
    if (!this.dev.ammo) {
      if (!this.clips[this.gun]) return this.emptyClip()
      this.clips[this.gun]--
    }
    this.shots++
    this.cooldown = this.weapon.delay
    const eye = this.eye,
      dir = this.direction
    if (this.gun === 1) {
      this.launch('soda')
      return
    }
    const gun = this.gun,
      range = this.weapon.range
    const hitForce = [this.front ? 442 : 233, 0, 97, 104, 425, 65][gun]
    const mod = fitted(this.gear.active, gun)
    const shots = gun === 3 ? (mod ? 6 : 9) : 1
    const tint = [0xff712e, 0x71eacf, 0xffc656, 0xffe09d, 0xef7532, 0x94f2ff][gun]
    for (let i = 0; i < shots; i++) {
      const spread = Math.sqrt(i) * (mod ? 0.014 : 0.028)
      const ray = dir.clone()
      if (i)
        ray
          .add(
            v(Math.cos(i * 2.4) * spread, Math.sin(i * 2.4) * spread, 0).applyQuaternion(
              angle(this.yaw, this.pitch)
            )
          )
          .normalize()
      if (gun === 5)
        ray.add(v(0.011 * Math.cos(this.shots * 1.3), 0.009 * Math.sin(this.shots * 1.71), 0)).normalize()
      const hit = this.shop.ray(eye, ray, range, this.player.body)
      this.emit({
        type: i ? 'ricochet' : 'fire',
        at: eye,
        end: hit?.at ?? eye.clone().addScaledVector(ray, range),
        value: gun === 0 ? 1 : gun + 2,
        tint,
      })
      if (!hit) continue
      const victim = this.byHandle.get(hit.handle)
      const top = victim && hit.at.y > victim.pos.y + 0.45
      const mult = top && gun >= 2 ? 2 : 1
      const damage =
        gun === 3
          ? Math.round(this.weapon.damage * clamp(1.38 - hit.distance * (mod ? 0.026 : 0.047), 0.37, 1))
          : mult * this.weapon.damage
      this.strike(hit, ray, damage, hitForce, this.player)
      if (gun === 5 && hit.part && this.front) {
        const m = this.front.vehicle(hit.part.rig)
        if (m && m.hp && m.seat.rig.team === 'red' && ++m.charge >= (mod ? 4 : 8)) {
          m.charge = 0
          if (m.jammedUntil <= this.time) {
            m.jammedUntil = this.time + 3.2
            this.emit({ type: 'event', text: '废电池短路 · 载具断电' })
          }
        }
      }
      // Flattened cans bank off concrete once. The second segment is a real collision query.
      if (gun === 2 && !victim && !hit.part && hit.distance < range - 0.2 && hit.normal.dot(ray) < -0.025) {
        const bounce = ray.clone().reflect(hit.normal).normalize()
        const start = hit.at.clone().addScaledVector(hit.normal, 0.037)
        const second = this.shop.ray(start, bounce, range - hit.distance, this.player.body)
        this.emit({
          type: 'ricochet',
          at: start,
          end: second?.at ?? start.clone().addScaledVector(bounce, range - hit.distance),
          tint,
        })
        if (second) this.strike(second, bounce, 25, 110, this.player)
      }
    }
  }
  launch(kind: ShellKind) {
    const dir = this.direction
    const rocket = kind === 'rocket',
      soda = kind === 'soda'
    const vel = dir
      .clone()
      .multiplyScalar(rocket ? 58 : soda ? 32 : 22)
      .addScaledVector(UP, rocket ? 0.86 : soda ? 2.8 : 5.37)
    this.shells.push({ kind, pos: this.eye, vel, life: rocket ? 3 : 2, owner: this.player })
    this.emit({ type: 'fire', at: this.eye, value: rocket ? 8 : 2 })
    this.player.body.applyImpulse(dir.multiplyScalar(rocket ? -104 : soda ? -65 : -13), true)
  }

  cannon(p: Part, aim: Vector3, manual: boolean) {
    const pos = p.position
    const dir = aim.clone().sub(pos).normalize()
    if (p.kind === 'cannon') {
      const speed = manual ? 52 : 46
      const vel = dir.clone().multiplyScalar(speed)
      vel.y += (Math.min(aim.distanceTo(pos), 86) * this.gravity) / (2 * speed)
      const volley = manual && p.rig.find('drum')
      for (const turn of volley ? [0, -0.089, 0.089] : [0]) {
        this.shells.push({
          kind: 'trash',
          pos: pos.clone(),
          vel: vel.clone().applyAxisAngle(UP, turn),
          life: 3,
          vehicle: p.rig,
          team: manual ? 'blue' : p.rig.team,
          owner: manual ? this.player : undefined,
          split: !!volley,
        })
      }
      this.emit({
        type: 'fire',
        at: pos,
        value: manual ? 9 : 0,
        tint: p.rig.team ? TINT[p.rig.team] : 0xffe73a,
      })
      p.rig.impulse(dir.multiplyScalar(-215), pos)
      this.turrets.set(p, this.time + 1.1)
      return
    }
    const hit = this.shop.ray(pos, dir, this.front ? 156 : 80, p.rig.body)
    const end = hit?.at ?? aim
    this.emit({
      type: 'fire',
      at: pos,
      end,
      value: manual ? 3 : 0,
      tint: p.rig.team ? TINT[p.rig.team] : 0xffe73a,
    })
    p.rig.impulse(dir.clone().multiplyScalar(-69), pos)
    if (hit)
      this.strike(
        hit,
        dir,
        manual ? 58 : 25,
        manual ? 1120 : 415,
        manual ? this.player : undefined,
        manual ? 'blue' : p.rig.team
      )
    this.turrets.set(p, this.time + 0.9)
  }

  private strike(
    hit: RayHit,
    dir: Vector3,
    damage: number,
    force: number,
    attacker?: Fighter,
    team = attacker?.team
  ) {
    const victim = this.byHandle.get(hit.handle)
    this.emit({ type: 'spark', at: hit.at, tint: victim ? TINT[victim.team] : 0xffd95c })
    if (victim) {
      if (team === victim.team) return
      this.hurt(
        victim,
        damage,
        dir
          .clone()
          .multiplyScalar(force * 0.025)
          .addScaledVector(UP, 1.6),
        attacker
      )
    } else if (hit.part) {
      const p = hit.part
      const rig = p.rig
      if (this.front) {
        if (team && rig.team === team && (this.front.vehicle(rig) || attacker !== this.player)) return
        this.front.damage(this, rig, damage * (force < 200 ? 0.5 : 1.35), attacker, team)
      }
      if (p.kind === 'parcel' && this.front && team) this.front.dispatch.lastTeam = team
      const boost = this.event === 5 && this.eventLeft > 0 ? 1.9 : 1
      rig.impulse(dir.clone().multiplyScalar(Math.min(force * boost, rig.mass * 23)), hit.at)
      this.hitObject(p, damage, attacker)
    }
  }
  hitObject(p: Part, damage: number, attacker?: Fighter) {
    if (!p.health || !this.shop.parts.has(p.id)) return
    if (p.kind === 'guard' && attacker?.team === p.rig.team) return
    const before = p.health
    p.health = Math.max(0, p.health - damage)
    // One line on crossing half health. Further hits stay quiet until the device has been repaired.
    if (
      this.front &&
      p.health > 0 &&
      p.health <= p.serviceLimit * 0.5 &&
      before > p.serviceLimit * 0.5 &&
      p.rig.team === 'blue' &&
      ['spawn', 'fridge', 'sight', 'camera'].includes(p.kind)
    )
      this.front.report(this, (recipe(p.rig) ?? p.name) + ' 受损', 'red')
    if (p.kind === 'guard' && attacker === this.player) {
      this.emit({ type: 'hit', at: p.position, value: damage, target: p })
      if (!p.health) {
        this.knockouts++
        this.emit({ type: 'kill', text: '送走了随车保安' })
      }
    }
    if (p.health) return
    const at = p.position
    this.shop.erase(p)
    if (p.kind === 'drum') this.explode(at, attacker, 6.7)
    else this.emit({ type: 'spark', at, tint: 0xf6a84a, value: 2 })
  }
  // Static harbor walls stop blast pressure. A destructible panel takes the hit and shields whoever is behind it.
  private blastPower(at: Vector3, delta: Vector3, radius: number, ignore?: R.RigidBody) {
    const distance = delta.length(),
      power = 1 - distance / radius
    if (power <= 0 || !this.front || distance < 0.12) return power
    const dir = delta.clone().normalize()
    const hit = this.shop.ray(at.clone().addScaledVector(dir, 0.055), dir, distance - 0.09, ignore, (c) => {
      if (this.byHandle.has(c.handle)) return false
      const p = this.shop.colliders.get(c.handle)
      return !p || p.kind === 'wall' || p.kind === 'barricade' || p.kind === 'gate' || p.kind === 'booth'
    })
    if (!hit) return power
    return hit.part ? power * 0.22 : 0
  }
  explode(at: Vector3, attacker?: Fighter, radius = 5.25, scale = 1, team = attacker?.team, trash = false) {
    this.emit({ type: 'boom', at, value: trash ? 1 : 0 })
    for (const rig of [...this.shop.rigs]) {
      const delta = copy(rig.body.worldCom()).sub(at)
      const power = this.blastPower(at, delta, radius, rig.body)
      if (power <= 0) continue
      this.front?.damage(this, rig, power * 246 * scale, attacker, team, at)
      const impulse = delta
        .normalize()
        .addScaledVector(UP, 0.54)
        .multiplyScalar(power * Math.min(1320, rig.mass * 32))
      rig.impulse(impulse, at.clone().lerp(rig.position, 0.79))
    }
    for (const a of this.actors) {
      if (!a.alive || (a === this.player && this.driving)) continue
      const delta = a.pos.sub(at)
      const power = this.blastPower(at, delta, radius, a.body)
      if (power <= 0) continue
      if (team === a.team && attacker !== a) continue
      this.hurt(
        a,
        Math.round((attacker === a ? 29 : 121) * power * Math.min(1.2, scale)),
        delta
          .normalize()
          .addScaledVector(UP, 0.72)
          .multiplyScalar(power * 15),
        attacker,
        at
      )
    }
    for (const p of [...this.shop.parts.values()]) {
      if (!p.health || !this.shop.parts.has(p.id)) continue
      const power = this.blastPower(at, p.position.sub(at), radius, p.rig.body)
      if (power > 0) this.hitObject(p, power * 158 * scale, attacker)
    }
  }
  private hurt(a: Fighter, damage: number, knock: Vector3, attacker?: Fighter, source?: Vector3) {
    if (!a.alive || a.shield > 0 || (a === this.player && this.dev.god)) return
    if (this.event === 5 && this.eventLeft > 0)
      knock.multiplyScalar(2.5).addScaledVector(UP, 4.1).clampLength(0, 31)
    a.body.applyImpulse(knock.clone().multiplyScalar(a.body.mass()), true)
    a.knock = 0.2
    a.flash = 0.12
    if (a === this.player) {
      if (!this.inMatch) return
      if (this.front) this.front.lastDamage = this.time
      this.emit({ type: 'hurt', at: source ?? attacker?.pos ?? a.pos.sub(knock), value: damage })
    }
    a.hp = Math.max(0, a.hp - damage)
    if (attacker === this.player && a !== this.player) {
      this.emit({ type: 'hit', at: a.eye, value: damage, target: a })
      if (!a.hp) {
        this.knockouts++
        this.emit({ type: 'kill', text: '送走了 ' + a.name })
      }
    }
    if (!a.hp) {
      if (this.front?.dispatch.carrier === a) this.front.dispatch.release(this, false)
      this.front?.killed(this, a)
      a.respawn = this.front
        ? a === this.player
          ? 5
          : 6 + (a.index % 3)
        : a === this.player
          ? 2.2
          : 3.4 + a.index * 0.11
      a.body.setEnabled(false)
      if (a === this.player) this.drop(false)
      else {
        const wreck = this.shop.make('bin', a.pos, angle(a.yaw, 0.38), a.team)
        wreck.body.setLinvel(knock.clone().multiplyScalar(1.26).addScaledVector(UP, 4.1), true)
        wreck.body.setAngvel(v(7, 3, -4), true)
        this.broken.set(wreck.root, this.time + 6.3)
      }
      this.emit({ type: 'spark', at: a.eye, tint: TINT[a.team], value: 3 })
    }
  }
  spawnLocation(team: Team) {
    const beacons = [...this.shop.parts.values()].filter(
      (p) => p.kind === 'spawn' && p.rig.team === team && p.position.y < 7
    )
    const chosen = beacons[this.respawnIndex++ % Math.max(1, beacons.length)]
    const base = chosen?.position ?? (team === 'blue' ? home : v(1, 0.93, -24))
    return this.safePoint(base, 2.15)
  }
  private respawn(a: Fighter) {
    a.hp = 100
    a.respawn = 0
    a.shield = 1.65
    a.target = undefined
    a.mountedTarget = undefined
    a.knock = 0
    const at = this.front?.spawnPlace(this, a) ?? this.spawnLocation(a.team)
    a.body.setTranslation(at, true)
    a.body.setLinvel(ZERO, true)
    a.body.setEnabled(true)
    if (a === this.player) {
      if (this.front) this.gear.issue(this, this.gear.queued ?? this.gear.active)
      this.yaw = heading(this.plate.position.sub(at))
      this.pitch = -0.06
      if (!this.front) this.clips = weapons.map((w) => w.ammo)
      this.emit({ type: 'respawn', text: this.front ? '已重新部署' : '已重新上岗' })
    }
  }

  private walk(a: Fighter, wish: Vector3, jump: boolean) {
    const vel = copy(a.body.linvel())
    const ground = this.shop.ray(
      a.pos,
      DOWN,
      1.015,
      a.body,
      (c) => !this.byHandle.has(c.handle) && c.parent() !== this.shop.grip?.rig.body
    )
    if (a.knock <= 0) {
      const rate = ground?.normal.y && ground.normal.y > 0.38 ? 0.3 : 0.083
      vel.x += (wish.x - vel.x) * rate
      vel.z += (wish.z - vel.z) * rate
    }
    if (ground && this.event === 3 && this.eventLeft > 0 && a.bounceAt <= this.time && vel.y < 0.6) {
      a.bounceAt = this.time + 0.82
      vel.y = 8.4 + (a.index % 4) * 0.7
      if (a === this.player) this.emit({ type: 'jump' })
    } else if (ground && jump && vel.y < 1.5) {
      vel.y = 7.35
      if (a === this.player) this.emit({ type: 'jump' })
    }
    a.body.setLinvel(vel.clampLength(0, 28), true)
  }

  private think(a: Fighter) {
    const p = a.pos
    if (a.index === 1 && this.onDuty) {
      if (p.distanceTo(home) < 6 && a.knock <= 0) {
        a.yaw = heading((this.controlled?.position ?? this.player.pos).sub(p))
        this.walk(a, v(), false)
        return
      }
      this.onDuty = false
    }
    const d = a.team === 'blue' ? 1 : -1
    const id = (a.index - 1) % 4
    const patient = this.front?.aid.target(a)
    if (patient) {
      a.yaw = heading(patient.sub(p))
      this.walk(a, v(), false)
      return
    }
    const sniper = a.role === 3
    const goal =
      this.front?.destination(this, a, p) ??
      this.plate.position.add(
        v([-7.4, -2.35, 3.3, 8.7][id] * d, 0, (3.4 + Math.sin(this.time * 0.49 + a.index) * 3.3) * d)
      )
    if (a.losUpdate <= 0) {
      let score = this.front ? (sniper ? 70 : 49) : 32
      a.target = undefined
      a.mountedTarget = undefined
      const origin = a.eye
      for (const b of this.actors) {
        if (!b.alive || b.team === a.team || b.shield > 0) continue
        if (b === this.player && (!this.inMatch || this.driving || this.matchTime < 2)) continue
        const dir = b.pos.sub(origin),
          distance = dir.length()
        const intel = this.gear.spotted.has(b) && a.team === 'blue'
        const carrier = this.front?.dispatch.carrier === b
        const rank = distance + (b === this.player ? 1.8 : 0) - (intel ? 10 : 0) - (carrier ? 6 : 0)
        if (rank >= score || this.gear.obscured(origin, b.pos)) continue
        const line = this.shop.ray(origin, dir.normalize(), distance + 0.04, a.body)
        if (line?.handle === b.collider.handle) {
          a.target = b
          score = rank
        }
      }
      if (this.front)
        for (const m of this.front.machines) {
          const rig = m.seat.rig
          if (!m.hp || !(this.front.isDriving(rig) || rig === this.driving) || rig.team === a.team) continue
          const dir = m.seat.position.sub(origin),
            distance = dir.length()
          if (distance + 5 > score || this.gear.obscured(origin, m.seat.position)) continue
          const line = this.shop.ray(origin, dir.normalize(), distance + 0.05, a.body)
          if (line?.part?.rig === rig) {
            a.target = undefined
            a.mountedTarget = m.seat
            score = distance + 5
          }
        }
      if (this.front) {
        const device = this.bots.findDevice(this, a, score)
        if (device) {
          a.mountedTarget = device
          a.target = undefined
        }
        this.bots.observe(this, a)
      }
      a.losUpdate = 0.21 + 0.025 * id
    }
    a.losUpdate -= STEP
    const wish = goal.sub(p).setY(0)
    const dist = wish.length()
    const pace = this.front ? (a.role === 0 ? 5.86 : 5.4) : 3.2
    const speed = this.front?.dispatch.running(a) ? 8.45 : pace
    wish.normalize().multiplyScalar(clamp(dist * (this.front ? 1.7 : 0.85), 0, speed + id * 0.22))
    const target = a.target
    if (a.mountedTarget && !this.shop.parts.has(a.mountedTarget.id)) a.mountedTarget = undefined
    const targetPos =
      target?.alive && (target !== this.player || !this.driving) ? target.pos : a.mountedTarget?.position
    if (targetPos) {
      const dir = targetPos.clone().sub(p)
      if (this.front && dist > 2) wish.multiplyScalar(0.8)
      const turn = wrap(heading(dir) - a.yaw)
      a.yaw = this.front ? wrap(a.yaw + clamp(turn, -STEP * 4.8, STEP * 4.8)) : heading(dir)
      const strafe = Math.sin(this.time * 1.4 + a.index) * 1.4
      wish.addScaledVector(v(1, 0, 0).applyAxisAngle(UP, a.yaw), strafe)
      if (dir.length() < 3.3) wish.addScaledVector(dir.setY(0).normalize(), -3.3)
      const ready =
        (!this.front || Math.abs(turn) < 0.21) &&
        a.shootCooldown <= 0 &&
        a.knock <= 0 &&
        !this.gear.obscured(a.eye, targetPos)
      const shotAt = ready && (this.front ? this.bots.aim(this, a, targetPos) : targetPos)
      if (shotAt) {
        const origin = a.eye
        const t = this.time * 14.71 + a.index * 31
        if (!this.front) {
          const spread = dir.length() * 0.043
          shotAt.add(v(Math.sin(t) * spread, 0.12 + Math.cos(t * 2.1) * spread, Math.cos(t) * spread))
        }
        const shot = shotAt.sub(origin).normalize()
        const hit = this.shop.ray(origin, shot, this.front ? (sniper ? 73 : 53) : 34, a.body)
        this.emit({
          type: 'fire',
          at: origin,
          end: hit?.at ?? origin.clone().addScaledVector(shot, 27),
          tint: TINT[a.team],
          value: 0,
        })
        const device = a.mountedTarget && this.bots.isDevice(a, a.mountedTarget)
        const damage = target === this.player ? (this.front ? 9 : 6) : device ? 14 : this.front ? 21 : 15
        if (hit) this.strike(hit, shot, sniper ? damage * 2 : damage, 42, a)
        a.shootCooldown = this.front
          ? 0.33 + id * 0.035 + Math.abs(Math.cos(t)) * 0.42
          : 0.76 + id * 0.08 + Math.abs(Math.cos(t)) * 0.66
        if (sniper) a.shootCooldown *= 2
      }
    } else if (dist > 0.3)
      a.yaw = this.front
        ? wrap(a.yaw + clamp(wrap(heading(wish) - a.yaw), -STEP * 5, STEP * 5))
        : heading(wish)
    a.mood -= STEP
    let hop = false
    if (a.mood <= 0) {
      if (a.lastPos.distanceTo(p) < 0.85 && dist > 2) {
        a.steer = a.steer ? 0 : Math.sin(this.time + a.index) > 0 ? 1 : -1
        hop = true
      } else a.steer = 0
      a.lastPos = p
      a.mood = 0.93
    }
    if (a.steer) wish.applyAxisAngle(UP, a.steer * 1.47)
    this.walk(a, wish, hop)
  }
  private updateCar() {
    if (!this.redDriving || this.shop.grip?.rig === this.site.red.rig) return
    const car = this.site.red.rig
    const q = this.site.red.rotation,
      pos = this.site.red.position
    const pad = this.plate.position
    const challenger = [...this.shop.rigs].find(
      (r) => r.seat && r.team === 'blue' && r.seat.position.distanceTo(pad) < 4.8
    )
    const other = challenger?.seat?.position
    const delta = (other ?? pad).clone().sub(pos).setY(0)
    const dist = delta.length()
    if (other && dist < 12 && this.time > this.redShot) {
      const gun = car.find('turret')
      if (gun) this.cannon(gun, other, false)
      this.redShot = this.time + 2.14
    }
    const diff = wrap(heading(delta) - heading(forward(q)))
    const reverse = this.redBack > 0
    const fast = car.speed
    const stop = !other && dist < 1.53
    this.redBack -= STEP
    if (!stop && fast < 0.46 && this.redBack <= 0) this.redStuck += STEP
    else this.redStuck = 0
    if (this.redStuck > 1.7) {
      this.redBack = 1.65
      this.redStuck = 0
      if (UP.clone().applyQuaternion(q).y < 0.3) upright(car, heading(delta))
    }
    const limit = other ? 8 : clamp(dist * 1.05, 1.9, 5.65)
    const power = reverse ? -0.86 : fast > limit ? 0 : other ? 1 : clamp(dist * 0.16, 0.38, 0.89)
    drivePhysics(
      car,
      stop ? 0 : power,
      stop ? 0 : clamp(diff * 1.85, -1, 1),
      stop || (!reverse && fast > limit + 1),
      true
    )
    if (!stop && fast < 0.8 && !reverse && car.powered && Math.abs(diff) < 0.62 && dist > 2) {
      car.impulse(delta.normalize().multiplyScalar(2.2))
    }
  }
  private updateTurrets() {
    for (const p of this.turrets.keys()) if (!this.shop.parts.has(p.id)) this.turrets.delete(p)
    for (const p of this.shop.parts.values()) {
      const guard = p.kind === 'guard' && p.rig.parts.length > 1
      const drone = (p.kind === 'turret' || p.kind === 'cannon') && p.rig.find('sight')
      if ((guard || drone) && this.front?.vehicle(p.rig)?.disabled) continue
      if (!(guard || drone) || p.rig === this.shop.grip?.rig || !p.rig.team) continue
      if ((this.turrets.get(p) ?? 0) > this.time) continue
      let target: Fighter | undefined
      let best = 21
      for (const a of this.actors) {
        if (
          !a.alive ||
          a.team === p.rig.team ||
          a.shield > 0 ||
          (a === this.player && (!this.inMatch || !!this.driving))
        )
          continue
        const offset = a.pos.sub(p.position),
          dist = offset.length()
        if (dist >= best || this.gear.obscured(p.position, a.pos)) continue
        const hit = this.shop.ray(p.position, offset.normalize(), dist + 0.1, p.rig.body)
        if (hit?.handle === a.collider.handle) {
          target = a
          best = dist
        }
      }
      const aim = this.front ? this.bots.track(this, p, target, target?.pos) : target?.pos
      if (target) p.bearing = heading(target.pos.sub(p.position))
      if (aim) this.cannon(p, aim, false)
      else this.turrets.set(p, this.time + 0.24)
    }
  }
  private crew(a: Fighter, p: Part) {
    if (!this.shop.parts.has(p.id)) {
      this.turrets.delete(p)
      a.cargo = undefined
      this.front?.killed(this, a)
      a.hp = 0
      a.respawn = 3.4
      return
    }
    if (p.rig.parts.length > 1 || this.shop.grip?.rig === p.rig || this.hoist.load === p.rig) {
      a.unpack = 0
      return
    }
    p.bearing = undefined
    a.unpack += STEP
    if (a.unpack < 1.35 || (a.unpack < 3.25 && p.rig.speed > 1.5)) return
    const at = this.safePoint(p.position, 0, p.rig.body)
    this.shop.erase(p)
    this.turrets.delete(p)
    a.cargo = undefined
    a.hp = p.health
    a.target = undefined
    a.losUpdate = 0
    a.body.setTranslation(at, true)
    a.body.setLinvel(ZERO, true)
    a.body.setEnabled(true)
  }
  private updateShells() {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]
      s.life -= STEP
      s.vel.y -= this.gravity * STEP * (s.kind === 'rocket' ? 0.08 : 1)
      const hit = this.shop.ray(
        s.pos,
        s.vel.clone().normalize(),
        s.vel.length() * STEP + 0.046,
        s.vehicle?.body.isValid() ? s.vehicle.body : s.owner?.body
      )
      if (hit || s.life <= 0) {
        const at = hit?.at ?? s.pos
        if (s.kind === 'smoke') {
          this.gear.smoke.push({
            at: at.clone().addScaledVector(UP, 0.64),
            until: this.time + 10,
            radius: 0.4,
          })
          this.emit({ type: 'throw', at })
        } else if (s.kind === 'trash') {
          this.explode(
            at,
            s.owner,
            s.split ? 3.65 : s.owner ? 4.8 : 3.75,
            s.split ? 0.65 : s.owner ? 1.04 : 0.41,
            s.team,
            true
          )
        } else if (s.kind === 'rocket') {
          this.explode(at, s.owner, 5, 1.5)
          if (hit?.part?.kind === 'deck') this.hitObject(hit.part, 185, s.owner)
        } else if (s.kind === 'bag') this.explode(at, s.owner, 6.18, 1, undefined, true)
        else this.explode(at, s.owner)
        this.shells.splice(i, 1)
      } else s.pos.addScaledVector(s.vel, STEP)
    }
  }
  private impacts() {
    for (const [rig, t] of this.impact) if (t < this.time || !this.shop.rigs.has(rig)) this.impact.delete(rig)
    for (const { h1, h2 } of this.shop.step()) {
      const a = this.byHandle.get(h1) ?? this.byHandle.get(h2)
      const p = this.shop.colliders.get(h1) ?? this.shop.colliders.get(h2)
      if (!a || !p || p.kind === 'parcel' || !a.alive || a.hurtCooldown > 0 || this.impact.has(p.rig))
        continue
      const rig = p.rig
      const vel = rig.velocity,
        speed = vel.length()
      if (
        speed < 5.8 ||
        !this.shop.rigs.has(rig) ||
        (a === this.player && this.grapple.immune(rig, this.time))
      )
        continue
      if (this.front && this.front.vehicle(rig) && rig.team === a.team) continue
      const strike = clamp(speed * Math.sqrt(rig.mass) * 1.8, 12, 100)
      this.hurt(
        a,
        Math.round(strike),
        vel.multiplyScalar(0.95).addScaledVector(UP, 5.2),
        rig === this.driving ? this.player : undefined
      )
      this.impact.set(rig, this.time + 0.16)
      a.hurtCooldown = 0.65
    }
  }
  private score() {
    const pad = this.plate,
      inv = pad.rotation.invert()
    let side: Team | undefined
    let present: Team | undefined
    this.contested = false
    this.parking = false
    const onGround = pad.position.y < 4 && Math.abs(UP.clone().applyQuaternion(pad.rotation).y) > 0.64
    if (onGround && this.hoist.load !== pad.rig) {
      for (const rig of this.shop.rigs) {
        const seat = rig.seat
        if (
          !seat ||
          !rig.team ||
          !rig.find('tag') ||
          rig === this.hoist.load ||
          rig === this.shop.grip?.rig ||
          pad.rig === this.shop.grip?.rig
        )
          continue
        const local = seat.position.sub(pad.position).applyQuaternion(inv)
        if (Math.abs(local.x) > 2.94 || Math.abs(local.z) > 3.16 || Math.abs(local.y) > 2.23) continue
        if (rig === this.driving) this.parking = true
        if (present && present !== rig.team) {
          this.contested = true
          break
        }
        present = rig.team
        if (rig.speed < 1.42 && pad.rig.speed < 1.25) side = rig.team
      }
    }
    if (this.contested) side = undefined
    if (this.owner !== side) {
      this.owner = side
      this.capture = 0
      this.parkRewarded = false
    }
    if (!side) return
    this.capture = Math.min(this.capture + STEP, HOLD)
    if (this.capture >= HOLD && !this.parkRewarded) {
      this.parkRewarded = true
      if (this.inMatch) {
        this.result = side
        this.drop(false)
        this.emit({ type: 'finish', text: TEAM_NAME[side] + '停车成功' })
      } else this.emit({ type: 'finish', text: '停车成功！本次节省 2 元' })
    }
  }

  manualEvent() {
    if (!this.moving) return
    if (this.front && this.time < this.nextManual) {
      this.notice('异变冷却 · ' + Math.ceil(this.nextManual - this.time) + ' 秒')
      return
    }
    this.disrupt()
    if (this.front) this.nextManual = this.time + 42
  }
  disrupt(which = (this.event + 1) % (this.front ? weather.length : 3)) {
    if (!this.moving) return
    this.event = which
    this.eventLeft = which === 2 ? 4 : 8
    this.nextEvent = this.matchTime + (this.front ? 61 + Math.random() * 23 : 26)
    this.emit({ type: 'event', text: weather[which] })
    if (which === 2) {
      const center = this.front ? (this.front.inside?.point ?? this.plate.position) : v()
      for (let i = 0; i < 8 && this.broken.size < 32; i++) {
        const p = this.shop.make(
          i % 3 === 1 ? 'fridge' : i % 3 === 2 ? 'chair' : 'sofa',
          v(Math.cos(i * 6.98 + this.time) * 9, 14 + i * 1.57, Math.sin(i * 6.98 + this.time) * 9).add(
            center
          ),
          angle(i, 0.26, 0.36)
        )
        p.body.setAngvel(v(1, i * 0.55, 0.4), true)
        this.broken.set(p.root, this.time + 24)
      }
    } else if (which === 0 || which === 1 || which === 4) {
      for (const rig of this.shop.rigs) {
        if (rig.mass < 60 && rig !== this.shop.grip?.rig && !rig.find('tag'))
          rig.impulse(v(0, (which === 0 ? 6.1 : 2.8) * rig.mass, 0))
      }
    }
  }

  tick(c: Controls) {
    if (this.result || this.garage.frozen) return
    this.garage.charge = Math.min(FREEZE, this.garage.charge + STEP / 2)
    this.time += STEP
    this.cooldown = Math.max(0, this.cooldown - STEP)
    this.rescue = Math.max(0, this.rescue - STEP)
    this.eventLeft = Math.max(0, this.eventLeft - STEP)
    if (this.inMatch) {
      this.matchTime += STEP
      if (this.matchTime > this.nextEvent) {
        const pool = weather.map((_, i) => i).filter((i) => i !== this.event && (this.front || i < 3))
        this.disrupt(pool[Math.floor(Math.random() * pool.length)])
      }
    }
    this.shop.world.gravity.y = -this.gravity
    if (this.dev.ammo) this.reloading = 0
    if (this.reloading > 0) {
      this.reloading = Math.max(0, this.reloading - STEP)
      if (!this.reloading) {
        const count = Math.min(this.reserveAmmo, this.weapon.ammo - this.clips[this.gun])
        this.clips[this.gun] += count
        if (this.limited) this.gear.rounds -= count
      }
    }
    const a = this.player
    if (this.moving) {
      if (c.shoot && !this.shop.grip) this.fire()
      if (!this.dev.ammo && !this.cooldown && !this.reloading && !this.driving && !this.clips[this.gun] && !this.shop.grip)
        this.emptyClip()
      const part = this.shop.moveHand(this.eye, this.direction)
      if (part) this.onDetached(part)
      if (this.driving) {
        const rig = this.driving
        const hook = this.hook
        if (this.hoist.load && (!hook || !this.shop.rigs.has(this.hoist.load))) this.hoist.detach()
        const outage = (this.front?.vehicle(rig)?.jammedUntil ?? 0) > this.time
        if (outage) {
          this.hoist.detach()
        } else if (this.flying) {
          fly(this.controlled!, c, this.yaw, this.gravity, this.hoist.load?.mass)
        } else {
          const yaw = heading(forward(this.controlled!.rotation))
          if (Math.abs(c.z) > 0.09 || Math.abs(c.x) > 0.12) this.yaw += wrap(yaw - this.yaw) * 0.073
          drivePhysics(rig, c.z || Number(rig.active), -c.x, c.brake || c.jump, true)
        }
        if (hook) {
          if (this.hoist.load) this.hoist.pull(hook, this.flying, this.gravity, this.yaw)
          else this.hoist.scan(this.shop, hook, this.sightline(), this.flying)
        }
      } else {
        const wish = v(c.x, 0, -c.z)
          .clampLength(0, 1)
          .applyAxisAngle(UP, this.yaw)
          .multiplyScalar(
            (this.gear.rushing > this.time ? 1.38 : 1) *
              (c.sprint ? 10.4 : this.shop.grip ? 5.3 : c.aim ? 3.5 : 6.7)
          )
        this.walk(a, wish, c.jump)
        a.yaw = this.yaw
      }
    }
    this.grapple.tick(this)
    c.jump = false
    for (const f of this.actors) {
      if (f.cargo) {
        this.crew(f, f.cargo)
        continue
      }
      f.shield = Math.max(0, f.shield - STEP)
      f.flash = Math.max(0, f.flash - STEP)
      f.shootCooldown = Math.max(0, f.shootCooldown - STEP)
      f.knock = Math.max(0, f.knock - STEP)
      f.hurtCooldown = Math.max(0, f.hurtCooldown - STEP)
      if (f.respawn > 0) {
        f.respawn = Math.max(0, f.respawn - STEP)
        if (!f.respawn) this.respawn(f)
      } else if (f !== a) this.think(f)
      if (!f.alive || (f === a && this.driving)) continue
      const pos = f.pos
      if (this.front && pos.y < -1.85) {
        f.body.setTranslation(this.safePoint(this.front.shore(pos), 2, f.body), true)
        f.body.setLinvel(ZERO, true)
        const immune = f === a && this.dev.god
        if (!immune) f.hp = Math.max(1, f.hp - 18)
        if (f === a) {
          this.drop(false)
          this.notice(immune ? '已捞上岸' : '已捞上岸 · 生命 −18')
          if (!immune) this.front.lastDamage = this.time
        }
      } else if (
        pos.y < -4 ||
        pos.y > 40 ||
        Math.abs(pos.x) > this.bounds.x + 1 ||
        Math.abs(pos.z) > this.bounds.z + 1
      )
        this.respawn(f)
    }
    if (this.front) this.front.drive(this)
    else this.updateCar()
    this.updateTurrets()
    this.stunt.tick(this)
    this.surplus.tick(this)
    this.updateShells()
    for (const rig of this.shop.rigs) {
      const pos = rig.position
      if (
        pos.y < (this.front ? -2.85 : -4) ||
        pos.y > 46 ||
        Math.abs(pos.x) > this.bounds.x + 1 ||
        Math.abs(pos.z) > this.bounds.z + 1
      ) {
        if (this.shop.grip?.rig === rig) this.drop(false)
        if (this.hoist.load === rig) this.hoist.detach()
        const at = this.front
          ? this.front.shore(pos)
          : rig === this.plate.rig
            ? v(0, 1, 0)
            : v(clamp(pos.x, -20, 20), 2, clamp(pos.z, -29, 29))
        upright(rig, 0, at)
        rig.active = false
      }
      if (this.shop.grip?.rig === rig || this.hoist.load === rig) continue
      if (
        rig !== this.driving &&
        !this.front?.isDriving(rig) &&
        !(this.redDriving && this.site.red.rig === rig)
      )
        drivePhysics(rig, rig.active ? 1 : 0, 0, false, false)
      if (
        this.front &&
        this.event === 4 &&
        this.eventLeft > 0 &&
        rig.mass < 60 &&
        !rig.anchored &&
        !rig.seat &&
        !rig.find('tag') &&
        rig !== this.grapple.line?.rig
      ) {
        let best = 35 ** 2,
          pull: Vector3 | undefined
        for (const s of this.front.sectors) {
          const d = s.point.sub(pos),
            q = d.lengthSq()
          if (q < best) {
            best = q
            pull = d
          }
        }
        if (pull) {
          const wind = pull.normalize().multiplyScalar(11)
          wind.y += 1.6
          rig.impulse(
            wind
              .sub(rig.velocity)
              .clampLength(0, 14)
              .multiplyScalar(STEP * rig.mass * 3.4)
          )
        }
      }
      if (this.event === 1 && this.eventLeft > 0 && rig.mass < 65) {
        rig.impulse(v((8 + Math.sin(this.time * 3) * 3) * STEP * rig.mass, 0, 0))
      }
    }
    this.impacts()
    for (const [p, t] of this.broken) {
      if (
        !this.shop.parts.has(p.id) ||
        p.rig.parts.length > 1 ||
        this.shop.grip?.rig === p.rig ||
        p.rig === this.driving ||
        p.rig === this.hoist.load
      ) {
        this.broken.delete(p)
      } else if (t < this.time || (this.front && this.gear.recycle(this, p))) {
        this.shop.erase(p)
        this.broken.delete(p)
      }
    }
    if (this.front) {
      this.gear.tick(this, c.aim)
      this.front.tick(this)
    } else this.score()
    if (this.hoist.load && !this.shop.rigs.has(this.hoist.load)) this.hoist.detach()
    if (this.hoist.target && !this.shop.parts.has(this.hoist.target.id)) this.hoist.target = undefined
  }
}
