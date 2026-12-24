import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { v } from './items.ts'
import skyUrl from '../assets/sky.webp'
import asphaltUrl from '../assets/asphalt.webp'
import wallUrl from '../assets/concrete.webp'
import rustUrl from '../assets/rust.webp'
import hippoUrl from '../assets/hippo.webp'

export type Obj = T.Object3D
export type Paint = number | T.Material
export const black = 0x171b22,
  iron = 0x333c43,
  steel = 0x778992,
  silver = 0xc9d1ca,
  ivory = 0xfff4d8,
  gold = 0xffbb0a,
  red = 0xef391c,
  rubber = 0x1f2221,
  glass = 0x2a5163,
  blue = 0x0573c9,
  tan = 0xb7824e
const shared = new Map<number, T.Material>()
const geometry = new Map<string, T.BufferGeometry>()
const tags = new Map<string, T.Material>()
const textureLoader = new T.TextureLoader()
let wall: T.Texture, rust: T.Texture, road: T.Texture, poster: T.MeshBasicMaterial
export async function textures() {
  const res = await Promise.all(
    [skyUrl, asphaltUrl, wallUrl, rustUrl, hippoUrl].map((url) => textureLoader.loadAsync(url))
  )
  for (const map of res) {
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
  }
  road = res[1]
  wall = res[2]
  rust = res[3]
  poster = new T.MeshBasicMaterial({ map: res[4] })
  res[0].mapping = T.EquirectangularReflectionMapping
  res[0].wrapT = T.ClampToEdgeWrapping
  return res[0]
}
const painted = new Map<string, T.Material>()
export function surface(type: 'wall' | 'road' | 'rust', color: number, x = 1, y = 1) {
  const key = [type, color, x, y].join('-')
  if (!painted.has(key)) {
    const map = { wall, road, rust }[type].clone()
    map.repeat.set(x, y)
    map.needsUpdate = true
    painted.set(key, new T.MeshLambertMaterial({ color, map }))
  }
  return painted.get(key)!
}
export function solid(p: Paint) {
  if (typeof p !== 'number') return p
  if (!shared.has(p)) shared.set(p, new T.MeshLambertMaterial({ color: p }))
  return shared.get(p)!
}
export function group(parent?: Obj, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent?.add(o)
  return o
}
function shape(
  parent: Obj,
  key: string,
  make: () => T.BufferGeometry,
  p: Paint,
  x: number,
  y: number,
  z: number
) {
  if (!geometry.has(key)) geometry.set(key, make())
  const o = new T.Mesh(geometry.get(key)!, solid(p))
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  parent.add(o)
  return o
}
export function box(g: Obj, w: number, h: number, d: number, p: Paint, x = 0, y = 0, z = 0) {
  const o = shape(g, 'b', () => new T.BoxGeometry(1, 1, 1), p, x, y, z)
  o.scale.set(w, h, d)
  return o
}
export function cyl(g: Obj, rt: number, rb: number, h: number, p: Paint, x = 0, y = 0, z = 0, n = 16) {
  const o = shape(g, 'c' + n + ':' + rt / rb, () => new T.CylinderGeometry(rt / rb, 1, 1, n), p, x, y, z)
  o.scale.set(rb, h, rb)
  return o
}
export function sphere(g: Obj, w: number, h: number, d: number, p: Paint, x = 0, y = 0, z = 0, n = 12) {
  const o = shape(g, 'o' + n, () => new T.SphereGeometry(0.5, n, Math.max(4, n / 1.5)), p, x, y, z)
  o.scale.set(w, h, d)
  return o
}
export function dot(g: Obj, r: number, p: Paint, x: number, y: number, z: number) {
  return sphere(g, r, r, r, p, x, y, z, 8)
}
export function beam(g: Obj, from: T.Vector3, to: T.Vector3, radius: number, p: Paint, n = 8) {
  const center = from.clone().lerp(to, 0.5)
  const o = cyl(g, radius, radius, from.distanceTo(to), p, center.x, center.y, center.z, n)
  o.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize())
  return o
}
export function line(g: Obj, a: number[], b: number[], r: number, p: Paint) {
  return beam(g, v(...a), v(...b), r, p)
}
// Ordinary typesetting for diegetic shop fronts, machine labels and road markings.
export function print(text: string, fg: string, bg: string, ratio: number) {
  const key = [text, fg, bg, ratio.toFixed(2)].join('|')
  if (!tags.has(key)) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(96, Math.min(Math.round(134 * ratio), 1280))
    canvas.height = 148
    const ctx = canvas.getContext('2d')!
    if (bg) {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '108px Smiley,"Microsoft YaHei",sans-serif'
    ctx.fillStyle = fg
    ctx.strokeStyle = fg
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.strokeText(text, canvas.width / 2, canvas.height * 0.53, canvas.width * 0.93)
    ctx.fillText(text, canvas.width / 2, canvas.height * 0.53, canvas.width * 0.93)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    tags.set(
      key,
      new T.MeshBasicMaterial({ map, alphaTest: 0.28, polygonOffset: true, polygonOffsetFactor: -1 })
    )
  }
  return tags.get(key)!
}
export function label(
  g: Obj,
  text: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  fg = '#fff',
  bg = '',
  yaw = 0
) {
  const o = shape(g, 'l', () => new T.PlaneGeometry(1, 1), print(text, fg, bg, w / h), x, y, z)
  o.castShadow = false
  o.scale.set(w, h, 1)
  o.rotation.y = yaw
  return o
}
// Curved labels keep the type on the surface even when the object is seen edge on.
export function band(
  g: Obj,
  text: string,
  radius: number,
  y: number,
  width: number,
  height: number,
  fg: string,
  bg = '',
  yaw = 0
) {
  const arc = width / radius
  const mesh = shape(
    g,
    'band' + arc,
    () => new T.CylinderGeometry(1, 1, 1, 18, 1, true, -arc * 0.5, arc),
    print(text, fg, bg, width / height),
    0,
    y,
    0
  )
  mesh.scale.set(radius, height, radius)
  mesh.rotation.y = yaw
  mesh.castShadow = false
  return mesh
}
export function stripes(
  g: Obj,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  color: Paint = gold,
  n = 6
) {
  box(g, w, h, 0.025, black, x, y, z)
  for (let i = 0; i < n; i++) {
    const o = box(g, (w / n) * 0.46, h * 1.03, 0.029, color, x - w * 0.5 + ((i + 0.5) * w) / n, y, z + 0.008)
    o.rotation.z = -0.35
  }
}
const mergedMaterial = new T.MeshLambertMaterial({ vertexColors: true })
// Bake untextured pieces into one vertex-coloured mesh. Moving modules stay independent.
export function bake(g: T.Group, shadows = true) {
  g.updateWorldMatrix(true, true)
  const inv = g.matrixWorld.clone().invert()
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  g.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const src = obj.geometry as T.BufferGeometry
    const geo = src.index ? src.toNonIndexed() : src.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, obj.matrixWorld))
    let mat = obj.material as T.MeshLambertMaterial
    if (mat.isMeshLambertMaterial && !mat.map && !mat.transparent) {
      if (!geo.hasAttribute('color')) {
        const buf = new Float32Array(geo.getAttribute('position').count * 3)
        for (let i = 0; i < buf.length; i += 3) mat.color.toArray(buf, i)
        geo.setAttribute('color', new T.BufferAttribute(buf, 3))
      }
      mat = mergedMaterial
    }
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(geo)
  })
  g.clear()
  for (const [mat, geos] of batches) {
    const geo = mergeGeometries(geos)
    geo.computeBoundingSphere()
    const obj = new T.Mesh(geo, mat)
    obj.castShadow = shadows && !(mat instanceof T.MeshBasicMaterial)
    obj.receiveShadow = shadows
    obj.matrixAutoUpdate = false
    g.add(obj)
  }
  return g
}
export function stripeRing(g: Obj, r: number, z: number, p: Paint = gold, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n
    box(g, r * 0.25, 0.058, 0.04, p, Math.sin(a) * r, Math.cos(a) * r, z).rotation.z = -a
  }
}
export function pipe(g: Obj, r: number, len: number, p: Paint, x: number, y: number, z: number, n = 16) {
  const o = cyl(g, r, r, len, p, x, y, z, n)
  o.rotation.x = Math.PI / 2
  return o
}
export function dentist(g: Obj) {
  box(g, 3.04, 1.46, 0.041, ivory)
  box(g, 3, 1.41, 0.042, 0x01646b)
  const photo = shape(g, 'l', () => new T.PlaneGeometry(1, 1), poster, -0.881, 0, 0.035)
  photo.scale.set(1.13, 1.31, 1)
  label(g, '河马口腔', 1.72, 0.569, 0.586, 0.275, 0.037, '#fff7ae')
  label(g, '撞掉的牙也能补', 1.63, 0.301, 0.592, -0.269, 0.04, '#fff5d2', '#da3216').rotation.z = 0.043
  for (const s of [-1, 1])
    box(g, 0.467, 0.102, 0.014, 0xe8dbb3, s * 1.378, 0.623, 0.045).rotation.z = -s * 0.6
}
