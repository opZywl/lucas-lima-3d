import type { Puppet } from '../../../life/skin/puppet.ts'
import { clamp, rotate } from '../../math.ts'
import { blend, twine } from '../limb.ts'

const first = new Float32Array(4)
const second = new Float32Array(4)
const turn = new Float32Array(4)
const own = new Float32Array(4)
const low = new Float32Array(3)
const end = new Float32Array(3)

export class Prop {
  readonly upper: number
  readonly lower: number
  #a: readonly number[]
  #b: readonly number[]
  #la: number
  #lb: number

  constructor(upper: number, lower: number, a: readonly number[], b: readonly number[]) {
    this.upper = upper
    this.lower = lower
    this.#a = a
    this.#b = b
    this.#la = Math.hypot(a[0], a[1], a[2])
    this.#lb = Math.hypot(b[0], b[1], b[2])
  }

  reach({ q }: Puppet, x: number, y: number, z: number, share: number) {
    const a = this.#a
    const la = this.#la
    const lb = this.#lb
    const i = this.upper * 4
    const j = this.lower * 4
    for (let k = 0; k < 4; k++) {
      first[k] = q[i + k]
      second[k] = q[j + k]
    }
    rotate(second, 0, this.#b[0], this.#b[1], this.#b[2], low, 0)
    const far = clamp(Math.hypot(x, y, z), Math.abs(la - lb) * 1.05, (la + lb) * 0.995)
    const bent = Math.acos(clamp((a[0] * low[0] + a[1] * low[1] + a[2] * low[2]) / (la * lb), -1, 1))
    const want = Math.acos(clamp((far * far - la * la - lb * lb) / (2 * la * lb), -1, 1))
    let nx = a[1] * low[2] - a[2] * low[1]
    let ny = a[2] * low[0] - a[0] * low[2]
    let nz = a[0] * low[1] - a[1] * low[0]
    const size = Math.hypot(nx, ny, nz)
    if (size > 1e-6) {
      const s = Math.sin((want - bent) / 2) / size
      turn[0] = nx * s
      turn[1] = ny * s
      turn[2] = nz * s
      turn[3] = Math.cos((want - bent) / 2)
      twine(turn, 0, second, 0, own, 0)
      second.set(own)
    }
    rotate(second, 0, this.#b[0], this.#b[1], this.#b[2], low, 0)
    rotate(first, 0, a[0] + low[0], a[1] + low[1], a[2] + low[2], end, 0)
    const long = Math.hypot(end[0], end[1], end[2]) || 1
    const reach = Math.hypot(x, y, z) || 1
    nx = (end[1] * z - end[2] * y) / (long * reach)
    ny = (end[2] * x - end[0] * z) / (long * reach)
    nz = (end[0] * y - end[1] * x) / (long * reach)
    const w = 1 + (end[0] * x + end[1] * y + end[2] * z) / (long * reach)
    if (w > 1e-3) {
      const n = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + w * w)
      turn[0] = nx * n
      turn[1] = ny * n
      turn[2] = nz * n
      turn[3] = w * n
      twine(turn, 0, first, 0, own, 0)
      first.set(own)
    }
    blend(q, i, first[0], first[1], first[2], first[3], share)
    blend(q, j, second[0], second[1], second[2], second[3], share)
  }
}
