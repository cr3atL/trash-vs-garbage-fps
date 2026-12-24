import * as T from 'three'
import {
  bake,
  box,
  cyl,
  group,
  iron,
  label,
  line,
  silver,
  black,
  glass,
  steel,
  ivory,
  gold,
  red,
  stripes,
  surface,
} from './art.ts'
import type { Obj } from './art.ts'
import { BANK, blocks, BRIDGES, bridgeWidth, LANES, PORT, sheds } from './port.ts'
import type { Block } from './port.ts'

const orange = 0xd45319,
  dark = 0x34424a,
  ink = 0x203039,
  cream = 0xf1e8d6,
  zinc = 0x788d96,
  mark = 0xeeb535
const cargoColors = [0xa53926, 0x227679, 0xd47726, 0x365a73, 0xb3a993, 0x536446]
const halfTurn = Math.PI,
  turn = halfTurn * 0.5

function floorText(
  g: Obj,
  text: string,
  w: number,
  h: number,
  x: number,
  z: number,
  fg = '#e9e6cc',
  angle = 0
) {
  const l = label(g, text, w, h, x, 0.022, z, fg)
  l.rotation.set(-turn, angle, 0, 'YXZ')
}
function stripe(g: Obj, x: number, z: number, w: number, d: number, color = cream) {
  return box(g, w, 0.009, d, color, x, 0.009, z)
}
function apron(g: Obj, s: number) {
  const land = PORT.z - BANK
  const half = group(g)
  half.rotation.y = s === 1 ? 0 : halfTurn
  box(half, 224, 5, land, surface('wall', 0xb6b2aa, 22, 11), 0, -2.5, BANK + land / 2)
  // Traffic lanes, loading courts and the three opposing shore approaches.
  for (const x of LANES) {
    const width = x === 0 ? 22 : Math.abs(x) === 66 ? 14 : 10
    box(half, width, 0.019, land, surface('road', 0x928f85, width / 6, 17), x, -0.009, BANK + land / 2)
    for (const d of [-1, 1]) {
      stripe(half, x + d * (width * 0.5 - 0.48), 68, 0.13, 111, 0xe2dec5)
      if (x === 0) stripe(half, 0.19 * d, 52, 0.105, 76, mark)
    }
    for (let i = 0; i < 18; i++) {
      if (i === 6 || i === 11) continue
      stripe(half, x + (x === 0 ? 4.9 : 0), 15 + i * 5.6, 0.14, 2.63)
      if (!x) stripe(half, -4.9, 15 + i * 5.6, 0.14, 2.63)
    }
  }
  for (const z of [34, 51, 80, 91]) {
    box(half, 208, 0.018, 7.9, surface('road', 0x999792, 29, 1), 0, -0.007, z)
    for (const x of [-88, -50, -18, 18, 50, 88]) {
      const w = Math.abs(x) < 24 ? 14 : 19
      for (const side of [-1, 1]) stripe(half, x, z + side * 3.72, w, 0.11)
      for (let i = -1; i <= 1; i++) stripe(half, x + i * 5.5, z, 2.7, 0.12)
    }
  }
  for (const k of [-100, -84, -48, -20, 20, 48, 84, 100]) {
    for (let i = 0; i < 4; i++) stripe(half, k + (i - 1.5) * 3.35, 24, 0.086, 12, mark)
    stripe(half, k, 18, 10.1, 0.15, mark)
  }
  for (const x of [-66, 0, 66]) {
    stripe(half, x, 14.7, 11, 0.29)
    for (let i = -4; i <= 4; i++) stripe(half, x + i * 1.21, 13.48, 0.68, 1.62)
    for (const dir of [-1, 1]) {
      const arrow = group(half, x + dir * 3.7, 0, 23)
      arrow.rotation.y = dir === 1 ? 0 : halfTurn
      stripe(arrow, 0, 0, 0.43, 4.36)
      for (const k of [-1, 1]) stripe(arrow, k * 0.6, -1.32, 0.43, 2.14).rotation.y = k * 0.66
    }
  }
  for (const x of [-6.1, -57]) {
    const z = x === -57 ? 108 : 104.5
    const pad = group(half, x, 0, z)
    for (let i = 0; i < 36; i++) {
      const angle = (i * halfTurn) / 18
      stripe(pad, Math.sin(angle) * 3.8, Math.cos(angle) * 3.8, 0.676, 0.21, mark).rotation.y = angle
    }
    for (const sign of [-1, 1]) stripe(pad, sign * 1.05, 0, 0.51, 3.62)
    stripe(pad, 0, 0, 2.2, 0.48)
  }
  for (const x of [-1.55, 4.7, 10.3]) {
    for (const d of [-1, 1]) stripe(half, x + 2.15 * d, 99, 0.133, 6.5)
    stripe(half, x, 102.25, 4.43, 0.16)
  }
  floorText(half, 'STOP', 3.35, 1.46, -1.51, 103.7)
  floorText(half, s === 1 ? '南　站' : '北　港', 6.7, 2.16, 0, 88.6)
  // Direction boards are visible from the motor pool.
  for (const k of [-1, 1]) {
    const post = group(half, 10.7 * k, 0, 84)
    cyl(post, 0.105, 0.15, 5.68, iron, 0, 2.84, 0, 8)
    const sign = group(post, -k * 2.7, 4.98, 0)
    box(sign, 6, 0.2, 0.26, iron, 0, 0, -0.21)
    box(sign, 4.95, 1.48, 0.127, cream)
    const west = (k === -1) === (s === 1)
    label(
      sign,
      west ? (s === 1 ? '←  B  西货场' : 'B  西货场  →') : s === 1 ? 'D  东船坞 →' : '←  D  东船坞',
      4.76,
      1.31,
      0,
      0,
      0.068,
      '#f8fbe4',
      '#18585e'
    )
    for (const j of [-1, 1]) box(sign, 0.24, 0.12, 0.62, black, j * 1.24, 0.85, 0.17)
  }
  bake(half)
}

function container(g: Obj, b: Block) {
  g.rotation.y = b.w < b.d ? turn : 0
  const color = cargoColors[b.style]
  box(g, 10.43, 2.94, 3, color)
  const rail = b.style === 4 ? 0x887e6b : 0x303e43
  for (const s of [-1, 1]) {
    const face = group(g)
    face.rotation.y = s > 0 ? 0 : halfTurn
    for (let i = -10; i <= 10; i++) box(face, 0.217, 2.78, 0.139, color, i * 0.47, 0, 1.47)
    for (const d of [-1, 1]) {
      box(face, 10.6, 0.117, 0.16, rail, 0, 1.455 * d, 1.496)
      box(face, 0.165, 3.02, 0.205, color, d * 5.196, 0, 1.469)
      box(face, 0.275, 0.164, 0.054, cream, d * 4.98, 1.37, 1.551)
      box(face, 0.16, 3, 3.05, rail, d * 5.171, 0, 0)
    }
    const end = group(g, s * 5.264, 0, 0)
    end.rotation.y = turn * s
    for (const d of [-1, 1]) {
      box(end, 1.365, 2.693, 0.06, color, d * 0.72)
      for (const i of [0.27, 1.09]) box(end, 0.043, 2.67, 0.074, silver, d * i, 0, 0.047)
      box(end, 0.64, 0.092, 0.084, iron, 0.53 * d, -0.617, 0.089)
      box(end, 0.296, 0.277, 0.09, gold, d * 0.677, -1, 0.08)
    }
    if (b.style % 2 === 0)
      label(face, 'PORT  07', 4.9, 0.98, -0.99, 0.21, 1.547, b.style === 4 ? '#30393b' : '#ece5c9')
    else label(face, '退　货　港', 5.9, 1.02, 0.56, 0.18, 1.547, '#e9e3cd')
    box(face, 0.92, 0.19, 0.036, cream, -4.35, 1.074, 1.551)
  }
}
function shed(g: Obj, b: Block) {
  const { w, h, d } = b
  const concrete = surface('wall', b.style === 2 ? 0xd5cfbb : 0xb8bdb6, 3, 1)
  const paint = b.style === 1 ? 0x476269 : b.style === 2 ? 0x65747a : 0x6f7c7a
  box(g, w, h, d, concrete)
  box(g, w + 0.3, h * 0.24, d + 0.24, paint, 0, h * -0.38)
  box(g, w + 0.42, 0.35, d + 0.42, dark, 0, h * 0.5)
  box(g, w - 0.36, 0.13, d - 0.36, zinc, 0, h * 0.5 + 0.19)
  for (let i = -1; i <= 1; i += 2) {
    const roof = group(g, i * w * 0.29, h / 2 + 0.52, 0)
    box(roof, 2.45, 0.96, 1.85, 0xb2b5a8)
    for (let k = -2; k <= 2; k++) box(roof, 2.16, 0.059, 1.92, steel, 0, k * 0.145)
  }
  for (let side = 0; side < 4; side++) {
    const face = group(g)
    face.rotation.y = side * turn
    const width = side % 2 ? d : w,
      z = (side % 2 ? w : d) * 0.5 + 0.023
    box(face, width, 0.335, 0.19, orange, 0, 0.036 * h, z)
    const n = Math.max(2, Math.floor(width / 3.38))
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * width
      const color = (i + side) % 3 ? 0x314d58 : 0x426571
      box(face, (width * 0.87) / n, h * 0.19, 0.074, color, x, h * 0.249, z)
      box(face, 0.081, h * 0.195, 0.11, zinc, x, h * 0.249, z)
      box(face, (width * 0.92) / n, 0.132, 0.23, dark, x, h * 0.146, z)
    }
    if (side % 2 === 0) {
      for (const x of width > 19 ? [-width * 0.231, width * 0.205] : [0]) {
        box(face, 5.4, h * 0.434, 0.218, ink, x, -0.28 * h, z)
        box(face, 4.84, h * 0.4, 0.23, 0x627478, x, -0.3 * h, z)
        for (let i = 0; i < 6; i++) box(face, 4.83, 0.052, 0.27, dark, x, (-0.175 - 0.054 * i) * h, z)
        box(face, 5.94, 0.151, 1.18, orange, x, -0.054 * h, z + 0.43)
        for (let j = -1; j <= 1; j += 2)
          stripes(face, 0.33, 0.92, x + j * 2.55, -0.424 * h, z + 0.12, mark, 2)
      }
    } else {
      box(face, 1.71, 2.9, 0.314, dark, 0, -h * 0.5 + 1.45, z)
      box(face, 1.36, 2.64, 0.331, 0x38696a, 0, -h * 0.5 + 1.32, z)
    }
  }
}
function tower(g: Obj, b: Block) {
  const { h } = b
  box(g, 3.85, h - 2.36, 3.85, surface('wall', 0xc6c9bc), 0, -1.18)
  box(g, 5.28, 0.46, 5.28, iron, 0, h * 0.5 - 2.28)
  box(g, 4.49, 1.93, 4.49, glass, 0, h * 0.5 - 1.16)
  box(g, 5.21, 0.28, 5.21, orange, 0, h * 0.5 - 0.07)
  for (let i = 0; i < 4; i++) {
    const panel = group(g)
    panel.rotation.y = turn * i
    for (const s of [-1, 0, 1]) box(panel, 0.127, 2.18, 0.154, zinc, s * 2.1, h * 0.5 - 1.1, 2.24)
    for (const n of [-1, 1]) box(panel, 0.15, h - 2.4, 0.19, dark, n * 1.72, -1.2, 1.93)
    box(panel, 2.1, 0.77, 0.16, ink, 0, -0.5, 1.95)
  }
  cyl(g, 0.041, 0.105, 4.5, steel, 0.82, h * 0.5 + 2.21, 0.8, 7)
  cyl(g, 0.16, 0.16, 0.29, red, 0.82, h * 0.5 + 4.46, 0.8, 7)
  for (let i = 0; i < 3; i++) box(g, 1.04, 0.075, 0.094, iron, 0.82, h * 0.5 + 4 - i * 0.46, 0.8)
}
function fuel(g: Obj, b: Block) {
  const { h } = b
  cyl(g, 5, 5, h, 0xc6c4b6, 0, 0, 0, 24)
  cyl(g, 5.02, 5.02, 1.24, 0xb64428, 0, 2.88, 0, 24)
  cyl(g, 4.76, 5, 0.58, silver, 0, h / 2, 0, 24)
  for (const y of [-4.64, -2.72, -0.91, 1.05, 4.6]) cyl(g, 5.07, 5.07, 0.132, steel, 0, y, 0, 24)
  for (let i = 0; i < 12; i++) {
    const a = group(g)
    a.rotation.y = (i * halfTurn) / 6
    box(a, 0.081, 1.18, 0.08, iron, 0, h * 0.5 + 0.72, 4.44)
    box(a, 2.47, 0.08, 0.076, mark, 0, h * 0.5 + 1.25, 4.38)
  }
  for (const sign of [-1, 1]) {
    box(g, 0.081, 11, 0.1, gold, sign * 0.36, 0.5, 5.074)
    box(g, 1.45, 1.49, 0.08, cream, 0, 1, -sign * 5.05).rotation.z = 0.78
    line(g, [4.202 * sign, -4.92, 3], [4.202 * sign, 4.94, 3], 0.14, orange)
  }
  for (let i = 0; i < 23; i++) box(g, 0.71, 0.059, 0.068, steel, 0, -4.7 + i * 0.458, 5.07)
}
function cover(g: Obj, b: Block) {
  const { w, h, d } = b
  const length = Math.max(w, d),
    width = Math.min(w, d)
  if (w < d) g.rotation.y = turn
  if (b.type === 'sand') {
    const n = Math.ceil(length / 1.19),
      gap = length / n
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < n; i++) {
        const bag = box(
          g,
          gap * 0.983,
          h * 0.245,
          width * (1 - 0.048 * j),
          (i + j) % 3 ? 0x998557 : 0x81734a,
          (i - (n - 1) * 0.5) * gap + Math.sin(j) * 0.119,
          h * ((j + 0.5) / 4 - 0.5),
          Math.sin(i + j) * 0.045
        )
        bag.rotation.set(Math.cos(j) * 0.054, Math.sin(j + i) * 0.054, Math.cos(i * 4 + j) * 0.036)
      }
    return
  }
  if (b.type === 'divider') {
    box(g, length, h * 0.308, width, 0xbdbbae, 0, -h * 0.346)
    box(g, length, h * 0.693, width * 0.6, 0xa1a194, 0, h * 0.154)
    for (const s of [-1, 1]) {
      const f = group(g)
      f.rotation.y = s === 1 ? 0 : halfTurn
      stripes(f, length - 0.15, h * 0.328, 0, h * 0.23, width * 0.305, mark, Math.floor(length * 1.42))
    }
    return
  }
  box(g, length, h, width, surface('wall', 0xb7b3a5, Math.max(2, Math.round(length / 5)), 1))
  box(g, length, 0.104, width + 0.058, b.style ? ink : zinc, 0, h * 0.5)
  if (b.type === 'rail' && !b.style) {
    const n = Math.ceil(length / 4.4)
    for (let i = 0; i < n; i++)
      box(g, 0.73, 0.207, width + 0.105, i % 2 === 0 ? mark : ink, ((i + 0.5) / n - 0.5) * length, h * 0.414)
  }
}
function block(g: Obj, b: Block) {
  const { x, y, z, w, h, d, type } = b
  const o = group(g, x, y, z)
  if (type === 'container') container(o, b)
  else if (type === 'warehouse' || type === 'building') shed(o, b)
  else if (type === 'tank') fuel(o, b)
  else if (type === 'tower') tower(o, b)
  else if (type === 'sand' || type === 'berm' || type === 'rail' || type === 'divider') cover(o, b)
  else if (type === 'wall') {
    box(o, w, h, d, h < 1.55 ? mark : surface('wall', 0xbfc4b9))
    if (h > 3) box(o, w + 0.045, h * 0.33, d + 0.045, 0x436679, 0, -h * 0.336)
  } else if (type === 'roof') {
    box(o, w, h, d, dark)
    for (let i = -4; i <= 4; i++) box(o, 0.23, 0.25, d, steel, i * 2.38, 0.235)
    for (const side of [-1, 1]) box(o, w, 0.28, 0.14, orange, 0, 0, (d * 0.5 + 0.04) * side)
  } else {
    o.rotation.x = b.pitch
    box(o, w, h, d, b.style === 2 ? ink : 0x5d7073)
    if (type === 'slope')
      for (let i = 0; i < 16; i++) box(o, w, 0.028, 0.064, silver, 0, h * 0.5, -5.5 + i * 0.71)
  }
}

function openDepot(parent: Obj, x: number, z: number, n: number) {
  const g = group(parent, x, 0, z)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(g, 0.26, 7, 0.26, ink, 10 * side, 3.5, end * 12.98)
      box(g, 0.26, 7, 0.58, orange, 3.05 * side, 3.5, end * 13)
      box(g, 0.57, 7, 0.26, orange, 10 * side, 3.5, end * 3.17)
      const window = group(g, 6.64 * side, 4.25, 13 * end)
      box(window, 5.23, 1.73, 0.51, glass)
      for (let i = -2; i <= 2; i++) box(window, 0.106, 1.82, 0.538, silver, i * 1.19)
      box(window, 5.23, 0.093, 0.541, silver)
    }
    for (let i = -2; i <= 2; i++) {
      box(g, 20.34, 0.31, 0.24, iron, 0, 6.83, i * 5.92)
      line(g, [9.86 * side, 5.07, i * 5.92], [7.16 * side, 6.83, i * 5.92], 0.128, iron)
      if (side === 1) box(g, 3.7, 0.094, 0.48, 0xffefba, 0, 6.6, i * 5.92)
    }
    const f = group(g)
    f.rotation.y = side === 1 ? 0 : halfTurn
    box(f, 6.44, 0.22, 1.19, iron, 0, 4.93, 13.39)
    label(f, '仓库  0' + (n + 1), 5.23, 1.28, 0, 5.99, 13.25, '#f8f5dd', '#2e464b')
    for (const d of [-1, 1]) stripes(f, 0.41, 1.33, d * 3.08, 0.825, 13.317, mark, 2)
  }
  box(g, 0.148, 1.08, 6.76, mark, -3.33, 3.54, 6.69)
  box(g, 0.24, 3.05, 0.24, iron, -4, 1.484, 8.63)
  box(g, 0.24, 3.05, 0.24, iron, -4, 1.484, 4.01)
  stripe(g, -1.84, 0, 0.108, 26, mark)
  stripe(g, 1.84, 0, 0.108, 26, mark)
  for (let j = 0; j < 7; j++) stripe(g, 0, -12 + j * 3.88, 0.137, 1.83)
  // Keep a soft edge under the roof in the no-shadow quality setting.
  box(g, 19.8, 0.01, 25.6, surface('road', 0x6d6c65, 4, 5), 0, 0.001, 0)
  bake(g)
}

function span(g: Obj) {
  for (const x of BRIDGES) {
    const deck = group(g, x)
    if (x !== -66) {
      box(deck, bridgeWidth(x), 0.84, 24, surface('road', 0x9c978b, 3, 3), 0, -0.42)
      for (const d of [-1, 1]) stripe(deck, d * 0.165, 0, 0.116, 24, mark)
      for (let j = -2; j <= 2; j++)
        for (const k of [-1, 1]) stripe(deck, k * (bridgeWidth(x) / 2 - 4), j * 5, 0.14, 2.55, ivory)
    } else {
      for (const s of [-1, 1]) {
        box(deck, 14, 0.84, 8, surface('road', 0x999789, 3, 1), 0, -0.42, s * 8)
        stripe(deck, 0, s * 8, 0.162, 7.97, mark)
        stripe(deck, 0, s * 4.3, 13, 0.179, black)
        for (let i = -6; i <= 6; i++) stripe(deck, i, 4.32 * s, 0.49, 0.189, mark).rotation.y = -0.32
      }
    }
    for (const s of [-1, 1]) {
      if (x !== 0) {
        for (const d of [-1, 1]) {
          cyl(deck, 0.45, 0.52, 3.32, dark, d * 5.38, -1.94, s * 5)
          box(deck, 0.34, 0.99, 8, orange, d * 6.7, -0.49, s * 8)
          box(deck, 0.17, 2, 0.17, iron, d * 6.6, 1, s * 4.48)
          box(deck, 0.271, 0.18, 0.29, mark, d * 6.6, 2, s * 4.48)
        }
        continue
      }
      const truss = group(deck)
      truss.rotation.y = s === 1 ? 0 : halfTurn
      box(truss, 24.6, 1.13, 1.4, 0x275460, 0, 8.9, 10)
      box(truss, 25.15, 0.15, 1.49, orange, 0, 9.53, 10)
      for (let j = -5; j <= 5; j++) {
        box(truss, 0.24, 0.97, 1.53, 0x65848a, j * 2.22, 8.96, 10)
      }
      for (const d of [-1, 1]) {
        box(truss, 1.62, 0.54, 1.79, orange, 11.67 * d, 8.14, 10)
        box(truss, 1.42, 1.75, 1.55, 0x456471, 11.67 * d, 1.25, 10)
        line(truss, [d * 11.66, 5.03, 10], [d * 8.1, 8.73, 10], 0.23, 0x366171)
        box(truss, 0.14, 0.37, 0.14, gold, 11.7 * d, 9.88, 10)
      }
      box(truss, 9.14, 1.84, 0.22, silver, 0, 7.98, 10.89)
      label(truss, '↑  跨江大桥    07', 8.9, 1.65, 0, 7.98, 11.012, '#f3f3ce', '#1c595b')
      for (const d of [-1, 1]) stripes(truss, 3.66, 0.66, d * 7.31, 8.98, 10.83, mark, 7)
      box(truss, 0.921, 0.67, 21, 0x234959, 11.67, 7.1, 0)
      box(truss, 0.76, 0.73, 21, 0x4f7476, 11.67, 9, 0)
      for (let i = 0; i < 10; i++) {
        const z = i * 2 - 10
        line(truss, [11.67, 7.1 + (i % 2) * 1.9, z], [11.67, 9 - (i % 2) * 1.9, z + 2], 0.134, 0x578589)
        if (i % 2 === 1) box(truss, 0.22, 6.91, 0.22, 0x548592, 11.67, 3.89, z)
      }
      for (const d of [-1, 1]) {
        box(truss, 1.52, 3, 1.52, dark, 11.66 * d, -1.66, 10)
        box(truss, 1.62, 0.23, 1.62, silver, 11.66 * d, -1, 10)
      }
    }
    bake(deck)
  }
}
// Portainer crane, scale visible above the low blocks even from the other side of the river.
function crane(parent: Obj, x: number, z: number, yaw: number, scale: number, tone = orange) {
  const g = group(parent, x, 0, z)
  g.rotation.y = yaw
  g.scale.setScalar(scale)
  const edge = 0x81391f
  for (const s of [-1, 1]) {
    box(g, 15.9, 0.92, 1.52, dark, 0, 0.46, 5.28 * s)
    for (const d of [-1, 1]) {
      const leg = box(g, 1.55, 21, 1.16, tone, d * 5.31, 10.1, s * 5.28)
      leg.rotation.z = d * 0.159
      box(g, 1.88, 2.52, 1.92, edge, d * 6.7, 1.26, s * 5.28)
      box(g, 1.92, 0.52, 1.98, mark, d * 6.7, 2.2, s * 5.28)
      line(g, [d * 6.33, 4.71, s * 5.26], [0, 14.26, s * 5.26], 0.25, edge)
      line(g, [d * 4.67, 14.58, s * 5.22], [d * 11.84, 20.5, s * 5.22], 0.38, tone)
      line(g, [d * 5, 14.74, s * 5.12], [d * 5, 20, -s * 5.12], 0.19, tone)
      line(g, [d * 4.39, 21, s * 5.21], [0.5, 33.1, s * 4.31], 0.55, tone)
    }
    box(g, 10.78, 1.45, 0.68, tone, 0, 14.75, 5.26 * s)
    box(g, 57, 0.84, 0.98, tone, 10.6, 21.08, s * 5.2)
    box(g, 57, 0.61, 1, tone, 10.6, 23.45, s * 5.2)
    box(g, 56.8, 0.18, 1.01, mark, 10.6, 23.84, s * 5.2)
    for (let i = 0; i < 19; i++) {
      const a = [i * 3 - 17.82, i % 2 ? 23.55 : 21, 5.2 * s]
      const b = [i * 3 - 14.82, i % 2 ? 21 : 23.55, 5.2 * s]
      line(g, a, b, 0.158, tone)
      box(g, 0.164, 2.32, 0.215, edge, a[0], 22.28, a[2])
    }
    for (const end of [-16, 17, 37]) line(g, [0.5, 33.1, 4.31 * s], [end, 23.66, 5.18 * s], 0.086, black)
    for (const y of [20.75, 24]) box(g, 4.97, 0.45, 11.4, edge, -14.3, y)
    box(g, 4.52, 3.42, 10.9, 0xe5d7bb, -14.3, 22.5, 0)
    label(g, 'PORT  07', 4.16, 1.21, -14.3, 22.57, 5.48 * s, '#973218', '', s === 1 ? 0 : halfTurn)
    for (const xe of [19, 22]) line(g, [xe, 20.71, s * 1.76], [xe, 11.26, s * 4.74], 0.05, ink)
    box(g, 0.79, 0.65, 0.83, gold, 38.7, 22.21, 5.2 * s)
  }
  box(g, 1.4, 0.85, 10.48, tone, 0.5, 33.22, 0)
  box(g, 47, 0.41, 5.52, dark, 7.42, 20.82, 0)
  box(g, 3.36, 2.7, 3.17, 0xf6e2b5, 9.34, 19.47, 4.12)
  box(g, 3.47, 1.47, 3.28, glass, 9.34, 19.55, 4.12)
  box(g, 3.69, 0.21, 3.74, ink, 9.34, 20.51, 4.12)
  box(g, 4.22, 0.49, 10.84, mark, 20.5, 11.14, 0)
  box(g, 3.28, 3.02, 10.59, 0x257377, 20.5, 9.42)
  for (let i = -8; i <= 8; i++) box(g, 3.42, 2.88, 0.21, 0x286869, 20.5, 9.41, i * 0.597)
  bake(g, false)
}
function ship(parent: Obj, x: number, z: number, flip: boolean) {
  const g = group(parent, x, -2.1, z)
  if (flip) g.rotation.y = halfTurn
  box(g, 23, 6.84, 103, ink, 0, 1.53)
  box(g, 23.07, 1.83, 103.06, 0x993624, 0, 0.03)
  box(g, 23.27, 0.51, 103.38, silver, 0, 5)
  for (let i = 0; i < 9; i++) box(g, 23 - i * 2.36, 6.7, 3.1, ink, 0, 1.68, -51.4 - i * 2.41)
  for (let i = -2; i <= 2; i++)
    for (let j = -3; j <= 2; j++) {
      const m = 1 + (Math.abs(7 * i + 5 * j) % 3)
      for (let k = 0; k < m; k++) {
        const color = cargoColors[Math.abs(i + j * 2 + k) % 6]
        box(g, 3.57, 2.94, 11.69, color, i * 3.78, 6.73 + k * 3.08, j * 12.2)
      }
    }
  box(g, 16, 11, 10, cream, 0, 10.63, 39)
  box(g, 20.32, 3.95, 13.26, ivory, 0, 16.27, 39)
  box(g, 20.49, 1.87, 13.41, glass, 0, 16.35, 39)
  box(g, 20.62, 0.37, 13.6, orange, 0, 18.32, 39)
  cyl(g, 1.78, 1.97, 10.81, red, 2.5, 14.49, 47, 10)
  cyl(g, 1.83, 1.83, 1.73, ink, 2.5, 19.25, 47, 10)
  cyl(g, 0.133, 0.21, 7.2, dark, 0, 21.29, 39, 8)
  for (const s of [-1, 1]) {
    box(g, 0.26, 0.29, 5.75, black, 0, 22 + s, 39)
    label(g, '到　付　号', 10, 2.65, 11.59 * s, 3.14, -34, '#f4efd9', '', s * turn)
  }
  bake(g, false)
}

function outskirts(parent: Obj) {
  const skyline = group(parent)
  let seed = 262
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (const side of [-1, 1]) {
    for (const mouth of [-1, 1]) {
      const blocks = group(skyline, side * 131, 0, mouth * 162)
      for (let i = 0; i < 29; i++) {
        const x = (random() - 0.5) * 194,
          z = (random() - 0.5) * 49 * mouth + 19 * mouth
        const h = random() ** 2 * 54 + 9
        const w = 7 + random() * 17
        const d = 8 + random() * 18
        const tone = [0xb0b4b2, 0x7598a7, 0x757f89, 0x7e9595][i % 4]
        box(blocks, w, h + 5, d, tone, x, h * 0.5 - 2.5, z)
        box(blocks, w * 0.62, h * 0.17, d * 0.7, zinc, x, h, z)
        if (i % 3 === 0)
          for (let k = 3; k < h; k += 3.84) box(blocks, w + 0.2, 0.89, d + 0.23, glass, x, k, z)
      }
    }
    for (const x of [-33, 4, 48]) {
      const groupX = group(skyline, x, -2.72, side * 141)
      box(groupX, 46, 13, 24, zinc, 0, 6.5)
      box(groupX, 39, 19, 15, 0x829396, 1, 9.5)
      box(groupX, 28, 8, 17, glass, -3, 12.2)
      const h = x === 4 ? 32 : 44
      for (const d of [-1, 1]) {
        const stack = group(groupX, 7 * d, 0, 1)
        cyl(stack, 1.58, 2.42, h, cream, 0, h * 0.5, 0, 12)
        for (let k = 0; k < 3; k++)
          cyl(stack, 1.66 + k * 0.14, 1.8 + k * 0.14, 3.39, 0xac4326, 0, h - 1.65 - k * 6.81, 0, 12)
        cyl(stack, 1.82, 1.82, 0.78, dark, 0, h, 0, 12)
        cyl(stack, 0.2, 0.2, 0.65, orange, 1.42, h + 0.55, 0, 8)
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = side * (209 + random() * 58),
        z = (i - 3.5) * 53,
        h = random() * 53 + 14
      cyl(skyline, 3, 87, h, 0x648289, x, h * 0.5 - 5, z, 6)
    }
    for (let j = 0; j < 4; j++) {
      const x = side * (8 + j * 32),
        z = side * 123.48
      box(skyline, 0.54, 14, 0.54, steel, x, 7, z)
      box(skyline, 4.51, 2.62, 0.33, ink, x, 14, z)
      for (let k = -2; k <= 2; k++)
        for (const y of [-0.6, 0.6]) box(skyline, 0.72, 0.82, 0.46, ivory, x + k * 0.87, 14 + y, z)
      if (j < 3)
        for (const h of [10, 11]) {
          line(skyline, [x, h, z], [x + 16 * side, h - 1.58, z], 0.047, dark)
          line(skyline, [x + 32 * side, h, z], [x + 16 * side, h - 1.58, z], 0.047, dark)
        }
    }
  }
  bake(skyline, false)
}

function water(parent: Obj) {
  // A small animated wave mesh. Only the channel and the edges of the map are visible.
  const surface = new T.PlaneGeometry(474, 376, 144, 102)
  surface.rotateX(-turn)
  const tint = new T.MeshPhongMaterial({
    color: 0x2b8796,
    flatShading: true,
    shininess: 65,
    specular: 0xbdebf1,
  })
  const time = { value: 0 }
  tint.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    vec3 transformed=vec3(position);
    transformed.y+=0.21*sin(position.z*1.93+uTime*1.92+position.x*.36)+0.11*cos(position.x*1.21-uTime+position.z*1.32);
    `
      )
  }
  const sea = new T.Mesh(surface, tint)
  sea.position.y = -2.14
  parent.add(sea)
  const glints = group(parent)
  for (let i = 0; i < 142; i++) {
    const x = Math.sin(i * 4.67) * 115,
      z = Math.cos(i * 1.37) * 11.5
    box(glints, 0.58 + (i % 9) * 0.22, 0.027, 0.118, i % 3 ? 0x64b4b2 : 0xb6e2d8, x, -2.01, z)
  }
  bake(glints, false)
  return (elapsed: number) => {
    time.value = elapsed
    glints.position.y = 0.064 * Math.sin(elapsed * 1.3)
    glints.position.x = 1.57 * Math.sin(elapsed * 0.42)
  }
}

export function harbour(root: Obj) {
  const animate = water(root)
  const tiles = new Map<number, T.Group>()
  for (const b of blocks) {
    const id = Math.floor((b.x + 125) / 47) * 10 + Math.floor((b.z + 132) / 52)
    if (!tiles.has(id)) tiles.set(id, group(root))
    block(tiles.get(id)!, b)
  }
  for (const tile of tiles.values()) bake(tile)
  for (const sign of [-1, 1]) apron(root, sign)
  sheds.forEach(([x, z], i) => openDepot(root, x, z, i))
  span(root)
  crane(root, -121, -26, halfTurn + 0.11, 1.13)
  crane(root, 121, 32, 0.1, 1.03)
  crane(root, -118, 44, halfTurn - 0.21, 0.88, 0xe08c13)
  crane(root, 124, -61, -0.09, 1.34, 0xd8810c)
  // A pair of shore cranes stand on existing industrial buildings so their bases are solid.
  crane(root, -89, 60, halfTurn, 0.81)
  crane(root, 89, -60, 0, 0.81)
  ship(root, 151, 13, false)
  ship(root, -153, -11, true)
  outskirts(root)
  return animate
}
