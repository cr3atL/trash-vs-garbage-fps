import * as T from 'three'
import {
  bake,
  band,
  beam,
  black,
  box,
  cyl,
  gold,
  group,
  iron,
  label,
  line,
  pipe,
  red,
  silver,
  sphere,
  rubber,
} from './art.ts'
import { gunModel, prop } from './models.ts'
import { can, payload, scrapWeapon } from './scrap.ts'
import { clamp, v } from './items.ts'
import type { Tool } from './arsenal.ts'
import type { Kind } from './items.ts'
import type { Gear } from './gear.ts'

export function gearModel(id: number | Tool) {
  if (typeof id === 'number') return id < 2 ? gunModel(id === 1, false) : scrapWeapon(id, false)
  const physical: Partial<Record<Tool, Kind>> = {
    mine: 'mine',
    sofa: 'sofa',
    spring: 'spring',
    camera: 'camera',
    fridge: 'fridge',
    beacon: 'spawn',
  }
  const part = physical[id]
  if (part) return prop(part, 'blue')
  if (id === 'bag' || id === 'smoke' || id === 'rocket') return payload(id)
  const obj = group()
  if (id === 'rush') {
    can(obj, 2, false)
    cyl(obj, 0.056, 0.056, 0.009, silver, 0, 0.135, 0, 14)
    sphere(obj, 0.042, 0.009, 0.046, black, 0, 0.14, -0.023)
    box(obj, 0.025, 0.006, 0.049, iron, 0, 0.144, 0.016)
    for (const d of [-1, 1]) {
      band(obj, '咖啡', 0.0675, 0.035, 0.14, 0.072, '#ffef9b', '#721c13', d < 0 ? Math.PI : 0)
      band(obj, '已过期', 0.0675, -0.028, 0.113, 0.042, '#821a11', '#fffad7', d < 0 ? Math.PI : 0)
    }
  } else if (id === 'tape') {
    for (const i of [-1, 0, 1]) {
      cyl(obj, 0.27, 0.27, 0.143, i === 0 ? gold : silver, 0, i * 0.151)
      cyl(obj, 0.189, 0.189, 0.145, iron, 0, i * 0.151)
      cyl(obj, 0.155, 0.155, 0.147, 0x86582c, 0, i * 0.151)
      box(obj, 0.135, 0.134, 0.055, i === 0 ? gold : silver, -0.087, i * 0.15, 0.263).rotation.y = -0.37
    }
    band(obj, '万能胶', 0.273, 0.005, 0.291, 0.099, '#221c0f', '#ffcd3d', 0.33)
  } else if (id === 'emp') {
    box(obj, 0.325, 0.797, 0.116, black)
    box(obj, 0.305, 0.771, 0.118, iron)
    for (let i = 0; i < 5; i++)
      for (const j of [-1, 0, 1])
        box(
          obj,
          0.061,
          0.053,
          0.042,
          i === 0 ? (j === 0 ? red : gold) : silver,
          j * 0.091,
          0.316 - i * 0.109,
          0.068
        )
    label(obj, '关机', 0.248, 0.097, 0, -0.231, 0.063, '#ffe', '#982510')
    cyl(obj, 0.021, 0.031, 0.36, silver, -0.119, 0.525, 0)
  } else {
    for (const s of [-1, 1]) {
      const claw = group(obj, 0.25 * s, 0.13, 0)
      claw.rotation.z = -0.42 * s
      for (const side of [-1, 1]) {
        box(claw, 0.098, 0.385, 0.1, silver, 0.051 * side, 0.117).rotation.z = 0.19 * side
        box(claw, 0.119, 0.346, 0.155, s === 1 ? red : black, 0.07 * side, -0.195).rotation.z = 0.21 * side
      }
      cyl(claw, 0.057, 0.057, 0.19, gold, 0, 0, 0).rotation.x = Math.PI * 0.5
      line(obj, [s * 0.14, -0.135, 0], [s * 0.18, -0.342, 0], 0.03, s === 1 ? red : iron)
      line(obj, [s * 0.18, -0.342, 0], [0, -0.421, 0], 0.03, s === 1 ? red : iron)
    }
  }
  return bake(obj, false)
}

function inHand(tool: Tool) {
  const hand = group()
  const throwGesture = tool === 'bag' || tool === 'smoke'
  const palm = group(hand, -0.024, -0.09, 0.021)
  // The sleeve extends below the camera crop at the high point of the gesture.
  beam(hand, v(-0.24, -0.49, 0.31), v(-0.071, -0.142, 0.056), 0.076, 0x2e5788, 10)
  beam(hand, v(-0.1, -0.221, 0.113), v(-0.059, -0.138, 0.049), 0.08, rubber, 10)
  sphere(palm, 0.129, 0.142, 0.143, gold)
  for (let i = 0; i < 4; i++) {
    const finger = group(palm, -0.041, 0.075 - i * 0.026, 0.045)
    finger.rotation.y = 0.37
    if (throwGesture) {
      finger.position.set(-0.045 + i * 0.031, 0.091, 0.01)
      finger.rotation.z = (1.5 - i) * 0.18
      finger.rotation.x = -0.36
      box(finger, 0.026, 0.109, 0.029, gold)
      box(finger, 0.026, 0.011, 0.03, 0xde8c09, 0, 0.008)
    } else {
      box(finger, 0.106, 0.023, 0.046, i === 0 ? gold : 0xf49a07)
      box(finger, 0.031, 0.022, 0.04, gold, 0.056, 0, -0.009).rotation.y = 0.44
      box(finger, 0.076, 0.004, 0.004, 0xb9600c, -0.01, -0.011, 0.023)
    }
  }
  sphere(palm, 0.053, 0.069, 0.081, gold, 0.048, 0.043, 0.027)
  if (tool === 'rocket') {
    const tube = group(hand, 0.052, 0.043, -0.13)
    tube.rotation.y = -0.31
    pipe(tube, 0.101, 0.637, iron, 0, 0, -0.057, 12)
    pipe(tube, 0.112, 0.319, red, 0, 0, -0.1, 12)
    for (const z of [-0.349, -0.26, 0.056, 0.232]) pipe(tube, 0.122, 0.039, gold, 0, 0, z, 12)
    pipe(tube, 0.097, 0.027, black, 0, 0, 0.274, 12)
    box(tube, 0.082, 0.096, 0.058, iron, 0, 0.129, -0.298)
    label(tube, '空', 0.089, 0.069, 0, 0, 0.29, '#fff1b7')
  } else if (!throwGesture) {
    const kit = gearModel(tool)
    kit.scale.setScalar(tool === 'rush' ? 1.04 : tool === 'tape' ? 0.334 : tool === 'emp' ? 0.29 : 0.245)
    kit.position.set(0.01, tool === 'revive' ? 0.064 : 0.018, tool === 'emp' ? 0.019 : -0.013)
    hand.add(kit)
  }
  return bake(hand, false)
}

// These are follow-through poses only. Tool actions resolve on the input tick.
export class ToolPose {
  private root: T.Group
  private models = new Map<Tool, T.Group>()
  constructor(scene: T.Scene) {
    this.root = group(scene)
  }
  draw(use: Gear['lastUse'], time: number, narrow: boolean) {
    this.root.visible = false
    if (!use || time - use.start > 1) return 0
    const key = use.tool
    const toss = key === 'bag' || key === 'smoke'
    if (!toss && !['rush', 'tape', 'emp', 'revive', 'rocket'].includes(key)) return 0
    const duration = key === 'rush' ? 0.92 : toss ? 0.37 : key === 'rocket' ? 0.48 : 0.69
    const t = (time - use.start) / duration
    if (t < 0 || t >= 1) return 0
    let arm = this.models.get(key)
    if (!arm) {
      arm = inHand(key)
      this.models.set(key, arm)
    }
    if (this.root.children[0] !== arm) {
      this.root.clear()
      this.root.add(arm)
    }
    this.root.visible = true
    const lift = Math.sin(Math.PI * 0.5 * clamp(Math.min(t / 0.24, (1 - t) / 0.34), 0, 1))
    const phase = Math.sin(t * Math.PI)
    const sip = key === 'rush' ? phase : 0
    const reach = key === 'tape' || key === 'revive' || key === 'emp' ? Math.sin(t * Math.PI * 3) : 0
    this.root.scale.setScalar((narrow ? 0.81 : 1) * (key === 'rocket' ? 0.78 : 0.88))
    this.root.position.set(
      (narrow ? -0.145 : -0.247) + 0.08 * sip + (toss ? 0.087 : 0) * phase,
      -(narrow ? 0.192 : 0.15) - 0.53 * (1 - lift) + sip * 0.044 + reach * 0.02,
      -0.6 + 0.087 * sip + 0.036 * reach - (toss ? 0.19 : 0) * phase
    )
    this.root.rotation.set(
      sip * 0.4 + reach * 0.24 + (toss ? -phase * 0.87 : 0),
      0.24 - 0.12 * sip,
      -0.25 - 0.35 * sip - 0.16 * reach
    )
    return lift
  }
}
