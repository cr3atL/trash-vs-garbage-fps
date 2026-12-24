import * as T from 'three'
import { TINT, v } from './items.ts'
import type { Kind, Team } from './items.ts'
import {
  bake,
  beam,
  black,
  blue,
  box,
  cyl,
  dot,
  glass,
  gold,
  group,
  iron,
  ivory,
  label,
  line,
  pipe,
  red,
  rubber,
  silver,
  sphere,
  steel,
  stripeRing,
  stripes,
  tan,
  dentist,
} from './art.ts'
import type { Obj } from './art.ts'
import { trashBag } from './scrap.ts'

function wheel(g: Obj) {
  const hub = group(g)
  hub.rotation.z = -Math.PI / 2
  cyl(hub, 0.46, 0.46, 0.414, rubber, 0, 0, 0, 20)
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    box(hub, 0.108, 0.456, 0.121, 0x333336, Math.cos(a) * 0.448, 0, Math.sin(a) * 0.448).rotation.y = -a
  }
  for (const s of [1, -1]) {
    cyl(hub, 0.342, 0.342, 0.084, black, 0, s * 0.203, 0)
    cyl(hub, 0.299, 0.299, 0.052, gold, 0, s * 0.23, 0)
    cyl(hub, 0.239, 0.239, 0.046, iron, 0, s * 0.247, 0, 10)
    cyl(hub, 0.109, 0.109, 0.09, silver, 0, s * 0.259, 0, 8)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      cyl(hub, 0.027, 0.027, 0.043, steel, Math.cos(a) * 0.17, s * 0.274, Math.sin(a) * 0.17, 6)
    }
  }
}
function headlights(g: Obj, x: number, y: number, z: number, r: number) {
  pipe(g, r * 1.17, 0.09, black, x, y, z)
  pipe(g, r, 0.11, ivory, x, y, z - 0.02)
  pipe(g, r * 0.76, 0.112, 0xffd656, x, y, z - 0.03)
  pipe(g, r * 0.61, 0.14, 0xfff9cb, x, y, z - 0.03)
}

function van(g: Obj, team?: Team, combat = false) {
  const paint = combat ? (team === 'red' ? 0xde4c29 : 0x1a96ae) : team === 'red' ? 0xe6351e : 0xffb307
  const trim = combat ? (team === 'red' ? 0x8c3628 : 0x0d565e) : team === 'red' ? 0x761718 : 0xdb5b06
  const band = combat ? TINT[team ?? 'blue'] : team === 'red' ? 0xffe2ca : 0x137eb9
  box(g, 2.09, 0.42, 3.88, iron, 0, -0.26)
  box(g, 2.21, 0.63, 3.78, paint, 0, 0.106, -0.018)
  box(g, 2.21, 0.26, 1.1, paint, 0, 0.427, -1.33)
  box(g, 2.12, 0.055, 1.02, trim, 0, 0.566, -1.33)
  box(g, 2.04, 0.065, 0.974, paint, 0, 0.591, -1.33)
  for (let i = -1; i <= 1; i++) box(g, 0.32, 0.033, 0.042, iron, 0.76, 0.63, -1.31 + i * 0.13)
  // The front of the car is -Z.
  box(g, 1.03, 0.5, 0.125, black, 0, 0.166, -1.935)
  for (let i = -2; i <= 2; i++) box(g, 0.97, 0.024, 0.105, steel, 0, 0.17 + i * 0.084, -1.963)
  box(g, 2.43, 0.27, 0.26, iron, 0, -0.303, -2.01)
  box(g, 1.12, 0.077, 0.29, silver, 0, -0.18, -2.03)
  box(g, 2.32, 0.31, 0.24, iron, 0, -0.316, 1.965)
  box(g, 2.1, 0.46, 0.08, trim, 0, 0.082, 1.911)
  for (const s of [1, -1]) {
    headlights(g, 0.81 * s, 0.213, -1.961, 0.214)
    box(g, 0.238, 0.073, 0.157, 0xff7720, 0.836 * s, -0.058, -1.948)
    box(g, 0.26, 0.115, 0.1, red, s * 0.85, 0.13, 2)
    box(g, 0.26, 0.081, 0.1, ivory, s * 0.85, 0.015, 2)
    for (const z of [-1.3, 1.3]) {
      box(g, 0.45, 0.137, 1.33, black, s * 1.11, 0.22, z)
      box(g, 0.472, 0.064, 1.29, paint, s * 1.106, 0.308, z)
      for (const side of [-1, 1])
        box(g, 0.32, 0.218, 0.18, iron, s * 1.128, 0.117, z + side * 0.591).rotation.x = -side * 0.51
    }
    box(g, 0.091, 0.39, 0.14, black, s * 0.851, -0.26, -2.168)
    box(g, 0.258, 0.082, 1.19, iron, s * 1.163, -0.22, 0)
    box(g, 0.077, 0.077, 1.18, steel, s * 1.26, -0.177, 0)
    box(g, 0.115, 0.49, 1.15, paint, s * 1.096, 0.183, -0.12)
    box(g, 0.033, 0.111, 1.02, band, s * 1.157, 0.06, -0.121)
    box(g, 0.062, 0.068, 0.26, black, s * 1.164, 0.329, 0.254)
    label(
      g,
      combat ? '垃圾清运' : '拖拉机',
      0.73,
      0.235,
      s * 1.164,
      0.267,
      -0.16,
      combat ? '#fff3c9' : '#18191d',
      '',
      (s * Math.PI) / 2
    )
    if (combat) {
      for (let i = 0; i < 4; i++)
        box(g, 0.12, 0.148, 0.164, trim, 1.081 * s, 0.84, -0.56 + i * 0.267).rotation.x = 0.32
      box(g, 0.33, 0.43, 1.05, trim, s * 0.71, 0.776, 1.13)
      box(g, 0.36, 0.082, 1.09, steel, s * 0.71, 0.986, 1.13)
      box(g, 0.35, 0.44, 0.106, black, s * 0.71, 0.778, 0.89)
      box(g, 0.35, 0.44, 0.106, black, s * 0.71, 0.778, 1.39)
      box(g, 0.28, 0.334, 1.19, paint, s * 0.87, 0.35, 1.29)
      box(g, 0.1, 0.249, 1.07, band, s * 1.117, 0.211, 1.22)
    }
    box(g, 0.11, 0.12, 1.76, black, s * 0.97, 0.515, 1.096)
    for (const z of [0.39, 1.84]) {
      box(g, 0.09, 0.49, 0.094, iron, s * 0.976, 0.731, z)
      box(g, 0.11, 0.086, 0.116, silver, s * 0.976, 0.938, z)
    }
    box(g, 0.096, 0.091, 1.6, iron, s * 0.972, 1, 1.096)
    box(g, 0.27, 0.261, 0.103, black, 1.294 * s, 0.945, -0.609)
    box(g, 0.212, 0.194, 0.109, steel, 1.294 * s, 0.955, -0.606)
    box(g, 0.39, 0.052, 0.057, black, 1.16 * s, 0.845, -0.611)
  }
  // Crooked cab, roof rack, hand-painted team stripes.
  box(g, 1.96, 0.773, 1.198, glass, 0, 0.908, -0.234)
  box(g, 1.774, 0.59, 0.021, 0x446b71, 0, 0.95, -0.848).rotation.x = -0.09
  for (const s of [1, -1]) {
    box(g, 0.121, 0.88, 0.139, paint, 0.96 * s, 0.915, -0.8).rotation.x = 0.131
    box(g, 0.12, 0.89, 0.119, paint, 0.96 * s, 0.915, 0.335)
    box(g, 0.048, 0.072, 0.98, steel, 1.024 * s, 0.611, -0.25)
    box(g, 0.065, 0.82, 0.057, black, 1.005 * s, 0.92, -0.148)
    box(g, 0.048, 0.072, 1.21, black, 1.023 * s, 1.2, -0.25)
  }
  box(g, 2.16, 0.104, 1.47, black, 0, 1.28, -0.239)
  box(g, 2.184, 0.112, 1.482, paint, 0, 1.358, -0.239)
  box(g, 0.069, 0.746, 0.076, black, 0, 0.91, -0.902)
  for (let i = 0; i < 4; i++) headlights(g, 0.759 - i * 0.506, 1.42, -0.994, 0.084)
  for (const s of [-1, 1]) box(g, 0.52, 0.051, 0.044, black, s * 0.44, 0.805, -0.933).rotation.z = 0.16
  if (!combat) label(g, '本车无害', 1.04, 0.23, 0, -0.304, -2.151, '#161817', '#ffd623', Math.PI)
  for (let i = 0; i < 5; i++) {
    box(g, 0.122, 0.058, 0.049, gold, i * 0.194 - 0.391, -0.286, 2.095).rotation.z = -0.35
  }
  const aerial = group(g, -0.947, 1.398, 0.36)
  aerial.rotation.z = 0.2
  cyl(aerial, 0.013, 0.019, 1.172, black, 0, 0.584, 0, 6)
  dot(aerial, 0.085, red, 0, 1.188, 0)
  box(aerial, 0.61, 0.29, 0.047, band, -0.295, 0.953, 0)
  label(aerial, '实习', 0.54, 0.23, -0.306, 0.956, 0.026, '#fff')
  label(aerial, '实习', 0.54, 0.23, -0.306, 0.956, -0.026, '#fff', '', Math.PI)
}

function engine(g: Obj) {
  pipe(g, 0.436, 1.27, iron, 0, 0, 0, 20)
  pipe(g, 0.474, 0.78, 0xe47416, 0, 0, -0.025, 20)
  for (const s of [-1, 1]) {
    pipe(g, 0.489, 0.097, black, 0, 0, s * 0.381, 20)
    pipe(g, 0.428, 0.114, steel, 0, 0, s * 0.59, 20)
    box(g, 0.13, 0.42, 0.81, iron, s * 0.426, 0)
    box(g, 0.08, 0.195, 0.36, red, s * 0.495, 0.03, 0)
    for (const z of [-0.31, 0.31]) dot(g, 0.05, silver, s * 0.502, -0.125, z)
    label(
      g,
      s === -1 ? '◀  增 压' : '增 压  ▶',
      0.56,
      0.169,
      s * 0.547,
      0.04,
      0,
      '#171618',
      '#ffcd23',
      (s * Math.PI) / 2
    )
    line(g, [s * 0.21, 0.39, -0.25], [s * 0.21, 0.48, 0.26], 0.05, steel)
  }
  for (const s of [-1, 1]) {
    pipe(g, 0.468, 0.111, iron, 0, 0, s * 0.679, 20)
    pipe(g, 0.404, 0.12, black, 0, 0, s * 0.685, 20)
    stripeRing(g, 0.434, s * 0.746, gold, 14)
  }
  pipe(g, 0.328, 0.015, 0xd7470d, 0, 0, 0.746, 20)
  pipe(g, 0.294, 0.018, black, 0, 0, 0.748, 20)
  pipe(g, 0.17, 0.022, red, 0, 0, 0.748, 12)
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5
    box(g, 0.057, 0.218, 0.053, steel, Math.sin(a) * 0.23, Math.cos(a) * 0.23, -0.738).rotation.z = 0.3 - a
  }
  pipe(g, 0.128, 0.116, steel, 0, 0, -0.742)
  pipe(g, 0.081, 0.03, black, 0, 0, -0.81)
}

export function plunger(g: Obj, r: number, x: number, y: number, z: number) {
  const pl = group(g, x, y, z)
  pl.scale.setScalar(r)
  cyl(pl, 0.4, 0.98, 0.68, 0xdf2c1b, 0, 0, 0, 18).rotation.x = Math.PI / 2
  pipe(pl, 1, 0.175, 0xf34521, 0, 0, -0.34, 18)
  pipe(pl, 0.82, 0.12, 0x8d1517, 0, 0, -0.39, 18)
  pipe(pl, 0.47, 0.33, 0xb41c0e, 0, 0, 0.34)
  pipe(pl, 0.4, 0.162, red, 0, 0, 0.575)
}
function turret(g: Obj) {
  cyl(g, 0.526, 0.55, 0.169, black, 0, -0.28)
  cyl(g, 0.42, 0.45, 0.138, steel, 0, -0.168)
  box(g, 0.78, 0.484, 0.83, iron, 0, 0.076, 0.13)
  for (const s of [1, -1]) {
    box(g, 0.18, 0.487, 0.816, gold, 0.407 * s, 0.075, 0.15)
    dot(g, 0.157, black, 0.49 * s, 0.05, 0.15)
    box(g, 0.068, 0.112, 0.862, black, 0.502 * s, 0.21, 0.16)
  }
  pipe(g, 0.228, 0.45, black, 0, 0.125, -0.371)
  pipe(g, 0.174, 0.661, tan, 0, 0.124, -0.652)
  pipe(g, 0.192, 0.085, silver, 0, 0.123, -0.724)
  plunger(g, 0.325, 0, 0.123, -1.073)
  box(g, 0.58, 0.081, 0.47, steel, 0, 0.35, 0.15)
  stripes(g, 0.81, 0.178, 0, 0.12, 0.594)
}
function fan(g: Obj) {
  for (const s of [-1, 1]) pipe(g, 0.177, 0.12, red, 0, 0, s * 0.127)
  pipe(g, 0.27, 0.201, black, 0, 0, 0)
  dot(g, 0.22, silver, 0, 0, -0.196)
  for (let i = 0; i < 3; i++) {
    const pivot = group(g)
    pivot.rotation.z = 2.094 * i
    box(pivot, 0.217, 0.616, 0.066, gold, 0, 0.451, 0).rotation.y = 0.3
    box(pivot, 0.21, 0.106, 0.08, black, 0, 0.68, 0).rotation.y = 0.3
  }
}
function cart(g: Obj) {
  box(g, 1.23, 0.11, 1.86, steel, 0, -0.243)
  for (const s of [-1, 1]) {
    const x = s * 0.588
    for (const z of [-0.813, 0.813]) {
      box(g, 0.075, 0.222, 0.068, steel, x, -0.34, z)
      cyl(g, 0.132, 0.132, 0.077, black, x, -0.404, z, 10).rotation.z = Math.PI / 2
    }
    box(g, 0.067, 0.08, 1.88, silver, x, 0.28)
    box(g, 0.076, 0.084, 1.94, red, x, 0.305)
    for (let i = -5; i <= 5; i++) box(g, 0.039, 0.476, 0.046, silver, x, 0.029, i * 0.165)
    box(g, 1.216, 0.064, 0.061, red, 0, 0.303, s * 0.919)
    for (let i = -3; i <= 3; i++) box(g, 0.039, 0.512, 0.037, silver, i * 0.158, 0.038, s * 0.89)
    line(g, [x, -0.14, 0.862], [x, 0.615, 1.21], 0.049, steel)
  }
  line(g, [-0.65, 0.59, 1.2], [0.65, 0.59, 1.2], 0.074, red)
  label(g, '单次限购一车', 0.949, 0.291, 0, 0.06, 0.935, '#fff', '#c80d06')
}
function chair(g: Obj) {
  box(g, 0.958, 0.177, 0.872, black, 0, -0.014)
  box(g, 0.884, 0.169, 0.808, 0x874123, 0, 0.07)
  box(g, 0.903, 0.859, 0.116, black, 0, 0.422, 0.383).rotation.x = 0.147
  box(g, 0.823, 0.762, 0.12, 0x9c4829, 0, 0.469, 0.305).rotation.x = 0.147
  cyl(g, 0.066, 0.119, 0.322, steel, 0, -0.234)
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257
    line(g, [0, -0.328, 0], [0.409 * Math.cos(a), -0.406, 0.409 * Math.sin(a)], 0.03, steel)
    dot(g, 0.15, black, 0.408 * Math.cos(a), -0.439, 0.408 * Math.sin(a))
  }
  label(g, '董 事 长', 0.597, 0.24, 0, 0.51, 0.482, '#fcd167', '#451f13')
}

function booth(g: Obj, tint: number) {
  box(g, 2.21, 2.75, 2.05, 0x3b5359)
  box(g, 2.35, 0.18, 2.24, black, 0, -1.43)
  box(g, 2.29, 0.26, 2.21, ivory, 0, 1.361)
  for (const s of [-1, 1]) {
    box(g, 1.94, 2.451, 0.109, tint, 0, -0.04, 1.008 * s)
    for (let i = -3; i <= 3; i++) box(g, 0.075, 2.416, 0.201, tint, s * 1.1, -0.06, i * 0.261)
    for (let i = -2; i <= 2; i++) box(g, 0.083, 0.088, 0.234, black, s * 1.117, 0.842, i * 0.278)
    label(g, '厕 所', 1.435, 0.54, 1.154 * s, 0.153, 0, '#fff', '#123435', (s * Math.PI) / 2)
    box(g, 0.147, 2.57, 0.11, silver, s * 0.966, -0.04, 1.059)
  }
  box(g, 0.112, 0.38, 0.075, black, 0.744, -0.077, 1.103)
  label(g, '使用后请冲水', 1.39, 0.276, 0, -0.845, 1.068, '#fff', '#151e21')
}
function gate(g: Obj) {
  box(g, 3.22, 2.96, 3.22, ivory, 0, -0.04)
  box(g, 3.72, 0.153, 3.72, 0x235370, 0, 1.499)
  box(g, 3.41, 0.213, 3.41, blue, 0, 1.324)
  box(g, 3.31, 1.226, 3.31, glass, 0, 0.533)
  for (const s of [-1, 1]) {
    box(g, 0.072, 2.917, 0.147, silver, s * 1.59, -0.045, -1.55)
    box(g, 0.072, 2.917, 0.147, silver, s * 1.59, -0.045, 1.55)
    box(g, 3.41, 0.135, 3.41, steel, 0, -0.074)
    for (let i = -1; i <= 1; i++) {
      box(g, 0.07, 1.27, 0.124, silver, i * 0.805, 0.515, 1.649 * s)
      box(g, 0.08, 1.27, 0.094, silver, 1.659 * s, 0.515, 0.814 * i)
    }
  }
  box(g, 3.36, 0.255, 3.36, blue, 0, -1.378)
  label(g, '保安室', 1.92, 0.65, 0, -0.646, 1.635, '#fff', '#00448c')
  label(g, '去吃饭了', 1.087, 0.365, -0.37, 0.495, 1.729, '#a71d16', '#fffed3').rotation.z = 0.12
}
function parking(g: Obj) {
  box(g, 6.8, 0.212, 7.4, black)
  box(g, 6.71, 0.015, 7.34, 0x304554, 0, 0.109)
  for (const s of [-1, 1]) {
    box(g, 0.142, 0.024, 7.1, gold, s * 3.198, 0.119)
    box(g, 6.52, 0.021, 0.15, gold, 0, 0.12, 3.48 * s)
    for (let i = -6; i <= 6; i++) {
      box(g, 0.23, 0.02, 0.301, gold, i * 0.47, 0.126, s * 3.218).rotation.y = 0.48
    }
    const a = label(g, '免 费 车 位', 3.64, 0.73, 0, 0.14, 2.395 * s, '#fff')
    a.rotation.order = 'YXZ'
    a.rotation.x = -Math.PI / 2
    a.rotation.y = s < 0 ? Math.PI : 0
  }
  label(g, 'P', 3.32, 3.212, 0, 0.14, 0, '#fff', '#1670ef').rotation.x = -Math.PI / 2
}
function spawn(g: Obj, tint: number) {
  box(g, 1.017, 0.995, 0.578, iron)
  box(g, 0.954, 0.929, 0.59, tint)
  box(g, 0.778, 0.482, 0.086, black, 0, 0.175, 0.311)
  label(g, '+  复活', 0.715, 0.32, 0, 0.187, 0.363, '#74ffb3', '#111f1b')
  stripes(g, 0.91, 0.167, 0, -0.282, 0.323)
  for (const s of [-1, 1]) dot(g, 0.12, s === 1 ? 0x49fa6a : red, 0.348 * s, -0.1, 0.31)
}
function parts(g: Obj, kind: Kind, tint: number, team?: Team, combat = false) {
  switch (kind) {
    case 'van':
      van(g, team, combat)
      break
    case 'rotor': {
      box(g, 0.77, 0.34, 0.53, iron, 0, -0.49)
      box(g, 0.97, 0.155, 0.58, gold, 0, -0.495)
      cyl(g, 0.109, 0.144, 1.01, steel, 0, 0.021)
      for (const d of [-1, 1]) line(g, [d * 0.421, -0.59, 0], [0, 0.125, 0], 0.064, black)
      cyl(g, 0.264, 0.318, 0.245, iron, 0, 0.345)
      cyl(g, 0.27, 0.319, 0.091, gold, 0, 0.417)
      cyl(g, 0.114, 0.12, 0.266, silver, 0, 0.541)
      break
    }
    case 'magnet': {
      cyl(g, 0.357, 0.433, 0.184, iron, 0, 0.129, 0, 12)
      cyl(g, 0.459, 0.513, 0.22, red, 0, -0.022, 0, 12)
      cyl(g, 0.515, 0.519, 0.108, black, 0, -0.173, 0, 12)
      cyl(g, 0.423, 0.438, 0.065, steel, 0, -0.228, 0, 12)
      for (let i = 0; i < 12; i++) {
        const joint = group(g)
        joint.rotation.y = (i * Math.PI) / 6
        box(joint, 0.114, 0.138, 0.07, gold, 0, -0.06, 0.469).rotation.z = 0.29
      }
      break
    }
    case 'armor': {
      box(g, 1.96, 0.702, 0.242, 0x4c553e)
      for (const i of [-1, 0, 1])
        box(g, 0.584, 0.731, 0.119, 0x77825d, i * 0.634, 0, -0.121).rotation.x = -0.14
      for (const d of [-1, 1])
        for (const y of [-0.236, 0.236]) pipe(g, 0.044, 0.142, steel, 0.85 * d, y, -0.166, 7)
      label(g, '环 卫 作 业', 1.37, 0.292, 0, -0.043, -0.222, '#342b23', '#ffcf45', Math.PI)
      break
    }
    case 'cannon': {
      cyl(g, 0.678, 0.692, 0.18, black, 0, -0.337, 0, 10)
      cyl(g, 0.662, 0.7, 0.19, tint, 0, -0.237, 0, 10)
      box(g, 1.25, 0.5, 1.37, 0x268062, 0, 0.062, 0.075)
      box(g, 1.286, 0.095, 1.38, 0x4fa680, 0, 0.336, 0.067)
      for (const s of [-1, 1]) {
        box(g, 0.37, 0.512, 0.81, 0x47523f, s * 0.531, 0.067, -0.341).rotation.x = 0.207
        box(g, 0.374, 0.107, 0.11, ivory, s * 0.538, 0.052, -0.736)
        box(g, 0.374, 0.09, 0.751, tint, s * 0.556, 0.012, 0.388)
        box(g, 0.24, 0.144, 0.52, black, s * 0.474, 0.423, 0.148)
        for (let j = -1; j <= 1; j++) box(g, 0.32, 0.026, 0.038, steel, s * 0.456, 0.079 + j * 0.074, 0.78)
      }
      cyl(g, 0.332, 0.334, 0.1, iron, 0, 0.418, 0.279, 12)
      cyl(g, 0.23, 0.269, 0.092, steel, 0, 0.562, 0.246, 12)
      pipe(g, 0.296, 0.654, black, 0, 0.113, -0.745)
      pipe(g, 0.213, 1.45, 0x293332, 0, 0.113, -1.4)
      for (const z of [-0.958, -1.067, -1.32, -1.76, -1.87]) pipe(g, 0.245, 0.062, steel, 0, 0.113, z)
      cyl(g, 0.506, 0.244, 0.572, 0xe8941a, 0, 0.113, -2.16).rotation.x = -Math.PI / 2
      pipe(g, 0.524, 0.081, red, 0, 0.113, -2.45)
      pipe(g, 0.446, 0.036, black, 0, 0.113, -2.486)
      const bag = group(g, 0, 0.119, -2.53)
      bag.rotation.x = -Math.PI * 0.5
      trashBag(bag)
      const ammo = group(g, 0, 0.601, 0.424)
      trashBag(ammo)
      label(g, '干 垃 圾', 0.73, 0.25, 0, 0.093, 0.783, '#fff', '#155a43')
      break
    }
    case 'spring': {
      for (const s of [-1, 1]) {
        box(g, 2.42, 0.115, 2.08, s === 1 ? 0xefd2b5 : 0xa0694f, 0, s * 0.123)
        box(g, 0.15, 0.057, 2.02, 0x984137, 1.09 * s, 0.177)
        for (let j = -3; j <= 3; j++) cyl(g, 0.105, 0.105, 0.184, steel, j * 0.321, 0, 0.917 * s, 7)
      }
      label(g, '弹', 1.27, 1.27, 0, 0.186, 0, '#f7d66b', '#a83727').rotation.x = -Math.PI / 2
      break
    }
    case 'parcel': {
      // Sealed yellow refuse sack with an oversized pair of delivery labels.
      sphere(g, 1.12, 0.98, 1.11, 0xffbf00, 0, -0.025, 0, 13)
      for (let i = 0; i < 9; i++) {
        const pleat = group(g)
        pleat.rotation.y = (i * 2 * Math.PI) / 9
        sphere(pleat, 0.31, 0.69, 0.27, i % 2 ? 0xffcf14 : 0xffb409, 0, 0.032, 0.408, 8).rotation.x = -0.23
      }
      cyl(g, 0.116, 0.36, 0.31, 0xffda23, 0, 0.351, 0, 9)
      cyl(g, 0.168, 0.15, 0.081, 0xc43822, 0, 0.49, 0, 10)
      for (const s of [-1, 1]) {
        const face = group(g)
        face.rotation.y = s < 0 ? Math.PI : 0
        sphere(face, 0.24, 0.35, 0.13, 0xffd424, 0.096, 0.621, 0.024, 6).rotation.z = -0.72
        for (const side of [-1, 1]) {
          sphere(face, 0.21, 0.234, 0.097, ivory, side * 0.135, 0.121, 0.527, 9)
          sphere(face, 0.094, 0.132, 0.05, black, side * 0.129, 0.111, 0.582, 8)
          box(face, 0.217, 0.044, 0.054, black, side * 0.145, 0.232, 0.543).rotation.z = side * 0.35
        }
        const tag = group(face, 0, -0.113, 0.566)
        tag.rotation.z = 0.12
        box(tag, 0.63, 0.262, 0.022, ivory)
        label(tag, '到 付', 0.578, 0.222, 0, 0, 0.016, '#fff', '#d63d20')
        for (let i = 0; i < 13; i++)
          box(tag, 0.007 + (i % 3) * 0.005, 0.078, 0.014, black, (i - 6) * 0.033, -0.163, 0.014)
      }
      break
    }
    case 'mine': {
      cyl(g, 0.355, 0.329, 0.424, ivory, 0, -0.025)
      cyl(g, 0.373, 0.369, 0.058, black, 0, 0.185)
      cyl(g, 0.31, 0.364, 0.059, red, 0, 0.232)
      box(g, 0.361, 0.178, 0.095, iron, 0, -0.017, 0.321)
      label(g, '保温', 0.25, 0.133, 0, 0, 0.372, '#ff6d22', '#14120d')
      for (const s of [-1, 1]) box(g, 0.128, 0.088, 0.174, black, s * 0.353, 0.077)
      dot(g, 0.083, red, 0, 0.028, -0.339)
      break
    }
    case 'camera': {
      cyl(g, 0.28, 0.313, 0.115, iron, 0, -0.492)
      cyl(g, 0.061, 0.088, 0.613, steel, 0, -0.154)
      box(g, 0.439, 0.34, 0.603, ivory, 0, 0.316)
      pipe(g, 0.139, 0.68, black, 0, 0.329, 0)
      pipe(g, 0.087, 0.695, glass, 0, 0.329, 0)
      box(g, 0.471, 0.049, 0.671, tint, 0, 0.507)
      dot(g, 0.069, red, 0.147, 0.232, 0.311)
      break
    }
    case 'deck': {
      box(g, 13.975, 0.433, 7.975, 0x686d69, 0, 0.062)
      for (let i = -3; i <= 3; i++) box(g, 0.327, 0.286, 7.976, iron, i * 2.062, -0.134)
      for (const d of [-1, 1]) {
        box(g, 0.21, 0.021, 7.98, gold, d * 0.15, 0.28)
        box(g, 0.157, 0.049, 7.96, ivory, d * 6.31, 0.28)
        box(g, 0.431, 0.47, 7.98, 0xcc671e, d * 6.762, -0.017)
        const warning = group(g, 0, 0.293, 3.779 * d)
        warning.rotation.x = -Math.PI / 2
        stripes(warning, 13.26, 0.334, 0, 0, 0, gold, 19)
      }
      for (let j = -3; j <= 3; j++) if (j) box(g, 13.45, 0.019, 0.031, iron, 0, 0.272, j)
      label(g, '活 动 桥 面', 4.11, 1, -3.28, 0.31, 0, '#ffcc47').rotation.x = -Math.PI / 2
      break
    }
    case 'relay': {
      box(g, 1.35, 0.177, 1.05, black, 0, -0.624)
      box(g, 1.223, 1.1, 0.919, 0x646f4f, 0, -0.031)
      box(g, 1.32, 0.195, 1.028, 0x434c36, 0, 0.58)
      for (const d of [-1, 1]) {
        box(g, 0.094, 1.21, 0.977, iron, d * 0.532, -0.018)
        box(g, 0.345, 0.42, 0.775, 0x899367, d * 0.358, 0.132, 0)
        const face = group(g)
        face.rotation.y = d === 1 ? 0 : Math.PI
        box(face, 0.907, 0.516, 0.06, black, 0, 0.158, 0.486)
        label(face, '签 收 台', 0.756, 0.273, 0, 0.211, 0.521, '#b2ffac', '#162720')
        for (let i = -2; i <= 2; i++)
          pipe(face, 0.042, 0.04, i === -2 ? red : i === 2 ? gold : silver, i * 0.139, -0.025, 0.536, 8)
        stripes(face, 1.117, 0.18, 0, -0.344, 0.511, gold, 8)
      }
      cyl(g, 0.047, 0.066, 3.64, iron, 0.479, 2.177, 0.151, 9)
      for (let i = 0; i < 3; i++)
        box(g, 0.69 - i * 0.133, 0.054, 0.058, steel, 0.477, 3.49 + i * 0.231, 0.151)
      cyl(g, 0.159, 0.159, 0.116, iron, -0.31, 0.694, 0.074, 8)
      cyl(g, 0.116, 0.146, 0.196, gold, -0.31, 0.83, 0.074, 8)
      break
    }
    case 'guard':
      g.add(worker(team ?? 'blue').g)
      break
    case 'wheel':
      wheel(g)
      break
    case 'engine':
      engine(g)
      break
    case 'fan':
      fan(g)
      break
    case 'turret':
      turret(g)
      break
    case 'cart':
      cart(g)
      break
    case 'chair':
      chair(g)
      break
    case 'booth':
      booth(g, tint)
      break
    case 'gate':
      gate(g)
      break
    case 'spawn':
      spawn(g, tint)
      break
    case 'plate':
      parking(g)
      break
    case 'tag': {
      box(g, 0.916, 0.586, 0.122, silver)
      for (const s of [1, -1]) {
        label(
          g,
          team === 'blue' ? '蓝 8888' : '红 6666',
          0.872,
          0.523,
          0,
          0,
          s * 0.065,
          '#fff',
          team === 'blue' ? '#0063cd' : '#d52616',
          s < 0 ? Math.PI : 0
        )
      }
      break
    }
    case 'sight': {
      cyl(g, 0.225, 0.357, 0.169, black, 0, -0.229)
      box(g, 0.087, 0.52, 0.14, steel, 0, -0.073)
      const d = group(g, 0, 0.105, -0.037)
      d.rotation.x = 0.5
      cyl(d, 0.096, 0.434, 0.168, silver, 0, 0, 0).rotation.x = Math.PI / 2
      pipe(d, 0.065, 0.283, black, 0, 0, -0.179)
      dot(d, 0.143, red, 0, 0, -0.315)
      label(g, '自 瞄', 0.527, 0.237, 0, -0.172, 0.341, '#161e19', '#90ff42')
      break
    }
    case 'drum': {
      cyl(g, 0.315, 0.32, 0.92, 0xd6441a, 0, -0.05)
      cyl(g, 0.13, 0.311, 0.156, red, 0, 0.469)
      cyl(g, 0.125, 0.166, 0.09, iron, 0, 0.547)
      box(g, 0.244, 0.066, 0.056, black, 0, 0.592)
      for (const s of [1, -1]) {
        cyl(g, 0.34, 0.34, 0.037, iron, 0, -0.081 + 0.432 * s)
        label(g, '易 燃', 0.408, 0.24, 0, 0.026, 0.318, '#230e01', '#ffc000', 0)
      }
      break
    }
    case 'bin': {
      box(g, 0.784, 1.068, 0.828, tint, 0, -0.032)
      box(g, 0.89, 0.106, 0.906, black, 0, 0.548)
      box(g, 0.905, 0.096, 0.94, tint, 0, 0.618, 0.013)
      for (const d of [-1, 1]) {
        cyl(g, 0.134, 0.134, 0.102, rubber, d * 0.376, -0.514, -0.295, 10).rotation.z = Math.PI / 2
        box(g, 0.055, 0.87, 0.054, iron, d * 0.355, -0.013, 0.416)
      }
      label(g, '其 他', 0.59, 0.33, 0, 0.032, 0.423, '#fff', '#184238')
      break
    }
    case 'cone': {
      box(g, 0.526, 0.078, 0.526, rubber, 0, -0.358)
      cyl(g, 0.045, 0.207, 0.708, 0xff5411, 0, 0.034, 0, 12)
      cyl(g, 0.104, 0.139, 0.143, ivory, 0, 0.063, 0, 12)
      break
    }
    case 'crate': {
      box(g, 1.227, 1.227, 1.227, 0xb37b3e)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          box(g, 1.29, 0.107, 0.097, tan, 0, s * 0.585, t * 0.585)
          box(g, 0.105, 0.14, 1.265, 0xe0a76a, s * 0.533, t * 0.567)
          box(g, 0.116, 1.24, 0.142, 0xe3a963, s * 0.56, 0, t * 0.587)
        }
        box(g, 0.125, 1.489, 0.065, 0xe1a566, 0, 0, s * 0.629).rotation.z = 0.775
        box(g, 0.065, 1.437, 0.136, 0xe1a566, s * 0.623).rotation.x = 0.775
        label(
          g,
          '易 碎',
          0.529,
          0.291,
          -0.21,
          0.14,
          s * 0.668,
          '#b11911',
          '#f3e8c6',
          s < 0 ? Math.PI : 0
        ).rotation.z = 0.08
      }
      break
    }
    case 'barricade': {
      box(g, 2.718, 0.299, 0.624, 0xb8b2a6, 0, -0.377)
      box(g, 2.66, 0.791, 0.375, 0xf8ede1, 0, 0.123)
      for (const s of [-1, 1]) {
        const f = group(g)
        if (s === -1) f.rotation.y = Math.PI
        stripes(f, 2.626, 0.45, 0, 0.239, 0.194, gold, 8)
        box(f, 0.25, 0.121, 0.291, red, 0.98, 0.575)
      }
      break
    }
    case 'wall': {
      box(g, 3.454, 2.468, 0.22, steel)
      for (let i = -8; i <= 8; i++) box(g, 0.118, 2.493, 0.294, 0xacc1bc, i * 0.196)
      for (const s of [-1, 1]) {
        box(g, 3.5, 0.118, 0.37, iron, 0, 1.21 * s)
        box(g, 0.125, 2.54, 0.43, iron, 1.694 * s)
      }
      label(g, '正 在 施 工', 2.06, 0.458, 0, 0.179, -0.16, '#191817', '#ffcf23', Math.PI)
      const advert = group(g, 0, 0.044, 0.19)
      advert.rotation.z = -0.062
      dentist(advert)
      break
    }
    case 'fridge': {
      box(g, 1.168, 2.12, 1, ivory)
      box(g, 1.16, 0.063, 1.024, iron, 0, 0.38)
      box(g, 0.069, 0.412, 0.057, steel, -0.457, 0.055, 0.524)
      box(g, 0.072, 0.25, 0.057, steel, -0.457, 0.597, 0.524)
      label(g, '拒收', 0.6, 0.36, 0.139, 0.13, 0.527, '#f1231f', '#fff2d7').rotation.z = 0.18
      box(g, 0.719, 1.42, 0.043, iron, 0, -0.233, -0.514)
      for (let i = -3; i <= 3; i++) box(g, 0.735, 0.028, 0.045, black, 0, -0.211 + i * 0.194, -0.534)
      break
    }
    case 'bath': {
      if (team) {
        for (const j of [-1, 1]) {
          box(g, 0.12, 0.269, 1.668, tint, j * 0.57, 0.124, -0.057)
          cyl(g, 0.104, 0.104, 0.17, iron, j * 0.505, -0.363, -0.43)
          label(g, '救援', 0.702, 0.24, j * 0.637, 0.124, -0.09, '#fff', '', (j * Math.PI) / 2)
        }
        const duck = group(g, 0.26, 0.498, -0.939)
        sphere(duck, 0.37, 0.247, 0.437, gold, 0, 0.027, 0)
        sphere(duck, 0.284, 0.278, 0.278, gold, 0, 0.216, -0.099)
        box(duck, 0.19, 0.062, 0.175, 0xf56706, 0, 0.194, -0.243)
        for (const s of [-1, 1]) dot(duck, 0.052, black, 0.08 * s, 0.25, -0.209)
        cyl(duck, 0.124, 0.16, 0.124, 0x637450, 0, 0.331, -0.096, 8)
      }
      box(g, 1.13, 0.152, 2.062, ivory, 0, -0.29)
      for (const s of [-1, 1]) {
        box(g, 0.113, 0.697, 2.11, ivory, s * 0.537)
        box(g, 1.179, 0.703, 0.097, ivory, 0, 0, s * 0.995)
        box(g, 0.148, 0.106, 2.154, silver, s * 0.541, 0.369)
        box(g, 1.211, 0.105, 0.147, silver, 0, 0.365, s * 1.037)
      }
      cyl(g, 0.069, 0.069, 0.34, steel, 0, 0.404, 0.963)
      pipe(g, 0.06, 0.316, steel, 0, 0.554, 0.866)
      break
    }
    case 'sofa': {
      box(g, 2.72, 0.25, 1.128, 0x583428, 0, -0.327)
      box(g, 2.627, 0.692, 0.322, 0xb94425, 0, 0.178, -0.413).rotation.x = -0.166
      for (let i = -1; i <= 1; i++) {
        box(g, 0.761, 0.26, 0.831, 0xd65735, i * 0.785, -0.11, 0.117)
        box(g, 0.758, 0.58, 0.139, 0xce502d, i * 0.784, 0.238, -0.223).rotation.x = -0.145
      }
      for (const s of [-1, 1]) {
        box(g, 0.268, 0.61, 1.197, 0xb03d29, s * 1.314, -0.08)
        for (const t of [-1, 1]) box(g, 0.109, 0.236, 0.108, black, 1.204 * s, -0.44, 0.438 * t)
      }
      break
    }
  }
}

const templates = new Map<string, T.Group>()
export function prop(kind: Kind, team?: Team, combat = false) {
  const key = kind + (team || '') + (combat ? 'port' : '')
  if (!templates.has(key)) {
    const g = group()
    parts(g, kind, team ? TINT[team] : 0x278263, team, combat)
    bake(g)
    if (kind === 'rotor') {
      const blades = group(g, 0, 0.619, 0)
      blades.name = 'blades'
      cyl(blades, 0.18, 0.25, 0.154, black, 0, 0, 0, 10)
      for (let i = 0; i < 4; i++) {
        const wing = group(blades)
        wing.rotation.y = (i * Math.PI) / 2
        box(wing, 0.173, 0.071, 0.67, steel, 0, 0, -0.35)
        box(wing, 0.342, 0.044, 2.36, 0x283338, 0, 0.003, -1.58).rotation.z = 0.083
        box(wing, 0.352, 0.062, 0.22, ivory, 0, 0, -2.32)
        box(wing, 0.357, 0.065, 0.201, gold, 0, 0, -2.694)
      }
      bake(blades)
    }
    templates.set(key, g)
  }
  return templates.get(key)!.clone()
}

function uniform(body: T.Group, role: number, tint: number) {
  const gun = group(body, -0.426, -0.012, -0.722)
  pipe(gun, 0.093, 0.526, black, 0, 0, 0)
  if (role < 0) {
    plunger(gun, 0.144, 0, 0, -0.309)
    cyl(body, 0.155, 0.172, 0.084, black, 0, 0.569)
    sphere(body, 0.271, 0.297, 0.271, gold, 0, 0.644, 0)
    return
  }
  const pack = group(body, 0, 0.02, 0.399)
  const band = role === 1 ? gold : role === 2 ? ivory : role === 3 ? 0x72834e : tint
  box(pack, 0.544, 0.449, 0.155, iron)
  box(pack, 0.515, 0.379, 0.177, band)
  cyl(body, 0.283, 0.353, 0.162, band, 0, 0.608, 0, 10)
  cyl(body, 0.371, 0.386, 0.046, role === 1 ? gold : rubber, 0, 0.557, 0, 10)
  if (role === 0) {
    // Tin crusher with the pull tabs still sticking out of its hopper.
    pipe(gun, 0.125, 0.457, 0x148765, 0, 0, -0.13)
    pipe(gun, 0.131, 0.062, gold, 0, 0, -0.32)
    pipe(gun, 0.088, 0.132, black, 0, 0, -0.392)
    box(gun, 0.188, 0.195, 0.24, 0x17a06f, -0.168, 0.063, 0.012)
    for (const s of [-1, 1]) {
      cyl(gun, 0.051, 0.051, 0.145, s === 1 ? red : gold, -0.163, 0.175, s * 0.058)
      cyl(gun, 0.052, 0.052, 0.024, silver, -0.163, 0.255, s * 0.058)
      for (const y of [-0.047, 0.064])
        box(pack, 0.22, 0.066, 0.027, ivory, 0.084 * s, y, 0.101).rotation.z = -s * 0.49
    }
    box(body, 0.139, 0.139, 0.421, tint, 0, 0.664)
    box(body, 0.424, 0.103, 0.111, iron, 0, 0.596, -0.294)
  } else if (role === 1) {
    for (const s of [-1, 1]) {
      pipe(gun, 0.088, 0.363, steel, s * 0.085, 0, -0.118)
      pipe(gun, 0.111, 0.151, red, s * 0.085, 0, -0.278)
      pipe(gun, 0.09, 0.046, black, s * 0.085, 0, -0.35)
      box(body, 0.06, 0.166, 0.411, gold, s * 0.11, 0.667)
    }
    pipe(body, 0.099, 0.108, iron, 0, 0.601, -0.323)
    pipe(body, 0.076, 0.124, ivory, 0, 0.601, -0.325)
    // A spanner lashed to the tool case.
    const key = group(pack, 0.007, 0.007, 0.125)
    key.rotation.z = -0.78
    box(key, 0.089, 0.49, 0.079, steel)
    cyl(key, 0.103, 0.103, 0.076, silver, 0, -0.231).rotation.x = Math.PI / 2
    cyl(key, 0.047, 0.047, 0.081, iron, 0, -0.231).rotation.x = Math.PI / 2
    for (const s of [-1, 1]) box(key, 0.063, 0.149, 0.081, silver, s * 0.073, 0.241).rotation.z = -s * 0.44
  } else if (role === 2) {
    pipe(gun, 0.119, 0.46, gold, 0, 0, -0.108)
    for (let i = 0; i < 5; i++)
      pipe(gun, 0.041, 0.365, iron, 0.065 * Math.cos(i * 1.257), 0.065 * Math.sin(i * 1.257), -0.284)
    cyl(gun, 0.126, 0.126, 0.231, steel, -0.146, 0, 0.03, 10).rotation.z = Math.PI / 2
    for (const s of [-1, 1]) {
      const pad = group(pack, s * 0.264, 0.19, 0.008)
      pad.rotation.z = -s * 0.32
      box(pad, 0.114, 0.231, 0.116, s === 1 ? 0xff6d23 : rubber)
      box(pad, 0.104, 0.15, 0.098, silver, 0, 0.166)
    }
    for (const [part, y, z, size] of [
      [pack, 0, 0.1, 0.297],
      [body, 0.614, -0.341, 0.174],
    ] as const) {
      box(part, size, size * 0.36, 0.032, 0x008353, 0, y, z)
      box(part, size * 0.36, size, 0.032, 0x008353, 0, y, z)
    }
  } else {
    box(gun, 0.148, 0.097, 0.719, tan, 0, 0, -0.17)
    pipe(gun, 0.063, 0.804, iron, 0, 0, -0.19)
    pipe(gun, 0.078, 0.29, black, 0, 0.134, -0.073)
    box(gun, 0.166, 0.096, 0.196, 0xc25632, 0, 0.051, -0.316)
    const radio = group(pack, 0.177, 0.276, 0.068)
    cyl(radio, 0.019, 0.028, 0.751, rubber, 0, 0.247)
    dot(radio, 0.061, gold, 0, 0.632, 0.001)
    for (const s of [-1, 1]) {
      pipe(body, 0.112, 0.167, iron, s * 0.122, 0.605, -0.31)
      pipe(body, 0.076, 0.171, 0x6de0ed, s * 0.122, 0.605, -0.317)
      for (let i = 0; i < 3; i++) box(pack, 0.174, 0.024, 0.021, black, 0.116 * s, i * 0.065 - 0.073, 0.099)
    }
  }
}

const uniforms = new Map<string, T.Group>()
export function worker(team: Team, role = -1) {
  const key = team + role
  if (!uniforms.has(key)) uniforms.set(key, buildWorker(team, role))
  const g = uniforms.get(key)!.clone()
  const torso = g.children[0] as T.Group
  return { g, torso, body: torso.children[0] as T.Group, legs: g.children.slice(1) as T.Group[] }
}

function buildWorker(team: Team, role: number) {
  const tint = TINT[team]
  const g = group(),
    torso = group(g)
  const body = group(torso, 0, 0.021, 0)
  box(body, 0.798, 0.842, 0.642, tint, 0, -0.026)
  box(body, 0.834, 0.141, 0.683, black, 0, -0.29)
  box(body, 0.785, 0.405, 0.039, iron, 0, 0.134, -0.335)
  box(body, 0.897, 0.095, 0.765, black, 0, 0.432)
  box(body, 0.919, 0.097, 0.782, tint, 0, 0.501, -0.053)
  for (const s of [-1, 1]) {
    sphere(body, 0.289, 0.319, 0.164, ivory, 0.163 * s, 0.175, -0.395)
    sphere(body, 0.139, 0.187, 0.093, black, 0.171 * s, 0.164, -0.451)
    dot(body, 0.058, ivory, 0.177 * s, 0.218, -0.496)
    box(body, 0.305, 0.061, 0.058, rubber, 0.179 * s, 0.309, -0.47).rotation.z = s * 0.25
    box(body, 0.179, 0.288, 0.318, tint, 0.459 * s, -0.062, -0.077)
    box(body, 0.18, 0.159, 0.431, iron, 0.449 * s, -0.154, -0.271)
    box(body, 0.207, 0.226, 0.223, black, 0.446 * s, -0.113, -0.499)
    box(body, 0.143, 0.088, 0.16, ivory, 0.449 * s, 0.014, -0.11)
    box(body, 0.176, 0.156, 0.099, 0xe4b250, 0.202 * s, -0.29, 0.356)
  }
  uniform(body, role, tint)
  box(body, 0.39, 0.179, 0.075, silver, 0, -0.102, -0.339)
  for (let i = -1; i <= 1; i++) box(body, 0.053, 0.106, 0.036, black, i * 0.106, -0.1, -0.39)
  if (role < 0)
    label(body, team === 'blue' ? '一期' : '二期', 0.536, 0.29, 0, 0.143, 0.329, '#1c1d1f', '#fff')
  bake(body)
  for (const d of [-1, 1]) {
    const leg = group(g, d * 0.212, -0.387, 0.02)
    box(leg, 0.227, 0.329, 0.22, black, 0, -0.182)
    box(leg, 0.256, 0.099, 0.248, silver, 0, -0.273)
    box(leg, 0.309, 0.166, 0.449, black, 0, -0.414, -0.093)
    box(leg, 0.326, 0.081, 0.481, tint, 0, -0.437, -0.091)
    bake(leg)
  }
  return g
}

export function gunModel(second = false, held = true) {
  const g = group()
  const c = second ? 0x16b991 : gold
  const K = 0x171d23
  box(g, 0.185, 0.198, 0.634, iron, 0, 0.015, 0.046)
  box(g, 0.202, 0.145, 0.421, c, 0, 0.061, 0.028)
  box(g, 0.172, 0.176, 0.194, black, 0, -0.008, 0.321)
  box(g, 0.196, 0.093, 0.382, black, 0, -0.077, 0.107)
  box(g, 0.124, 0.287, 0.181, iron, 0, -0.191, 0.074).rotation.x = -0.21
  for (const s of [-1, 1]) {
    box(g, 0.034, 0.107, 0.31, black, s * 0.101, 0.008, -0.12)
    for (let i = 0; i < 5; i++)
      box(g, 0.031, 0.124, 0.024, steel, s * 0.113, 0.012, -0.205 + 0.047 * i).rotation.x = -0.24
    box(g, 0.022, 0.082, 0.138, steel, s * 0.108, 0.05, 0.137)
    dot(g, 0.031, silver, 0.124 * s, 0.054, 0.084)
    box(g, 0.031, 0.118, 0.037, black, s * 0.083, 0.167, 0.031)
  }
  box(g, 0.156, 0.054, 0.442, K, 0, 0.142, -0.035)
  box(g, 0.187, 0.031, 0.051, K, 0, 0.219, 0.031)
  box(g, 0.091, 0.029, 0.024, 0xff4422, 0, 0.138, -0.267)
  for (let i = 0; i < 6; i++) box(g, 0.142, 0.031, 0.023, steel, 0, 0.166, -0.246 + i * 0.042)
  box(g, 0.131, 0.102, 0.044, K, 0, 0.11, 0.256)
  box(g, 0.097, 0.04, 0.011, 0x55ebbe, 0, 0.107, 0.28)
  label(g, second ? '有气' : '疏通', 0.143, 0.064, 0, 0.047, 0.424, '#15171c', '#ffbf0c')
  stripes(g, 0.171, 0.043, 0, -0.026, 0.421, gold, 5)
  if (second) {
    pipe(g, 0.144, 0.414, iron, 0, 0.042, -0.438)
    for (let i = 0; i < 4; i++) pipe(g, 0.155, 0.044, i === 3 ? steel : c, 0, 0.042, -0.291 - 0.111 * i)
    pipe(g, 0.13, 0.286, red, 0, 0.023, -0.683)
    for (let i = -1; i <= 1; i++) pipe(g, 0.139, 0.023, ivory, 0, 0.023, -0.708 + 0.078 * i)
    cyl(g, 0.059, 0.06, 0.222, red, -0.131, 0.061, -0.165)
    cyl(g, 0.06, 0.06, 0.022, silver, -0.131, 0.185, -0.165)
    label(g, '汽水', 0.12, 0.067, -0.132, 0.064, -0.1, '#fff', '#f2231a')
  } else {
    pipe(g, 0.119, 0.295, black, 0, 0.025, -0.327)
    for (let i = 0; i < 5; i++) pipe(g, 0.124, 0.026, i === 4 ? gold : steel, 0, 0.025, -0.262 - i * 0.048)
    pipe(g, 0.081, 0.091, gold, 0, 0.025, -0.499)
    pipe(g, 0.045, 0.485, 0xd89c5c, 0, 0.025, -0.669)
    pipe(g, 0.048, 0.177, tan, 0, 0.025, -0.696)
    plunger(g, 0.187, 0, 0.025, -0.961)
    pipe(g, 0.192, 0.034, 0xe34119, 0, 0.025, -1.037)
    // Cheap pressure gauge strapped to a drain cleaner.
    line(g, [-0.092, 0.04, -0.235], [-0.167, 0.095, -0.219], 0.025, steel)
    const dial = group(g, -0.168, 0.102, -0.212)
    dial.rotation.y = -0.154
    pipe(dial, 0.071, 0.058, K, 0, 0, 0)
    pipe(dial, 0.061, 0.014, ivory, 0, 0, 0.033)
    for (let i = -4; i < 5; i++) {
      const t = i * 0.46
      box(
        dial,
        0.006,
        0.014,
        0.006,
        i >= 3 ? red : black,
        0.049 * Math.sin(t),
        0.049 * Math.cos(t),
        0.043
      ).rotation.z = -t
    }
    box(dial, 0.008, 0.06, 0.007, red, 0.013, 0.012, 0.046).rotation.z = -0.74
    dot(dial, 0.018, black, 0, 0, 0.051)
  }
  if (!held) return bake(g, false)
  // Sleeves and work gloves. Both hands share the weapon's recoil pivot.
  beam(g, v(-0.401, -0.418, 0.208), v(-0.126, -0.141, -0.336), 0.106, 0x26518b, 9)
  beam(g, v(-0.194, -0.219, -0.24), v(-0.116, -0.116, -0.347), 0.108, c, 9)
  beam(g, v(-0.153, -0.168, -0.302), v(-0.109, -0.103, -0.372), 0.114, K, 10)
  sphere(g, 0.235, 0.166, 0.244, iron, -0.041, -0.105, -0.358)
  for (let i = 0; i < 4; i++)
    box(g, 0.061, 0.097, 0.043, black, -0.116, -0.067, -0.436 + 0.042 * i).rotation.z = 0.056
  sphere(g, 0.095, 0.106, 0.142, 0x434b52, -0.102, -0.014, -0.302)
  beam(g, v(0.061, -0.161, 0.393), v(0.256, -0.37, 0.571), 0.131, 0x24548a, 9)
  beam(g, v(0.061, -0.171, 0.387), v(0.163, -0.284, 0.49), 0.129, black, 9)
  sphere(g, 0.222, 0.207, 0.225, iron, 0.027, -0.116, 0.294)
  for (let i = 0; i < 3; i++) box(g, 0.13, 0.04, 0.092, black, -0.053, -0.128 - i * 0.042, 0.294)
  return bake(g, false)
}
