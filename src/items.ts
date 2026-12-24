import { Vector3, Quaternion, Euler } from 'three'

export type Team = 'blue' | 'red'
export type XYZ = { x: number; y: number; z: number }
export type XYZW = XYZ & { w: number }
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const copy = (a: XYZ) => v(a.x, a.y, a.z)
export const quat = (q?: XYZW) => (q ? new Quaternion(q.x, q.y, q.z, q.w) : new Quaternion())
export const angle = (yaw = 0, pitch = 0, roll = 0) => quat().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'))
export const forward = (q: Quaternion) => v(0, 0, -1).applyQuaternion(q)
export const heading = (d: XYZ) => Math.atan2(-d.x, -d.z)
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const UP = v(0, 1, 0)
export const ZERO = v()
export const STEP = 1 / 60
export const TEAM_NAME = { blue: '蓝方', red: '红方' }
export const TINT = { blue: 0x128efb, red: 0xf03923 }
export const WORLD = { x: 36, z: 39 }

function spec(name: string, x: number, y: number, z: number, mass: number, hp = 0) {
  return { name, size: v(x, y, z), mass, hp }
}

// Dimensions are full extents in metres, centred on the part's local origin.
export const specs = {
  van: spec('黄包车', 2.24, 1.04, 3.95, 115),
  cart: spec('超市战车', 1.28, 1.0, 1.93, 30),
  chair: spec('总裁专座', 0.82, 0.94, 0.82, 10),
  engine: spec('喷气发动机', 0.98, 0.96, 1.45, 18),
  wheel: spec('越野轮', 0.46, 1, 1, 6),
  fan: spec('螺旋桨', 1.5, 0.99, 0.4, 6),
  rotor: spec('工业吊扇', 1.11, 1.39, 0.68, 12),
  magnet: spec('强磁吊钩', 1.04, 0.52, 1.05, 13),
  turret: spec('搋子炮塔', 1, 0.7, 1.4, 13),
  sight: spec('自瞄雷达', 0.85, 0.65, 0.73, 4),
  tag: spec('阵营牌', 0.92, 0.58, 0.13, 1),
  spawn: spec('复活机', 1.06, 1.01, 0.62, 10),
  booth: spec('移动公厕', 2.32, 3.06, 2.2, 96),
  plate: spec('免费车位', 6.8, 0.23, 7.4, 198),
  drum: spec('煤气罐', 0.68, 1.19, 0.68, 14, 34),
  bin: spec('厨余装甲', 0.89, 1.28, 0.9, 9),
  cone: spec('雪糕筒', 0.48, 0.8, 0.48, 2),
  crate: spec('木箱', 1.26, 1.26, 1.26, 27, 75),
  barricade: spec('施工路障', 2.72, 1.06, 0.62, 38, 125),
  wall: spec('活动板墙', 3.5, 2.56, 0.44, 68, 105),
  sofa: spec('祖传沙发', 2.9, 1.12, 1.2, 24),
  fridge: spec('双开门冰箱', 1.19, 2.13, 1.0, 45),
  bath: spec('浴缸', 1.21, 0.8, 2.1, 30),
  gate: spec('门卫室', 3.3, 3.22, 3.3, 154),
  guard: spec('桶装保安', 0.85, 1.73, 0.78, 42, 100),
  relay: spec('据点电台', 1.35, 1.48, 1.04, 152),
  deck: spec('钢桥面板', 13.98, 0.56, 7.98, 640, 480),
  armor: spec('装甲板', 1.99, 0.78, 0.36, 33, 240),
  cannon: spec('黑袋抛射器', 1.48, 0.92, 1.96, 25),
  spring: spec('弹簧床垫', 2.45, 0.37, 2.11, 36, 145),
  parcel: spec('到付金袋', 1.08, 1.08, 1.08, 8),
  mine: spec('电饭煲地雷', 0.81, 0.54, 0.74, 12, 30),
  camera: spec('小区监控', 0.61, 1.16, 0.65, 13, 60),
} as const

export type Kind = keyof typeof specs
export const seats: Kind[] = ['van', 'cart', 'chair', 'bath']
export const motors: Kind[] = ['engine', 'fan', 'rotor']
export function isSeat(kind: Kind) {
  return seats.includes(kind)
}
export function isMotor(kind: Kind) {
  return motors.includes(kind)
}

export const equipment: Partial<Record<Kind, string>> = {
  engine: '推力向前，装反就倒车',
  fan: '把风吹向身后',
  rotor: '装在座驾上就能飞',
  magnet: '装上座驾，能把别的车吊起来',
  turret: '装上雷达可自动开火',
  sight: '给同一套装置上的炮塔瞄准',
  spawn: '队友从这里出发',
  tag: '决定整套装置的阵营',
  wheel: '有轮子更好开',
  plate: '车停稳 5 秒即可占领',
  drum: '禁止射击。真的。',
  chair: '有动力就能开',
  cart: '自备发动机',
  bath: '装上吊扇，原地起飞',
  guard: '装到车上，就多个随车保安',
  relay: '搬走电台，就能转移占领区',
  deck: '西桥中段，可拆卸或炸断',
  armor: '挡住正面火力',
  cannon: '朝对面抛射黑袋垃圾',
  spring: '踩上去，直接弹飞',
  camera: '标记周围的敌人',
  parcel: '靠近接包，按 E 传球',
  mine: '敌车靠近就开饭',
}
