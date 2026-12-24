import * as T from 'three'
import { v } from './items.ts'
import { demoSlots, islands, lamps, stores, trees } from './lot.ts'
import {
  bake,
  beam,
  black,
  box,
  cyl,
  glass,
  gold,
  group,
  iron,
  ivory,
  label,
  line,
  silver,
  sphere,
  steel,
  stripes,
  surface,
  dentist,
} from './art.ts'
import type { Obj } from './art.ts'

const charcoal = 0x364447
const leaves = [0x89ae43, 0x58893e, 0x779d37, 0x3a773c]
const stripe = 0xffdb49

function balcony(g: Obj, x: number, y: number, z: number, width: number) {
  box(g, width, 0.13, 0.98, ivory, x, y, z + 0.328)
  box(g, width, 0.528, 0.099, 0x687f81, x, y + 0.331, z + 0.803)
  box(g, width, 0.125, 0.122, silver, x, y + 0.642, z + 0.808)
  for (const s of [-1, 1])
    box(g, 0.098, 0.649, 0.839, silver, x + s * (width * 0.5 - 0.045), y + 0.31, z + 0.405)
}

function block(
  g: Obj,
  x: number,
  z: number,
  yaw: number,
  w: number,
  levels: number,
  tone: number,
  detailed = true
) {
  const h = levels * 3.25 + 1.26
  const a = group(g, x, 0, z)
  a.rotation.y = yaw
  box(a, w, h, 8.2, tone, 0, h / 2, -4.1)
  box(a, w + 0.43, 0.46, 8.55, 0xc5b8a4, 0, h, -4.1)
  box(a, w + 0.16, 0.213, 8.41, 0xf4ebd6, 0, h + 0.176, -4.1)
  for (const s of [-1, 1]) box(a, 0.31, h, 0.256, ivory, s * (w / 2 - 0.264), h / 2)
  const cols = Math.floor(w / 3.6)
  const step = w / cols
  for (let j = 0; j < cols; j++) {
    const xp = (j + 0.5) * step - w / 2
    if (j % 3 === 0) box(a, step * 0.946, h, 0.11, 0xb68970, xp, h / 2, 0)
    if (detailed && j % 3 === 1) box(a, 0.094, h, 0.094, steel, xp + step * 0.448, h / 2, 0.13)
    for (let i = detailed ? 1 : 0; i < levels; i++) {
      const yp = i * 3.25 + 2.01
      box(a, step * 0.703, 1.956, 0.111, 0xf2e5ca, xp, yp, 0.1)
      const dark = (i + j * 5) % 4 === 0
      box(a, step * 0.65, 1.734, 0.12, dark ? 0x3a535c : 0x72969d, xp, yp, 0.11)
      box(a, 0.084, 1.773, 0.147, ivory, xp, yp, 0.137)
      if (!detailed) continue
      box(a, step * 0.69, 0.084, 0.138, silver, xp, yp + 0.406, 0.141)
      box(a, step * 0.746, 0.119, 0.45, ivory, xp, yp - 0.966, 0.213)
      if (j % 3 === 0) {
        balcony(a, xp, yp - 1.08, 0.145, step * 0.83)
        if ((i + j) % 2 === 0)
          box(a, 0.587, 0.757, 0.06, i % 4 ? 0xf65e32 : 0xf5f5f2, xp - 0.516, yp - 0.703, 1.061)
      } else if ((i + j) % 3 === 0) {
        box(a, 0.89, 0.521, 0.491, 0xe4e0ce, xp + 1.052, yp - 1.212, 0.32)
        cyl(a, 0.206, 0.206, 0.067, 0x70817f, xp + 1.162, yp - 1.21, 0.567, 8).rotation.x = Math.PI / 2
      }
    }
  }
  const s = (z + x) % 3 > 0 ? 1 : -1
  box(a, w * 0.31, 1.914, 3.14, 0xb8ae9d, s * w * 0.22, h + 1.011, -3)
  cyl(a, 1.007, 1.004, 2.19, 0x99aaac, -s * w * 0.243, h + 1.098, -3, 10)
  cyl(a, 1.1, 1.1, 0.2, iron, -s * w * 0.243, h + 2.14, -3, 10)
  if (detailed) {
    cyl(a, 0.033, 0.056, 4.2, iron, 0, h + 1.827, -3, 6)
    for (let i = 0; i < 4; i++) box(a, 1.36 - i * 0.17, 0.07, 0.07, iron, 0, h + 3.82 - i * 0.34, -3)
  }
}
function store(g: Obj, s: (typeof stores)[number], index: number) {
  const b = group(g, s.x, 0, s.z)
  b.rotation.y = s.yaw
  const tint = surface('wall', 0xfff2d8, 3, 1)
  box(b, 17.65, 6.05, 10, tint, 0, 3)
  box(b, 18.1, 0.19, 10.29, silver, 0, 6)
  if (index === 4) {
    for (const side of [-1, 1]) box(b, 0.136, 3, 0.151, iron, side * 4.28, 7.51, 4.39)
    const advert = group(b, 0, 9.31, 4.64)
    advert.rotation.z = 0.053
    advert.rotation.y = -0.11
    advert.scale.setScalar(3.97)
    dentist(advert)
  }
  const board = group(b, 0, 4.79, 5.166)
  board.rotation.z = ((index % 3) - 1) * 0.009
  box(board, 17.72, 2.11, 0.377, s.color)
  box(board, 17.9, 0.106, 0.491, iron, 0, 1.045, 0.07)
  box(board, 17.9, 0.116, 0.513, ivory, 0, -1.024, 0.08)
  label(board, s.name, 12.14, 1.29, 0, 0.247, 0.206, '#fff5d7')
  label(board, s.sub, 7.89, 0.486, 0, -0.646, 0.21, '#fff9e2')
  for (const side of [-1, 1]) {
    const cut = group(board, side * 7.25, 0, 0.201)
    for (let j = -1; j <= 1; j++) box(cut, 0.25, 1.233, 0.023, ivory, j * 0.434).rotation.z = -0.349
  }
  for (let j = -1; j <= 1; j++) {
    const xx = j * 5.58
    box(b, 5.219, 3.57, 0.126, iron, xx, 1.787, 5.041)
    if (j !== 1) {
      box(b, 4.98, 3.287, 0.101, j === 0 ? 0x788c8f : 0xc8c1ad, xx, 1.718, 5.084)
      for (let l = 0; l < 16; l++) box(b, 5, 0.043, 0.099, 0x6b777a, xx, 0.21 + l * 0.195, 5.137)
      if (j === 0)
        label(
          b,
          index % 2 ? '招 租' : '休 息',
          1.39,
          0.72,
          xx,
          1.68,
          5.202,
          '#be160d',
          '#fff6dd'
        ).rotation.z = -0.051
    } else {
      box(b, 4.97, 2.996, 0.119, glass, xx, 1.668, 5.095)
      for (let k = -1; k <= 1; k++) box(b, 0.084, 3.182, 0.131, silver, xx + k * 1.221, 1.682, 5.146)
      box(b, 5.05, 0.224, 0.15, s.color, xx, 1.144, 5.138)
      box(b, 5, 0.068, 0.103, silver, xx, 2.665, 5.151)
    }
    for (let i = -5; i < 5; i++) {
      const x = xx + (i + 0.5) * 0.52
      const color = i % 2 ? ivory : s.color
      box(b, 0.515, 0.089, 1.154, color, x, 3.537, 5.615).rotation.x = 0.237
      box(b, 0.511, 0.239, 0.076, color, x, 3.292, 6.147)
    }
  }
  for (let j = -1.5; j <= 1.5; j++) {
    box(b, 0.297, 3.78, 0.43, ivory, j * 5.563, 1.85, 5.15)
    box(b, 0.327, 0.674, 0.44, steel, j * 5.563, 0.341, 5.16)
  }
  box(b, 17.86, 0.173, 2.18, 0xc3bfb0, 0, 0.009, 5.97)
}

function garage(g: Obj, d: number) {
  const a = group(g, 0, 0, 36.54 * d)
  if (d === 1) a.rotation.y = Math.PI
  box(a, 50, 5.81, 4.06, surface('wall', 0xfff0d9, 7, 1), 0, 2.81)
  box(a, 50.45, 0.213, 4.49, d === 1 ? 0x1578b3 : 0xcd4025, 0, 5.81)
  for (let i = -2; i <= 2; i++) {
    const x = i * 9.38
    box(a, 8.31, 4.27, 0.18, iron, x, 2.1, 2.083)
    box(a, 7.92, 4.05, 0.185, steel, x, 2.04, 2.142)
    for (let j = 0; j < 15; j++) box(a, 7.92, 0.067, 0.21, charcoal, x, 0.137 + j * 0.269, 2.169)
    label(a, '0' + (i + 3), 3.1, 2.371, x, 2.067, 2.285, '#eee8d4')
    stripes(a, 8.16, 0.241, x, 4.202, 2.281, gold, 16)
    if (i > -2) {
      box(a, 0.796, 4.767, 0.54, 0xeee2c9, x - 4.697, 2.382, 2.225)
      box(a, 0.852, 1.576, 0.562, gold, x - 4.697, 0.788, 2.225)
      for (let j = 0; j < 3; j++)
        box(a, 0.826, 0.142, 0.569, iron, x - 4.697, 0.266 + j * 0.479, 2.234).rotation.z = 0.189
    }
  }
  label(
    a,
    d === 1 ? '蓝 方 车 库   /   一 期 业 主' : '红 方 车 库   /   二 期 业 主',
    13.36,
    0.93,
    0,
    5.127,
    2.192,
    d === 1 ? '#005b92' : '#d32917',
    '#fff6d3'
  )
  if (d === -1) {
    const sign = group(a, 0, 8.119, 2.077)
    for (let k = -2; k <= 2; k++) {
      box(sign, 0.139, 4.247, 0.14, iron, k * 3.412, -0.36, -0.141)
      box(sign, 3.184, 0.105, 0.159, iron, k * 3.412, -1.8, -0.018)
    }
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 3.47
      box(sign, 3.427, 3.371, 0.205, 0xb82817, x, 0, 0).rotation.z = ((i % 2) - 0.5) * 0.075
      label(sign, '幸福花园'[i], 3.056, 3.126, x, 0, 0.15, '#fff6d6')
    }
  } else {
    for (const side of [-1, 1]) {
      box(a, 3.88, 6.01, 3.917, 0xced2bf, 13.83 * side, 7, -0.26)
      box(a, 3.974, 2.084, 4.03, glass, 13.83 * side, 9.1, -0.26)
      box(a, 4.44, 0.206, 4.45, 0x206ba3, 13.83 * side, 10.22, -0.26)
    }
  }
}

function ground(g: Obj) {
  box(g, 85, 0.24, 91, surface('road', 0xc9cace, 8, 8), 0, -0.124)
  for (const d of [1, -1]) {
    const side = group(g)
    if (d === -1) side.rotation.y = Math.PI
    for (const x of [-3.595, 3.595]) {
      box(side, 0.088, 0.015, 22.5, stripe, x, 0.005, 16.46)
      box(side, 0.044, 0.015, 22.5, stripe, x + 0.137, 0.005, 16.46)
    }
    for (let i = 0; i < 8; i++) {
      box(side, 0.106, 0.018, 1.565, ivory, 0, 0.005, 6 + i * 2.91)
      box(side, 0.715, 0.013, 2.47, ivory, i * 1.096 - 3.842, 0.008, 29.31)
    }
    for (const x of [-1.69, 1.69]) {
      box(side, 0.341, 0.018, 2.097, ivory, x, 0.01, 11.198)
      for (const s of [-1, 1])
        box(side, 0.317, 0.018, 1.18, ivory, x + s * 0.359, 0.01, 10.564).rotation.y = s * 0.73
    }
    for (const dir of [-1, 1]) {
      const zone = group(side, dir * 14, 0, 19)
      for (let i = 0; i < 5; i++) box(zone, 0.093, 0.015, 5.7, ivory, (i - 2) * 3.31, 0.005, 0)
      box(zone, 13.298, 0.012, 0.105, ivory, 0, 0.007, 2.83)
    }
    for (let i = -7; i <= 7; i++) box(side, 0.134, 0.018, 2.361, 0xedece5, 21, 0.008, i * 3.87)
    for (let i = -2; i <= 2; i++) {
      const a = group(side, i * 9.38, 0, 33.378)
      box(a, 7.969, 0.01, 0.736, gold, 0, 0.007)
      for (let k = -6; k <= 6; k++) box(a, 0.27, 0.01, 0.771, black, k * 0.598, 0.013).rotation.y = -0.36
    }
  }
  for (const { x, z } of demoSlots) {
    box(g, 1.804, 0.022, 1.815, 0x344452, x, 0.003, z)
    for (const s of [-1, 1]) {
      box(g, 0.064, 0.011, 1.788, gold, x + s * 0.846, 0.017, z)
      box(g, 1.708, 0.011, 0.075, gold, x, 0.017, z + s * 0.847)
    }
  }
  label(g, '自 取  ·  免 费', 5.402, 1.04, 6.32, 0.023, 23.384, '#ffdc46').rotation.x = -Math.PI / 2
}

function vegetation(g: Obj, x: number, z: number, s: number) {
  const y = 0.02
  cyl(g, 0.129, 0.258, 3.666, 0x684335, x, 1.83, z, 7)
  for (let i = 0; i < 5; i++) {
    const dx = Math.cos(i * 2.478 + s) * 1.07,
      dz = Math.sin(i * 2.478 + s) * 1.07
    line(g, [x, 2.264, z], [x + dx, 3.79 + (i % 3) * 0.371, z + dz], 0.094, 0x634734)
    sphere(g, 2.82, 2.46, 2.625, leaves[(s + i) % 4], x + dx, 3.879 + (i % 3) * 0.521, z + dz, 6)
  }
  sphere(g, 3.263, 2.466, 3.329, leaves[s % 3], x - 0.123, y + 5.136, z + 0.05, 6)
}
function decorate(g: Obj) {
  for (const [x, z] of islands) {
    box(g, 5.59, 0.764, 3.336, 0xbdbdb5, x, 0.365, z)
    box(g, 5.705, 0.142, 3.451, ivory, x, 0.785, z)
    box(g, 5.28, 0.087, 3.123, 0x717c39, x, 0.864, z)
    for (let i = 0; i < 6; i++)
      sphere(g, 1.722, 1.059, 1.6, leaves[i % 4], x - 2 + i * 0.787, 0.96, z + Math.cos(i * 7.336) * 0.503, 6)
  }
  trees.forEach(([x, z], i) => vegetation(g, x, z, i))
  for (const [x, z] of lamps) {
    const d = Math.sign(x)
    cyl(g, 0.069, 0.152, 7.138, iron, x, 3.54, z, 9)
    cyl(g, 0.174, 0.209, 0.77, steel, x, 0.388, z, 8)
    line(g, [x, 6.773, z], [x - 1.464 * d, 7.394, z], 0.064, iron)
    box(g, 1.09, 0.171, 0.433, iron, x - 1.746 * d, 7.412, z)
    box(g, 0.954, 0.052, 0.351, ivory, x - 1.806 * d, 7.321, z)
    for (let j = 0; j < 5; j++) cyl(g, 0.17, 0.17, 0.133, j % 2 ? iron : gold, x, 0.812 + j * 0.139, z, 9)
    if (Math.abs(z) > 16) {
      const sign = group(g, x, 3.16, z)
      if (z < 0) sign.rotation.y = Math.PI
      box(sign, 1.076, 1.376, 0.096, ivory)
      for (const s of [1, -1]) {
        label(sign, 'P', 0.943, 1.262, 0, 0, 0.058 * s, '#fff', '#0969be', s === -1 ? Math.PI : 0)
      }
    }
  }
  for (const d of [-1, 1]) {
    const a = group(g)
    if (d === 1) a.rotation.y = Math.PI
    for (let j = -1; j <= 1; j++) {
      for (let i = 0; i < 13; i++) {
        const p = (n: number) =>
          v(-22 + j * 0.2, 7.25 + 0.281 * j - Math.sin((n / 13) * Math.PI) * 1.285, -24 + (n * 48) / 13)
        beam(a, p(i), p(i + 1), 0.022, black, 4)
      }
    }
    for (const z of [-24, 24]) {
      cyl(a, 0.117, 0.217, 8.048, steel, -22, 4, z, 8)
      box(a, 0.939, 0.133, 0.18, iron, -22, 7.138, z)
    }
    const p = (n: number) => v(-22 + (44 * n) / 44, 7.379 - Math.sin((n / 44) * Math.PI) * 1.788, -24)
    for (let n = 0; n < 44; n++) {
      beam(a, p(n), p(n + 1), 0.026, black, 4)
      const pt = p(n + 0.5)
      const q = group(a, pt.x, pt.y, pt.z)
      q.rotation.z = 0.057 * Math.sin(n * 14)
      cyl(q, 0.403, 0.005, 0.661, [0xe7431c, 0xffbd24, 0xedeee2, 0x2389e9][n % 4], 0, -0.31, 0, 4).scale.z =
        0.00046
    }
  }
}
export function neighbourhood(scene: T.Object3D) {
  const street = group(scene)
  ground(street)
  for (const d of [-1, 1]) garage(street, d)
  stores.forEach((s, i) => store(street, s, i))
  decorate(street)
  const skyline = group(scene)
  const tones = [0xeab37a, 0xdcc6a3, 0xf3e8d2, 0x8cafa9, 0xe2be95]
  for (let d = 0; d < 4; d++) {
    const yaw = (d * Math.PI) / 2
    for (let i = -2; i <= 2; i++) {
      const p = v(i * 17.8, 0, (d % 2 === 0 ? -41 : -34) - ((i + 3) % 2) * 4).applyAxisAngle(v(0, 1, 0), yaw)
      const levels = [5, 7, 4, 6, 5, 7, 4][(i + 2 + d) % 7]
      block(skyline, p.x, p.z, yaw, 17.5, levels, tones[(i + 2 + d) % tones.length], Math.abs(i) < 2)
    }
    for (let i = -2; i <= 2; i++) {
      const p = v(i * 27, 0, -63 - 4 * (i % 2)).applyAxisAngle(v(0, 1, 0), yaw)
      block(skyline, p.x, p.z, yaw, 23, 9 + ((i + d + 2) % 4), 0xa5b8bb, false)
    }
    box(street, 80, 3, 0.38, 0xa6a29b, Math.sin(yaw) * -36, 1.49, Math.cos(yaw) * -39).rotation.y = yaw
  }
  bake(street)
  bake(skyline, false)
  return { street, skyline }
}
