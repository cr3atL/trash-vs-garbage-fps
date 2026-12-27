import R from '@dimforge/rapier3d-compat'
import { Box3, Matrix4 } from 'three'
import type { Quaternion, Vector3 } from 'three'
import { angle, heading, isSeat, quat, specs, UP, v } from './items.ts'
import type { Kind, Team } from './items.ts'
import type { Part, Rig } from './workshop.ts'
import type { Game } from './game.ts'
import { inRiver } from './port.ts'
import { moduleKind, wirePost } from './field.ts'
import type { Kit } from './field.ts'

export const SLOTS = 6, STACK = 8, LIMIT = 24, LIBRARY = 12, FREEZE = 10
const range = 9
const special = new Set<Kind>(['plate', 'relay', 'deck', 'parcel', 'guard', 'mine'])
type Item = { kind: Kind; team?: Team; health?: number; serviceLimit?: number; poweredTool?: boolean }
export type Piece = Item & { at: Vector3; rot: Quaternion; original?: Part; face?: number; turn?: number }
export type Blueprint = { name: string; pieces: Piece[] }
const item = ({ kind, team, health, serviceLimit, poweredTool }: Item): Item => ({
  kind, team: kind === 'tag' || kind === 'spawn' || poweredTool ? team ?? 'blue' : undefined,
  health, serviceLimit, poweredTool,
})
export function value(kind: Kind) {
  return Math.ceil(specs[kind].mass / 18)
}
// Recovering a working component is cheaper than fabricating its electronics.
const price: Partial<Record<Kind, number>> = {
  turret: 3, sight: 3, fridge: 4, magnet: 2, camera: 3, spawn: 5, cannon: 4,
}
export const stacks = (bag: Item[]) => Array.from(new Set(bag.map((i) => i.kind)))
function full(bag: Item[], kind: Kind) {
  const n = bag.filter((i) => i.kind === kind).length
  return n >= STACK ? '同类最多放 8 件' : !n && stacks(bag).length >= SLOTS ? '背包已满，先装上或回炉一件' : ''
}
function permanent(g: Game, p: Part) {
  return !special.has(p.kind) && p.team !== 'red' && p !== g.site.blue && p !== g.site.red && p !== g.site.flyer &&
    !g.front?.machines.some((m) => m.seat === p) &&
    !g.gear.placed.some((t) => t.part === p) &&
    !g.surplus.batches.some((b) => b.parts.includes(p)) &&
    !Object.values(g.front?.flanks ?? {}).some((s) => s.radio === p)
}
function available(g: Game, rig: Rig) {
  return !rig.anchored && rig.team !== 'red' && !rig.parts.some((p) => special.has(p.kind)) &&
    !g.front?.machines.some((m) => m.seat.rig === rig && (m.ai || m.disabled)) &&
    rig.parts.some((p) => {
      const d = p.position.sub(g.eye)
      const length = d.length()
      if (length > range) return false
      const hit = g.shop.ray(g.eye, d.normalize(), length, g.player.body)
      return !hit || hit.part?.rig === rig
    })
}

// The pack belongs to one match. Only geometry, never a live part, goes into persistent storage.
export class Garage {
  stock: Item[] = ['chair', 'engine', 'tag', 'wheel', 'wheel', 'wheel', 'wheel', 'rotor'].map(
    (kind) => item({ kind: kind as Kind })
  )
  scrap = 24
  charge = FREEZE
  frozen = false
  unlimited(g: Game) {
    return g.dev.freeze || !g.front || g.gear.atSupply(g)
  }
  canCollect(g: Game, p: Part) {
    return p.rig.parts.length === 1 && p.rig.team !== 'red' && !p.rig.anchored && permanent(g, p)
  }
  blocked(g: Game) {
    if (!g.moving) return '重新部署后再拼装'
    if (g.driving) return '下车后再拼装'
    if (g.front?.dispatch.isMine(g)) return '先传出金袋'
    return ''
  }
  collect(g: Game) {
    if (this.frozen) return
    const why = this.blocked(g)
    if (why) return g.notice(why)
    const p = g.shop.grip?.selected ?? g.focus().part
    if (!p) return g.notice('对准散件按 Z 回收')
    if (p.rig.parts.length > 1) return g.notice('先按住 E 拆下零件')
    if (!this.canCollect(g, p))
      return g.notice('任务物件、敌方标记和借用件无法回收')
    const error = full(this.stock, p.kind)
    if (error) return g.notice(error)
    if (g.shop.grip) g.drop(false)
    g.grapple.cancel()
    const name = p.name
    this.stock.push(item(p))
    g.shop.erase(p)
    g.emit({ type: 'swap', text: '已入包 · ' + name })
  }
}

export function encode(book: Blueprint[]) {
  return JSON.stringify(book.map((b) => ({
    name: b.name, parts: b.pieces.map((p) => [p.kind, ...p.at.toArray(), ...p.rot.toArray(), Number(!!p.poweredTool)]),
  })))
}
export function decode(raw: string | null): Blueprint[] {
  const result: Blueprint[] = []
  if (!raw || raw.length > 128000) return result
  try {
    const rows = JSON.parse(raw)
    if (!Array.isArray(rows)) return result
    for (const row of rows.slice(0, LIBRARY)) {
      if (typeof row?.name !== 'string' || !row.name.trim() || !Array.isArray(row.parts) ||
          !row.parts.length || row.parts.length > LIMIT) continue
      const pieces: Piece[] = []
      for (const a of row.parts) {
        if (!Array.isArray(a) || (a.length !== 8 && a.length !== 9) || typeof a[0] !== 'string' ||
            !Object.hasOwn(specs, a[0]) || special.has(a[0] as Kind) ||
            !a.slice(1).every(Number.isFinite)) break
        const at = v().fromArray(a, 1), rot = quat().fromArray(a, 4)
        if (at.length() > 30 || Math.abs(rot.lengthSq() - 1) > 0.01) break
        const poweredTool = a[8] === 1 && ['camera','spring','fridge','spawn'].includes(a[0])
        pieces.push({ ...item({ kind: a[0] as Kind, poweredTool }), at, rot: rot.normalize() })
      }
      if (pieces.length === row.parts.length && !pieces[0].at.lengthSq())
        result.push({ name: row.name.trim().slice(0, 18), pieces })
    }
  } catch { /* A damaged save cannot prevent the game from starting. */ }
  return result
}

// Work in the seat's local frame, even on a pitched vehicle or an E-welded compound.
function capture(r: Rig): Piece[] {
  const base = r.seat ?? r.root
  const inv = base.rot.clone().invert()
  return [base, ...r.parts.filter((p) => p !== base)].map((p) => ({
    ...item(p), original: p, at: p.at.clone().sub(base.at).applyQuaternion(inv),
    rot: inv.clone().multiply(p.rot).normalize(),
  }))
}
function bounds(p: Piece) {
  const half = specs[p.kind].size.clone().multiplyScalar(0.5)
  const box = new Box3(half.clone().negate(), half)
  if (p.kind === 'van') box.max.y = 1.4
  return box.applyMatrix4(new Matrix4().makeRotationFromQuaternion(p.rot).setPosition(p.at))
}
export const faces = ['车尾', '上方', '左侧', '右侧', '前方', '下方']
const axes = [v(0,0,1), UP, v(-1), v(1), v(0,0,-1), v(0,-1)]
const defaultFace: Partial<Record<Kind, number>> = {
  engine: 0, fan: 0, tag: 0, spawn: 0, magnet: 5, armor: 4, barricade: 4,
}
export function fitting(parts: Piece[], data: Item, face?: number, turn = 0) {
  const wheels = parts.filter((p) => p.kind === 'wheel').length
  const side = face ?? (data.kind === 'wheel' ? 2 + wheels % 2 : defaultFace[data.kind] ?? 1)
  const piece: Piece = { ...item(data), at: v(), rot: angle(turn * Math.PI / 2), face: side, turn }
  if (!parts.length) return { piece, side }
  const dir = axes[side]
  const body = parts[0]
  const half = specs[body.kind].size.clone().multiplyScalar(0.5)
  if (data.kind === 'wheel' && (side === 2 || side === 3)) {
    piece.at.y = Math.min(0, 0.23 - half.y)
    piece.at.z = (wheels % 4 < 2 ? -1 : 1) * Math.max(0.505, half.z * 0.66)
  }
  // Sweep outward on the chosen axis until every intersecting silhouette is clear.
  const added = bounds(piece)
  let shift = -Infinity
  for (const p of parts) {
    const b = bounds(p)
    if (p !== body && (['x','y','z'] as const).some((k) =>
      !dir[k] && (added.min[k] >= b.max[k] - 0.001 || added.max[k] <= b.min[k] + 0.001))) continue
    const d = dir.x ? 'x' : dir.y ? 'y' : 'z'
    shift = Math.max(shift, dir[d] > 0 ? b.max[d] - added.min[d] : added.max[d] - b.min[d])
  }
  piece.at.addScaledVector(dir, shift + 0.002)
  return { piece, side }
}

type State = {
  base?: Rig
  pieces: Piece[]
  bag: Item[]
  scrap: number
  taken: Part[]
  edited?: boolean
}
export class Assembly {
  g: Game
  safe: boolean
  targets: Rig[]
  state: State
  undoStack: State[] = []
  private done = false
  constructor(g: Game, preferred?: Rig) {
    this.g = g
    this.safe = g.garage.unlimited(g)
    this.targets = [...g.shop.rigs].filter((r) => available(g, r))
      .sort((a, b) => a.position.distanceToSquared(g.eye) - b.position.distanceToSquared(g.eye))
    this.state = this.start(preferred && this.targets.includes(preferred)
      ? preferred : this.targets.find((r) => r.seat))
  }
  start(base?: Rig): State {
    const pack = this.g.garage
    return { base, pieces: base ? capture(base) : [], bag: pack.stock.slice(), scrap: pack.scrap, taken: [] }
  }
  get locked() { return !this.safe && this.g.garage.charge <= 0 }
  spend(dt: number) {
    const pack = this.g.garage
    if (!this.safe) pack.charge = Math.max(0, pack.charge - dt)
  }
  get nearby() {
    const s = this.state
    return this.targets.filter((r) => r !== s.base && r.parts.length === 1 &&
      permanent(this.g, r.root) && !s.taken.includes(r.root)).map((r) => r.root)
  }
  private change(patch: Partial<State>) {
    if (this.locked || this.done) return '时停已结束，请确认或取消'
    this.undoStack.push(this.state)
    if (this.undoStack.length > 80) this.undoStack.shift()
    this.state = { ...this.state, ...patch }
    return ''
  }
  undo() {
    if (!this.locked && this.undoStack.length) this.state = this.undoStack.pop()!
  }
  switchTo(base?: Rig) {
    if (base && (!this.targets.includes(base) || this.state.taken.includes(base.root))) return '请靠近目标'
    if (this.state.edited) return '先完成本次拼装，或撤销改动'
    return this.change({ base, pieces: base ? capture(base) : [] })
  }
  take(p: Part) {
    if (!this.nearby.includes(p)) return '无法回收'
    const { bag, taken } = this.state
    return full(bag, p.kind) || this.change({ bag: [...bag, item(p)], taken: [...taken, p] })
  }
  melt(kind: Kind) {
    const { bag, scrap } = this.state
    const i = bag.findIndex((p) => p.kind === kind)
    if (i === -1) return '背包里没有这件废品'
    return this.change({ bag: bag.filter((_, j) => j !== i), scrap: scrap + value(kind) })
  }
  add(source: Kind | Part, face?: number) {
    const { pieces, bag, taken } = this.state
    if (pieces.length >= LIMIT) return '单件作品最多 24 个部件'
    const fromPack = typeof source === 'string'
    const i = bag.findIndex((p) => p.kind === source)
    if (fromPack ? i < 0 : !this.nearby.includes(source)) return '材料已用完'
    const { piece } = fitting(pieces, fromPack ? bag[i] : source, face)
    if (piece.at.length() > 30) return '超出拼装范围'
    return this.change({
      edited: true, pieces: [...pieces, piece], bag: fromPack ? bag.filter((_, j) => j !== i) : bag,
      taken: fromPack ? taken : [...taken, source],
    })
  }
  adjust(index: number, face: number, turn: number) {
    const pieces = this.state.pieces.slice()
    if (!index || !pieces[index] || pieces[index].original) return '请选择刚装上的部件'
    const { piece } = fitting(pieces.filter((_, i) => i !== index), pieces[index], face, turn)
    if (piece.at.length() > 30) return '超出拼装范围'
    pieces[index] = piece
    return this.change({ pieces, edited: true })
  }
  unfit(index: number) {
    const { pieces, bag, taken } = this.state
    const p = pieces[index]
    if (!p || (!index && pieces.length > 1)) return '主体不能拆下'
    if (p.original && !permanent(this.g, p.original)) return '借用件和部署设备请用 E 自由拆装'
    if (!index && p.original) {
      if (this.state.edited) return '请先完成拆装'
      return full(bag, p.kind) || this.change({
        base: undefined, pieces: [], taken: [...taken, p.original], bag: [...bag, item(p)],
      })
    }
    return full(bag, p.kind) || this.change({
      edited: true, pieces: pieces.filter((_, i) => i !== index), bag: [...bag, item(p)],
    })
  }
  blueprint(name: string): Blueprint | undefined {
    const parts = this.state.pieces
    if (!parts.length || parts.length > LIMIT || parts.some((p) => p.at.length() > 30 || special.has(p.kind)))
      return
    return {
      name: name.trim().slice(0, 18) || specs[parts[0].kind].name,
      pieces: parts.map(({ kind, at, rot, original, poweredTool }) => ({
        ...item({ kind, poweredTool: poweredTool || this.g.gear.placed.some((p) => p.part === original) }),
        at: at.clone(), rot: rot.clone(),
      })),
    }
  }
  quote(b: Blueprint) {
    const bag = this.state.bag.slice()
    let cost = 0
    const pieces = b.pieces.map((p) => {
      const i = bag.findIndex((a) => a.kind === p.kind)
      if (i === -1) {
        cost += (this.g.front ? price[p.kind] : undefined) ?? value(p.kind)
        return p
      }
      const used = bag.splice(i, 1)[0]
      return { ...p, health: used.health, serviceLimit: used.serviceLimit }
    })
    return { pieces, bag, cost }
  }
  print(b: Blueprint) {
    if (this.state.edited) return '先完成本次拼装，或撤销改动'
    const { pieces, bag, cost } = this.quote(b)
    if (cost > this.state.scrap) return '废铁不足，还差 ' + (cost - this.state.scrap)
    return this.change({ base: undefined, edited: true, pieces, bag, scrap: this.state.scrap - cost })
  }
  // Add just the missing parts, keeping the selected chassis and any hand-placed components.
  previewKit(kit: Kit) {
    const pieces = this.state.pieces.slice()
    const start = pieces.length
    const add = (kind: Kind, face?: number) => {
      if (pieces.some(p => p.kind === kind || (kind === 'turret' && p.kind === 'cannon'))) return
      pieces.push(fitting(pieces, { kind }, face).piece)
    }
    if (!start) add('barricade')
    add('engine')
    add('tag')
    for (const kind of kit.parts) add(kind, 1)
    const extra = pieces.slice(start)
    const quote = this.quote({ name: kit.name, pieces: extra })
    const error = !extra.length ? '已装配' : pieces.length > LIMIT ? '部件过多'
      : extra.some(p => p.at.length() > 30) ? '超出拼装范围'
      : quote.cost > this.state.scrap ? '缺 ' + (quote.cost - this.state.scrap) + ' 废铁' : ''
    return { ...quote, error, pieces: [...this.state.pieces, ...quote.pieces] }
  }
  retrofit(kit: Kit) {
    if (!this.g.front) return '仅限退货港'
    const { pieces, bag, cost, error } = this.previewKit(kit)
    return error || this.change({ pieces, bag, scrap: this.state.scrap - cost, edited: true })
  }

  // Until commit, edits only affect the draft. Validate the entire site before spending anything.
  commit() {
    const g = this.g, w = g.shop
    if (this.done || !g.garage.frozen) return '拼装已结束'
    const { base, pieces, bag, scrap, taken, edited } = this.state
    if ((base && !w.rigs.has(base)) || taken.some((p) => !w.parts.has(p.id) || !g.garage.canCollect(g, p)))
      return '现场已变化，请重新打开'
    const extra = pieces.filter((p) => !p.original)
    const start = pieces[0]?.original
    const emplacement = !!g.front && !pieces.some(p => isSeat(p.kind)) && !!moduleKind(pieces)
    let landing: Vector3 | undefined
    const yaw = angle(g.yaw)
    let lift = 0
    if (edited && extra.length) {
      if (base && start) {
        const up = v()
        const pos = start.position, rot = start.rotation
        const bottom = (p: Piece) => bounds({
          ...p, at: p.at.clone().applyQuaternion(rot), rot: rot.clone().multiply(p.rot),
        }).min.y
        const current = Math.min(...pieces.filter((p) => p.original).map(bottom))
        lift = Math.max(0, current - Math.min(...extra.map(bottom)))
        up.y = lift
        for (const p of pieces) {
          if (p.original && !lift) continue
          const at = p.at.clone().applyQuaternion(rot).add(pos).add(up)
          const size = specs[p.kind].size.clone().multiplyScalar(0.48)
          if (Math.abs(at.x) + size.x > g.bounds.x || Math.abs(at.z) + size.z > g.bounds.z ||
              w.world.intersectionWithShape(at, rot.clone().multiply(p.rot), new R.Cuboid(size.x, size.y, size.z),
                undefined, undefined, undefined, base.body, (c) => !taken.includes(w.colliders.get(c.handle)!)))
            return '安装位有遮挡，试试换面或挪车'
        }
      } else {
        landing = landingSite(g, pieces, yaw, taken, emplacement)
        if (!landing) return '附近没有空地，请换个位置'
      }
    }
    this.done = true
    for (const p of taken) w.erase(p)
    if (edited && base) {
      for (const p of [...base.parts]) {
        if (!pieces.some((a) => a.original === p)) {
          w.erase(p)
          g.detached++
        }
      }
      if (lift) base.body.setTranslation(base.position.addScaledVector(UP, lift + 0.025), true)
    }
    let rig = base
    for (const part of extra) {
      let p: Part
      if (!rig) {
        rig = w.make(part.kind, landing!, yaw, part.team)
        p = rig.root
      } else {
        const at = start ? part.at.clone().applyQuaternion(start.rot).add(start.at) : part.at.clone()
        const rot = start ? start.rot.clone().multiply(part.rot) : part.rot.clone()
        p = w.fit(rig, part.kind, at, rot, part.team)
        g.assembled++
      }
      p.health = part.health ?? p.health
      p.serviceLimit = part.serviceLimit ?? 0
      if (g.front && !isSeat(p.kind) && !p.health && part.health === undefined) {
        p.health = p.serviceLimit = p.kind === 'sight' ? 55 : 90
      }
      if (part.poweredTool && ['camera', 'spring', 'spawn', 'fridge'].includes(p.kind)) {
        const tool = p.kind === 'spawn' ? 'beacon' : p.kind as 'camera' | 'spring' | 'fridge'
        g.gear.placed.push({ part: p, tool, until: Infinity })
      }
    }
    // A homemade vehicle can be targeted, repaired and disabled like a borrowed vehicle.
    // Keep the seat alive so its machine record never points to a deleted rigid body.
    if (g.front && edited && rig?.seat && rig.powered && !g.front.vehicle(rig) &&
        permanent(g, rig.seat) && !rig.seat.health) {
      g.front.register(rig.seat, 'blue', rig.seat.kind === 'van' ? 320 : 160, false, true)
    }
    if (landing && rig && !emplacement) {
      const target = (rig.seat ?? rig.root).position.sub(g.eye)
      g.yaw = heading(target)
      g.pitch = Math.atan2(target.y, Math.hypot(target.x, target.z))
    }
    g.garage.stock = bag
    g.garage.scrap = scrap
    const post = edited && rig && g.front && wirePost(rig)
    if (edited || taken.length) g.emit({
      type: 'join', at: rig?.position ?? g.eye,
      text: post ? '拼装完成 · 停进圈，步兵占点 +1.5' : edited && rig ? '拼装完成 · ' + rig.root.name : '已收入背包',
    })
    return ''
  }
}

function landingSite(g: Game, parts: Piece[], yaw: Quaternion, taken: Part[], emplacement: boolean) {
  const box = new Box3()
  for (const p of parts) box.union(bounds(p))
  const mid = box.getCenter(v()), h = box.getSize(v()).multiplyScalar(0.5)
  const radius = Math.hypot(h.x, h.z)
  const shape = new R.Cuboid(h.x + 0.06, h.y, h.z + 0.06)
  const clear = (c: R.Collider) => !taken.includes(g.shop.colliders.get(c.handle)!)
  // Keep a clear firing lane on leaving the workbench. Prefer the same capture zone as the builder.
  const turns = emplacement
    ? [0.95, -0.95, 1.45, -1.45, 0.56, -0.56, 0.32, -0.32, 0, 1.9, -1.9, 2.5, -2.5, Math.PI]
    : [0, 0.32, -0.32, 0.56, -0.56, 0.95, -0.95, 1.45, -1.45, 1.9, -1.9, 2.5, -2.5, Math.PI]
  const sector = emplacement && g.front?.sectors.find(s => !s.moving && s.contains(g.player.pos))
  const engine = parts.find(p => p.kind === 'engine')?.at.clone().applyQuaternion(yaw)
  let fallback: Vector3 | undefined
  for (const distance of [Math.max(3, radius + 1.2), Math.max(5, radius + 2), 7, 8.5]) {
    if (distance > range || distance < radius + 0.5) continue
    for (const turn of turns) {
      const center = v(0, 0, -distance).applyQuaternion(angle(g.yaw + turn)).add(g.eye)
      if (Math.abs(center.x) + radius > g.bounds.x || Math.abs(center.z) + radius > g.bounds.z ||
          (g.front && inRiver(center.x, center.z, g.front.deck))) continue
      const to = center.clone().sub(g.eye)
      if (g.shop.ray(g.eye, to.normalize(), distance, g.player.body, clear)) continue
      const floor = g.shop.ray(center, v(0, -1), 4, g.player.body, clear)
      if (!floor || floor.normal.y < 0.95 || (floor.part && floor.part.kind !== 'deck') ||
          g.byHandle.has(floor.handle)) continue
      center.y = floor.at.y + h.y + 0.07
      if (g.shop.world.intersectionWithShape(center, yaw, shape, undefined, undefined, undefined, undefined, clear)) continue
      const root = center.sub(mid.clone().applyQuaternion(yaw))
      if (!sector || !engine || sector.contains(root.clone().add(engine))) return root
      fallback ??= root
    }
  }
  return fallback
}
