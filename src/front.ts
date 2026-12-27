import type { Vector3 } from 'three'
import type { Fighter, Game } from './game.ts'
import { angle, clamp, forward, heading, STEP, TEAM_NAME, UP, v } from './items.ts'
import { fly } from './flight.ts'
import type { Team } from './items.ts'
import type { Part, Rig } from './workshop.ts'
import { drivePhysics } from './workshop.ts'
import { FieldWorks } from './field.ts'
import { upright } from './lot.ts'
import { BANK, HQ, PORT, positions } from './port.ts'
import type { PortSite } from './port.ts'
import { PortRoutes } from './navigation.ts'
import { SquadAid } from './squad.ts'
import { Dispatch } from './dispatch.ts'

export const RESERVES = 555
const drain = [0, 0, 0, 0.78, 1.14, 1.46]
export const TIME_LIMIT = 600
export const PER_SIDE = 16
export const colors = { blue: '#34bbff', red: '#ff6043', neutral: '#e8e8d9' }
export const side = (team: Team) => (team === 'blue' ? 1 : -1)
const squadNames = [
  '海风',
  '钟楼',
  '大副',
  '夜班',
  '七号',
  '货主',
  '铲车',
  '东风',
  '码头',
  '浪头',
  '海鸥',
  '稽查',
  '白鲸',
  '夜航',
  '蓝鲸',
  '船长',
]
export function callSign(index: number) {
  return squadNames[index % PER_SIDE] + (index < PER_SIDE ? ' 01' : ' 02')
}
export function spawnLine(index: number, team: Team) {
  const n = index % PER_SIDE
  const lane = n % 4
  const x = [-66, 0, 66, 0][lane] + (Math.floor(n / 4) - 1.5) * 2.4
  const z = (lane === 0 || lane === 2 ? 77 : 56) + (lane === 3 ? 7 : 0) + Math.floor(n / 4) * 1.4
  return v(x * side(team), 1.1, z * side(team))
}
export class Sector {
  posts: Partial<Record<Team, Part>> = {}
  boost = 0
  holding?: Team
  id: number
  key: string
  name: string
  flag: Part
  radius: number
  owner?: Team
  control = 0
  blue = 0
  red = 0
  moving = false

  constructor(id: number, flag: Part) {
    this.id = id
    const def = positions[id]
    this.key = def.key
    this.name = def.name
    this.radius = def.radius
    this.flag = flag
    if (id === 0 || id === 4) {
      this.owner = id === 0 ? 'blue' : 'red'
      this.control = side(this.owner)
    }
  }
  get title() {
    return this.key + ' · ' + this.name
  }
  get point() {
    return this.flag.position
  }
  get contested() {
    return this.blue > 0 && this.red > 0
  }
  get pressured() {
    return (this.owner === 'red' && this.blue > 0) || (this.owner === 'blue' && this.red > 0)
  }
  contains(pos: Vector3) {
    const d = this.point.sub(pos)
    return Math.abs(d.y) < 4.1 && d.x * d.x + d.z * d.z < this.radius * this.radius
  }
}
type Order = { objective: number; review: number }
export type Machine = {
  seat: Part
  home: Vector3
  team: Team
  ai: boolean
  hp: number
  max: number
  disabled: number
  fire: number
  stalled: number
  avoid: number
  order: Order
  temporary?: boolean
  selected: boolean
  lastHit: number
  jammedUntil: number
  charge: number
}
export type Report = { text: string; tint: Team; until: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const timeText = (t: number) =>
  Math.floor(Math.max(0, t) / 60) + ':' + String(Math.floor(Math.max(0, t)) % 60).padStart(2, '0')

export class Front {
  works = new FieldWorks()
  site: PortSite
  sectors: Sector[]
  reserves = { blue: RESERVES, red: RESERVES }
  held = { blue: 1, red: 1 }
  secured = 0
  losses = 0
  disabled = 0
  aid = new SquadAid()
  dispatch = new Dispatch()
  private support = false
  private rallied = { blue: 0, red: 0 }
  private nextRally = { blue: 0, red: 0 }
  flanks: Partial<Record<Team, { radio: Part; until: number; lane: number }>> = {}
  focus?: Sector
  order = 2
  spawn = -1
  inside?: Sector
  machines: Machine[] = []
  reports: Report[] = []
  lastDamage = -10
  private orders = new Map<number, Order>()
  private routes = new PortRoutes()
  private roads = new PortRoutes(true)
  private refresh = 0
  private tickCount = 0
  private driving = new Set<Rig>()
  private currentBridge = true
  constructor(site: PortSite) {
    this.site = site
    this.sectors = site.relays.map((p, i) => new Sector(i, p))
    for (const seat of [site.blue, site.red, site.flyer, site.aircraft, ...site.fleet]) {
      const max = seat.kind === 'van' ? 390 : 250
      this.register(seat, seat.rig.team!, max, site.fleet.includes(seat))
    }
    this.refreshRoutes()
  }
  register(seat: Part, team: Team, max: number, ai: boolean, temporary = false) {
    const m: Machine = {
      seat,
      home: seat.position,
      team,
      ai,
      hp: max,
      max,
      temporary,
      disabled: 0,
      fire: 0,
      stalled: 0,
      avoid: 0,
      order: { objective: seat.position.x < 0 ? 1 : 3, review: 20 },
      selected: false,
      lastHit: -5,
      jammedUntil: 0,
      charge: 0,
    }
    this.machines.push(m)
    return m
  }
  get deck() {
    return this.currentBridge
  }
  get bridgeAt() {
    return v(-66, -0.28, 0)
  }
  secureBridge(g: Game) {
    const b = this.site.bridge
    const rig = b.rig
    if (
      !g.shop.parts.has(b.id) ||
      rig.parts.length !== 1 ||
      b.position.distanceToSquared(this.bridgeAt) > 3.7 ** 2
    )
      return false
    rig.body.setTranslation(this.bridgeAt, true)
    rig.body.setRotation(angle(), true)
    rig.anchor(true)
    this.refreshRoutes()
    g.emit({ type: 'join', text: '西桥合龙 · 恢复通行', at: this.bridgeAt })
    return true
  }
  rebuildBridge(g: Game) {
    if (g.shop.parts.has(this.site.bridge.id)) return false
    const at = this.bridgeAt,
      offset = at.clone().sub(g.eye)
    if (offset.lengthSq() > 13 ** 2 || offset.normalize().dot(g.direction) < 0.82) return false
    if (
      g.actors.some(
        (a) => a.alive && Math.abs(a.pos.x + 66) < 7.6 && Math.abs(a.pos.z) < 4.3 && a.pos.y < 0.82
      )
    )
      return false
    const fresh = g.shop.make('deck', at)
    this.site.bridge = fresh.root
    return this.secureBridge(g)
  }
  private refreshRoutes() {
    const b = this.site.bridge
    this.currentBridge =
      b.rig.parts.includes(b) &&
      b.rig.body.isValid() &&
      b.position.distanceToSquared(this.bridgeAt) < 2 &&
      UP.clone().applyQuaternion(b.rotation).y > 0.84
    this.routes.refresh(
      this.dispatch.mode ? [...this.site.relays, this.dispatch] : this.site.relays,
      this.currentBridge
    )
    this.roads.refresh(this.site.relays, this.currentBridge)
  }
  report(g: Game, text: string, tint: Team) {
    this.reports.unshift({ text, tint, until: g.time + 5 })
    this.reports.length = Math.min(3, this.reports.length)
  }
  vehicle(rig?: Rig) {
    return rig ? this.machines.find((m) => m.seat.rig === rig) : undefined
  }
  setOrder(g: Game, i: number) {
    if (!this.sectors[i]) return
    this.order = i
    this.focus = this.sectors[i]
    g.notice((this.focus.owner === 'blue' ? '防守 ' : '进攻 ') + this.focus.title)
    for (const [id, order] of this.orders) if (id < PER_SIDE && id % 4 === 3) order.review = 0
  }
  private pick(g: Game, from: Vector3, team: Team, id: number, order: Order, car = false) {
    if (order.review > g.time) return this.sectors[order.objective]
    order.review = g.time + (car ? 8 : 4) + (id % 7) * 0.73
    const lane = id % 4
    const goal = lane === 0 ? 1 : lane === 2 ? 3 : 2
    const nav = car ? this.roads : this.routes
    const enemyBank = team === 'blue' ? 4 : 0
    const farFlank = team === 'blue' ? 3 : 1
    const bridgehead = [this.sectors[2], this.sectors[farFlank]].some((s) => s.owner === team && !s.moving)
    // Once a crossing is secured, a fire team pushes past the front instead of orbiting a safe flag.
    const raid = bridgehead && g.time > 42 && (id % 4 === 1 || (car && id % 3 === 1))
    let best = Infinity
    for (const s of this.sectors) {
      const defense = s.owner === team
      const distance = nav.distance(from, s.id)
      let rank = distance * 0.76
      if (s.id === order.objective) rank -= 13
      if (s.id === goal) rank -= 29
      if (s.moving) rank += 22
      if (defense) rank += s.pressured ? -33 : 100
      else if (!s.owner) rank -= 24
      else rank -= 3
      if (defense && s.id === goal && id % 8 === 0) rank -= 68
      // One nearby pair can man a post. Explicit player orders still take priority.
      if (!car && id % 8 === 3 && s.posts[team] && !s.moving && distance < 64 &&
          (team !== 'blue' || !this.focus) && (!defense || s.pressured)) rank -= 61
      if (s.id === enemyBank && !defense && raid) rank -= 118
      if (s.id === 4 - enemyBank && s.pressured && lane === 0) rank -= 73
      if (team === 'blue' && lane === 3 && this.focus?.id === s.id) rank -= 205
      if (
        this.flanks[team]?.lane === s.id &&
        (!defense || s.pressured) &&
        id % 4 === this.flanks[team]!.lane - 1
      )
        rank -= 142
      if (rank < best) {
        best = rank
        order.objective = s.id
      }
    }
    return this.sectors[order.objective]
  }
  destination(g: Game, a: Fighter, at: Vector3) {
    const courier = this.dispatch.route(g, a, at, this.routes)
    if (courier) return courier
    let work = this.orders.get(a.index)
    if (!work) {
      work = { objective: 2, review: 0 }
      this.orders.set(a.index, work)
    }
    const point = this.pick(g, at, a.team, a.index, work)
    const target = point.point
    const id = a.index
    const phi = id * 2.41 + Math.floor(g.time / 9) * 0.72
    const radius = 3.2 + (id % 6)
    const post = target.clone().add(v(Math.cos(phi) * radius, 0, Math.sin(phi) * radius * 0.75))
    if (at.distanceToSquared(target) < (point.radius + 1.6) ** 2) return post
    return this.routes.towards(at, point.id, post, id)
  }
  // A rout opens a physical fallback on the weaker flank. The same radio can be stolen, moved or destroyed.
  private reinforce(g: Game, team: Team) {
    const enemy = team === 'blue' ? 'red' : 'blue'
    const active = this.flanks[team]
    if (active) {
      if (active.until <= g.time || !g.shop.parts.has(active.radio.id)) {
        const rig = active.radio.rig
        if (g.shop.parts.has(active.radio.id) && rig !== g.shop.grip?.rig && rig !== g.hoist.load)
          g.shop.erase(active.radio)
        delete this.flanks[team]
        if (team === 'blue' && this.spawn === -3) this.spawn = -1
      }
      return
    }
    if (g.time < this.nextRally[team] || g.time < 45) return
    const losing =
      this.held[enemy] >= 4 ||
      (this.held[team] <= 2 &&
        this.held[team] <= this.held[enemy] &&
        this.reserves[enemy] - this.reserves[team] > 78)
    this.rallied[team] = clamp(this.rallied[team] + (losing ? 0.1 : -0.1), 0, 12)
    if (this.rallied[team] < 9) return
    const risk = (s: Sector) =>
      s[enemy] + (s.moving ? 8 : 0) + (s.owner === team ? 12 : 0) + (s.id === 1 && !this.deck ? 3 : 0)
    const lane = [this.sectors[1], this.sectors[3]].sort((a, b) => risk(a) - risk(b))[0].id
    const pos = v(lane === 1 ? -93 : 93, 17, side(team) * 45)
    const radio = g.shop.make('spawn', pos, angle(team === 'red' ? Math.PI : 0), team).root
    radio.serviceLimit = radio.health = 165
    this.flanks[team] = { radio, lane, until: g.time + 65 }
    this.rallied[team] = 0
    this.nextRally[team] = g.time + 105
    this.report(g, TEAM_NAME[team] + '夜班车 · ' + (lane === 1 ? '西' : '东') + '翼增援', team)
  }
  // Usable radios follow their current rig and its plate. Never read a collider after destruction.
  radioPoint(g: Game, radio: Part | undefined, team: Team) {
    if (
      !radio ||
      !g.shop.parts.has(radio.id) ||
      radio.rig.team !== team ||
      radio.rig === g.shop.grip?.rig ||
      radio.rig === g.hoist.load
    )
      return
    const at = radio.position
    if (at.y < 0 || at.y > 5.5) return
    return at
  }
  deploymentPoint(g: Game, index: number) {
    if (index === -2) return HQ
    if (index === -3) return this.radioPoint(g, this.flanks.blue?.radio, 'blue')
    if (index === -5) {
      const pad = this.radioPoint(g, g.surplus.radio(g), 'blue')
      if (pad && !g.actors.some((a) => a.team === 'red' && a.alive && a.pos.distanceToSquared(pad) < 12 ** 2))
        return pad
      return
    }
    if (index === -4) {
      const beacon = g.gear.placed.find((p) => p.tool === 'beacon' && p.until > g.time)
      return this.radioPoint(g, beacon?.part, 'blue')
    }
    const sector = this.sectors[index]
    if (sector?.owner === 'blue' && !sector.moving && !sector.pressured) return sector.point
  }
  spawnPlace(g: Game, a: Fighter): Vector3 {
    const team = a.team
    const home = HQ.clone().multiplyScalar(side(team)).setY(1)
    const selected = this.sectors[this.spawn]
    const radio =
      a === g.player
        ? this.spawn <= -3
          ? this.deploymentPoint(g, this.spawn)
          : undefined
        : this.flanks[team] &&
            a.index % 4 === this.flanks[team]!.lane - 1 &&
            this.sectors[this.flanks[team]!.lane].owner !== team
          ? this.radioPoint(g, this.flanks[team]?.radio, team)
          : undefined
    if (radio) return g.safePoint(radio, 2.25 + (a.index % 3) * 0.75, a.body, 1, a.index + g.time)
    if (a === g.player && this.spawn === -2) return g.safePoint(home, 1.2, a.body)
    const at =
      a === g.player
        ? this.sectors[this.order].point
        : this.sectors[this.orders.get(a.index)?.objective ?? 2].point
    const threats = g.actors
      .filter((b) => b.team !== team && b.alive && !(b === g.player && g.driving))
      .map((b) => b.pos)
    const danger = (pos: Vector3) => (threats.some((t) => t.distanceToSquared(pos) < 16 ** 2) ? 85 : 0)
    let choice = home,
      best = choice.distanceTo(at) + danger(home)
    for (const s of this.sectors) {
      if (s.owner !== team || s.pressured || s.moving) continue
      const rank = s.point.distanceTo(at) + 8 + danger(s.point)
      if (a === g.player && s === selected) {
        choice = s.point
        best = -Infinity
        break
      }
      if (rank < best) {
        choice = s.point
        best = rank
      }
    }
    for (const item of g.shop.parts.values()) {
      if (item.kind !== 'spawn') continue
      const pad = this.radioPoint(g, item, team)
      if (!pad) continue
      const rank = pad.distanceTo(at) - 3 + danger(pad)
      if (rank < best) {
        choice = pad
        best = rank
      }
    }
    if (this.orders.has(a.index)) this.orders.get(a.index)!.review = 0
    return g.safePoint(choice, 3.8 + (a.index % 4) * 0.73, a.body, 1, a.index + this.tickCount * 0.137)
  }
  private capture(g: Game, dt: number) {
    const own = g.controlled?.position ?? g.player.pos
    this.inside = undefined
    this.held.blue = this.held.red = 0
    const participants: { pos: Vector3; team: Team; weight: number }[] = []
    for (const a of g.actors) {
      if (!a.alive || (a === g.player && g.driving)) continue
      participants.push({
        pos: a.pos,
        team: a.team,
        weight: a === g.player && !this.dispatch.isMine(g) ? (g.gear.active.role === 0 ? 2.5 : 1.75) : 1,
      })
    }
    const infantry = participants.length
    if (g.controlled && g.driving?.team)
      participants.push({ pos: own, team: g.driving.team, weight: this.dispatch.isMine(g) ? 1.75 : 2.5 })
    for (const m of this.machines) {
      if (
        m.ai &&
        !m.selected &&
        m.hp > 0 &&
        m.seat.rig.team === m.team &&
        m.seat.rig !== g.hoist.load &&
        m.seat.rig !== g.shop.grip?.rig
      )
        participants.push({ pos: m.seat.position, team: m.team, weight: 1.75 })
    }
    this.works.scan(g, this.sectors)
    for (const s of this.sectors) {
      const at = s.point
      s.moving =
        s.flag.rig === g.shop.grip?.rig ||
        s.flag.rig === g.hoist.load ||
        s.flag.rig.speed > 2 ||
        at.y > 5 ||
        at.y < 0
      if (s.contains(own) && g.player.alive) this.inside = s
      s.blue = 0
      s.red = 0
      const foot = { blue: false, red: false }
      for (const [i, p] of participants.entries()) {
        if (Math.abs(p.pos.y - at.y) > 4.1 || (p.pos.x - at.x) ** 2 + (p.pos.z - at.z) ** 2 > s.radius ** 2)
          continue
        s[p.team] += p.weight
        if (i < infantry) foot[p.team] = true
      }
      this.works.contest(g, s, foot, dt)
      const prev = s.owner
      const advantage = s.blue - s.red
      if (!s.moving) {
        if (advantage) {
          const speed = Math.min(1.95, 0.72 + Math.abs(advantage) * 0.26) / (s.holding ? 3 : 1)
          s.control = clamp(s.control + (Math.sign(advantage) * speed * dt) / 8, -1, 1)
        } else if (!s.blue && !s.red) {
          const back = (s.owner ? side(s.owner) : 0) - s.control
          s.control += clamp(back, -dt * 0.042, dt * 0.042)
        }
        if (s.owner && s.control * side(s.owner) <= 0) s.owner = undefined
        if (Math.abs(s.control) >= 1) s.owner = s.control > 0 ? 'blue' : 'red'
      }
      if (s.owner && !s.moving) this.held[s.owner]++
      if (prev !== s.owner) {
        const tint = s.owner ?? (prev === 'blue' ? 'red' : 'blue')
        const loss = s.owner ? this.works.secure(s, s.owner, this.reserves) : 0
        const bonus = loss ? ' · 工事扣敌 ' + Math.ceil(loss) : ''
        const text = s.owner ? TEAM_NAME[s.owner] + '占领 ' + s.title + bonus : s.title + ' 已失守'
        this.report(g, text, tint)
        if (s.owner && this.inside === s) {
          if (s.owner === 'blue') this.secured++
          g.emit({ type: 'join', text: (s.owner === 'blue' ? '已占领 ' : '失去 ') + s.title +
            (loss ? (s.owner === 'blue' ? ' · 敌军 −' : ' · 我方 −') + Math.ceil(loss) : '') })
        }
        if (this.focus === s && s.owner === 'blue') this.focus = undefined
      }
    }
    if (!this.focus) {
      let rank = Infinity
      for (const s of this.sectors) {
        const score =
          own.distanceTo(s.point) + (s.owner === 'blue' && !s.pressured ? 300 : 0) + (s.pressured ? -16 : 0)
        if (score < rank) {
          rank = score
          this.order = s.id
        }
      }
    }
    for (const t of ['blue', 'red'] as const) {
      const their = this.held[t === 'blue' ? 'red' : 'blue']
      this.reserves[t] = Math.max(0, this.reserves[t] - drain[their] * dt)
      this.reinforce(g, t)
    }
  }
  killed(g: Game, a: Fighter) {
    this.reserves[a.team] = Math.max(0, this.reserves[a.team] - 1)
    if (a === g.player) this.losses++
  }
  claim(rig: Rig) {
    const m = this.vehicle(rig)
    if (m) m.selected = true
  }
  freeCrew(rig: Rig) {
    const m = this.vehicle(rig)
    if (m) m.selected = false
  }
  isDriving(rig: Rig) {
    return this.driving.has(rig)
  }
  damage(g: Game, rig: Rig, amount: number, attacker?: Fighter, team = attacker?.team, source?: Vector3) {
    const m = this.vehicle(rig)
    if (!m || !m.hp || (team && rig.team === team && rig !== g.driving)) return
    if (rig === g.driving && attacker === g.player) return
    if (attacker === g.player ? g.gear.active.role === 1 : attacker?.role === 1) amount *= 1.45
    if (rig.find('armor')) amount *= 0.74
    m.hp = Math.max(0, m.hp - amount)
    m.lastHit = g.time
    if (attacker === g.player) g.emit({ type: 'hit', at: m.seat.position, value: amount, target: m.seat })
    if (rig === g.driving) g.emit({ type: 'hurt', at: source ?? attacker?.pos, value: amount * 0.43 })
    if (m.hp) return
    const teamLost = rig.team ?? m.team
    if (!m.temporary) this.reserves[teamLost] = Math.max(0, this.reserves[teamLost] - 3)
    if (rig === g.driving) {
      g.leave()
      g.notice('载具瘫痪，已弹出驾驶员')
    }
    rig.active = false
    rig.impulse(v(0, rig.mass * 3, 0))
    m.disabled = 20
    m.selected = false
    if (attacker === g.player) {
      this.disabled++
      g.emit({ type: 'kill', text: '瘫痪了 ' + m.seat.name })
    }
    g.emit({ type: 'boom', at: m.seat.position })
  }
  private patrol(g: Game, m: Machine, i: number) {
    const r = m.seat.rig,
      pos = m.seat.position
    const point = this.pick(g, pos, m.team, i, m.order, true)
    const aim = point.point
    const key = i * 2.4
    if (m.seat.kind === 'bath') {
      const height = 10.7 + Math.sin(g.time * 0.75) * 0.86
      const t = g.time * 0.39 + key
      aim.add(v(15 * Math.sin(t), 0, 14 * Math.cos(t)))
      const delta = aim.sub(pos).setY(0)
      const speed = clamp(delta.length() * 0.135, 0, 0.9)
      fly(
        m.seat,
        {
          x: 0,
          z: pos.y < 6 ? 0 : speed,
          aim: false,
          shoot: false,
          brake: pos.y < height - 0.6,
          jump: false,
          sprint: pos.y > height + 0.65,
        },
        heading(delta),
        g.gravity
      )
      return
    }
    const dist = aim.distanceTo(pos)
    const waypoint = this.roads.towards(pos, point.id, aim, i)
    const delta = waypoint.sub(pos).setY(0)
    const angle = wrap(heading(delta) - heading(forward(m.seat.rotation)))
    const speed = r.speed
    const stop = dist < 7.6
    if (m.avoid > 0) m.avoid -= STEP
    else if (!stop && speed < 0.72 && Math.abs(angle) < 1.23) m.stalled += STEP
    else m.stalled = 0
    if (m.stalled > 1.1 || UP.clone().applyQuaternion(m.seat.rotation).y < 0.35) {
      m.avoid = 1.18
      m.stalled = 0
      if (UP.clone().applyQuaternion(m.seat.rotation).y < 0.35) upright(r, heading(delta))
    }
    const reverse = m.avoid > 0
    const limit = clamp(Math.min(dist * 0.7, 10.5) - Math.abs(angle) * 5, 1.35, 10.5)
    const steering = reverse ? (i % 2 ? -0.72 : 0.72) : clamp(angle * 1.95, -1, 1)
    const throttle = stop ? 0 : reverse ? -0.83 : Math.abs(angle) > 1.13 ? 0.1 : speed < limit ? 1 : 0.14
    drivePhysics(r, throttle, stop ? 0 : steering, stop || (!reverse && speed > limit + 1.15), true)
  }
  private fireAt(g: Game, m: Machine, i: number) {
    const r = m.seat.rig
    const cannon = r.find('cannon') ?? r.find('turret')
    if (!cannon || m.fire > g.time) return
    const origin = cannon.position
    let best = m.seat.kind === 'bath' ? 32 : 53
    let aim: Vector3 | undefined
    let subject: Fighter | Part | undefined
    for (const other of this.machines) {
      if (
        !other.hp ||
        !other.seat.rig.team ||
        other.seat.rig.team === m.team ||
        !(other.ai || other.selected)
      )
        continue
      const dir = other.seat.position.sub(origin)
      const dist = dir.length()
      if (dist > best || g.gear.obscured(origin, other.seat.position)) continue
      const h = g.shop.ray(origin, dir.normalize(), dist + 0.1, r.body)
      if (h?.part?.rig === other.seat.rig) {
        best = dist * 0.76
        aim = other.seat.position
        subject = other.seat
      }
    }
    for (const a of g.actors) {
      if (!a.alive || a.team === m.team || a.shield || (a === g.player && g.driving)) continue
      const dir = a.pos.sub(origin)
      const d = dir.length()
      if (d > best || g.gear.obscured(origin, a.pos)) continue
      if (g.shop.ray(origin, dir.normalize(), d + 0.1, r.body)?.handle === a.collider.handle) {
        best = d
        aim = a.pos
        subject = a
      }
    }
    const point = g.bots.track(g, cannon, subject, aim)
    if (aim) cannon.bearing = heading(aim.clone().sub(origin))
    if (!point) {
      m.fire = g.time + 0.28
      return
    }
    const t = i * 7.3 + g.time * 3.2
    g.cannon(cannon, point, false)
    m.fire = g.time + 1.31 + Math.abs(Math.cos(t)) * 0.67
  }
  drive(g: Game) {
    this.driving.clear()
    if (!this.support && g.time >= 38) {
      this.support = true
      this.report(g, '空中支援抵达 · 浴缸编队', 'blue')
    }
    for (let i = 0; i < this.machines.length; i++) {
      const m = this.machines[i]
      const r = m.seat.rig
      if (m.disabled > 0) {
        m.disabled = Math.max(0, m.disabled - STEP)
        if (!m.disabled) {
          if (r.team === m.team && !r.anchored && r !== g.shop.grip?.rig && r !== g.hoist.load)
            upright(r, m.team === 'blue' ? 0 : Math.PI, m.home)
          m.hp = m.max
          m.order.review = 0
        }
        continue
      }
      if (g.time > m.lastHit + 9 && m.hp < m.max) m.hp = Math.min(m.max, m.hp + STEP * 6)
      if (g.time > m.lastHit + 1.6) m.charge = 0
      if (
        !m.ai ||
        m.selected ||
        r === g.driving ||
        r === g.shop.grip?.rig ||
        r === g.hoist.load ||
        r.team !== m.team ||
        !r.powered ||
        r.anchored ||
        m.jammedUntil > g.time
      )
        continue
      if (m.seat.kind === 'bath' && (!this.support || !r.find('rotor'))) continue
      this.driving.add(r)
      this.patrol(g, m, i)
      this.fireAt(g, m, i)
    }
  }
  shore(pos: Vector3) {
    return v(
      clamp(pos.x, -PORT.x + 5, PORT.x - 5),
      1.2,
      (pos.z >= 0 ? 1 : -1) * clamp(Math.abs(pos.z), BANK + 5, PORT.z - 5)
    )
  }
  tick(g: Game) {
    this.tickCount++
    if (this.tickCount >= this.refresh) {
      const previous = this.currentBridge
      this.refreshRoutes()
      this.refresh = this.tickCount + 24
      if (previous !== this.currentBridge)
        this.report(g, this.deck ? '西桥恢复通行' : '西桥中断 · 增援改道', this.deck ? 'blue' : 'red')
    }
    if (this.tickCount % 6 === 0) this.capture(g, 0.1)
    this.dispatch.tick(g, this.routes)
    this.aid.tick(g)
    if (g.player.alive && g.player.hp < 100 && this.lastDamage + 5 < g.time)
      g.player.hp = Math.min(100, g.player.hp + STEP * 10)
    if (this.reports.length && this.reports[this.reports.length - 1].until <= g.time) this.reports.pop()
    const { blue, red } = this.reserves
    if (Math.min(blue, red) <= 0 || g.matchTime + 1e-6 >= TIME_LIMIT) {
      const score =
        blue - red || this.held.blue - this.held.red || this.sectors.reduce((sum, s) => sum + s.control, 0)
      g.result = score >= 0 ? 'blue' : 'red'
      g.drop(false)
      g.hoist.detach()
      g.emit({ type: 'finish', text: TEAM_NAME[g.result] + '控制港区' })
    }
  }
}
