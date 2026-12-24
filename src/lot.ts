import { angle, quat, v, WORLD } from './items.ts'
import type { Kind, Team } from './items.ts'
import { Workshop } from './workshop.ts'
import type { Rig } from './workshop.ts'

export const home = v(0.25, 0.93, 24.65)
export const stores = [
  { x: -30, z: 19, yaw: Math.PI / 2, name: '五金  ·  焊一切', sub: '飞机大炮  现场改装', color: 0x156f69 },
  {
    x: -30,
    z: 0,
    yaw: Math.PI / 2,
    name: '老高汽车美容',
    sub: '补胎  ·  补锅  ·  补办婚礼',
    color: 0xd54526,
  },
  { x: -30, z: -19, yaw: Math.PI / 2, name: '天天平价超市', sub: '购物车请勿驶出本市', color: 0xe77813 },
  { x: 30, z: 19, yaw: -Math.PI / 2, name: '好再来家具城', sub: '沙发以旧换更旧', color: 0xca3230 },
  { x: 30, z: 0, yaw: -Math.PI / 2, name: '便 民 澡 堂', sub: '大车小车  一视同洗', color: 0x106bad },
  { x: 30, z: -19, yaw: -Math.PI / 2, name: '天天物流', sub: '楼上楼下  空投到家', color: 0x097f75 },
]
export const islands = [
  [-15, 0],
  [15, 0],
  [-17, 27],
  [17, -27],
]
export const trees = [
  [-23, 26],
  [-23, 9.6],
  [-23, -9.6],
  [-23, -26],
  [23, 26],
  [23, 9.6],
  [23, -9.6],
  [23, -26],
  [-13, 33],
  [18.2, 32],
  [-13, -33],
  [13, -33],
]
export const lamps = [
  [-10, 24],
  [10, 24],
  [-10, -24],
  [10, -24],
  [-11, 5],
  [11, -5],
]
export const shopParts: Kind[] = ['engine', 'fan', 'turret', 'sight', 'wheel', 'tag']
export const demoSlots = shopParts.map((kind, i) => ({
  kind,
  x: 4 + (i % 3) * 2.35,
  z: 21.3 - Math.floor(i / 3) * 3.15,
}))

export function chassis(w: Workshop, team: Team, at?: ReturnType<typeof v>, combat = false) {
  const d = team === 'blue' ? 1 : -1
  const rig = w.make('van', at ?? v(-1.55 * d, 0.88, 18.85 * d), angle(d === 1 ? 0 : Math.PI))
  for (const x of [-1.135, 1.135]) for (const z of [-1.3, 1.3]) w.fit(rig, 'wheel', v(x, -0.37, z))
  w.fit(rig, 'engine', v(0, 1.005, 1.09))
  w.fit(rig, combat ? 'cannon' : 'turret', v(0, 1.8, -0.31))
  if (combat) w.fit(rig, 'armor', v(0, 0, -2.164))
  w.fit(rig, 'tag', v(0, 0.02, 2.044), quat(), team)
  return rig
}
function checkpoint(w: Workshop, team: Team) {
  const d = team === 'blue' ? 1 : -1
  const rig = w.make('booth', v(-16.2 * d, 1.54, 12.4 * d), angle(d === 1 ? 1.9 : -1.24))
  w.fit(rig, 'spawn', v(0, 0.32, 1.415), quat(), team)
  w.fit(rig, 'tag', v(0, 1.12, 1.17), quat(), team)
  return rig
}

export const helipad = v(-5.5, 0, 24.35)

export function airlift(w: Workshop, team: Team = 'blue', at = helipad.clone().setY(0.94)) {
  const rig = w.make('bath', at, angle((team === 'red' ? Math.PI : 0) - 0.245))
  w.fit(rig, 'rotor', v(0, 1.109, 0.54))
  w.fit(rig, 'magnet', v(0, -0.66, 0))
  w.fit(rig, 'tag', v(0, -0.035, 1.118), quat(), team)
  return rig.root
}

export function populate(w: Workshop) {
  w.fixed(v(0, -0.4, 0), v(2 * WORLD.x + 10, 0.8, 2 * WORLD.z + 10))
  for (const d of [1, -1]) {
    w.fixed(v(0, 4, d * (WORLD.z + 1)), v(82, 10, 2))
    w.fixed(v(d * (WORLD.x + 1), 4, 0), v(2, 10, 90))
    w.fixed(v(0, 2.8, d * 36.5), v(50, 5.6, 4))
  }
  for (const b of stores) w.fixed(v(b.x, 3.05, b.z), v(10, 6.1, 17.7))
  for (const [x, z] of islands) w.fixed(v(x, 0.43, z), v(5.6, 0.86, 3.35))
  for (const [x, z] of [...trees, ...lamps]) w.fixed(v(x, 2.9, z), v(0.31, 5.8, 0.31))
  const plate = w.make('plate', v(0, 0.118, 0)).root
  const blue = chassis(w, 'blue'),
    red = chassis(w, 'red')
  for (const side of ['blue', 'red'] as const) checkpoint(w, side)
  const flyer = airlift(w)
  const put = (kind: Kind, x: number, y: number, z: number, yaw = 0, team?: Team) =>
    w.make(kind, v(x, y, z), angle(yaw), team)
  for (const { kind, x, z } of demoSlots) {
    const rig = put(kind, x, kind === 'tag' ? 0.83 : 0.75, z, -0.32, kind === 'tag' ? 'blue' : undefined)
    if (kind === 'tag') rig.body.setRotation(angle(-0.32, -Math.PI * 0.48), true)
  }
  put('cart', 12, 0.535, 16, -0.7)
  put('magnet', 11.38, 0.3, 21.2)
  put('rotor', 13.6, 0.74, 21.2, -0.32)
  put('chair', 7, 0.51, 11, 0.4)
  put('bath', -9, 0.44, 17, -0.16)
  put('fridge', -10.8, 1.1, 18, 0.45)
  put('sofa', -8, 0.61, 12, -0.6)
  put('gate', 14.8, 1.625, 9, -1.95)
  put('gate', -14.8, 1.625, -9, 1.15)
  put('tag', 6, 0.3, -10, 0, 'red')
  put('sight', 6, 0.35, -8)
  put('engine', 9, 0.5, -18, 1.3)
  put('chair', -9, 0.51, -19, 2)
  put('cart', -11, 0.55, -17, -1.1)
  put('sofa', 12, 0.6, -18, 0.27)
  put('fridge', -11, 1.13, -14, 0.4)
  for (const d of [1, -1]) {
    put('cone', -4 * d, 0.41, 20 * d)
    put('cone', -4.4 * d, 0.41, 17.3 * d)
    put('cone', 2.3 * d, 0.41, 16 * d)
    put('bin', -6.7 * d, 0.65, 20.2 * d, -0.3)
    put('bin', 18.7 * d, 0.65, 14 * d, 0.15)
    put('bin', 19.8 * d, 0.65, 14.15 * d, -0.2)
    put('crate', -5.9 * d, 0.64, 6.6 * d)
    put('crate', -7.3 * d, 0.64, 6.45 * d)
    put('crate', -6.6 * d, 1.94, 6.58 * d, 0.22)
    put('drum', -8.9 * d, 0.62, 6.8 * d)
    put('drum', 8.4 * d, 0.62, 3.6 * d)
    put('drum', 9.5 * d, 0.62, 3.73 * d)
    put('barricade', 4.9 * d, 0.56, 7.4 * d, 0.39)
    put('barricade', -12.9 * d, 0.56, -4.23 * d, 0.15)
    put('wall', 17 * d, 1.32, 5.2 * d, -0.12)
    put('wall', 20.4 * d, 1.32, 4.7 * d, -0.12)
    put('barricade', 18.8 * d, 0.55, 4.05 * d)
    put('cone', 4.07 * d, 0.41, 4 * d)
    put('cone', 3.98 * d, 0.41, -4 * d)
  }
  for (let i = 0; i < 50; i++) w.step()
  return { plate, blue: blue.root, red: red.root, flyer }
}

export function upright(rig: Rig, turn: number, spot?: ReturnType<typeof v>) {
  const body = rig.body
  const where = spot?.clone() ?? rig.position
  body.setRotation(angle(turn), true)
  body.setTranslation(where.setY(Math.max(1.43, Math.min(where.y + 0.7, 4.5))), true)
  body.setLinvel(v(), true)
  body.setAngvel(v(), true)
}
