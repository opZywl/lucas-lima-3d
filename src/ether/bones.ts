import { attitude, rotate } from '../wings/math.ts'

export type BoneRow = [string, number, number, number, number]

export class Bones {
  readonly count: number
  readonly names: string[]
  readonly parents: Int16Array
  readonly joints: Float32Array
  readonly offsets: Float32Array
  readonly q: Float32Array
  readonly wq: Float32Array
  readonly wp: Float32Array
  readonly rows: Float32Array
  readonly #index = new Map<string, number>()

  constructor(data: BoneRow[]) {
    const count = (this.count = data.length)
    this.names = data.map(([name]) => name)
    this.names.forEach((name, i) => this.#index.set(name, i))
    this.parents = Int16Array.from(data, ([, parent]) => parent)
    this.joints = new Float32Array(count * 3)
    this.offsets = new Float32Array(count * 3)
    this.q = new Float32Array(count * 4)
    this.wq = new Float32Array(count * 4)
    this.wp = new Float32Array(count * 3)
    this.rows = new Float32Array(count * 12)
    data.forEach(([, parent, ...at], i) => {
      this.joints.set(at, i * 3)
      const from = parent < 0 ? [0, 0, 0] : data[parent].slice(2)
      for (let k = 0; k < 3; k++) this.offsets[i * 3 + k] = at[k] - (from[k] as number)
    })
    this.rest()
  }

  index(name: string) {
    const found = this.#index.get(name)
    if (found === undefined) throw new Error(`bone ${name}`)
    return found
  }

  rest() {
    for (let i = 0; i < this.q.length; i++) this.q[i] = (i & 3) === 3 ? 1 : 0
  }

  turn(bone: number, pitch: number, yaw = 0, roll = 0) {
    attitude(yaw, pitch, roll, this.q, bone * 4)
  }

  seat(bone: number, x: number, y: number, z: number, q: ArrayLike<number>, at = 0) {
    this.wp[bone * 3] = x
    this.wp[bone * 3 + 1] = y
    this.wp[bone * 3 + 2] = z
    for (let k = 0; k < 4; k++) this.wq[bone * 4 + k] = q[at + k]
  }

  hang(bone: number) {
    const { q, wq, wp, offsets, parents } = this
    const p = parents[bone]
    const a = p * 4
    const b = bone * 4
    const j = bone * 3
    rotate(wq, a, offsets[j], offsets[j + 1], offsets[j + 2], wp, j)
    wp[j] += wp[p * 3]
    wp[j + 1] += wp[p * 3 + 1]
    wp[j + 2] += wp[p * 3 + 2]
    multiply(wq, a, q, b, wq, b)
  }

  spot(bone: number, x: number, y: number, z: number, out: Float32Array | number[], at = 0) {
    const { joints, wq, wp } = this
    const j = bone * 3
    rotate(wq, bone * 4, x - joints[j], y - joints[j + 1], z - joints[j + 2], out, at)
    out[at] += wp[j]
    out[at + 1] += wp[j + 1]
    out[at + 2] += wp[j + 2]
  }

  write() {
    const { count, wq, wp, joints, rows } = this
    for (let b = 0; b < count; b++) {
      const i = b * 4
      const j = b * 3
      const x = wq[i]
      const y = wq[i + 1]
      const z = wq[i + 2]
      const w = wq[i + 3]
      const jx = joints[j]
      const jy = joints[j + 1]
      const jz = joints[j + 2]
      const o = b * 12
      const m00 = 1 - 2 * (y * y + z * z)
      const m01 = 2 * (x * y - w * z)
      const m02 = 2 * (x * z + w * y)
      const m10 = 2 * (x * y + w * z)
      const m11 = 1 - 2 * (x * x + z * z)
      const m12 = 2 * (y * z - w * x)
      const m20 = 2 * (x * z - w * y)
      const m21 = 2 * (y * z + w * x)
      const m22 = 1 - 2 * (x * x + y * y)
      rows[o] = m00
      rows[o + 1] = m01
      rows[o + 2] = m02
      rows[o + 3] = wp[j] - m00 * jx - m01 * jy - m02 * jz
      rows[o + 4] = m10
      rows[o + 5] = m11
      rows[o + 6] = m12
      rows[o + 7] = wp[j + 1] - m10 * jx - m11 * jy - m12 * jz
      rows[o + 8] = m20
      rows[o + 9] = m21
      rows[o + 10] = m22
      rows[o + 11] = wp[j + 2] - m20 * jx - m21 * jy - m22 * jz
    }
  }
}

export function multiply(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array | number[], o: number) {
  const ax = a[i]
  const ay = a[i + 1]
  const az = a[i + 2]
  const aw = a[i + 3]
  const bx = b[j]
  const by = b[j + 1]
  const bz = b[j + 2]
  const bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
