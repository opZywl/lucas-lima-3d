import { DEG, clamp, type Plan, type Vec } from './plan.ts'

export const LINKS = 8
export const ROWS = 18

const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: number[]) => {
  const size = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / size, a[1] / size, a[2] / size]
}

export type Quat = Float64Array

export const spun = (q: ArrayLike<number>, x: number, y: number, z: number, out: Float64Array | number[]) => {
  const [a, b, c, w] = [q[0], q[1], q[2], q[3]]
  const tx = 2 * (b * z - c * y)
  const ty = 2 * (c * x - a * z)
  const tz = 2 * (a * y - b * x)
  out[0] = x + w * tx + b * tz - c * ty
  out[1] = y + w * ty + c * tx - a * tz
  out[2] = z + w * tz + a * ty - b * tx
  return out
}

export const times = (a: ArrayLike<number>, b: ArrayLike<number>, out: Float64Array | number[]) => {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1]
  const y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0]
  const z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3]
  const w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  out[0] = x
  out[1] = y
  out[2] = z
  out[3] = w
  return out
}

export const about = (axis: ArrayLike<number>, angle: number, out: Float64Array | number[]) => {
  const s = Math.sin(angle / 2)
  out[0] = axis[0] * s
  out[1] = axis[1] * s
  out[2] = axis[2] * s
  out[3] = Math.cos(angle / 2)
  return out
}

const UP = [0, 1, 0]
const SIDE = [1, 0, 0]
const AHEAD = [0, 0, 1]
const [qa, qb, qc, qd] = [new Float64Array(4), new Float64Array(4), new Float64Array(4), new Float64Array(4)]
const way = [0, 0, 0]
const finish = [0, 0, 0]
const seen = [0, 0]

export class Spine {
  readonly rows = new Float32Array((LINKS + 1 + ROWS) * 12)
  readonly spot = new Float64Array(3)
  readonly turn = new Float64Array([0, 0, 0, 1])
  readonly links = new Float64Array(LINKS * 3)
  sag = 0
  readonly rest: Vec
  readonly hinge: Vec
  readonly eyes: { centre: Vec; right: number[]; up: number[]; gaze: number[] }[]
  #root: Vec
  #from: Vec
  #back: number[]
  #still: { p: Float64Array; t: Float64Array }
  #p = new Float64Array(3)
  #t = new Float64Array(3)
  #out = new Float64Array(3)

  constructor(plan: Pick<Plan, 'neck' | 'eye' | 'gaze' | 'hinge'>) {
    const [root, from, into, skull] = plan.neck
    this.#root = root
    this.#from = from
    this.rest = skull
    this.#back = [into[0] - skull[0], into[1] - skull[1], into[2] - skull[2]]
    this.hinge = [skull[0] - plan.hinge[0], skull[1] + plan.hinge[1], skull[2] - plan.hinge[2]]
    this.eyes = [-1, 1].map((side) => {
      const gaze = [-plan.gaze[0] * side, plan.gaze[1], -plan.gaze[2]]
      const right = unit(cross(gaze, UP))
      return { centre: [skull[0] - plan.eye[0] * side, skull[1] + plan.eye[1], skull[2] - plan.eye[2]] as Vec, gaze, right, up: cross(right, gaze) }
    })
    this.spot.set(skull)
    this.#still = { p: new Float64Array(LINKS * 3), t: new Float64Array(LINKS * 3) }
    for (let i = 0; i < LINKS; i++) {
      this.#curve(i / (LINKS - 1))
      this.#still.p.set(this.#p, i * 3)
      this.#still.t.set(this.#t, i * 3)
    }
    this.#put(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1)
    this.solve()
  }

  #curve(t: number) {
    const k = 1 - t
    const back = spun(this.turn, this.#back[0], this.#back[1] - 8 * this.sag, this.#back[2] + 3 * this.sag, this.#out)
    for (let i = 0; i < 3; i++) {
      const a = this.#root[i]
      const b = this.#from[i]
      const d = this.spot[i]
      const c = d + back[i]
      this.#p[i] = k * k * k * a + 3 * k * k * t * b + 3 * k * t * t * c + t * t * t * d
      this.#t[i] = k * k * (b - a) + 2 * k * t * (c - b) + t * t * (d - c)
    }
    const size = Math.hypot(this.#t[0], this.#t[1], this.#t[2])
    for (let i = 0; i < 3; i++) this.#t[i] /= size
  }

  #put(index: number, x: number, y: number, z: number, a: number, b: number, c: number, fx: number, fy: number, fz: number, w: number) {
    const { rows } = this
    const at = index * 12
    const [x2, y2, z2] = [a + a, b + b, c + c]
    const m00 = 1 - (b * y2 + c * z2)
    const m01 = a * y2 - w * z2
    const m02 = a * z2 + w * y2
    const m10 = a * y2 + w * z2
    const m11 = 1 - (a * x2 + c * z2)
    const m12 = b * z2 - w * x2
    const m20 = a * z2 - w * y2
    const m21 = b * z2 + w * x2
    const m22 = 1 - (a * x2 + b * y2)
    rows[at] = m00
    rows[at + 1] = m01
    rows[at + 2] = m02
    rows[at + 3] = x - (m00 * fx + m01 * fy + m02 * fz)
    rows[at + 4] = m10
    rows[at + 5] = m11
    rows[at + 6] = m12
    rows[at + 7] = y - (m10 * fx + m11 * fy + m12 * fz)
    rows[at + 8] = m20
    rows[at + 9] = m21
    rows[at + 10] = m22
    rows[at + 11] = z - (m20 * fx + m21 * fy + m22 * fz)
  }

  solve() {
    const { p, t } = this.#still
    const last = (LINKS - 1) * 3
    this.#curve(1)
    const end = finish
    end[0] = this.#t[0]
    end[1] = this.#t[1]
    end[2] = this.#t[2]
    this.#arc(t, last, end, qa)
    qb[0] = -qa[0]
    qb[1] = -qa[1]
    qb[2] = -qa[2]
    qb[3] = qa[3]
    times(this.turn, qb, qc)
    const roll = 2 * Math.atan2(qc[0] * end[0] + qc[1] * end[1] + qc[2] * end[2], qc[3])
    const twist = roll > Math.PI ? roll - 2 * Math.PI : roll < -Math.PI ? roll + 2 * Math.PI : roll
    for (let i = 0; i < LINKS; i++) {
      const s = i / (LINKS - 1)
      this.#curve(s)
      const now = way
      now[0] = this.#t[0]
      now[1] = this.#t[1]
      now[2] = this.#t[2]
      if (i === LINKS - 1) qc.set(this.turn)
      else {
        this.#arc(t, i * 3, now, qa)
        about(now, twist * s * s, qb)
        times(qb, qa, qc)
      }
      this.links.set(this.#p, i * 3)
      this.#put(i + 1, this.#p[0], this.#p[1], this.#p[2], qc[0], qc[1], qc[2], p[i * 3], p[i * 3 + 1], p[i * 3 + 2], qc[3])
    }
  }

  #arc(from: Float64Array, at: number, to: number[], out: Float64Array) {
    const [x, y, z] = [from[at], from[at + 1], from[at + 2]]
    const w = 1 + x * to[0] + y * to[1] + z * to[2]
    out[0] = y * to[2] - z * to[1]
    out[1] = z * to[0] - x * to[2]
    out[2] = x * to[1] - y * to[0]
    out[3] = Math.max(w, 1e-4)
    const size = Math.hypot(out[0], out[1], out[2], out[3])
    for (let i = 0; i < 4; i++) out[i] /= size
  }

  #hang(index: number, pivot: ArrayLike<number>, q: Float64Array) {
    this.point(pivot[0], pivot[1], pivot[2], this.#out)
    times(this.turn, q, qc)
    this.#put(index, this.#out[0], this.#out[1], this.#out[2], qc[0], qc[1], qc[2], pivot[0], pivot[1], pivot[2], qc[3])
  }

  jaw(angle: number) {
    about(SIDE, angle, qa)
    this.#hang(LINKS + 1, this.hinge, qa)
  }

  eye(which: 0 | 1, yaw: number, pitch: number, narrow: number, top: number, low: number) {
    const { centre, right, up } = this.eyes[which]
    const base = LINKS + 2 + which * 4
    about(up, yaw, qa)
    about(right, pitch, qb)
    const ball = times(qa, qb, qd) as Float64Array
    this.#hang(base, centre, ball)
    this.#hang(base + 1, centre, ball)
    this.#squeeze(base + 1, centre, right, narrow)
    about(right, top, qa)
    this.#hang(base + 2, centre, qa)
    about(right, -low, qa)
    this.#hang(base + 3, centre, qa)
  }

  #squeeze(index: number, centre: ArrayLike<number>, axis: number[], k: number) {
    const { rows } = this
    const at = index * 12
    const less = k - 1
    const shift = centre[0] * axis[0] + centre[1] * axis[1] + centre[2] * axis[2]
    for (let r = 0; r < 3; r++) {
      const o = at + r * 4
      const along = (rows[o] * axis[0] + rows[o + 1] * axis[1] + rows[o + 2] * axis[2]) * less
      rows[o] += along * axis[0]
      rows[o + 1] += along * axis[1]
      rows[o + 2] += along * axis[2]
      rows[o + 3] -= along * shift
    }
  }

  point(x: number, y: number, z: number, out: Float64Array | number[]) {
    spun(this.turn, x - this.rest[0], y - this.rest[1], z - this.rest[2], out)
    out[0] += this.spot[0]
    out[1] += this.spot[1]
    out[2] += this.spot[2]
    return out
  }

  back(x: number, y: number, z: number, out: Float64Array | number[]) {
    const q = this.turn
    qa[0] = -q[0]
    qa[1] = -q[1]
    qa[2] = -q[2]
    qa[3] = q[3]
    spun(qa, x - this.spot[0], y - this.spot[1], z - this.spot[2], out)
    out[0] += this.rest[0]
    out[1] += this.rest[1]
    out[2] += this.rest[2]
    return out
  }

  aim(yaw: number, pitch: number, roll: number) {
    about(UP, yaw, qa)
    about(SIDE, pitch, qb)
    times(qa, qb, qc)
    about(AHEAD, roll, qa)
    times(qc, qa, this.turn)
  }

  look(which: 0 | 1, x: number, y: number, z: number, most = 34 * DEG) {
    const { centre, gaze, right, up } = this.eyes[which]
    this.back(x, y, z, way)
    way[0] -= centre[0]
    way[1] -= centre[1]
    way[2] -= centre[2]
    const far = Math.hypot(way[0], way[1], way[2]) || 1
    seen[0] = clamp(-Math.atan2(dot(way, right), dot(way, gaze)), -most, most)
    seen[1] = clamp(Math.asin(clamp(dot(way, up) / far, -1, 1)), -most * 0.7, most * 0.7)
    return seen
  }
}
