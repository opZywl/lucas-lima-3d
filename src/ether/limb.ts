import { attitude, clamp, rotate } from '../wings/math.ts'
import { multiply, type Bones } from './bones.ts'

export interface LimbPlan {
  bones: [string, string, string, string]
  ground: [number, number, number]
  toe: number
  share: number
  give?: number
}

const LOW = -0.6
const GIVE = 0.2
const HIGH = 2.35
const ROUNDS = 14
const turn = new Float32Array(4)
const side = new Float32Array(4)
const frame = new Float32Array(4)
const held = new Float32Array(4)
const spot = new Float32Array(3)
const plane = new Float32Array(2)

export class Limb {
  readonly ids: Int16Array
  readonly parent: number
  readonly ground: [number, number, number]
  readonly toe: number
  short = 0
  #bones: Bones
  #share: number
  #give: number
  #y = new Float64Array(3)
  #z = new Float64Array(3)
  #first: number
  #long: number
  #lean: number
  #lift: [number, number]

  constructor(bones: Bones, { bones: names, ground, toe, share, give = GIVE }: LimbPlan) {
    this.#bones = bones
    const ids = (this.ids = Int16Array.from(names, (name) => bones.index(name)))
    this.parent = bones.parents[ids[0]]
    this.ground = ground
    this.toe = toe
    this.#share = share
    this.#give = give
    const { joints, offsets } = bones
    const at = (bone: number, k: number) => joints[bone * 3 + k]
    this.#lean = Math.atan2(at(ids[3], 0) - at(ids[0], 0), at(ids[0], 1) - at(ids[3], 1))
    for (let i = 0; i < 3; i++) {
      this.#y[i] = -Math.hypot(offsets[ids[i + 1] * 3], offsets[ids[i + 1] * 3 + 1])
      this.#z[i] = offsets[ids[i + 1] * 3 + 2]
    }
    this.#first = Math.hypot(this.#y[0], this.#z[0])
    this.#long = Math.hypot(this.#y[1], this.#z[1])
    this.#lift = [at(ids[3], 1) - ground[1], at(ids[3], 2) - ground[2]]
  }

  #gap(own: number, y: number, z: number) {
    const c1 = Math.cos(own * this.#share)
    const s1 = Math.sin(own * this.#share)
    const c3 = Math.cos(own)
    const s3 = Math.sin(own)
    plane[0] = y - (this.#y[0] * c1 - this.#z[0] * s1) - (this.#y[2] * c3 - this.#z[2] * s3)
    plane[1] = z - (this.#y[0] * s1 + this.#z[0] * c1) - (this.#y[2] * s3 + this.#z[2] * c3)
    return Math.sqrt(plane[0] * plane[0] + plane[1] * plane[1]) - this.#long
  }

  #folded(dy: number, dz: number) {
    let low = LOW
    let high = HIGH
    let gl = this.#gap(low, dy, dz)
    let gh = this.#gap(high, dy, dz)
    let at = low
    if (gl >= 0) this.short = gl
    else if (gh <= 0) at = high
    else
      for (let i = 0; i < ROUNDS; i++) {
        at = (low * gh - high * gl) / (gh - gl)
        const g = this.#gap(at, dy, dz)
        if (Math.abs(g) < 1e-3) break
        if (g < 0) {
          low = at
          gl = g
          gh *= 0.5
        } else {
          high = at
          gh = g
          gl *= 0.5
        }
      }
    this.#gap(at, dy, dz)
    bends[0] = at * this.#share
    bends[1] = Math.atan2(plane[1], plane[0]) - Math.atan2(this.#z[1], this.#y[1])
    bends[2] = at
  }

  #locked(dy: number, dz: number, flex: number) {
    const c = Math.cos(flex)
    const s = -Math.sin(flex)
    const y = this.#y[1] + this.#y[2] * c - this.#z[2] * s
    const z = this.#z[1] + this.#y[2] * s + this.#z[2] * c
    const rest = Math.sqrt(y * y + z * z)
    const far = Math.sqrt(dy * dy + dz * dz)
    const a = this.#first
    this.short = Math.max(0, far - a - rest)
    const open = Math.acos(clamp((a * a + far * far - rest * rest) / (2 * a * far), -1, 1))
    const first = Math.atan2(dz, dy) - open - Math.atan2(this.#z[0], this.#y[0])
    const cf = Math.cos(first)
    const sf = Math.sin(first)
    const ey = dy - (this.#y[0] * cf - this.#z[0] * sf)
    const ez = dz - (this.#y[0] * sf + this.#z[0] * cf)
    const second = Math.atan2(ez, ey) - Math.atan2(z, y)
    bends[0] = first
    bends[1] = second
    bends[2] = second - flex
  }

  reach(x: number, y: number, z: number, yaw: number, heel: number, flex: number) {
    const bones = this.#bones
    const { ids } = this
    const { wq, wp } = bones
    const p = this.parent * 4
    const a = ids[0]
    const d = ids[3] * 3
    bones.hang(a)
    attitude(yaw, -heel, 0, turn)
    rotate(turn, 0, 0, this.#lift[0], this.#lift[1], spot, 0)
    const fx = x + spot[0]
    const fy = y + spot[1]
    const fz = z + spot[2]
    held[0] = -wq[p]
    held[1] = -wq[p + 1]
    held[2] = -wq[p + 2]
    held[3] = wq[p + 3]
    rotate(held, 0, fx - wp[a * 3], fy - wp[a * 3 + 1], fz - wp[a * 3 + 2], spot, 0)
    const lean = Math.atan2(spot[0], -spot[1]) - this.#lean
    const dy = -Math.sqrt(spot[0] * spot[0] + spot[1] * spot[1])
    this.short = 0
    if (this.#share) this.#folded(dy, spot[2])
    else this.#locked(dy, spot[2], flex)
    attitude(0, 0, lean, side)
    multiply(wq, p, side, 0, frame, 0)
    for (let i = 0; i < 3; i++) {
      attitude(0, bends[i], 0, side)
      multiply(frame, 0, side, 0, wq, ids[i] * 4)
      this.#carry(ids[i], ids[i + 1])
    }
    wq.set(turn, ids[3] * 4)
    const lost = this.short > this.#give ? 1 - this.#give / this.short : 0
    wp[d] = fx + (wp[d] - fx) * lost
    wp[d + 1] = fy + (wp[d + 1] - fy) * lost
    wp[d + 2] = fz + (wp[d + 2] - fz) * lost
  }

  #carry(from: number, to: number) {
    const { wq, wp, offsets } = this.#bones
    const i = to * 3
    const f = from * 3
    rotate(wq, from * 4, offsets[i], offsets[i + 1], offsets[i + 2], wp, i)
    wp[i] += wp[f]
    wp[i + 1] += wp[f + 1]
    wp[i + 2] += wp[f + 2]
  }
}

const bends = new Float64Array(3)
