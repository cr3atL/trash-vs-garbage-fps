import R from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import { angle, forward, specs, UP, v } from './items.ts'
import type { Kind, Team } from './items.ts'
import type { Machine } from './front.ts'
import type { Game } from './game.ts'
import type { Part, Rig } from './workshop.ts'
import { inRiver, PORT } from './port.ts'

// Placement, the preview and the actual colliders all come from the same parts list.
type Attachment = [Kind, number, number, number, number?]
export type Plan = { name: string; task: string; note: string; root: Kind; fit: Attachment[]; hp?: number }
export const plans: Plan[] = [
  {
    name: '老板弹射椅',
    task: '突击',
    note: '搋子炮开路，弹射上班。',
    root: 'chair',
    hp: 137,
    fit: [
      ['engine', 0, 0.09, 1.09],
      ['wheel', -0.67, -0.03, 0.3],
      ['wheel', 0.67, -0.03, 0.3],
      ['turret', 0, 0.06, -1.04],
      ['tag', 0, 0.08, 1.84],
    ],
  },
  {
    name: '真皮直升机',
    task: '吊运',
    note: '沙发上天，吊走对面的签收台。',
    root: 'chair',
    hp: 156,
    fit: [
      ['sofa', 0, -0.38, 0.06],
      ['rotor', 0, 1.18, 0.41],
      ['magnet', 0, -1.16, 0.02],
      ['tag', 0, 0.05, 0.75],
    ],
  },
  {
    name: '烟花购物车',
    task: '爆破',
    note: '三袋齐射，小心后面的煤气罐。',
    root: 'cart',
    hp: 154,
    fit: [
      ['engine', 0, 0.1, 1.52],
      ['cannon', 0, 0.91, -0.38],
      ['drum', 0.53, 0.91, 1.17],
      ['drum', -0.53, 0.91, 1.17],
      ['tag', 0, 0.09, 2.29],
    ],
  },
  {
    name: '带薪哨所',
    task: '守点',
    note: '自动开炮，拆雷达停火。',
    root: 'booth',
    fit: [
      ['turret', 0, 1.9, -0.55],
      ['sight', 0, 1.88, 0.59],
      ['tag', 0, 0.52, 1.18],
    ],
  },
  {
    name: '吸尘铁幕',
    task: '防爆',
    note: '吸走敌方炮弹，怕人拆磁铁。',
    root: 'barricade',
    fit: [
      ['magnet', 0, 0.82, 0],
      ['camera', 0, 1.65, 0],
      ['tag', 0, 0.02, 0.39],
    ],
  },
  {
    name: '人肉快递机',
    task: '抛射',
    note: '踩上床垫向前弹射，敌人也能蹭。',
    root: 'spring',
    fit: [
      ['engine', 0, 0.3, 1.78],
      ['tag', 0, 0.3, 2.55],
    ],
  },
  {
    name: '移动大排档',
    task: '补给',
    note: '开着冰箱，给队友回血补弹。',
    root: 'cart',
    hp: 166,
    fit: [
      ['fridge', 0, 0.81, 0.95],
      ['engine', 0, 0.12, -1.36],
      ['tag', 0, 0.81, 1.51],
    ],
  },
  {
    name: '野生营业厅',
    task: '增援',
    note: '队友就地复活，拆下还能搬。',
    root: 'gate',
    fit: [
      ['spawn', 0, 0.15, 1.99],
      ['tag', 0, 1.05, 1.72],
    ],
  },
]
const choices = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7],
]
const baseTime = 76
const lease = 90
type Batch = {
  plan: Plan
  parts: Part[]
  frame?: Machine
  until: number
  landed: boolean
  at: Vector3
  drop: number
}
type Position = { at: Vector3; drop: number }

export function recipe(r: Rig) {
  if (r.parts.length < 2) return
  if (r.find('cannon') && r.find('drum')) return r.find('cart') ? '烟花购物车' : '三连袋'
  if (r.find('magnet') && r.find('camera')) return '吸尘铁幕'
  if (r.find('spring') && r.find('engine')) return '人肉快递机'
  if (r.find('fridge') && r.find('engine')) return '移动大排档'
  if (r.find('sight') && r.find('turret') && r.find('booth')) return '带薪哨所'
  if (r.find('gate') && r.find('spawn')) return '野生营业厅'
  if (r.find('rotor') && r.find('sofa')) return '真皮直升机'
  if (r.find('chair') && r.find('engine')) return '老板弹射椅'
}
function bounds(plan: Plan) {
  const half = specs[plan.root].size.clone().multiplyScalar(0.5)
  const min = half.clone().negate(),
    max = half.clone()
  for (const [kind, x, y, z] of plan.fit) {
    const extent = specs[kind].size.clone().multiplyScalar(0.5)
    min.min(v(x, y, z).sub(extent))
    max.max(v(x, y, z).add(extent))
  }
  return { min, max }
}
export class Surplus {
  offer = [0, 3, 6]
  count = 0
  saved = 0
  batches: Batch[] = []
  stopped = 0
  launches = 0
  private next = 0
  private floor = 0
  private previous = 0
  private hop = new Map<number, number>()
  private field = new Map<Part, number>()
  private lastHeal = 0
  private nextScan = 0
  private wasReady = true
  remaining(g: Game) {
    return Math.max(0, Math.ceil(this.next - g.time))
  }
  get ready() {
    return this.wasReady
  }
  radio(g: Game) {
    for (const b of this.batches) {
      const p = b.parts.find((p) => p.kind === 'spawn' && g.shop.parts.has(p.id))
      if (p) return p
    }
  }
  private stock() {
    this.offer = choices.map((pool, i) => {
      const available = pool.filter((id) => id !== this.offer[i])
      return available[Math.floor(Math.random() * available.length)]
    })
  }
  private place(g: Game, plan: Plan): Position | undefined {
    const { min, max } = bounds(plan),
      mid = min.clone().lerp(max, 0.5),
      s = max.clone().sub(min).multiplyScalar(0.5)
    const q = angle(g.yaw),
      pos = g.player.pos,
      eyes = g.player.eye
    // Search out from the crosshair, testing both the landing zone and the air column.
    for (const [x, z] of [
      [0, -4.6],
      [2.1, -4.3],
      [-2.1, -4.3],
      [2.45, -5.55],
      [-2.45, -5.55],
      [3.1, -4.5],
      [-3.1, -4.5],
      [0, -7.5],
      [4.7, -1.5],
      [-4.7, -1.5],
      [0, -3.8],
      [4, -7.6],
      [-4, -7.6],
      [4.55, 1.35],
      [-4.55, 1.35],
      [0, 4.5],
    ]) {
      const center = pos.clone().add(v(x, 0, z).applyQuaternion(q))
      if (
        Math.abs(center.x) > PORT.x - 4 ||
        Math.abs(center.z) > PORT.z - 4 ||
        inRiver(center.x, center.z, g.front!.deck)
      )
        continue
      const to = center.clone().sub(eyes)
      if (g.shop.ray(eyes, to.clone().normalize(), to.length(), g.player.body)) continue
      const floor = g.shop.ray(center.clone().addScaledVector(UP, 0.74), v(0, -1), 4.4, g.player.body)
      if (
        !floor ||
        floor.normal.y < 0.95 ||
        (floor.part && floor.part.kind !== 'deck') ||
        g.byHandle.has(floor.handle)
      )
        continue
      center.y = floor.at.y + s.y + 0.11
      for (const height of [5.3, 2.1]) {
        const box = new R.Cuboid(s.x + 0.14, s.y + height * 0.5, s.z + 0.12)
        if (g.shop.world.intersectionWithShape(center.clone().addScaledVector(UP, height * 0.5), q, box))
          continue
        return { at: center.sub(mid.applyQuaternion(q)), drop: height }
      }
    }
  }
  call(g: Game, index: number) {
    if (!g.front || !g.moving || g.shop.grip || g.driving) return '步行时才能收货'
    if (this.remaining(g)) return '还要等 ' + this.remaining(g) + ' 秒'
    this.income(g)
    const plan = plans[this.offer[index]]
    if (!plan) return '本单缺货'
    const spot = this.place(g, plan)
    if (!spot) return '这里落不下，换个朝向再试'
    const rig = g.shop.make(plan.root, spot.at.clone().addScaledVector(UP, spot.drop), angle(g.yaw))
    for (const [kind, x, y, z, turn = 0] of plan.fit) {
      const p = g.shop.fit(
        rig,
        kind,
        v(x, y, z),
        angle(turn),
        kind === 'tag' || kind === 'spawn' ? 'blue' : undefined
      )
      if (kind === 'sight' || kind === 'camera') p.health = 55
      else if (kind === 'spawn') p.health = 98
      else if (kind === 'tag') p.health = 65
      else if (!p.health && !['wheel', 'rotor'].includes(kind)) p.health = 90
    }
    if (!plan.hp && !rig.root.health) rig.root.health = 225
    const frame = plan.hp ? g.front.register(rig.root, 'blue', plan.hp, false, true) : undefined
    const parts = rig.parts.slice()
    for (const p of parts) if (p.kind !== 'drum') p.serviceLimit = p.health
    rig.body.setLinvel(v(0, -3, 0), true)
    this.batches.push({
      plan,
      at: spot.at,
      drop: spot.drop,
      parts,
      frame,
      until: g.time + lease,
      landed: false,
    })
    this.wasReady = false
    this.next = g.time + baseTime
    this.floor = g.time + 52
    this.count++
    this.stock()
    g.emit({ type: 'join', at: spot.at.clone(), text: plan.name + ' · 货到自提' })
    return ''
  }
  private cleanup(g: Game) {
    for (let i = this.batches.length - 1; i >= 0; i--) {
      const b = this.batches[i],
        root = b.parts[0],
        exists = g.shop.parts.has(root.id)
      if (!b.landed && exists) {
        const rig = root.rig
        if (
          root.position.y <= b.at.y + 0.18 ||
          g.time > b.until - lease + 2.3 ||
          g.shop.grip?.rig === rig ||
          rig === g.hoist.load ||
          rig === g.driving ||
          rig.parts.length !== b.parts.length
        )
          b.landed = true
        else rig.body.setLinvel(v(0, -4.1, 0), true)
      }
      const disabled = b.frame && b.frame.hp <= 0
      if (!disabled && g.time < b.until) continue
      const parts = b.parts.filter((p) => g.shop.parts.has(p.id))
      if (
        !disabled &&
        parts.some((p) => p.rig === g.driving || p.rig === g.shop.grip?.rig || p.rig === g.hoist.load)
      )
        continue
      if (b.frame) {
        g.front!.aid.forget(b.frame)
        g.gear.tracked.delete(b.frame)
        const k = g.front!.machines.indexOf(b.frame)
        if (k >= 0) g.front!.machines.splice(k, 1)
      }
      for (const part of parts) {
        // An unrelated salvaged vehicle must not disappear along with an expired batch.
        if (part === g.controlled) g.leave()
        g.shop.erase(part)
      }
      this.batches.splice(i, 1)
    }
  }
  private trampoline(g: Game, p: Part, engine: Part) {
    const origin = p.position
    for (const a of g.actors) {
      if (
        !a.alive ||
        (a === g.player && g.driving) ||
        (this.hop.get(a.index) ?? 0) > g.time ||
        a.body.linvel().y > 1.1
      )
        continue
      const d = a.pos.sub(origin)
      if (d.y < 0.62 || d.y > 1.6 || d.x * d.x + d.z * d.z > 2.25) continue
      const dir = forward(engine.rotation).setY(0).normalize()
      a.body.setLinvel(dir.multiplyScalar(24).addScaledVector(UP, g.gravity < 10 ? 8 : 14), true)
      a.knock = 0.92
      this.hop.set(a.index, g.time + 2.4)
      this.launches++
      g.emit({ type: 'jump', at: origin, text: a === g.player ? '已发货 · 本人签收' : undefined })
    }
  }
  private intercept(g: Game, magnet: Part, team: Team) {
    if ((this.field.get(magnet) ?? 0) > g.time) return
    const center = magnet.position
    for (let i = g.shells.length - 1; i >= 0; i--) {
      const shell = g.shells[i]
      if ((shell.team ?? shell.owner?.team) !== (team === 'blue' ? 'red' : 'blue') || shell.kind === 'smoke')
        continue
      const d = shell.pos.clone().sub(center)
      if (
        d.lengthSq() > 14 ** 2 ||
        g.shop.ray(
          center,
          d.clone().normalize(),
          d.length(),
          magnet.rig.body,
          (c) => !g.byHandle.has(c.handle)
        )
      )
        continue
      g.shells.splice(i, 1)
      this.field.set(magnet, g.time + 1.65)
      this.stopped++
      g.emit({ type: 'ricochet', at: center, end: shell.pos, tint: 0x2dfff3 })
      g.emit({ type: 'spark', at: shell.pos, tint: 0x2dfff3, value: 1 })
      if (team === 'blue' && g.eye.distanceToSquared(center) < 16 ** 2)
        g.front!.report(g, '铁幕吸走一发炮弹', 'blue')
      break
    }
  }
  private income(g: Game) {
    const f = g.front!
    const tally =
      g.knockouts +
      f.secured * 7 +
      f.disabled * 4 +
      g.gear.revives * 4 +
      g.gear.repairs * 3 +
      g.gear.recycled +
      g.gear.supplies +
      g.stunt.returns * 2 +
      f.dispatch.deliveries * 8 +
      f.dispatch.passes * 3
    if (this.previous !== tally) {
      if (g.time < this.next) {
        const saved = Math.max(0, Math.min(tally - this.previous, this.next - Math.max(this.floor, g.time)))
        this.next -= saved
        this.saved += saved
      }
      this.previous = tally
    }
    if (!this.wasReady && this.next <= g.time) {
      this.wasReady = true
      f.report(g, '新一批废品可以拼单了', 'blue')
    }
  }
  tick(g: Game) {
    if (!g.front) return
    this.cleanup(g)
    this.income(g)
    if (this.nextScan > g.time) return
    this.nextScan = g.time + 0.064
    for (const p of this.field.keys()) if (!g.shop.parts.has(p.id)) this.field.delete(p)
    for (const r of g.shop.rigs) {
      if (r.parts.length < 2 || g.shop.grip?.rig === r || g.hoist.load === r) continue
      const engine = r.find('engine'),
        pad = r.find('spring')
      if (engine && pad) this.trampoline(g, pad, engine)
      const team = r.team
      if (!team) continue
      const magnet = r.find('magnet')
      if (magnet && r.find('camera')) this.intercept(g, magnet, team)
      const fridge = engine && r.find('fridge')
      if (fridge && g.time >= this.lastHeal && !g.gear.placed.some((p) => p.part === fridge)) {
        g.gear.resupply(g, fridge.position, team)
      }
    }
    if (g.time >= this.lastHeal) this.lastHeal = g.time + 0.17
  }
}
