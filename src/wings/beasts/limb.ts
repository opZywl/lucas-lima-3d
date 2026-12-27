import type { Puppet } from '../../life/skin/puppet.ts'
import { rotate } from '../math.ts'

type Triple = readonly [number, number, number] | readonly number[]

export const twine = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array | number[], k: number) => {
  const ax = a[i]
  const ay = a[i + 1]
  const az = a[i + 2]
  const aw = a[i + 3]
  const bx = b[j]
  const by = b[j + 1]
  const bz = b[j + 2]
  const bw = b[j + 3]
  out[k] = aw * bx + ax * bw + ay * bz - az * by
  out[k + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[k + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[k + 3] = aw * bw - ax * bx - ay * by - az * bz
}

export const undone = (a: ArrayLike<number>, i: number, out: Float32Array | number[], k = 0) => {
  out[k] = -a[i]
  out[k + 1] = -a[i + 1]
  out[k + 2] = -a[i + 2]
  out[k + 3] = a[i + 3]
}

export function blend(q: Float32Array | number[], i: number, x: number, y: number, z: number, w: number, share: number) {
  const s = q[i] * x + q[i + 1] * y + q[i + 2] * z + q[i + 3] * w < 0 ? -share : share
  const keep = 1 - share
  const ax = q[i] * keep + x * s
  const ay = q[i + 1] * keep + y * s
  const az = q[i + 2] * keep + z * s
  const aw = q[i + 3] * keep + w * s
  const n = 1 / Math.sqrt(ax * ax + ay * ay + az * az + aw * aw)
  q[i] = ax * n
  q[i + 1] = ay * n
  q[i + 2] = az * n
  q[i + 3] = aw * n
}

const m = new Float64Array(9)
const r = new Float64Array(9)

function basis(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Float64Array) {
  const n = Math.hypot(x, y, z) || 1
  x /= n
  y /= n
  z /= n
  const d = nx * x + ny * y + nz * z
  nx -= d * x
  ny -= d * y
  nz -= d * z
  const k = Math.hypot(nx, ny, nz) || 1
  nx /= k
  ny /= k
  nz /= k
  out[0] = x
  out[1] = y
  out[2] = z
  out[3] = nx
  out[4] = ny
  out[5] = nz
  out[6] = y * nz - z * ny
  out[7] = z * nx - x * nz
  out[8] = x * ny - y * nx
}

function between(from: Float64Array, to: Float64Array, out: Float32Array) {
  const at = (i: number, j: number) => to[i] * from[j] + to[3 + i] * from[3 + j] + to[6 + i] * from[6 + j]
  const a = at(0, 0)
  const b = at(1, 1)
  const c = at(2, 2)
  const t = a + b + c
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    out[3] = s / 4
    out[0] = (at(2, 1) - at(1, 2)) / s
    out[1] = (at(0, 2) - at(2, 0)) / s
    out[2] = (at(1, 0) - at(0, 1)) / s
  } else if (a > b && a > c) {
    const s = Math.sqrt(1 + a - b - c) * 2
    out[3] = (at(2, 1) - at(1, 2)) / s
    out[0] = s / 4
    out[1] = (at(0, 1) + at(1, 0)) / s
    out[2] = (at(0, 2) + at(2, 0)) / s
  } else if (b > c) {
    const s = Math.sqrt(1 + b - a - c) * 2
    out[3] = (at(0, 2) - at(2, 0)) / s
    out[0] = (at(0, 1) + at(1, 0)) / s
    out[1] = s / 4
    out[2] = (at(1, 2) + at(2, 1)) / s
  } else {
    const s = Math.sqrt(1 + c - a - b) * 2
    out[3] = (at(1, 0) - at(0, 1)) / s
    out[0] = (at(0, 2) + at(2, 0)) / s
    out[1] = (at(1, 2) + at(2, 1)) / s
    out[2] = s / 4
  }
}

export class Limb {
  readonly upper: number
  readonly lower: number
  #a: Triple
  #b: Triple
  #normal: Triple
  #la: number
  #lb: number
  #first = new Float32Array(4)
  #second = new Float32Array(4)
  #own = new Float32Array(4)
  #hold = new Float32Array(4)
  #to = new Float32Array(3)

  constructor(upper: number, lower: number, a: Triple, b: Triple, normal: Triple) {
    this.upper = upper
    this.lower = lower
    this.#a = a
    this.#b = b
    this.#normal = normal
    this.#la = Math.hypot(a[0], a[1], a[2])
    this.#lb = Math.hypot(b[0], b[1], b[2])
  }

  reach(puppet: Puppet, x: number, y: number, z: number, px: number, py: number, pz: number, share: number, hold?: ArrayLike<number>) {
    const la = this.#la
    const lb = this.#lb
    const to = this.#to
    if (hold) {
      undone(hold, 0, this.#hold)
      rotate(this.#hold, 0, x, y, z, to, 0)
      x = to[0]
      y = to[1]
      z = to[2]
      rotate(this.#hold, 0, px, py, pz, to, 0)
      px = to[0]
      py = to[1]
      pz = to[2]
    }
    const far = Math.hypot(x, y, z) || 1e-6
    const d = Math.min((la + lb) * 0.995, Math.max(Math.abs(la - lb) * 1.02 + 1e-4, far))
    const tx = x / far
    const ty = y / far
    const tz = z / far
    const lean = px * tx + py * ty + pz * tz
    px -= lean * tx
    py -= lean * ty
    pz -= lean * tz
    const size = Math.hypot(px, py, pz) || 1
    px /= size
    py /= size
    pz /= size
    const along = (la * la - lb * lb + d * d) / (2 * d)
    const high = Math.sqrt(Math.max(0, la * la - along * along))
    const ex = tx * along + px * high
    const ey = ty * along + py * high
    const ez = tz * along + pz * high
    const nx = ty * pz - tz * py
    const ny = tz * px - tx * pz
    const nz = tx * py - ty * px
    const a = this.#a
    const b = this.#b
    const n = this.#normal
    basis(a[0], a[1], a[2], n[0], n[1], n[2], m)
    basis(ex, ey, ez, nx, ny, nz, r)
    between(m, r, this.#first)
    basis(b[0], b[1], b[2], n[0], n[1], n[2], m)
    basis(tx * d - ex, ty * d - ey, tz * d - ez, nx, ny, nz, r)
    between(m, r, this.#second)
    undone(this.#first, 0, this.#hold)
    twine(this.#hold, 0, this.#second, 0, this.#own, 0)
    const { q } = puppet
    blend(q, this.upper * 4, this.#first[0], this.#first[1], this.#first[2], this.#first[3], share)
    blend(q, this.lower * 4, this.#own[0], this.#own[1], this.#own[2], this.#own[3], share)
  }
}
