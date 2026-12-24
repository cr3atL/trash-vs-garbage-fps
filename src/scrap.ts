import * as T from 'three'
import { v } from './items.ts'
import {
  bake,
  band,
  beam,
  black,
  box,
  cyl,
  dot,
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
  stripes,
  tan,
} from './art.ts'
import type { Obj } from './art.ts'
import type { ShellKind } from './game.ts'

const emerald = 0x087557,
  mint = 0x17b485,
  acid = 0xc1d924,
  rust = 0xa54124,
  chrome = 0xd1deda,
  blue = 0x1261a9
const sides = [-1, 1]
const flavors = [0xf83214, 0x1087d2, 0xffab0e, 0x12aa61]

export function can(g: Obj, flavor = 0, detail = true) {
  const paint = flavors[flavor % 4]
  cyl(g, 0.066, 0.066, 0.216, paint, 0, 0, 0, 14)
  for (const d of sides) {
    cyl(g, 0.061, 0.061, 0.029, silver, 0, d * 0.112, 0, 14)
    cyl(g, 0.067, 0.067, 0.012, chrome, 0, d * 0.126, 0, 14)
    cyl(g, 0.067, 0.067, 0.012, ivory, 0, 0.087 * d, 0, 14)
  }
  if (!detail) return
  cyl(g, 0.054, 0.054, 0.009, steel, 0, 0.132, 0, 14)
  sphere(g, 0.043, 0.011, 0.057, black, 0, 0.139, -0.021)
  box(g, 0.028, 0.008, 0.044, chrome, 0, 0.143, 0.017).rotation.y = 0.15
  for (const d of sides) {
    const side = group(g)
    side.rotation.y = d === 1 ? 0 : Math.PI
    band(side, ['肥 宅', '汽 水', '果 汁', '凉 茶'][flavor % 4], 0.067, 0.023, 0.134, 0.057, '#fff')
    band(side, '━━', 0.067, -0.021, 0.108, 0.016, '#fff', '#fff')
    box(side, 0.039, 0.007, 0.004, acid, 0.012, -0.047, 0.065)
  }
}
export function trashBag(g: Obj) {
  const sack = 0x252c31
  sphere(g, 0.771, 0.707, 0.679, sack, 0, -0.077, 0, 9)
  cyl(g, 0.108, 0.324, 0.248, 0x323d42, 0, 0.193, 0, 10)
  for (let i = 0; i < 8; i++) {
    const crease = group(g)
    crease.rotation.y = (i * Math.PI) / 4
    sphere(crease, 0.298, 0.52, 0.211, i % 2 ? 0x303840 : 0x252f36, 0, -0.082, 0.273, 7)
    line(crease, [0, 0.313, 0.067], [0, 0.025, 0.324], 0.016, 0x444d50)
  }
  cyl(g, 0.111, 0.117, 0.073, gold, 0, 0.317, 0, 8)
  for (const side of sides) {
    const knot = group(g, side * 0.089, 0.419, 0)
    knot.rotation.z = side * -0.71
    cyl(knot, 0.142, 0.067, 0.192, iron, 0, 0, 0, 6)
  }
  box(g, 0.143, 0.142, 0.182, 0x6c8546, -0.172, 0.205, 0.082).rotation.z = 0.42
  cyl(g, 0.059, 0.073, 0.212, 0xdb9662, 0.192, 0.197, 0, 6).rotation.z = -0.62
}
function brick(g: Obj) {
  box(g, 0.209, 0.121, 0.396, 0xae4526)
  box(g, 0.19, 0.127, 0.38, 0xd66139)
  for (let i = -1; i <= 1; i++) cyl(g, 0.042, 0.042, 0.131, 0x502721, 0, 0, i * 0.114, 8)
  box(g, 0.024, 0.011, 0.32, 0xeb8e59, -0.089, 0.06, 0.008)
  box(g, 0.212, 0.137, 0.042, 0x6c4431, 0, 0, 0.141)
  box(g, 0.217, 0.142, 0.023, gold, 0, 0, 0.148)
}
function cell(g: Obj) {
  cyl(g, 0.043, 0.043, 0.207, black, 0, 0, 0, 10)
  cyl(g, 0.044, 0.044, 0.076, 0xf09b33, 0, 0.066, 0, 10)
  cyl(g, 0.023, 0.023, 0.017, silver, 0, 0.109, 0, 10)
  cyl(g, 0.039, 0.039, 0.008, steel, 0, -0.104, 0, 10)
  for (const d of sides) {
    box(g, 0.028, 0.006, 0.008, ivory, 0, 0.069, 0.041 * d)
    box(g, 0.006, 0.028, 0.008, ivory, 0, 0.069, 0.041 * d)
  }
}
function cap(g: Obj, color: number) {
  cyl(g, 0.041, 0.048, 0.032, color, 0, 0, 0, 11)
  cyl(g, 0.031, 0.031, 0.004, ivory, 0, 0.016, 0, 10)
  cyl(g, 0.019, 0.019, 0.006, color, 0, 0.017, 0, 9)
}
function extinguisher(g: Obj) {
  cyl(g, 0.157, 0.157, 0.46, red, 0, 0, 0, 12)
  cyl(g, 0.124, 0.154, 0.07, red, 0, 0.258, 0, 12)
  cyl(g, 0.162, 0.162, 0.068, iron, 0, -0.217, 0, 12)
  cyl(g, 0.059, 0.059, 0.13, steel, 0, 0.344, 0, 8)
  box(g, 0.071, 0.042, 0.335, black, 0, 0.39, -0.093)
  cyl(g, 0.159, 0.159, 0.185, ivory, 0, 0.01, 0, 12)
  for (const side of sides)
    label(g, '灭', 0.19, 0.16, 0, 0, side * 0.163, '#d7381a', '', side > 0 ? 0 : Math.PI)
}
const ammoCache = new Map<string, T.Group>()
export function payload(kind: ShellKind | 'can' | 'cell' | 'cap' | 'brick') {
  if (!ammoCache.has(kind)) {
    const g = group()
    if (kind === 'soda' || kind === 'can') can(g, 0, false)
    else if (kind === 'cell') cell(g)
    else if (kind === 'cap') cap(g, red)
    else if (kind === 'brick') brick(g)
    else if (kind === 'smoke') extinguisher(g)
    else if (kind === 'rocket') {
      pipe(g, 0.219, 0.753, 0xc9421e, 0, 0, 0, 10)
      pipe(g, 0.226, 0.058, black, 0, 0, 0.359, 10)
      pipe(g, 0.229, 0.144, ivory, 0, 0, -0.124, 10)
      pipe(g, 0.098, 0.106, gold, 0, 0, -0.393, 8)
    } else trashBag(g)
    bake(g, false)
    if (kind === 'bag') g.scale.setScalar(0.69)
    if (kind === 'soda' || kind === 'can') g.scale.setScalar(1.85)
    if (kind === 'cap' || kind === 'cell') g.scale.setScalar(1.36)
    ammoCache.set(kind, g)
  }
  return ammoCache.get(kind)!.clone()
}

function gloves(g: Obj) {
  beam(g, v(-0.422, -0.407, 0.216), v(-0.154, -0.181, -0.362), 0.111, 0x2e5788, 10)
  beam(g, v(-0.237, -0.246, -0.173), v(-0.216, -0.219, -0.236), 0.12, gold, 10)
  beam(g, v(-0.375, -0.361, 0.144), v(-0.367, -0.352, 0.097), 0.124, blue, 10)
  beam(g, v(-0.206, -0.213, -0.275), v(-0.149, -0.164, -0.369), 0.117, rubber, 9)
  sphere(g, 0.238, 0.174, 0.268, 0xff9d06, -0.072, -0.108, -0.412)
  for (let i = 0; i < 4; i++) {
    box(g, 0.087, 0.09, 0.051, 0xf5a90e, -0.125, -0.076, -0.51 + i * 0.053).rotation.z = 0.17
    box(g, 0.017, 0.045, 0.038, 0xb9600c, -0.168, -0.059, -0.51 + i * 0.053)
  }
  sphere(g, 0.111, 0.092, 0.178, gold, -0.121, -0.011, -0.377)
  sphere(g, 0.08, 0.067, 0.119, 0xd07d10, -0.137, 0.013, -0.425)
  beam(g, v(0.061, -0.164, 0.261), v(0.269, -0.321, 0.57), 0.134, 0x2e5788, 9)
  beam(g, v(0.046, -0.173, 0.202), v(0.157, -0.222, 0.405), 0.13, black, 9)
  sphere(g, 0.207, 0.219, 0.235, gold, 0.026, -0.123, 0.185)
}

function common(g: Obj, color: number) {
  box(g, 0.211, 0.219, 0.557, color, 0, 0.008, 0.028)
  box(g, 0.219, 0.042, 0.568, black, 0, -0.086, 0.032)
  box(g, 0.223, 0.046, 0.581, iron, 0, 0.104, 0.023)
  box(g, 0.18, 0.188, 0.15, black, 0, -0.01, 0.213)
  box(g, 0.086, 0.226, 0.102, tan, 0, -0.199, 0.119).rotation.x = -0.21
  for (const s of sides) {
    box(g, 0.028, 0.049, 0.421, 0x2d3e3e, s * 0.108, 0, 0.069)
    for (let i = -1; i <= 1; i++) {
      cyl(g, 0.019, 0.019, 0.034, silver, s * 0.117, 0.001, 0.199 * i + 0.043, 6).rotation.z = Math.PI / 2
      cyl(g, 0.01, 0.01, 0.035, iron, s * 0.118, 0.001, 0.199 * i + 0.043, 6).rotation.z = Math.PI / 2
    }
    line(g, [s * 0.082, 0.103, 0.251], [s * 0.082, 0.152, 0.129], 0.018, steel)
  }
  box(g, 0.23, 0.049, 0.07, rubber, 0, 0.116, 0.185)
  stripes(g, 0.185, 0.042, 0, -0.052, 0.317, gold, 5)
}

function crusher(g: Obj) {
  common(g, emerald)
  pipe(g, 0.118, 0.689, 0x15735b, 0, 0.008, -0.561)
  pipe(g, 0.134, 0.252, mint, 0, 0.01, -0.353)
  for (const z of [-0.228, -0.406, -0.724, -0.861]) pipe(g, 0.137, 0.036, iron, 0, 0.008, z)
  pipe(g, 0.128, 0.157, steel, 0, 0.008, -0.651)
  for (const z of [-0.579, -0.686, -0.894]) pipe(g, 0.134, 0.046, gold, 0, 0.01, z)
  pipe(g, 0.099, 0.214, iron, 0, 0.01, -0.994)
  pipe(g, 0.114, 0.063, chrome, 0, 0.01, -1.082)
  pipe(g, 0.087, 0.022, black, 0, 0.01, -1.115)
  // Side-mounted green bin and a stack of loose soda cans feeding the crusher.
  const bin = group(g, -0.19, 0.056, 0.034)
  bin.rotation.z = 0.116
  box(bin, 0.202, 0.25, 0.296, emerald)
  box(bin, 0.213, 0.079, 0.307, 0x095746, 0, -0.088)
  box(bin, 0.232, 0.042, 0.329, mint, 0, 0.114)
  box(bin, 0.226, 0.023, 0.324, black, 0, 0.126)
  for (let i = 0; i < 3; i++) {
    const tin = group(bin, i === 0 ? -0.021 : 0.025, i === 0 ? 0.151 : 0.195, 0.091 - i * 0.092)
    tin.rotation.set(i === 0 ? 0.23 : -0.41, 0, i === 0 ? 0.228 : i === 1 ? -0.339 : 0.46)
    tin.scale.setScalar(i === 0 ? 0.88 : 0.93)
    can(tin, i)
  }
  for (const z of [-0.073, 0.073]) {
    cyl(bin, 0.043, 0.043, 0.049, black, -0.102, -0.127, z, 10).rotation.z = Math.PI / 2
    cyl(bin, 0.021, 0.021, 0.054, steel, -0.106, -0.127, z, 10).rotation.z = Math.PI / 2
  }
  box(bin, 0.203, 0.025, 0.288, mint, -0.157, 0.212, -0.013).rotation.z = -1.14
  label(bin, '可回收', 0.188, 0.081, 0, 0.029, 0.151, '#fffcdb', '#0a6857')
  label(g, '空罐', 0.143, 0.071, 0, 0.023, 0.314, '#222721', '#ffd426')
  box(g, 0.124, 0.018, 0.048, mint, 0, 0.151, 0.045)
  // A bent pull tab serves as the sight.
  const tab = group(g, 0, 0.248, 0.037)
  const ring = new T.Mesh(
    new T.TorusGeometry(0.088, 0.017, 6, 22),
    new T.MeshLambertMaterial({ color: chrome })
  )
  ring.scale.set(0.83, 1, 1)
  tab.add(ring)
  box(tab, 0.104, 0.038, 0.051, steel, 0, -0.079)
  dot(tab, 0.023, 0xff631f, 0, -0.057, 0.02)
  box(g, 0.038, 0.083, 0.032, black, 0, 0.141, -0.814)
  dot(g, 0.027, gold, 0, 0.186, -0.818)
  line(g, [0.129, 0.022, -0.032], [0.188, 0.107, -0.311], 0.026, red)
  line(g, [0.188, 0.107, -0.311], [0.094, 0.03, -0.681], 0.026, red)
}

function scatter(g: Obj) {
  common(g, 0xa92918)
  for (const s of sides) {
    const tube = group(g, s * 0.094, 0.027, -0.44)
    pipe(tube, 0.102, 0.582, iron, 0, 0, 0)
    for (let k = 0; k < 6; k++) pipe(tube, 0.112, 0.032, k === 4 ? gold : steel, 0, 0, 0.119 - 0.054 * k)
    cyl(tube, 0.187, 0.102, 0.294, 0xda4422, 0, 0, -0.359).rotation.x = -Math.PI / 2
    pipe(tube, 0.193, 0.052, gold, 0, 0, -0.517)
    pipe(tube, 0.167, 0.009, black, 0, 0, -0.548)
    box(g, 0.057, 0.059, 0.054, iron, 0.069 * s, 0.152, 0.049)
  }
  const rack = group(g, -0.146, 0.069, 0.043)
  rack.rotation.z = 0.45
  box(rack, 0.096, 0.148, 0.412, iron)
  for (let i = 0; i < 6; i++) {
    const lid = group(rack, -0.053, 0.078, i * 0.061 - 0.146)
    lid.rotation.z = 0.94
    lid.scale.setScalar(1.35)
    cap(lid, flavors[i % 4])
  }
  label(g, '不退盖', 0.163, 0.069, 0, 0.028, 0.313, '#632820', '#ffeacf')
  box(g, 0.226, 0.152, 0.072, 0x7a4330, 0, -0.023, -0.136)
  for (let i = 0; i < 3; i++) box(g, 0.231, 0.16, 0.017, steel, 0, -0.024, -0.149 + i * 0.022)
}

function masonry(g: Obj) {
  common(g, rust)
  for (const side of sides) {
    box(g, 0.058, 0.12, 1.12, 0xad6833, side * 0.154, -0.002, -0.615)
    box(g, 0.071, 0.035, 1.128, 0xefaa5e, side * 0.154, 0.054, -0.615)
    for (const z of [-0.356, -0.768, -1.014])
      box(g, 0.067, 0.157, 0.071, z === -1.014 ? gold : iron, side * 0.154, 0.007, z)
    line(g, [side * 0.154, 0.037, -1.16], [side * 0.28, 0.139, -1.34], 0.041, tan)
    line(g, [side * 0.28, 0.139, -1.34], [side * 0.095, 0.065, -0.28], 0.018, 0xeeb214)
    dot(g, 0.066, black, side * 0.28, 0.139, -1.34)
  }
  const missile = group(g, 0, 0.061, -0.465)
  brick(missile)
  label(g, '实心', 0.166, 0.064, 0, 0.018, 0.314, '#471b12', '#ffe8bd')
  box(g, 0.134, 0.079, 0.17, black, 0, 0.141, -0.098)
  pipe(g, 0.091, 0.431, steel, 0, 0.251, -0.079)
  for (const z of [-0.251, -0.184, 0.071]) pipe(g, 0.105, 0.03, gold, 0, 0.251, z)
  pipe(g, 0.117, 0.105, rubber, 0, 0.251, 0.134)
  pipe(g, 0.095, 0.008, 0x093b4c, 0, 0.251, 0.189)
  pipe(g, 0.083, 0.012, 0x23717e, 0, 0.251, 0.19)
  box(g, 0.173, 0.008, 0.008, black, 0, 0.251, 0.204)
  box(g, 0.008, 0.173, 0.008, black, 0, 0.251, 0.204)
  dot(g, 0.018, red, 0, 0.251, 0.212)
  cyl(g, 0.049, 0.048, 0.058, black, 0, 0.358, -0.071, 10)
}

function drumGun(g: Obj) {
  common(g, gold)
  pipe(g, 0.136, 0.212, steel, 0, 0.019, -0.244)
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3
    const x = 0.094 * Math.cos(t),
      y = 0.094 * Math.sin(t) + 0.023
    pipe(g, 0.042, 0.86, iron, x, y, -0.671)
    pipe(g, 0.049, 0.112, steel, x, y, -1.05)
  }
  for (const z of [-0.479, -0.532, -0.88, -1.02]) pipe(g, 0.148, 0.048, z < -0.9 ? gold : steel, 0, 0.02, z)
  const pack = group(g, -0.179, -0.034, -0.001)
  pipe(pack, 0.178, 0.309, rubber, 0, 0, 0, 18)
  pipe(pack, 0.167, 0.314, 0x537078, 0, 0, 0, 18)
  pipe(pack, 0.139, 0.325, 0x242d32, 0, 0, 0, 18)
  for (let j = 0; j < 10; j++) {
    const t = j * Math.PI * 0.2
    const slot = group(pack, 0.119 * Math.sin(t), 0.119 * Math.cos(t), 0.076)
    slot.rotation.x = Math.PI / 2
    cell(slot)
  }
  pipe(pack, 0.069, 0.371, gold, 0, 0, 0, 10)
  label(pack, '漏电', 0.108, 0.052, 0, 0, 0.187, '#131313')
  for (let i = 0; i < 3; i++) {
    const pack = group(g, -0.078 + i * 0.077, 0.141, -0.134)
    pack.rotation.x = Math.PI / 2
    pack.scale.setScalar(0.82)
    cell(pack)
  }
  for (const d of sides) box(g, 0.033, 0.095, 0.054, iron, d * 0.095, 0.164, 0.059)
  label(g, '禁止充电', 0.184, 0.061, 0, 0.027, 0.319, '#fff', '#b0251e')
  line(g, [0.101, 0.006, -0.074], [0.204, 0.147, -0.221], 0.018, 0x2286b4)
  line(g, [0.204, 0.147, -0.221], [0.138, -0.007, -0.414], 0.018, 0x2286b4)
}

// The same accessory mesh is toggled on the bench and in the player's hands.
export function accessory(id: number) {
  const part = group()
  if (id === 2) {
    const tin = group(part, -0.328, 0.064, -0.39)
    tin.rotation.z = 0.053
    box(tin, 0.219, 0.079, 0.208, steel, 0.19, -0.071, 0)
    pipe(tin, 0.063, 0.18, iron, 0.016, 0, 0.179)
    cyl(tin, 0.195, 0.195, 0.267, 0x117ea5, 0, 0, 0, 18)
    for (const sign of sides) {
      cyl(tin, 0.202, 0.202, 0.033, gold, 0, sign * 0.137, 0, 18)
      cyl(tin, 0.2, 0.2, 0.022, ivory, 0, sign * 0.092, 0, 18)
      const stamp = group(tin)
      stamp.rotation.y = sign === 1 ? -0.52 : -1.74
      band(stamp, '高 钙', 0.197, 0, 0.163, 0.093, '#fff1bf')
    }
    cyl(tin, 0.17, 0.17, 0.034, silver, 0, -0.146, 0, 18)
    cyl(tin, 0.169, 0.169, 0.014, ivory, 0, 0.156, 0, 18)
    const lid = label(tin, '高钙+', 0.258, 0.124, 0, 0.165, 0, '#0c5a9a')
    lid.rotation.x = -Math.PI / 2
  } else if (id === 3) {
    // Corrugated hose and the broad, flat vacuum nozzle.
    box(part, 0.554, 0.24, 0.104, 0x25a1be, 0, 0.027, -1.011)
    pipe(part, 0.131, 0.418, steel, 0, 0.02, -1.194)
    for (let j = 0; j < 8; j++)
      pipe(part, 0.149, 0.034, j === 0 ? gold : rubber, 0, 0.02, -1.083 - j * 0.041, 12)
    box(part, 0.371, 0.173, 0.117, 0x25a1be, 0, 0.02, -1.459)
    box(part, 0.343, 0.124, 0.124, black, 0, 0.02, -1.46)
    stripes(part, 0.291, 0.04, 0, 0.077, -1.399, gold, 5)
  } else if (id === 4) {
    const saw = group(part, -0.135, 0.034, -0.512)
    box(saw, 0.172, 0.107, 0.37, gold, 0, -0.061, 0)
    cyl(saw, 0.169, 0.169, 0.037, silver, -0.087, 0.022, 0, 18).rotation.z = Math.PI * 0.5
    for (let i = 0; i < 12; i++) {
      const edge = group(saw, -0.087, 0.022, 0)
      edge.rotation.x = (i * Math.PI) / 6
      box(edge, 0.034, 0.052, 0.092, steel, 0, 0.157).rotation.x = 0.31
    }
    cyl(saw, 0.065, 0.065, 0.085, iron, -0.108, 0.022, 0, 8).rotation.z = Math.PI * 0.5
    box(saw, 0.104, 0.081, 0.352, 0xdf6012, -0.082, 0.167)
    box(saw, 0.109, 0.128, 0.054, gold, -0.082, 0.121, 0.18)
    label(part, '半砖', 0.178, 0.078, 0, 0.018, 0.32, '#220c08', '#ffca61')
  } else if (id === 5) {
    const coil = group(part, -0.203, 0.136, -0.284)
    box(coil, 0.215, 0.219, 0.246, 0x277486)
    for (const s of sides) {
      cyl(coil, 0.069, 0.069, 0.184, iron, 0.084 * s, 0.142, 0)
      for (let i = 0; i < 5; i++) cyl(coil, 0.077, 0.077, 0.019, 0xd9691d, 0.084 * s, 0.091 + i * 0.031, 0)
      line(coil, [0.084 * s, 0.24, 0], [0.129, 0.056, -0.246], 0.011, s === 1 ? red : gold)
    }
    label(coil, '380V', 0.162, 0.081, 0, 0.021, 0.124, '#1d253d', '#ffbb17')
    label(part, '小心触电', 0.196, 0.072, 0, 0.027, 0.323, '#222', '#fccd1b')
  }
  return bake(part, false)
}

export function scrapWeapon(id: number, held = true) {
  const g = group()
  if (id === 3) scatter(g)
  else if (id === 4) masonry(g)
  else if (id === 5) drumGun(g)
  else crusher(g)
  if (held) gloves(g)
  return bake(g, false)
}
