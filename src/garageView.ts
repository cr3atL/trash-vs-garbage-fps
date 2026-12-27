import * as T from 'three'
import { prop } from './models.ts'
import { clamp, specs, v } from './items.ts'
import type { Piece } from './fabrication.ts'
import { el } from './input.ts'

// A turntable independent of the paused world. Props share the game's cached geometry.
export class GarageView {
  canvas = el('assemblyView') as HTMLCanvasElement
  private renderer = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true })
  private scene = new T.Scene()
  private view = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 150)
  private group = new T.Group()
  private cursor = new T.Raycaster()
  private border = new T.Box3Helper(new T.Box3(), 0xffdf36)
  private glass = new T.MeshBasicMaterial({ color: 0x5affe1, transparent: true, opacity: 0.52, depthWrite: false })
  private cache = new Map<string, HTMLCanvasElement>()
  private yaw = 0.97
  private pitch = 0.37
  private zoom = 1
  private drag?: { x: number; y: number; moved: boolean }
  private frame = new T.Box3()
  private shown: Piece[] = []
  private selected = -1
  private combat = false
  private ghost?: Piece
  pick: (index: number) => void = () => {}

  constructor() {
    const sun = new T.DirectionalLight(0xffe5bc, 2.55)
    sun.position.set(-5, 8, 4)
    const rim = new T.DirectionalLight(0xb4d5ff, 2.18)
    rim.position.set(3, 5, -3)
    this.scene.add(sun, rim, new T.HemisphereLight(0xfcfff9, 0xfad4a4, 1.58), this.group, this.border)
    const c = this.canvas
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, moved: false }
    }
    c.onpointermove = (e) => {
      const d = this.drag
      if (!d) return
      const dx = d.x - e.clientX, dy = e.clientY - d.y
      if (!d.moved && Math.hypot(dx, dy) < 4) return
      this.yaw += dx * 0.013
      this.pitch = clamp(this.pitch + dy * 0.011, -1.43, 1.43)
      this.drag = { x: e.clientX, y: e.clientY, moved: true }
      this.render()
    }
    c.onpointercancel = () => { this.drag = undefined }
    c.onpointerup = (e) => {
      if (this.drag && !this.drag.moved) {
        const hit = this.trace(e.clientX, e.clientY)
        if (hit) this.pick(hit.object.userData.index)
      }
      this.drag = undefined
    }
    c.onwheel = (e) => {
      e.preventDefault()
      this.zoom = clamp(this.zoom * Math.exp(-e.deltaY / 800), 0.6, 2.8)
      this.render()
    }
    new ResizeObserver(() => this.render()).observe(c)
  }
  reset() {
    this.zoom = 1
    this.yaw = 0.97
    this.pitch = 0.37
    this.drag = undefined
  }
  private trace(x: number, y: number) {
    const b = this.canvas.getBoundingClientRect()
    this.cursor.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.view)
    return this.cursor.intersectObjects(this.group.children, true).find((h) => h.object.userData.index >= 0)
  }
  face(x: number, y: number) {
    const hit = this.trace(x, y)
    if (!hit?.face) return
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    if (Math.abs(n.y) >= Math.max(Math.abs(n.x), Math.abs(n.z))) return n.y > 0 ? 1 : 5
    if (Math.abs(n.x) > Math.abs(n.z)) return n.x > 0 ? 3 : 2
    return n.z > 0 ? 0 : 4
  }
  private mount(parts: Piece[], selected: number, combat: boolean, ghost?: Piece) {
    this.group.clear()
    this.border.visible = false
    const team = parts.slice().reverse().find((p) => p.kind === 'tag')?.team ?? parts.find((p) => p.team)?.team
    const append = (p: Piece, i: number) => {
      const model = prop(p.kind, p.team ?? team, combat && p.kind === 'van')
      model.position.copy(p.at)
      model.quaternion.copy(p.rot)
      model.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.userData.index = i
        if (i < 0) o.material = this.glass
      })
      this.group.add(model)
      if (i > 0 && i === selected && !ghost) {
        const half = specs[p.kind].size.clone().multiplyScalar(0.5)
        model.updateMatrix()
        this.border.box.set(half.clone().negate(), half).applyMatrix4(model.matrix).expandByScalar(0.035)
        this.border.visible = true
      }
    }
    parts.forEach(append)
    if (ghost) append(ghost, -1)
    this.group.updateMatrixWorld(true)
    this.frame.setFromObject(this.group)
  }
  show(parts: Piece[], selected: number, combat: boolean, ghost?: Piece) {
    this.shown = parts
    this.selected = selected
    this.combat = combat
    this.ghost = ghost
    this.mount(parts, selected, combat, ghost)
    this.render()
  }
  thumbnail(parts: Piece[], key?: string) {
    const out = document.createElement('canvas')
    out.width = 200
    out.height = 124
    const ctx = out.getContext('2d')!
    const cached = key && this.cache.get(key)
    if (cached) ctx.drawImage(cached, 0, 0)
    else {
      this.mount(parts, -1, false)
      this.draw(out.width, out.height, 0.91, 0.35, 1)
      ctx.drawImage(this.canvas, 0, 0)
      if (key) this.cache.set(key, out)
      this.mount(this.shown, this.selected, this.combat, this.ghost)
    }
    return out
  }
  private render() {
    const ratio = Math.min(devicePixelRatio, 1.65)
    const w = Math.round(this.canvas.clientWidth * ratio), h = Math.round(this.canvas.clientHeight * ratio)
    if (w && h) this.draw(w, h, this.yaw, this.pitch, this.zoom)
  }
  private draw(w: number, h: number, yaw: number, pitch: number, zoom: number) {
    const r = this.renderer, view = this.view
    if (this.canvas.width !== w || this.canvas.height !== h) r.setSize(w, h, false)
    const at = this.frame.getCenter(v())
    view.position.setFromSphericalCoords(70, Math.PI / 2 - pitch, yaw + Math.PI).add(at)
    view.lookAt(at)
    view.updateMatrixWorld()
    const projected = new T.Box3()
    this.group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      const m = view.matrixWorldInverse.clone().multiply(o.matrixWorld)
      projected.union(o.geometry.boundingBox.clone().applyMatrix4(m))
    })
    const size = projected.getSize(v()), mid = projected.getCenter(v())
    const radius = Math.max(0.5, size.y, size.x * h / w) * 0.59 / zoom
    view.left = mid.x - radius * w / h
    view.right = mid.x + radius * w / h
    view.top = mid.y + radius
    view.bottom = mid.y - radius
    view.updateProjectionMatrix()
    r.render(this.scene, view)
  }
}
