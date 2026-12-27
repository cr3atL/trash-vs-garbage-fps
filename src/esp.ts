import type { Vector3 } from 'three'
import type { Game } from './game.ts'
import type { View } from './view.ts'
import { exposed } from './aim.ts'
import { v } from './items.ts'

// Attach to the worker's animated body and two independent leg transforms.
function joints(model: View['fighters'][number]) {
  const body = (x: number, y: number, z = 0) => v(x, y, z).applyMatrix4(model.body.matrixWorld)
  const points = [body(0, 0.52), body(0, 0.06), body(0, -0.35)]
  for (const [i, side] of [-1, 1].entries()) {
    const leg = model.legs[i].matrixWorld
    points.push(
      body(side * 0.449, 0.02, -0.08),
      body(side * 0.449, -0.15, -0.22),
      body(side * 0.449, -0.11, -0.5),
      v().applyMatrix4(leg),
      v(0, -0.22, 0).applyMatrix4(leg),
      v(0, -0.42, -0.09).applyMatrix4(leg)
    )
  }
  return points
}
const edges = [
  [0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8],
  [1, 9], [9, 10], [10, 11], [2, 12], [12, 13], [13, 14],
]

export function drawSkeletons(canvas: HTMLCanvasElement, g: Game, view: View) {
  const ctx = canvas.getContext('2d')!
  const { width, height } = view.renderer.domElement
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.clearRect(0, 0, width, height)
  if (!g.moving) return
  const eye = view.camera.position
  const hidden = new Path2D(), visible = new Path2D()
  function project(p: Vector3) {
    const q = view.project(p)
    return { x: (q.x + 1) * width / 2, y: (1 - q.y) * height / 2, behind: q.behind }
  }
  for (const a of g.actors) {
    if (a.team === g.player.team || !a.alive) continue
    const center = view.project(a.pos)
    if (center.behind || Math.abs(center.x) > 1.2 || Math.abs(center.y) > 1.2) continue
    const points = joints(view.fighters[a.index - 1])
    const screen = points.map(project)
    const clear = points.map((p) => exposed(g, a, eye, p))
    for (const [i, j] of edges) {
      const from = screen[i], to = screen[j]
      if (from.behind || to.behind) continue
      let path = clear[i] ? visible : hidden
      path.moveTo(from.x, from.y)
      if (clear[i] !== clear[j]) {
        // Refine the cover boundary only on a bone that straddles it.
        let lo = 0, hi = 1
        const split = v()
        for (let k = 0; k < 3; k++) {
          const t = (lo + hi) / 2
          split.lerpVectors(points[i], points[j], t)
          if (exposed(g, a, eye, split) === clear[i]) lo = t
          else hi = t
        }
        const mid = project(split)
        path.lineTo(mid.x, mid.y)
        path = clear[j] ? visible : hidden
        path.moveTo(mid.x, mid.y)
      }
      path.lineTo(to.x, to.y)
    }
  }
  const scale = view.renderer.getPixelRatio()
  ctx.lineCap = 'round'
  ctx.lineWidth = 3.4 * scale
  ctx.strokeStyle = '#10101acf'
  ctx.stroke(hidden)
  ctx.stroke(visible)
  ctx.lineWidth = 1.65 * scale
  ctx.strokeStyle = '#ff608b'
  ctx.stroke(hidden)
  ctx.strokeStyle = '#51ffda'
  ctx.stroke(visible)
}
