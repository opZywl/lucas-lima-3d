import type { Clip } from './clip.ts'
import type { Rig } from './rig.ts'

export class Puppet {
  readonly rig: Rig
  readonly q: Float32Array
  readonly size: Float32Array
  readonly root = new Float32Array(4)
  readonly #head: number
  #wq: Float32Array
  #wp: Float32Array
  #ws: Float32Array

  constructor(rig: Rig) {
    this.rig = rig
    this.#head = rig.index('head')
    this.q = new Float32Array(rig.count * 4)
    this.size = new Float32Array(rig.count).fill(1)
    this.#wq = new Float32Array(rig.count * 4)
    this.#wp = new Float32Array(rig.count * 3)
    this.#ws = new Float32Array(rig.count).fill(1)
  }

  play(clip: Clip, phase: number, weight = 1) {
    const { data, stride, frames, loop } = clip
    const { q, root } = this
    let at = loop ? (phase - Math.floor(phase)) * frames : Math.min(0.99999, Math.max(0, phase)) * (frames - 1)
    const f = Math.floor(at)
    at -= f
    const a = f * stride
    const b = (loop ? (f + 1) % frames : Math.min(f + 1, frames - 1)) * stride
    const u = 1 - at
    if (weight >= 1) {
      for (let i = 0; i < 4; i++) root[i] = data[a + i] * u + data[b + i] * at
      for (let i = 0, n = q.length; i < n; i++) q[i] = data[a + 4 + i] * u + data[b + 4 + i] * at
      return
    }
    const keep = 1 - weight
    for (let i = 0; i < 4; i++) root[i] = root[i] * keep + (data[a + i] * u + data[b + i] * at) * weight
    for (let i = 0, n = q.length; i < n; i += 4) {
      const x = data[a + 4 + i] * u + data[b + 4 + i] * at
      const y = data[a + 5 + i] * u + data[b + 5 + i] * at
      const z = data[a + 6 + i] * u + data[b + 6 + i] * at
      const w = data[a + 7 + i] * u + data[b + 7 + i] * at
      const s = q[i] * x + q[i + 1] * y + q[i + 2] * z + q[i + 3] * w < 0 ? -weight : weight
      q[i] = q[i] * keep + x * s
      q[i + 1] = q[i + 1] * keep + y * s
      q[i + 2] = q[i + 2] * keep + z * s
      q[i + 3] = q[i + 3] * keep + w * s
    }
  }

  save(out: Float32Array) {
    out.set(this.root, 0)
    out.set(this.q, 4)
  }

  mix(from: Float32Array, weight: number) {
    const { q, root } = this
    const keep = 1 - weight
    for (let i = 0; i < 4; i++) root[i] = root[i] * keep + from[i] * weight
    for (let i = 0, n = q.length; i < n; i += 4) {
      const x = from[4 + i]
      const y = from[5 + i]
      const z = from[6 + i]
      const w = from[7 + i]
      const s = q[i] * x + q[i + 1] * y + q[i + 2] * z + q[i + 3] * w < 0 ? -weight : weight
      q[i] = q[i] * keep + x * s
      q[i + 1] = q[i + 1] * keep + y * s
      q[i + 2] = q[i + 2] * keep + z * s
      q[i + 3] = q[i + 3] * keep + w * s
    }
  }

  turn(bone: number, x: number, y: number, z: number) {
    if (bone < 0) return
    const { q } = this
    const i = bone * 4
    const hx = x * 0.5
    const hy = y * 0.5
    const hz = z * 0.5
    const n = 1 / Math.sqrt(1 + hx * hx + hy * hy + hz * hz)
    const ax = hx * n
    const ay = hy * n
    const az = hz * n
    const bx = q[i]
    const by = q[i + 1]
    const bz = q[i + 2]
    const bw = q[i + 3]
    q[i] = n * bx + ax * bw + ay * bz - az * by
    q[i + 1] = n * by - ax * bz + ay * bw + az * bx
    q[i + 2] = n * bz + ax * by - ay * bx + az * bw
    q[i + 3] = n * bw - ax * bx - ay * by - az * bz
  }

  solve(out: Float32Array, offset: number) {
    const { rig, q, size, root } = this
    const wq = this.#wq
    const wp = this.#wp
    const ws = this.#ws
    const head = this.#head
    const { parents, offsets, joints, count } = rig
    for (let b = 0; b < count; b++) {
      const i = b * 4
      const j = b * 3
      let x = q[i]
      let y = q[i + 1]
      let z = q[i + 2]
      let w = q[i + 3]
      const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
      x *= n
      y *= n
      z *= n
      w *= n
      const p = parents[b]
      const grown = p < 0 ? 1 : ws[p]
      const longer = (b === head ? 1 + root[3] : 1) * grown
      const ox = offsets[j] * longer
      const oy = offsets[j + 1] * longer
      const oz = offsets[j + 2] * longer
      let px: number
      let py: number
      let pz: number
      if (p < 0) {
        px = ox + root[0]
        py = oy + root[1]
        pz = oz + root[2]
      } else {
        const k = p * 4
        const ax = wq[k]
        const ay = wq[k + 1]
        const az = wq[k + 2]
        const aw = wq[k + 3]
        const tx = 2 * (ay * oz - az * oy)
        const ty = 2 * (az * ox - ax * oz)
        const tz = 2 * (ax * oy - ay * ox)
        px = wp[p * 3] + ox + aw * tx + ay * tz - az * ty
        py = wp[p * 3 + 1] + oy + aw * ty + az * tx - ax * tz
        pz = wp[p * 3 + 2] + oz + aw * tz + ax * ty - ay * tx
        const rx = aw * x + ax * w + ay * z - az * y
        const ry = aw * y - ax * z + ay * w + az * x
        const rz = aw * z + ax * y - ay * x + az * w
        const rw = aw * w - ax * x - ay * y - az * z
        x = rx
        y = ry
        z = rz
        w = rw
      }
      wq[i] = x
      wq[i + 1] = y
      wq[i + 2] = z
      wq[i + 3] = w
      wp[j] = px
      wp[j + 1] = py
      wp[j + 2] = pz
      const s = (ws[b] = size[b] * grown)
      const m00 = (1 - 2 * (y * y + z * z)) * s
      const m01 = 2 * (x * y - w * z) * s
      const m02 = 2 * (x * z + w * y) * s
      const m10 = 2 * (x * y + w * z) * s
      const m11 = (1 - 2 * (x * x + z * z)) * s
      const m12 = 2 * (y * z - w * x) * s
      const m20 = 2 * (x * z - w * y) * s
      const m21 = 2 * (y * z + w * x) * s
      const m22 = (1 - 2 * (x * x + y * y)) * s
      const jx = joints[j]
      const jy = joints[j + 1]
      const jz = joints[j + 2]
      const o = offset + b * 12
      out[o] = m00
      out[o + 1] = m01
      out[o + 2] = m02
      out[o + 3] = px - m00 * jx - m01 * jy - m02 * jz
      out[o + 4] = m10
      out[o + 5] = m11
      out[o + 6] = m12
      out[o + 7] = py - m10 * jx - m11 * jy - m12 * jz
      out[o + 8] = m20
      out[o + 9] = m21
      out[o + 10] = m22
      out[o + 11] = pz - m20 * jx - m21 * jy - m22 * jz
    }
  }

  spot(bone: number, out: Float32Array | number[]) {
    out[0] = this.#wp[bone * 3]
    out[1] = this.#wp[bone * 3 + 1]
    out[2] = this.#wp[bone * 3 + 2]
  }
}
