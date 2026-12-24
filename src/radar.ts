import type { Vector3 } from 'three'
import { BANK, blocks, BRIDGES, bridgeWidth, PORT, LANES } from './port.ts'
import type { Game } from './game.ts'
import { colors } from './front.ts'
import { v } from './items.ts'

const WIDTH = 268
const half = WIDTH * 0.5
type Pen = CanvasRenderingContext2D
export const percent = (d: number) => 50 + (d * 100) / WIDTH + '%'
const circle = (ctx: Pen, x: number, z: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, z, r, 0, Math.PI * 2)
}
function terrain(c: Pen, deck: boolean) {
  const fill = (x: number, z: number, w: number, d: number, tint: string) => {
    c.fillStyle = tint
    c.fillRect(x - w / 2, z - d / 2, w, d)
  }
  for (const d of [-1, 1]) {
    fill(0, (PORT.z + BANK) * 0.5 * d, PORT.x * 2, PORT.z - BANK, '#424a48')
    for (const x of LANES) fill(x, 68 * d, x === 0 ? 21 : Math.abs(x) === 66 ? 14 : 10, 112, '#293536')
    for (const z of [34, 51, 80, 91]) fill(0, z * d, 207, 7.9, '#293536')
    for (const x of [-66, 0, 66])
      for (let i = 0; i < 10; i++) fill(x, (17 + i * 10) * d, 0.45, 4.8, '#6c7977')
    for (const x of [-6, 6]) {
      c.strokeStyle = '#738282'
      c.lineWidth = 0.5
      circle(c, x * d, 104 * d, 3.5)
      c.stroke()
    }
  }
  for (const x of BRIDGES) fill(x, 0, bridgeWidth(x), BANK * 2, '#636f69')
  if (!deck) fill(-66, 0, 14, 8, '#17455b')
  for (const b of blocks) {
    if (b.type === 'roof' || b.type === 'slope') continue
    const tall = b.h > 2.6
    const color =
      b.type === 'container' ? '#a18a64' : b.type === 'tank' ? '#949c97' : tall ? '#89918b' : '#a0aaa2'
    if (b.type === 'tank') {
      c.fillStyle = '#17292e'
      circle(c, b.x, b.z, 0.54 * b.w)
      c.fill()
      c.fillStyle = color
      circle(c, b.x, b.z, 0.46 * b.w)
      c.fill()
    } else {
      if (tall) fill(b.x + 0.55, b.z + 0.52, b.w + 1, b.d + 1, '#182731')
      fill(b.x, b.z, Math.max(0.8, b.w), Math.max(0.8, b.d), color)
      if (b.w > 4 && b.d > 4 && tall) fill(b.x, b.z, b.w - 2.1, b.d - 2.1, '#66706d')
    }
  }
  c.strokeStyle = 'rgba(220,240,230,.09)'
  c.lineWidth = 0.3
  for (let j = -120; j <= 120; j += 20) {
    c.beginPath()
    c.moveTo(j, -half)
    c.lineTo(j, half)
    c.moveTo(-half, j)
    c.lineTo(half, j)
    c.stroke()
  }
  c.strokeStyle = '#9caeaa'
  c.lineWidth = 0.53
  c.strokeRect(-PORT.x, -PORT.z, PORT.x * 2, PORT.z * 2)
}
const grounds = new Map<boolean, HTMLCanvasElement>()
function backdrop(deck: boolean) {
  if (!grounds.has(deck)) {
    const base = document.createElement('canvas')
    base.width = base.height = 1080
    const c = base.getContext('2d')!
    c.scale(base.width / WIDTH, base.width / WIDTH)
    c.translate(half, half)
    c.fillStyle = '#17455b'
    c.fillRect(-half, -half, WIDTH, WIDTH)
    terrain(c, deck)
    grounds.set(deck, base)
  }
  return grounds.get(deck)!
}
function glyph(c: Pen, t: string, x: number, z: number, color: string, size = 5.2) {
  c.font = size + 'px Smiley, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineWidth = 1.22
  c.strokeStyle = '#172a30'
  c.strokeText(t, x, z)
  c.fillStyle = color
  c.fillText(t, x, z)
}
export function drawRadar(
  canvas: HTMLCanvasElement,
  g: Game,
  full = false,
  seen?: Set<number>,
  plan?: { order: number; spawn: number }
) {
  const f = g.front
  if (!f) return
  const c = canvas.getContext('2d')!,
    at = g.controlled?.position ?? g.player.pos
  const scale = canvas.width / (full ? WIDTH : 106)
  c.setTransform(scale, 0, 0, scale, canvas.width * 0.5, canvas.height * 0.5)
  c.fillStyle = '#132b34'
  c.fillRect(-half, -half, WIDTH, WIDTH)
  c.save()
  if (!full) {
    c.rotate(g.yaw)
    c.translate(-at.x, -at.z)
  }
  c.drawImage(backdrop(f.deck), -half, -half, WIDTH, WIDTH)
  if (full) {
    const target = (f.sectors[plan?.order ?? -1] ?? f.sectors[f.order]).point
    const spawn = f.deploymentPoint(g, plan?.spawn ?? f.spawn)
    if (spawn) {
      c.lineWidth = 1.35
      c.strokeStyle = '#64ffd2'
      c.fillStyle = '#64ffd222'
      circle(c, spawn.x, spawn.z, 12.4)
      c.fill()
      c.stroke()
    }
    const from = spawn ?? at
    c.setLineDash([1.4, 1.35])
    c.lineWidth = 0.76
    c.strokeStyle = '#ffe966'
    c.beginPath()
    c.moveTo(from.x, from.z)
    c.lineTo(target.x, target.z)
    c.stroke()
    c.setLineDash([])
    for (const k of [-1, 1]) {
      const tint = colors[k === 1 ? 'blue' : 'red']
      c.fillStyle = tint + '40'
      c.fillRect(-16, k * 105 - 11, 32, 22)
      glyph(c, k === 1 ? '蓝方基地' : '红方基地', 0, 116 * k, tint, 5.35)
    }
    glyph(c, f.deck ? '西 桥' : '已断桥', -66, 0, f.deck ? '#fbdfaf' : '#ff9e76', 4.8)
    glyph(c, '东 桥', 66, 0, '#fbdfaf', 4.8)
    glyph(c, 'N ↑', 102, -116, '#faf8e7', 6.5)
    glyph(c, '20 m', -98, 113, '#ccdfdc', 4.7)
    c.fillStyle = '#c7d7d4'
    c.fillRect(-108, 117, 20, 0.72)
  }
  const pin = (pos: Vector3, color: string, type: 'vehicle' | 'ally' | 'spawn' | 'air') => {
    c.save()
    c.translate(pos.x, pos.z)
    c.lineWidth = 0.6
    c.strokeStyle = '#16262a'
    c.fillStyle = color
    c.beginPath()
    if (type === 'vehicle') c.rect(-2.14, -2.85, 4.28, 5.7)
    else if (type === 'air') {
      c.moveTo(-3.5, 1)
      c.lineTo(0, -3.9)
      c.lineTo(3.5, 1)
      c.lineTo(0, 0)
      c.closePath()
    } else if (type === 'spawn') {
      c.rect(-0.99, -3.45, 1.98, 6.9)
      c.rect(-3.45, -0.99, 6.9, 1.98)
    } else c.arc(0, 0, 1.94, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.restore()
  }
  for (const s of f.sectors) {
    const pos = s.point
    const tone = colors[s.owner ?? 'neutral']
    c.lineWidth = 0.86
    c.strokeStyle = s.pressured ? '#ffdc41' : tone
    c.fillStyle = tone + '29'
    circle(c, pos.x, pos.z, s.radius)
    c.fill()
    c.stroke()
    if (!full) {
      c.save()
      c.translate(pos.x, pos.z)
      c.rotate(-g.yaw)
      glyph(c, s.key, 0, 0, s.id === f.order ? '#ffdc27' : tone, 11)
      c.restore()
    }
  }
  for (const p of g.shop.parts.values())
    if (p.kind === 'spawn') {
      const pad = f.radioPoint(g, p, 'blue')
      if (pad) pin(pad, '#69ffd2', 'spawn')
    }
  for (const a of g.actors) {
    if (a === g.player || !a.alive) continue
    if (a.team === 'red' && !(seen?.has(a.index) || g.gear.spotted.has(a))) continue
    pin(a.pos, a.team === 'blue' && a.index % 4 === 3 ? '#80ffc6' : colors[a.team], 'ally')
  }
  for (const m of f.machines) {
    if (!m.hp || m.seat.rig === g.driving || !m.seat.rig.team) continue
    if (
      m.seat.rig.team === 'red' &&
      !g.gear.tracked.has(m) &&
      (full || m.seat.position.distanceToSquared(at) > 41 ** 2 || g.gear.obscured(at, m.seat.position))
    )
      continue
    pin(m.seat.position, colors[m.seat.rig.team], m.seat.rig.find('rotor') ? 'air' : 'vehicle')
  }
  for (const cloud of g.gear.smoke) {
    circle(c, cloud.at.x, cloud.at.z, cloud.radius)
    c.fillStyle = '#e5f5fd99'
    c.fill()
  }
  const bag = f.dispatch
  if (bag.mode) {
    const pt = bag.position
    c.save()
    if (full && bag.mode === 'express' && bag.owner(g)) {
      const dest = f.sectors[bag.owner(g) === 'blue' ? 4 : 0].point
      c.setLineDash([2.1, 1.4])
      c.strokeStyle = '#ffb51b'
      c.lineWidth = 1.2
      c.beginPath()
      c.moveTo(pt.x, pt.z)
      c.lineTo(dest.x, dest.z)
      c.stroke()
      c.setLineDash([])
    }
    if (!bag.isMine(g) || full) {
      const d = pt.clone().sub(at)
      d.y = 0
      if (!full) d.clampLength(0, 44)
      c.translate(at.x + d.x, at.z + d.z)
      c.rotate(Math.PI / 4 - (full ? 0 : g.yaw))
      c.fillStyle = bag.mode === 'hot' && bag.remaining(g) <= 5 ? '#ff5826' : '#ffdb1a'
      c.strokeStyle = '#2b1a0a'
      c.lineWidth = 1
      c.fillRect(-3.1, -3.1, 6.2, 6.2)
      c.strokeRect(-3.1, -3.1, 6.2, 6.2)
    }
    c.restore()
  }
  c.translate(at.x, at.z)
  c.rotate(-g.yaw)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-15, -24)
  c.lineTo(15, -24)
  c.closePath()
  c.fillStyle = '#fffac52b'
  c.fill()
  c.fillStyle = '#fff4aa'
  c.lineWidth = 0.74
  c.strokeStyle = '#040908'
  c.beginPath()
  c.moveTo(0, -5.5)
  c.lineTo(-3.85, 4.1)
  c.lineTo(0, 2.16)
  c.lineTo(3.85, 4.1)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
  if (!full) {
    const north = v(0, 0, -45).applyAxisAngle(v(0, 1, 0), -g.yaw)
    glyph(c, 'N', north.x, north.z, '#f5f8ff', 8)
  }
}
