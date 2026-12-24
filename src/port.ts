import { angle, quat, v } from './items.ts'
import type { Kind, Team } from './items.ts'
import { airlift, chassis } from './lot.ts'
import type { Workshop } from './workshop.ts'

// Shared by rendering, navigation, the tactical map and the contact geometry.
export const PORT = { x: 112, z: 124 }
export const HQ = v(0.25, 0.94, 105)
export const BANK = 12
export const BRIDGES = [-66, 0, 66]
export const LANES = [-66, -33, 0, 33, 66]
export const positions = [
  { key: 'A', name: '南站', x: -5.55, z: 62, radius: 13 },
  { key: 'B', name: '西货场', x: -71, z: 26, radius: 13 },
  { key: 'C', name: '跨江桥', x: 5, z: 0, radius: 12 },
  { key: 'D', name: '东船坞', x: 71, z: -26, radius: 13 },
  { key: 'E', name: '北油库', x: 5.55, z: -62, radius: 13 },
] as const
export const bridgeWidth = (x: number) => (x === 0 ? 24 : 14)
export const bridgeAt = (x: number) => BRIDGES.find((b) => Math.abs(x - b) < bridgeWidth(b) / 2)
export const inRiver = (x: number, z: number, deck: boolean) =>
  Math.abs(z) < BANK && (bridgeAt(x) === undefined || (!deck && bridgeAt(x) === -66 && Math.abs(z) < 4))

type BlockType =
  | 'container'
  | 'warehouse'
  | 'tank'
  | 'building'
  | 'berm'
  | 'pier'
  | 'rail'
  | 'sand'
  | 'tower'
  | 'divider'
  | 'roof'
  | 'slope'
  | 'wall'
export type Block = {
  type: BlockType
  x: number
  z: number
  w: number
  d: number
  h: number
  y: number
  style: number
  pitch: number
}
export const blocks: Block[] = []
function solid(
  type: BlockType,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  style = 0,
  base = 0,
  pitch = 0
) {
  blocks.push({ type, x, z, w, d, h, y: base + h / 2, style, pitch })
}
function container(x: number, z: number, turn = false, levels = 1, color = 0) {
  for (let n = 0; n < levels; n++)
    solid('container', x, z, turn ? 3.15 : 10.6, turn ? 10.6 : 3.15, 3.06, (color + 3 * n) % 6, 3.06 * n)
}
// Real openings, a loading door at each end and an elevated firing position with a walkable ramp.
export const sheds = [
  [-34, 42],
  [34, -42],
  [-66, -65],
  [66, 65],
]
for (const [x, z] of sheds) {
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      solid('wall', x + end * 6.55, z + s * 13, 7, 0.44, 6.9)
      solid('wall', x + s * 10, z + end * 8.15, 0.5, 9.85, 6.9)
    }
    solid('wall', x + s * 10, z, 0.5, 6.5, 2.1, 0, 4.8)
    solid('wall', x, z + s * 13, 6.18, 0.44, 2.1, 0, 4.8)
    solid('wall', x - 6.55, z + s * 10, 6.98, 0.25, 1.06, 0, 3.09)
  }
  solid('roof', x, z, 21.6, 27, 0.4, 0, 6.94)
  solid('pier', x - 6.6, z + 6.63, 6.6, 6.63, 0.32, 1, 2.77)
  const theta = Math.atan(3.1 / 11)
  solid('slope', x - 6.6, z - 2.12, 4, 11.7, 0.32, 1, 1.245, -theta)
  container(x + 5.9, z - 6.9, true, 1, 5)
  solid('sand', x + 4.2, z + 6.3, 3.7, 0.87, 1.23)
}
for (const side of [-1, 1]) {
  const put = (kind: BlockType, x: number, z: number, w: number, d: number, h: number, style = 0, base = 0) =>
    solid(kind, x * side, z * side, w, d, h, style, base)
  const box = (x: number, z: number, t = false, n = 1, c = 0) => container(x * side, z * side, t, n, c)
  // Forward assembly area and paired concrete motor pools.
  put('building', -34, 103, 30, 18, 8.5, 2)
  put('warehouse', 34, 104, 31, 17, 7.9, 1)
  put('berm', 0, 118.5, 29, 2, 3)
  put('building', -83, 102, 22, 15, 8)
  put('warehouse', 87, 103, 23, 17, 10)
  box(-21, 85, false, 2, 3)
  box(22, 85, false, 1, 4)
  for (const x of [-58, -47, 45, 56]) box(x, 84, false, 1, Math.abs(x) % 5)
  box(-13, 97, true, 1, 2)
  box(13, 98, true, 1, 0)
  put('sand', -8.5, 91, 4, 0.83, 1.18)
  put('sand', 8.5, 91, 4, 0.83, 1.18)
  // A/E differs on each bank. Break the sightline of the central road with a chicane.
  put('divider', 6.3, 79, 11, 1.4, 1.43)
  put('divider', -7.83, 43, 9, 1.22, 1.26)
  put('sand', 8, 65, 5, 1, 1.05)
  put('sand', -10, 59, 5, 1, 1.05)
  put('berm', -15, 68, 1, 13, 1.8)
  put('berm', 15, 53, 1, 13, 1.8)
  put('tower', -22, 67, 4.3, 4.3, 10.2)
  if (side === 1) {
    put('building', 28, 65, 15, 19, 7, 1)
    put('building', 44, 66, 9, 21, 5, 2)
    box(-38, 67, false, 1, 4)
    box(-33, 73, false, 1, 1)
  } else {
    for (const x of [25, 40]) for (const z of [59, 73]) put('tank', x, z, 10, 10, 10, x % 2)
    box(-34, 71, false, 2, 1)
    box(-42, 64, false, 2, 3)
  }
  put('warehouse', -89, 60, 20, 26, 8)
  box(-60, 64, true, 2, 1)
  box(-70, 56, true, 1, 5)
  box(-61, 44, false, 2, 3)
  box(-74, 44, false, 1, 1)
  put('divider', -56, 29, 1, 9, 1.4)
  put('sand', -76, 31, 5, 1.3, 1.22)
  put('sand', -62, 22, 3.4, 1.4, 1.17)
  box(-90, 29, true, 2, side > 0 ? 2 : 4)
  box(-85, 29, true, 1, 0)
  put('tower', -98, 19, 4, 4, 9.5)
  // Opposite-bank cargo stacks and a tank farm create flanking corridors.
  box(83, 39, false, 2, 1)
  box(95, 39, false, 2, 3)
  box(88, 25, true, 1, 0)
  put('berm', 74, 31, 1, 14, 1.92)
  put('building', 39, 28, 18, 14, 7, 0)
  box(25, 42, true, 1, 0)
  box(50, 46, false, 1, 2)
  put('sand', 58, 29, 5, 0.9, 1.3)
  put('divider', 62, 18, 5, 1, 1.35)
  box(20, 22, false, 2, 5)
  put('berm', -18, 28, 1, 12, 2.4)
  box(-33, 19, false, 1, 2)
  put('divider', 4.31, 30, 7.7, 1.18, 1.37)
  put('sand', -8, 19, 4, 1.2, 1.12)
  put('sand', 7, 16, 3.7, 1.2, 1.29)
  // Low sea walls stop cars but leave gaps at every crossing.
  for (const x of [-92, 92]) put('rail', x, 12.45, 36, 0.86, 1.07)
  for (const x of [-35.5, 35.5]) put('rail', x, 12.45, 45.1, 0.86, 1.07)
  for (const edge of [-1, 1]) {
    solid('rail', edge * 11.68, side * 6, 0.62, 12, 1)
    solid('pier', edge * 11.7, side * 10, 1.05, 1.28, 9.2, 2)
    for (const lane of [-66, 66]) {
      solid('rail', lane + edge * 6.7, side * 8, 0.57, 8, 0.84)
    }
  }
  put('sand', -6.1, 4.85, 5.3, 1, 1.19)
  put('divider', 2, 8, 4.2, 1.25, 1.41)
}
// Fence and skyline use the same map limits, but don't obstruct air traffic on the interior.
for (const s of [-1, 1]) {
  solid('rail', s * (PORT.x + 0.5), 0, 1, PORT.z * 2 + 2, 2.65, 1)
  solid('rail', 0, s * (PORT.z + 0.5), PORT.x * 2, 1, 2.65, 1)
}

export function populatePort(w: Workshop) {
  const land = PORT.z - BANK
  for (const s of [-1, 1]) {
    w.fixed(v(0, -2.5, s * (BANK + land / 2)), v(PORT.x * 2 + 2, 5, land))
    w.fixed(v(s * (PORT.x + 1.5), 12, 0), v(2, 40, PORT.z * 2 + 10))
    w.fixed(v(0, 12, s * (PORT.z + 1.5)), v(PORT.x * 2 + 10, 40, 2))
  }
  for (const b of blocks) w.fixed(v(b.x, b.y, b.z), v(b.w, b.h, b.d), angle(0, b.pitch))
  for (const s of [-1, 1]) {
    w.fixed(v(0, 8.91, 10 * s), v(24.6, 1.15, 1.41))
    w.fixed(v(0, 7.98, 10.89 * s), v(9.14, 1.84, 0.22))
    w.fixed(v(11.67 * s, 8.11, 0), v(0.92, 2.62, 21))
  }
  for (const x of BRIDGES) {
    if (x === -66) {
      for (const s of [-1, 1]) w.fixed(v(x, -0.42, s * 8), v(14, 0.84, 8))
    } else w.fixed(v(x, -0.42, 0), v(bridgeWidth(x), 0.84, 24))
  }
  const bridge = w.make('deck', v(-66, -0.28, 0))
  bridge.anchor(true)
  const relays = positions.map((p) => {
    const post = w.make('relay', v(p.x, 0.74, p.z))
    post.anchor(true)
    return post.root
  })
  const blue = chassis(w, 'blue', v(-1.55, 0.88, 99.2), true).root
  const red = chassis(w, 'red', v(1.55, 0.88, -99.2), true).root
  const flyer = airlift(w, 'blue', v(-6.1, 0.94, 104.5))
  const aircraft = airlift(w, 'red', v(6.1, 0.94, -104.5))
  const fleet = []
  for (const team of ['blue', 'red'] as const) {
    const d = team === 'blue' ? 1 : -1
    for (const x of [-66, 66]) {
      const car = chassis(w, team, v(x * d, 0.88, 92 * d), true)
      fleet.push(car.root)
    }
    const support = airlift(w, team, v(-57 * d, 0.94, 108 * d))
    w.fit(support.rig, 'turret', v(0, 0.24, -1.78))
    fleet.push(support)
    const radio = w.make('booth', v(11 * d, 1.54, 73 * d), angle(d === 1 ? Math.PI : 0))
    w.fit(radio, 'spawn', v(0, 0.32, 1.415), quat(), team)
    w.fit(radio, 'tag', v(0, 1.12, 1.17), quat(), team)
    const put = (kind: Kind, x: number, z: number, y: number, yaw = 0, color?: Team) =>
      w.make(kind, v(x * d, y, z * d), angle(yaw + (d === 1 ? 0 : Math.PI)), color)
    put('gate', -11, 110, 1.63, 2.42)
    put('chair', 7, 103, 0.47)
    put('cart', 10, 105, 0.56, -0.32)
    put('engine', 4, 101, 0.51)
    put('fan', 6, 101, 0.51)
    put('sight', 8, 101, 0.4)
    put('magnet', 10, 101, 0.27)
    put('tag', 4, 103, 0.3, 0, team)
    put('bath', -48, 20, 0.47, 0.61)
    put('sofa', -54, 24, 0.64, 1.47)
    put('cart', 20, 66, 0.55, -0.8)
    put('gate', -51, 70, 1.64, -0.31)
    put('fridge', -74.5, 19, 1.08, -0.39)
    for (const [x, z] of [
      [5, 55],
      [-61, 38],
      [73, 49],
      [-71, 73],
      [-24, 23],
      [8, 23],
      [-90, 73],
      [55, 20],
      [-70, -4.5],
    ]) {
      put('crate', x, z, 0.65)
      put('crate', x + 1.34, z, 0.65)
      put('crate', x + 0.67, z, 1.92, 0.13)
      put('drum', x - 1.3, z + 0.9, 0.62)
    }
    for (const [x, z] of [
      [-5, 69],
      [61, 46],
      [46, 17],
      [-66, 36],
      [-74, 67],
      [-52, 58],
      [8, 39],
      [-9, 9],
    ]) {
      put('barricade', x, z, 0.56, 0.16)
    }
    for (const [x, z] of [
      [-45, 23],
      [51, 38],
      [-4, 49],
      [82, 30],
    ]) {
      put('wall', x, z, 1.31)
      put('wall', x + 3.54, z, 1.31)
    }
  }
  for (let i = 0; i < 35; i++) w.step()
  return { plate: relays[2], red, blue, flyer, aircraft, bridge: bridge.root, relays, fleet }
}
export type PortSite = ReturnType<typeof populatePort>
