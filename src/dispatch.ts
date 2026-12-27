import R from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import type { Fighter, Game } from './game.ts'
import type { Team } from './items.ts'
import type { Part } from './workshop.ts'
import type { PortRoutes } from './navigation.ts'
import { angle, copy, specs, STEP, TEAM_NAME, UP, v } from './items.ts'

export const contracts = {
  express: { name: '跨江到付', time: 54, goal: '送进 E，拦住去 A 的红方', value: 18 },
  crown: { name: '金袋之王', time: 45, goal: '留在中场，每持袋 3 秒扣敌方 1 兵力', value: 15 },
  hot: { name: '击鼓传包', time: 36, goal: '倒计时结束时，把袋子留在北岸', value: 14 },
} as const
export type Contract = keyof typeof contracts
const rotation: Contract[] = ['express', 'crown', 'hot']
const opposite = (team: Team) => (team === 'blue' ? 'red' : 'blue')
const end = (team: Team) => (team === 'blue' ? 4 : 0)
const direction = (team: Team) => (team === 'blue' ? -1 : 1)
const clock = (n: number) => Math.max(0, Math.ceil(n))

// The parcel is either an actual loose part or on one carrier. Throwing it re-enters the rigid-body world.
export class Dispatch {
  mode?: Contract
  carrier?: Fighter
  loose?: Part
  position = v()
  lastTeam?: Team
  next = 22
  until = 0
  index = 0
  pickups = 0
  passes = 0
  deliveries = 0
  paid = { blue: 0, red: 0 }
  earned = { blue: 0, red: 0 }

  private noReturn = 0
  private pickupAt = 0
  private holding = { blue: 0, red: 0 }
  private pursuit = new Set<number>()
  private cutoff?: number
  private review = 0
  private started = 0
  private lastThrow = 0
  private warned = false
  private previous?: Fighter

  get contract() {
    return this.mode && contracts[this.mode]
  }
  get midfield() {
    return Math.abs(this.position.z) <= 43 && this.position.y < 5.6
  }
  get danger(): Team | undefined {
    return this.position.z > 12 ? 'blue' : this.position.z < -12 ? 'red' : undefined
  }
  remaining(g: Game) {
    return clock(this.until - g.time)
  }
  owner(g: Game) {
    if (this.carrier) return this.carrier.team
    const rig = this.loose?.rig
    if (rig && (g.shop.grip?.rig === rig || g.hoist.load === rig)) return 'blue'
    return rig?.team
  }
  isMine(g: Game) {
    return this.carrier === g.player
  }
  callout(g: Game) {
    const own = this.owner(g)
    const me = this.isMine(g)
    if (this.mode === 'hot')
      return this.danger === 'red' ? '守住北岸' : this.danger === 'blue' ? '把包扔过江' : '扔到北岸'
    if (this.mode === 'crown')
      return me
        ? this.midfield
          ? '守住金袋'
          : '返回中场'
        : own === 'blue'
          ? '护送金袋'
          : own === 'red'
            ? '拦截金袋'
            : '抢袋留在中场'
    return me
      ? '投进北油库'
      : own === 'blue'
        ? '护送到 E'
        : own === 'red'
          ? '拦截去 A 的金袋'
          : '抢金袋送到 E'
  }
  private drop(g: Game, at: Vector3, velocity = v()) {
    const rig = g.shop.make('parcel', at)
    rig.body.setLinvel(velocity, true)
    rig.body.setAngvel(v(1.2, 1.7, -1.5), true)
    this.position.copy(at)
    this.loose = rig.root
    this.pickupAt = g.time + 0.13
  }
  private erase(g: Game) {
    const p = this.loose
    this.loose = undefined
    if (!p || !g.shop.parts.has(p.id)) return
    if (g.hoist.load === p.rig && p.rig.parts.length === 1) g.hoist.detach()
    g.shop.erase(p)
  }
  start(g: Game, mode: Contract = rotation[this.index % 3]) {
    if (this.mode || !g.front || g.result) return
    this.mode = mode
    this.started = g.time
    this.until = g.time + contracts[mode].time
    this.holding = { blue: 0, red: 0 }
    this.earned = { blue: 0, red: 0 }
    this.lastTeam = undefined
    this.previous = undefined
    this.warned = false
    this.review = 0
    const lane = [0, 66, -66, 0, -66, 66][this.index++ % 6]
    this.drop(g, v(lane === -66 && !g.front.deck ? 0 : lane, 7.1, 0))
    g.emit({
      type: 'event',
      text:
        contracts[mode].name +
        ' · ' +
        (mode === 'crown' ? '抢到金袋留在中场' : mode === 'hot' ? '把金袋扔到北岸' : '抢金袋送进 E'),
    })
  }
  pick(g: Game, a: Fighter) {
    const p = this.loose
    if (
      !this.mode ||
      !a.alive ||
      !p ||
      !g.shop.parts.has(p.id) ||
      p.rig.parts.length !== 1 ||
      p.rig === g.hoist.load ||
      p.rig === g.shop.grip?.rig
    )
      return false
    if (g.time < this.pickupAt || (a === this.previous && g.time < this.noReturn)) return false
    if (a === g.player && (g.shop.grip || g.hoist.load || g.driving?.team === 'red')) return false
    const wasPass =
      a !== g.player && this.previous === g.player && g.time - this.lastThrow < 2.4 && a.team === 'blue'
    if (wasPass) this.passes++
    this.erase(g)
    this.carrier = a
    this.position.copy(a === g.player && g.controlled ? g.controlled.position : a.pos)
    this.lastTeam = a.team
    this.review = 0
    if (a === g.player) {
      this.pickups++
      g.emit({ type: 'join', text: '接到金袋 · ' + this.callout(g), at: this.position.clone() })
    } else if (wasPass) g.notice(a.name + ' 接住了！')
    return true
  }
  private receiver(g: Game, a: Fighter) {
    const target = g.front!.sectors[end(a.team)]
    return target.point
  }
  private throwMotion(g: Game, a: Fighter, toss: boolean) {
    const me = a === g.player
    const body = me && g.driving ? g.driving.body : a.body
    const at = me ? g.eye : a.eye
    const velocity = copy(body.linvel()).multiplyScalar(0.36).clampLength(0, 7)
    const origin = at.clone().addScaledVector(UP, 0.42)
    if (toss) {
      const dir = me ? g.direction : this.receiver(g, a).sub(at).setY(0).normalize()
      if (!me && this.mode === 'hot') dir.set(0, 0, direction(a.team))
      const clearance = me && g.driving ? 2.95 : 1.05
      const hit = g.shop.ray(origin, dir, clearance + 0.56, body)
      origin.addScaledVector(dir, Math.max(0, Math.min(clearance, (hit?.distance ?? Infinity) - 0.56)))
      velocity.addScaledVector(dir, me ? 25 : 22)
      velocity.y += me ? 5.1 : 6.4
    } else velocity.y = 3.6
    return { origin, velocity, body }
  }
  private shape = new R.Ball(specs.parcel.size.x * 0.5)
  // The guide uses the actual hand offset, current gravity, drag and swept radius. End at the first obstruction.
  trace(g: Game, points: Vector3[]) {
    if (!this.isMine(g)) return 0
    const { origin, velocity, body } = this.throwMotion(g, g.player, true)
    const step = STEP * 5,
      gravity = g.gravity
    const rot = angle()
    for (let i = 0; i < points.length; i++) {
      velocity.y -= gravity * step * 0.5
      velocity.multiplyScalar(1 / (1 + 0.23 * step))
      const hit = g.shop.world.castShape(
        origin,
        rot,
        velocity,
        this.shape,
        0,
        step,
        true,
        undefined,
        undefined,
        undefined,
        body
      )
      origin.addScaledVector(velocity, hit?.time_of_impact ?? step)
      points[i].copy(origin)
      if (hit) return i + 1
      velocity.y -= gravity * step * 0.5
    }
    return points.length
  }
  release(g: Game, toss: boolean) {
    const a = this.carrier
    if (!a) return
    const me = a === g.player
    const { origin, velocity } = this.throwMotion(g, a, toss)
    this.previous = a
    this.noReturn = g.time + (toss ? 0.9 : 0.52)
    this.lastThrow = toss ? g.time : -10
    this.carrier = undefined
    this.drop(g, origin, velocity)
    this.review = 0
    if (me && toss) g.emit({ type: 'throw', text: '金袋出手！', at: origin })
  }
  // Limit diversion to a few volunteers. The player's explicit squad orders take precedence.
  private selectRunners(g: Game) {
    this.review = g.time + 1.25
    this.pursuit.clear()
    this.cutoff = undefined
    for (const team of ['blue', 'red'] as const) {
      const candidates = g.actors
        .filter(
          (a) =>
            a !== g.player &&
            a.team === team &&
            a !== this.carrier &&
            a.alive &&
            !(team === 'blue' && g.front!.focus && a.index % 4 === 3)
        )
        .map((a) => ({ a, rank: a.pos.distanceTo(this.position) + (a.role === 0 ? -7 : 0) }))
      candidates.sort((a, b) => a.rank - b.rank)
      if (this.mode === 'express' && this.carrier && this.carrier.team !== team && candidates.length > 2) {
        const goal = this.receiver(g, this.carrier)
        // One runner waits near the destination instead of the whole team trailing a faster truck.
        const defense = candidates
          .slice(1)
          .sort((x, y) => x.a.pos.distanceToSquared(goal) - y.a.pos.distanceToSquared(goal))[0]
        this.cutoff = defense.a.index
      }
      // A team that has lost a parcel's worth of tickets sends one more interceptor.
      // Pulling a soldier away from the flags leaves room for a counter-push.
      const enemy = opposite(team)
      const chasing = this.carrier?.team === enemy && this.paid[enemy] - this.paid[team] >= contracts.hot.value
      const count = this.carrier?.team === team ? 1 : chasing ? 3 : 2
      if (this.cutoff !== undefined && this.carrier?.team === enemy)
        candidates.splice(candidates.findIndex(p => p.a.index === this.cutoff), 1)
      for (const p of candidates.slice(0, count)) this.pursuit.add(p.a.index)
    }
  }
  // Couriers, their escort and the interceptors can run while their weapons are down.
  running(a: Fighter) {
    return (
      !!this.mode &&
      !a.target &&
      !a.mountedTarget &&
      (a === this.carrier || this.pursuit.has(a.index) || a.index === this.cutoff)
    )
  }
  route(g: Game, a: Fighter, at: Vector3, nav: PortRoutes) {
    if (!this.mode) return
    const id = a.index
    if (a === this.carrier) {
      if (this.mode === 'crown') {
        if (!this.midfield) return nav.towards(at, 2, g.front!.sectors[2].point, id)
        return at.clone().add(v(Math.cos(g.time * 0.65 + id) * 4, 0, Math.sin(g.time * 0.65 + id) * 3))
      }
      return nav.towards(at, end(a.team), this.receiver(g, a), id)
    }
    if (id === this.cutoff && this.carrier && this.mode === 'express' && this.carrier.team !== a.team) {
      const gate = this.receiver(g, this.carrier),
        to = this.position.clone().sub(gate).setY(0).clampLength(0, 10)
      const guard = gate.add(to)
      if (at.distanceToSquared(guard) < 21 ** 2) return guard
      return nav.towards(at, end(this.carrier.team), guard, id)
    }
    if (!this.pursuit.has(id)) return
    const target = this.position.clone()
    if (this.carrier?.team === a.team) target.add(v((id % 2 ? 1 : -1) * 3.5, 0, 3 * direction(a.team)))
    if (at.distanceToSquared(target) < 7 ** 2) return target
    return nav.towards(at, 5, target, id)
  }
  private penalty(g: Game, winner: Team, amount: number) {
    const f = g.front!,
      loser = opposite(winner)
    const loss = Math.min(amount, f.reserves[loser])
    f.reserves[loser] -= loss
    this.paid[winner] += loss
    this.earned[winner] += loss
  }
  private finish(g: Game, text: string, winner?: Team) {
    if (!g.front) return
    if (
      winner &&
      winner === 'blue' &&
      (this.isMine(g) ||
        (this.previous === g.player && g.time - this.lastThrow < 3) ||
        (this.loose && this.owner(g) === 'blue'))
    )
      this.deliveries++
    g.front.report(g, text, winner ?? 'blue')
    g.emit({ type: 'spark', at: this.position.clone(), tint: 0xffdb1a, value: 3 })
    if (this.isMine(g) || this.position.distanceToSquared(g.eye) < 35 ** 2) g.notice(text)
    this.erase(g)
    this.carrier = this.mode = undefined
    this.pursuit.clear()
    this.next = Math.max(g.time + 25, this.started + 83)
  }
  private takeNearby(g: Game, p: Part) {
    if (
      p.rig.parts.length !== 1 ||
      g.shop.grip?.rig === p.rig ||
      p.rig === g.hoist.load ||
      g.time < this.pickupAt
    )
      return
    let nearest = Infinity,
      buyer: Fighter | undefined
    for (const a of g.actors) {
      if (!a.alive || (a === this.previous && g.time < this.noReturn)) continue
      const me = a === g.player
      if (me && (g.shop.grip || g.hoist.load || g.driving?.team === 'red')) continue
      const seat = me ? g.controlled : undefined
      const origin = seat ? seat.position : a.pos
      const dir = this.position.clone().sub(origin)
      const distance = dir.length()
      if (distance > (seat ? 3.1 : me ? 2.5 : 1.86) || distance >= nearest) continue
      const block = g.shop.ray(
        origin,
        dir.normalize(),
        distance,
        seat?.rig.body ?? a.body,
        (c) => !g.byHandle.has(c.handle)
      )
      if (block && block.part !== p) continue
      buyer = a
      nearest = distance
    }
    if (buyer) this.pick(g, buyer)
  }
  tick(g: Game, nav: PortRoutes) {
    const f = g.front!
    if (!this.mode) {
      if (g.time >= this.next && g.time < 572 && Math.min(f.reserves.blue, f.reserves.red) > 22) this.start(g)
      if (!this.mode) return
    }
    const a = this.carrier
    if (a) {
      const me = a === g.player
      if (!a.alive || (me && g.driving?.team === 'red')) this.release(g, false)
      else {
        this.position.copy(me && g.controlled ? g.controlled.position : a.pos)
        if (!me) {
          const point = this.receiver(g, a)
          if (
            (this.mode === 'hot' && this.until - g.time < 2.3) ||
            (this.mode === 'express' &&
              a.pos.distanceToSquared(point) < 22 ** 2 &&
              !f.sectors[end(a.team)].moving)
          )
            this.release(g, true)
        }
      }
    }
    const p = this.loose
    if (p) {
      if (!g.shop.parts.has(p.id)) this.drop(g, v(0, 4, 0))
      else {
        this.position.copy(p.position)
        if (this.position.y < -1.55) {
          this.erase(g)
          this.drop(g, v(0, 4, 0))
          this.lastTeam = undefined
        } else this.takeNearby(g, p)
      }
    }
    if (g.time >= this.review) {
      nav.refresh([...f.site.relays, this], f.deck)
      this.selectRunners(g)
    }
    const owner = this.owner(g)
    if (owner) this.lastTeam = owner
    if (this.mode === 'express' && this.lastTeam) {
      const gate = f.sectors[end(this.lastTeam)]
      if (!gate.moving && gate.contains(this.position)) {
        const win = this.lastTeam
        this.penalty(g, win, contracts.express.value)
        this.finish(g, TEAM_NAME[win] + '投进 ' + gate.key + ' · 对方 −18', win)
        return
      }
    }
    if (this.mode === 'crown' && this.carrier && this.midfield) {
      const t = this.carrier.team
      this.holding[t] += STEP
      if (this.holding[t] + 0.00001 >= 3 && this.earned.blue + this.earned.red < contracts.crown.value) {
        this.holding[t] -= 3
        this.penalty(g, t, 1)
      }
    }
    if (this.mode === 'hot' && !this.warned && this.until - g.time <= 5) {
      this.warned = true
      g.notice('还剩 5 秒 · 扔去北岸！')
    }
    if (g.time + 0.000001 < this.until) return
    if (this.mode === 'hot') {
      const win = this.danger ? opposite(this.danger) : undefined
      if (win) this.penalty(g, win, contracts.hot.value)
      this.burst(g)
      this.finish(g, win ? TEAM_NAME[opposite(win)] + '签收臭包 · −14' : '包落中线 · 两岸拒收', win)
    } else if (this.mode === 'crown') {
      const { blue, red } = this.earned
      this.finish(
        g,
        '持袋得分 · 蓝 ' + Math.ceil(blue) + ' / 红 ' + Math.ceil(red),
        blue === red ? undefined : blue > red ? 'blue' : 'red'
      )
    } else this.finish(g, '超时退件 · 无人签收')
  }
  private burst(g: Game) {
    const at = this.position.clone()
    g.emit({ type: 'boom', at, value: 1 })
    g.gear.smoke.push({ at, until: g.time + 4.2, radius: 0.8 })
    for (const a of g.actors) {
      if (!a.alive || a.shield > 0 || (a === g.player && g.driving)) continue
      const delta = a.pos.sub(at),
        distance = delta.length()
      if (distance > 9) continue
      const block = g.shop.ray(
        at,
        delta.clone().normalize(),
        distance,
        a.body,
        (c) => !g.byHandle.has(c.handle) && g.shop.colliders.get(c.handle) !== this.loose
      )
      if (block) continue
      a.knock = 0.34
      a.body.setLinvel(
        delta
          .setY(0)
          .normalize()
          .multiplyScalar(12 - distance)
          .addScaledVector(UP, 14 - distance),
        true
      )
    }
  }
}
