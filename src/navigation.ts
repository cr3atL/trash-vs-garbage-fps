import { PORT, blocks, inRiver, bridgeAt, bridgeWidth, BANK } from './port.ts'
import { clamp, v } from './items.ts'
import type { Vector3 } from 'three'
import type { Part } from './workshop.ts'

const STEP = 2,
  COLS = PORT.x + 1,
  ROWS = PORT.z + 1,
  AREA = COLS * ROWS
const offsets = [1, -1, COLS, -COLS]
const index = (p: Vector3) =>
  clamp(Math.round((p.x + PORT.x) / STEP), 0, COLS - 1) +
  COLS * clamp(Math.round((p.z + PORT.z) / STEP), 0, ROWS - 1)
const xOf = (i: number) => (i % COLS) * STEP - PORT.x
const zOf = (i: number) => Math.floor(i / COLS) * STEP - PORT.z

// Each goal shares a flood field across the whole squad. Rebuild only for moved objectives or a broken bridge.
export class PortRoutes {
  readonly terrain = new Uint8Array(AREA)
  private walk = new Uint8Array(AREA)
  private queue = new Int32Array(AREA)
  private costs: Int16Array[] = []
  private ends: number[] = []
  private deck?: boolean
  private margin: number
  constructor(vehicles = false) {
    const margin = (this.margin = vehicles ? 1.86 : 0.54)
    this.terrain.fill(1)
    for (const b of blocks) {
      if (b.y - b.h * 0.5 > 2.55 || (!vehicles && b.type === 'slope')) continue
      const left = Math.max(0, Math.ceil((b.x - b.w / 2 - margin + PORT.x) / STEP))
      const right = Math.min(COLS - 1, Math.floor((b.x + b.w / 2 + margin + PORT.x) / STEP))
      const start = Math.max(0, Math.ceil((b.z - b.d / 2 - margin + PORT.z) / STEP))
      const end = Math.min(ROWS - 1, Math.floor((b.z + b.d / 2 + margin + PORT.z) / STEP))
      for (let j = start; j <= end; j++) this.terrain.fill(0, j * COLS + left, j * COLS + right + 1)
    }
    for (let i = 0; i < AREA; i++) {
      const x = xOf(i),
        z = zOf(i),
        bx = bridgeAt(x)
      if (
        Math.abs(x) > PORT.x - 2 ||
        Math.abs(z) > PORT.z - 2 ||
        inRiver(x, z, true) ||
        (Math.abs(z) <= BANK && bx !== undefined && Math.abs(x - bx) > bridgeWidth(bx) / 2 - margin - 0.6)
      )
        this.terrain[i] = 0
    }
  }
  refresh(points: Part[], deck: boolean) {
    if (this.deck !== deck) {
      this.deck = deck
      this.walk.set(this.terrain)
      if (!deck)
        for (let i = 0; i < AREA; i++) {
          if (Math.abs(zOf(i)) < 4 + this.margin && Math.abs(xOf(i) + 66) < 8) this.walk[i] = 0
        }
      this.ends = []
    }
    for (let k = 0; k < points.length; k++) {
      const goal = this.near(index(points[k].position))
      if (goal === this.ends[k]) continue
      this.ends[k] = goal
      const cost = (this.costs[k] ??= new Int16Array(AREA))
      cost.fill(-1)
      this.queue[0] = goal
      cost[goal] = 0
      let count = 1
      for (let i = 0; i < count; i++) {
        const node = this.queue[i]
        for (const step of offsets) {
          const j = node + step
          if (this.walk[j] && cost[j] < 0) {
            cost[j] = cost[node] + 1
            this.queue[count++] = j
          }
        }
      }
    }
  }
  private near(node: number, field?: Int16Array) {
    if (this.walk[node] && (!field || field[node] >= 0)) return node
    for (let r = 1; r <= 16; r++) {
      let best = -1,
        min = Infinity
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          if (Math.abs(x) !== r && Math.abs(y) !== r) continue
          const n = node + x + y * COLS
          if (!this.walk[n] || (field && field[n] < 0) || Math.abs(xOf(n) - xOf(node)) > STEP * r) continue
          const rank = x * x + y * y + (field ? field[n] * 0.085 : 0)
          if (rank < min) {
            min = rank
            best = n
          }
        }
      if (best !== -1) return best
    }
    return node
  }
  distance(from: Vector3, goal: number) {
    const f = this.costs[goal],
      n = this.near(index(from), f)
    return f[n] < 0 ? 500 : f[n] * STEP
  }
  towards(from: Vector3, goal: number, actual: Vector3, seed: number) {
    const cost = this.costs[goal]
    let n = this.near(index(from), cost)
    if (cost[n] <= 2 || from.distanceToSquared(actual) < 45) return actual.clone()
    let target = n
    const count = this.margin > 1 ? 5 : 3
    for (let i = 0; i < count; i++) {
      let next = n,
        best = Infinity
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const j = n + dx + dz * COLS
          if (
            cost[j] === undefined ||
            cost[j] < 0 ||
            cost[j] >= cost[n] ||
            !this.walk[n + dx] ||
            !this.walk[n + dz * COLS]
          )
            continue
          const score =
            cost[j] +
            Math.hypot(actual.x - xOf(j), actual.z - zOf(j)) * 0.28 +
            (dx ? 0.16 * Math.sin(seed) : 0)
          if (score < best) {
            best = score
            next = j
          }
        }
      if (next === n) break
      if (i > 0) {
        const mid = v(xOf(next), 0, zOf(next)).lerp(from, 0.5)
        if (!this.walk[index(mid)]) break
      }
      target = n = next
      if (cost[n] <= 1) break
    }
    return v(xOf(target), from.y, zOf(target))
  }
}
