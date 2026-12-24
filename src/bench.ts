import * as T from 'three'
import { group } from './art.ts'
import { prop } from './models.ts'
import type { Plan } from './surplus.ts'
import { accessory } from './scrap.ts'
import { gearModel } from './toolModels.ts'
import { v } from './items.ts'
import type { Tool } from './arsenal.ts'
import { el } from './input.ts'

// Render the exact geometry used in the field. A separate, small transparent canvas leaves the paused game intact.
export class Bench {
  private canvas = el('model') as HTMLCanvasElement
  private renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
  private scene = new T.Scene()
  private view = new T.OrthographicCamera()
  private root = group(this.scene)
  private models = new Map<string, T.Group>()
  private lastKey = ''
  private last?: number | Tool
  private selected?: T.Group
  private drag?: number
  private turn = 0
  private dirty = true
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private frame = 0
  private lastRender = 0
  constructor() {
    const sun = new T.DirectionalLight(0xffdfae, 2.68)
    sun.position.set(-6, 9, 5)
    const rim = new T.DirectionalLight(0x9abaff, 2.28)
    rim.position.set(2, 5, -2)
    this.scene.add(sun, rim, new T.HemisphereLight(0xefefef, 0xffe2b5, 1.69))
    this.view.position.set(-6, 2.52, -2.21)
    this.view.lookAt(0, 0, 0)
    this.canvas.onpointerdown = (e) => {
      this.drag = e.clientX
      this.canvas.setPointerCapture(e.pointerId)
    }
    this.canvas.onpointermove = (e) => {
      if (this.drag === undefined) return
      this.turn += (e.clientX - this.drag) * 0.014
      this.drag = e.clientX
      this.dirty = true
    }
    this.canvas.onpointercancel = this.canvas.onpointerup = () => {
      this.drag = undefined
    }
  }
  // Reuse the armory's WebGL context. The three cards only keep their 2D snapshots.
  preview(target: HTMLCanvasElement, plan: Plan) {
    const assembly = group()
    assembly.add(prop(plan.root, 'blue'))
    for (const [kind, x, y, z, turn] of plan.fit) {
      const child = prop(kind, 'blue')
      child.position.set(x, y, z)
      child.rotation.y = turn ?? 0
      assembly.add(child)
    }
    const width = 480,
      height = 308
    const view = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 60)
    view.position.set(-8, 4.8, -9)
    view.lookAt(0, 0, 0)
    view.updateMatrixWorld()
    assembly.updateMatrixWorld()
    const box = new T.Box3()
    assembly.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const transform = view.matrixWorldInverse.clone().multiply(o.matrixWorld)
      const vertex = o.geometry.getAttribute('position'),
        point = v()
      for (let i = 0; i < vertex.count; i++)
        box.expandByPoint(point.fromBufferAttribute(vertex, i).applyMatrix4(transform))
    })
    const size = box.getSize(v()),
      center = box.getCenter(v())
    const radius = Math.max(size.y, (size.x * height) / width) * 0.57
    view.left = center.x - (radius * width) / height
    view.right = center.x + (radius * width) / height
    view.top = center.y + radius
    view.bottom = center.y - radius
    view.updateProjectionMatrix()
    this.root.visible = false
    this.scene.add(assembly)
    try {
      this.renderer.setSize(width, height, false)
      this.renderer.render(this.scene, view)
      target.width = width
      target.height = height
      target.getContext('2d')?.drawImage(this.canvas, 0, 0)
    } finally {
      this.scene.remove(assembly)
      this.root.visible = true
      this.dirty = true
    }
  }
  show(id: number | Tool, installed = false) {
    const key = String(id) + (installed ? '+' : '')
    if (this.lastKey !== key) {
      this.root.clear()
      if (!this.models.has(key)) {
        const p = gearModel(id)
        if (installed && typeof id === 'number') p.add(accessory(id))
        const center = new T.Box3().setFromObject(p).getCenter(v())
        p.position.sub(center)
        this.models.set(key, p)
      }
      this.selected = this.models.get(key)!
      this.root.add(this.selected)
      if (this.last !== id) this.turn = typeof id === 'number' ? 0.11 : 1.35
      this.last = id
      this.lastKey = key
    }
    this.dirty = true
    this.frame = this.lastRender = 0
    this.render(0)
  }
  render(dt: number) {
    if (!this.selected) return
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (w < 5 || h < 5) return
    const t = this.frame + dt
    const dynamic = !this.reduced && this.drag === undefined
    const ratio = Math.min(devicePixelRatio, 1.7)
    const resize = this.canvas.width !== Math.ceil(w * ratio) || this.canvas.height !== Math.ceil(h * ratio)
    if (!this.dirty && !dynamic && !resize) return
    this.frame = t
    if (!this.dirty && t - this.lastRender < 1 / 30 && dt > 0) return
    this.lastRender = t
    if (this.dirty || resize) {
      if (resize) this.renderer.setSize(Math.ceil(w * ratio), Math.ceil(h * ratio), false)
      this.root.rotation.set(0.085, typeof this.last === 'number' ? 0.11 : 1.35, -0.112)
      this.view.updateMatrixWorld()
      this.root.updateMatrixWorld()
      const bounds = new T.Box3()
      this.root.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        const m = this.view.matrixWorldInverse.clone().multiply(o.matrixWorld)
        bounds.union(o.geometry.boundingBox.clone().applyMatrix4(m))
      })
      const size = bounds.getSize(v())
      const ratioWH = w / h
      const height = Math.max(size.y * 1.19, (size.x * 1.18) / ratioWH)
      this.view.left = -height * ratioWH * 0.5
      this.view.right = -this.view.left
      this.view.bottom = -height * 0.5
      this.view.top = -this.view.bottom
      this.view.near = 0.01
      this.view.far = 40
      this.view.updateProjectionMatrix()
    }
    this.root.rotation.set(0.085, this.turn + (dynamic ? Math.sin(t * 1.3) * 0.12 : 0), -0.112, 'YXZ')
    this.renderer.render(this.scene, this.view)
    this.dirty = false
  }
}
