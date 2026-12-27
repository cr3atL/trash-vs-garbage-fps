import type { Kind, Team } from './items.ts'
import type { Part, Rig } from './workshop.ts'
import type { Game } from './game.ts'
import type { Sector } from './front.ts'

export const POST_WEIGHT = 1.5
export const POST_REWARD = 12
export const POST_WEAR = 5
export const POST_OVERLOAD = 10
export const kits = [
  { name: '哨戒', effect: '自动开火', parts: ['turret', 'sight'] },
  { name: '补给', effect: '回血补弹', parts: ['fridge'] },
  { name: '铁幕', effect: '拦截炮弹', parts: ['magnet', 'camera'] },
] as const
export type Kit = typeof kits[number]

// A post is a physical combination. Its origin (hand welding, printing or an airdrop) is immaterial.
export function moduleKind(parts: readonly { kind: Kind }[]): Kind | undefined {
  const has = (kind: Kind) => parts.some(p => p.kind === kind)
  if (!has('engine') || !has('tag')) return
  if (has('sight') && (has('turret') || has('cannon'))) return 'sight'
  if (has('fridge')) return 'fridge'
  if (has('magnet') && has('camera')) return 'camera'
  if (has('spawn')) return 'spawn'
  if (has('spring')) return 'spring'
  if (has('guard')) return 'guard'
}

export function wirePost(rig: Rig) {
  if (!moduleKind(rig.parts)) return false
  // Loose props from the map used to have zero HP (indestructible).
  for (const p of rig.parts) {
    if (!['engine', 'tag', 'sight', 'turret', 'fridge', 'magnet', 'camera', 'spawn', 'spring'].includes(p.kind)) continue
    if (!p.health) p.health = p.kind === 'sight' ? 55 : 90
    if (!p.serviceLimit) p.serviceLimit = p.health
  }
  return true
}

export class FieldWorks {
  private claimed = { blue: new Set<Sector>(), red: new Set<Sector>() }
  paid = { blue: 0, red: 0 }

  // A flag can pay out only once per side, even if it is carried to another location.
  secure(s: Sector, owner: Team, reserves: Record<Team, number>) {
    if (!s.posts[owner] || !s.boost || (s.boost > 0) !== (owner === 'blue') || this.claimed[owner].has(s)) return 0
    const loser = owner === 'blue' ? 'red' : 'blue'
    const loss = Math.min(POST_REWARD, reserves[loser])
    this.claimed[owner].add(s)
    this.paid[owner] += loss
    reserves[loser] -= loss
    return loss
  }

  private settled = new WeakMap<Part, { at: Sector; since: number }>()
  readonly targets: Part[] = []
  seconds = 0
  delayed = 0
  reversals = 0
  private reversing = new Set<Sector>()

  scan(g: Game, sectors: Sector[]) {
    this.targets.length = 0
    for (const s of sectors) s.posts = {}
    for (const rig of g.shop.rigs) {
      if (rig.parts.length < 3 || !rig.find('engine')) continue
      const role = moduleKind(rig.parts)
      const team = rig.team
      if (!role || !team || rig.find('relay') || rig.find('deck')) continue
      const part = rig.find(role)!
      const engine = rig.find('engine')!
      const machine = g.front!.vehicle(rig)
      const spin = rig.body.angvel()
      if (rig === g.shop.grip?.rig || rig === g.hoist.load || rig === g.driving || g.front!.isDriving(rig) ||
          machine?.disabled || rig.speed > 1.25 || Math.hypot(spin.x, spin.y, spin.z) > 1) {
        this.settled.delete(engine)
        continue
      }
      if (part.health > 0) this.targets.push(part)
      if (engine.health > 0) this.targets.push(engine)
      const at = engine.position
      const sector = sectors.find(s => s.contains(at))
      if (!sector || at.y < 0 || at.y > 3.6) {
        this.settled.delete(engine)
        continue
      }
      const stable = this.settled.get(engine)
      if (stable?.at !== sector) this.settled.set(engine, { at: sector, since: g.time })
      else if (g.time - stable.since >= 1) sector.posts[team] ??= engine
    }
  }

  contest(g: Game, s: Sector, foot: Record<Team, boolean>, dt: number) {
    const before = s.blue - s.red
    s.boost = 0
    const wasHolding = s.holding
    s.holding = undefined
    if (!s.moving) {
      for (const team of ['blue', 'red'] as const) {
        if (!foot[team] || !s.posts[team]) continue
        s[team] += POST_WEIGHT
        s.boost += team === 'blue' ? POST_WEIGHT : -POST_WEIGHT
      }
    }
    if (s.boost > 0 && (s.control < 1 || s.red)) this.seconds += dt
    if (s.boost > 0 && before <= 0 && s.blue > s.red) {
      if (!this.reversing.has(s)) {
        this.reversing.add(s)
        this.reversals++
        g.front!.report(g, s.key + ' 工事助攻 · 夺回优势', 'blue')
      }
    } else this.reversing.delete(s)
    // A losing garrison buys time with actual engine durability. An empty post cannot take a flag.
    if (s.moving) return
    for (const team of ['blue', 'red'] as const) {
      const engine = s.posts[team]
      if (!engine?.health) continue
      const overload = s.owner === team && s[team] < s[team === 'blue' ? 'red' : 'blue']
      if (overload) {
        s.holding = team
        if (team === 'blue') {
          this.delayed += dt * 2 / 3
          if (!wasHolding) g.front!.report(g, s.key + ' 工事过载 · 回防', team)
        }
      } else if (!s.contested || !foot[team]) continue
      // Normal operation costs durability only while both sides fight in the circle.
      g.hitObject(engine, (overload ? POST_OVERLOAD : POST_WEAR) * dt)
      if (!engine.health) {
        delete s.posts[team]
        g.front!.report(g, s.key + ' 工事停机', team)
      }
    }
  }
}
