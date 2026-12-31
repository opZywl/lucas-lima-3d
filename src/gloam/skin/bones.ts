import type { Cast } from '../pack.ts'

const PLAIN = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const e = new Float32Array(9)
const l = new Float32Array(9)
const f = new Float32Array(9)
const g = new Float32Array(9)

export function euler(yaw: number, pitch: number, roll: number, out: Float32Array, o = 0) {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const cr = Math.cos(roll)
  const sr = Math.sin(roll)
  out[o] = cy * cr + sy * sp * sr
  out[o + 1] = sy * sp * cr - cy * sr
  out[o + 2] = sy * cp
  out[o + 3] = cp * sr
  out[o + 4] = cp * cr
  out[o + 5] = -sp
  out[o + 6] = cy * sp * sr - sy * cr
  out[o + 7] = sy * sr + cy * sp * cr
  out[o + 8] = cy * cp
}

export function times(a: Float32Array, i: number, b: Float32Array, j: number, out: Float32Array, o: number) {
  for (let r = 0; r < 3; r++) {
    const x = a[i + r * 3]
    const y = a[i + r * 3 + 1]
    const z = a[i + r * 3 + 2]
    out[o + r * 3] = x * b[j] + y * b[j + 3] + z * b[j + 6]
    out[o + r * 3 + 1] = x * b[j + 1] + y * b[j + 4] + z * b[j + 7]
    out[o + r * 3 + 2] = x * b[j + 2] + y * b[j + 5] + z * b[j + 8]
  }
}

function stand(ax: number, ay: number, az: number, bx: number, by: number, bz: number, out: Float32Array) {
  const la = Math.hypot(ax, ay, az) || 1
  ax /= la
  ay /= la
  az /= la
  let nx = ay * bz - az * by
  let ny = az * bx - ax * bz
  let nz = ax * by - ay * bx
  const ln = Math.hypot(nx, ny, nz) || 1
  nx /= ln
  ny /= ln
  nz /= ln
  out[0] = ax
  out[3] = ay
  out[6] = az
  out[1] = nx
  out[4] = ny
  out[7] = nz
  out[2] = ay * nz - az * ny
  out[5] = az * nx - ax * nz
  out[8] = ax * ny - ay * nx
}

export class Bones {
  readonly count: number
  readonly parent: Int16Array
  readonly joint: Float32Array
  readonly turn: Float32Array
  readonly lift: Float32Array
  readonly swell: Float32Array
  readonly r: Float32Array
  readonly p: Float32Array
  readonly #names = new Map<string, number>()
  readonly #frame: Float32Array
  readonly #plain: Uint8Array
  readonly #skip: Uint8Array

  constructor({ bones, frames }: Pick<Cast, 'bones' | 'frames'>) {
    const n = (this.count = bones.length)
    this.parent = new Int16Array(n)
    this.joint = new Float32Array(n * 3)
    this.turn = new Float32Array(n * 3)
    this.lift = new Float32Array(n * 3)
    this.swell = new Float32Array(n).fill(1)
    this.r = new Float32Array(n * 9)
    this.p = new Float32Array(n * 3)
    this.#frame = new Float32Array(n * 9)
    this.#plain = new Uint8Array(n)
    this.#skip = new Uint8Array(n)
    bones.forEach(([name, parent, x, y, z], i) => {
      this.#names.set(name, i)
      this.parent[i] = parent
      this.joint.set([x, y, z], i * 3)
      this.#frame.set(frames[name] ?? PLAIN, i * 9)
      this.#plain[i] = frames[name] ? 0 : 1
    })
  }

  at(name: string) {
    const i = this.#names.get(name)
    if (i === undefined) throw new Error(`no bone ${name}`)
    return i
  }

  has(name: string) {
    return this.#names.has(name)
  }

  skip(i: number) {
    this.#skip[i] = 1
  }

  spin(i: number, yaw: number, pitch: number, roll: number) {
    const o = i * 3
    this.turn[o] = yaw
    this.turn[o + 1] = pitch
    this.turn[o + 2] = roll
  }

  solve(from = 0, to = this.count) {
    for (let i = from; i < to; i++) if (!this.#skip[i]) this.follow(i)
  }

  follow(i: number) {
    const { parent, joint, turn, lift, r, p } = this
    const o = i * 3
    const up = parent[i]
    euler(turn[o], turn[o + 1], turn[o + 2], e)
    let own = e
    if (!this.#plain[i]) {
      const s = this.#frame
      const k = i * 9
      times(s, k, e, 0, l, 0)
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) f[a * 3 + b] = l[a * 3] * s[k + b * 3] + l[a * 3 + 1] * s[k + b * 3 + 1] + l[a * 3 + 2] * s[k + b * 3 + 2]
      own = f
    }
    if (up < 0) {
      for (let k = 0; k < 9; k++) r[i * 9 + k] = own[k]
      for (let k = 0; k < 3; k++) p[o + k] = joint[o + k] + lift[o + k]
      return
    }
    times(r, up * 9, own, 0, r, i * 9)
    this.carry(up, joint[o] + lift[o], joint[o + 1] + lift[o + 1], joint[o + 2] + lift[o + 2], p, o)
  }

  carry(i: number, x: number, y: number, z: number, out: Float32Array | number[], o = 0) {
    const { r, p, joint, swell } = this
    const k = i * 9
    const j = i * 3
    const s = swell[i]
    const dx = (x - joint[j]) * s
    const dy = (y - joint[j + 1]) * s
    const dz = (z - joint[j + 2]) * s
    out[o] = r[k] * dx + r[k + 1] * dy + r[k + 2] * dz + p[j]
    out[o + 1] = r[k + 3] * dx + r[k + 4] * dy + r[k + 5] * dz + p[j + 1]
    out[o + 2] = r[k + 6] * dx + r[k + 7] * dy + r[k + 8] * dz + p[j + 2]
  }

  way(i: number, x: number, y: number, z: number, out: Float32Array | number[], o = 0) {
    const { r } = this
    const k = i * 9
    out[o] = r[k] * x + r[k + 1] * y + r[k + 2] * z
    out[o + 1] = r[k + 3] * x + r[k + 4] * y + r[k + 5] * z
    out[o + 2] = r[k + 6] * x + r[k + 7] * y + r[k + 8] * z
  }

  back(i: number, x: number, y: number, z: number, out: Float32Array | number[], o = 0) {
    const { r } = this
    const k = i * 9
    out[o] = r[k] * x + r[k + 3] * y + r[k + 6] * z
    out[o + 1] = r[k + 1] * x + r[k + 4] * y + r[k + 7] * z
    out[o + 2] = r[k + 2] * x + r[k + 5] * y + r[k + 8] * z
  }

  point(i: number, px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number) {
    stand(ax, ay, az, bx, by, bz, f)
    stand(cx, cy, cz, dx, dy, dz, g)
    const { r, p } = this
    const o = i * 9
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) r[o + a * 3 + b] = g[a * 3] * f[b * 3] + g[a * 3 + 1] * f[b * 3 + 1] + g[a * 3 + 2] * f[b * 3 + 2]
    p[i * 3] = px
    p[i * 3 + 1] = py
    p[i * 3 + 2] = pz
  }

  write(out: Float32Array, at = 0) {
    const { r, p, joint, swell } = this
    for (let i = 0; i < this.count; i++) {
      const k = i * 9
      const j = i * 3
      const s = swell[i]
      const x = joint[j]
      const y = joint[j + 1]
      const z = joint[j + 2]
      for (let a = 0; a < 3; a++) {
        const o = at + i * 12 + a * 4
        const m0 = r[k + a * 3] * s
        const m1 = r[k + a * 3 + 1] * s
        const m2 = r[k + a * 3 + 2] * s
        out[o] = m0
        out[o + 1] = m1
        out[o + 2] = m2
        out[o + 3] = p[j + a] - m0 * x - m1 * y - m2 * z
      }
    }
  }
}
