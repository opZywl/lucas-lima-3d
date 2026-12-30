import { HEAD, type Heap } from './heap.ts'
import type { Model } from './pack.ts'

const REACH = 8
export const RIP = 4

export class Puppet {
  readonly kind: string
  readonly model: Model
  readonly pose: Float32Array
  readonly start: number
  readonly size: number
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  scale = 1
  fill = 0.6
  gust = 0.1
  burn = 0
  rip = 0
  lamp = 1
  shade = true
  sheer = false
  line = -1e4
  slopeX = 0
  slopeZ = 0
  stale = true
  held = false
  q0 = 0
  q1 = 0
  q2 = 0
  q3 = 1
  #heap: Heap
  #coat: number
  #names: Map<string, number>

  constructor(heap: Heap, kind: string, model: Model, coat: number) {
    this.kind = kind
    this.model = model
    this.#heap = heap
    this.#coat = coat
    this.size = HEAD + model.bones.length * 3
    this.start = heap.take(this.size)
    this.pose = new Float32Array(model.bones.length * REACH)
    this.#names = namesOf(model)
    this.rest()
  }

  bone(name: string) {
    return (this.#names.get(name) ?? 0) * REACH
  }

  has(name: string) {
    return this.#names.has(name)
  }

  rest() {
    this.pose.fill(0)
    for (let i = 6; i < this.pose.length; i += REACH) this.pose[i] = 1
    this.stale = true
  }

  turn(bone: number, pitch: number, yaw = 0, roll = 0) {
    const { pose } = this
    pose[bone] = pitch
    pose[bone + 1] = yaw
    pose[bone + 2] = roll
    this.stale = true
  }

  shift(bone: number, x: number, y: number, z: number) {
    const { pose } = this
    pose[bone + 3] = x
    pose[bone + 4] = y
    pose[bone + 5] = z
    this.stale = true
  }

  swell(bone: number, k: number) {
    this.pose[bone + 6] = k
    this.stale = true
  }

  at(x: number, y: number, z: number, yaw = this.yaw, pitch = 0, roll = 0) {
    this.x = x
    this.y = y
    this.z = z
    this.yaw = yaw
    this.pitch = pitch
    this.roll = roll
    this.held = false
  }

  set coat(value: number) {
    this.#coat = value
  }

  bind(x: number, y: number, z: number, w: number) {
    this.held = true
    this.q0 = x
    this.q1 = y
    this.q2 = z
    this.q3 = w
  }

  aim() {
    if (this.held) return
    const c1 = Math.cos(this.pitch / 2)
    const c2 = Math.cos(this.yaw / 2)
    const c3 = Math.cos(this.roll / 2)
    const s1 = Math.sin(this.pitch / 2)
    const s2 = Math.sin(this.yaw / 2)
    const s3 = Math.sin(this.roll / 2)
    this.q0 = s1 * c2 * c3 + c1 * s2 * s3
    this.q1 = c1 * s2 * c3 - s1 * c2 * s3
    this.q2 = c1 * c2 * s3 - s1 * s2 * c3
    this.q3 = c1 * c2 * c3 + s1 * s2 * s3
  }

  point(x: number, y: number, z: number, out: { x: number; y: number; z: number }) {
    const { q0, q1, q2, q3, scale } = this
    const tx = 2 * (q1 * z - q2 * y)
    const ty = 2 * (q2 * x - q0 * z)
    const tz = 2 * (q0 * y - q1 * x)
    out.x = this.x + (x + q3 * tx + q1 * tz - q2 * ty) * scale
    out.y = this.y + (y + q3 * ty + q2 * tx - q0 * tz) * scale
    out.z = this.z + (z + q3 * tz + q0 * ty - q1 * tx) * scale
    return out
  }

  follow(bone: number, x: number, y: number, z: number, out: { x: number; y: number; z: number }) {
    const { data } = this.#heap
    const m = (this.start + HEAD + (bone / REACH) * 3) * 4
    return this.point(data[m] * x + data[m + 1] * y + data[m + 2] * z + data[m + 3], data[m + 4] * x + data[m + 5] * y + data[m + 6] * z + data[m + 7], data[m + 8] * x + data[m + 9] * y + data[m + 10] * z + data[m + 11], out)
  }

  write() {
    if (this.start < 0) return
    const { data } = this.#heap
    const o = this.start * 4
    data[o] = this.x
    data[o + 1] = this.y
    data[o + 2] = this.z
    data[o + 3] = this.shade ? this.scale : -this.scale
    data[o + 4] = this.q0
    data[o + 5] = this.q1
    data[o + 6] = this.q2
    data[o + 7] = this.q3
    data[o + 8] = this.fill
    data[o + 9] = this.gust
    data[o + 10] = this.sheer ? -1 : this.burn + RIP * Math.round(this.rip * 100)
    data[o + 11] = this.lamp
    data[o + 12] = this.#coat
    data[o + 13] = this.line
    data[o + 14] = this.slopeX
    data[o + 15] = this.slopeZ
    if (this.stale) this.#limbs()
  }

  #limbs() {
    this.stale = false
    const { data } = this.#heap
    const { pose, model } = this
    const base = (this.start + HEAD) * 4
    const { bones } = model
    for (let i = 0; i < bones.length; i++) {
      const [, parent, px, py, pz] = bones[i]
      const p = i * REACH
      const o = base + i * 12
      const rx = pose[p]
      const ry = pose[p + 1]
      const rz = pose[p + 2]
      const k = pose[p + 6]
      const tx = pose[p + 3]
      const ty = pose[p + 4]
      const tz = pose[p + 5]
      let a = k
      let b = 0
      let c = 0
      let d = 0
      let e = k
      let f = 0
      let g = 0
      let h = 0
      let l = k
      if (rx !== 0 || ry !== 0 || rz !== 0) {
        const cx = Math.cos(rx)
        const sx = Math.sin(rx)
        const cy = Math.cos(ry)
        const sy = Math.sin(ry)
        const cz = Math.cos(rz)
        const sz = Math.sin(rz)
        a = (cy * cz + sy * sx * sz) * k
        b = (sy * sx * cz - cy * sz) * k
        c = sy * cx * k
        d = cx * sz * k
        e = cx * cz * k
        f = -sx * k
        g = (cy * sx * sz - sy * cz) * k
        h = (sy * sz + cy * sx * cz) * k
        l = cy * cx * k
      }
      const x = px + tx - (a * px + b * py + c * pz)
      const y = py + ty - (d * px + e * py + f * pz)
      const z = pz + tz - (g * px + h * py + l * pz)
      if (parent < 0) {
        data[o] = a
        data[o + 1] = b
        data[o + 2] = c
        data[o + 3] = x
        data[o + 4] = d
        data[o + 5] = e
        data[o + 6] = f
        data[o + 7] = y
        data[o + 8] = g
        data[o + 9] = h
        data[o + 10] = l
        data[o + 11] = z
        continue
      }
      const m = base + parent * 12
      for (let r = 0; r < 3; r++) {
        const m0 = data[m + r * 4]
        const m1 = data[m + r * 4 + 1]
        const m2 = data[m + r * 4 + 2]
        data[o + r * 4] = m0 * a + m1 * d + m2 * g
        data[o + r * 4 + 1] = m0 * b + m1 * e + m2 * h
        data[o + r * 4 + 2] = m0 * c + m1 * f + m2 * l
        data[o + r * 4 + 3] = m0 * x + m1 * y + m2 * z + data[m + r * 4 + 3]
      }
    }
  }

  free() {
    this.#heap.give(this.start, this.size)
  }
}

const known = new WeakMap<Model, Map<string, number>>()

function namesOf(model: Model) {
  let names = known.get(model)
  if (!names) known.set(model, (names = new Map(model.bones.map(([name], i) => [name, i]))))
  return names
}
