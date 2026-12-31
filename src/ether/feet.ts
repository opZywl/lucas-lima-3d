import { clamp, ease, lerp, wrapAngle } from '../wings/math.ts'
import type { Limb } from './limb.ts'
import type { Step } from './way.ts'

export const ORDER = [0.75, 0.25, 0.5, 0] as const
export const SWING = 0.35
const STANCE = 1 - SWING
const PEEL = 0.8
const TOE_OFF = 0.62

export interface Stride {
  long: number
  seconds: number
  lift: [number, number]
  loose: number
  same: number
  slow: number
}

export type Ahead = (distance: number, out: Step) => Step

const goal: Step = { x: 0, z: 0, yaw: 0 }

export class Feet {
  phase = 0
  readonly x = new Float64Array(4)
  readonly y = new Float64Array(4)
  readonly z = new Float64Array(4)
  readonly yaw = new Float64Array(4)
  readonly heel = new Float64Array(4)
  readonly flex = new Float64Array(4)
  readonly air = new Uint8Array(4)
  readonly ahead = new Float64Array(4)
  readonly wide = new Float64Array(4)
  #idle = new Uint8Array(4)
  landed: (foot: number, x: number, z: number, long: number) => void = () => {}
  #limbs: readonly Limb[]
  #fromX = new Float64Array(4)
  #fromZ = new Float64Array(4)
  #fromYaw = new Float64Array(4)
  #long = new Float64Array(4)
  #stride: Stride
  #going = false

  constructor(limbs: readonly Limb[], stride: Stride) {
    this.#limbs = limbs
    this.#stride = stride
  }

  #neutral(foot: number, at: Step, out: Step) {
    const { ground } = this.#limbs[foot]
    const x = ground[0] + this.wide[foot] * Math.sign(ground[0])
    const z = ground[2] - this.ahead[foot]
    const c = Math.cos(at.yaw)
    const s = Math.sin(at.yaw)
    out.x = at.x + x * c + z * s
    out.z = at.z - x * s + z * c
    out.yaw = at.yaw
    return out
  }

  stand(at: Step) {
    this.phase = 0.9
    for (let i = 0; i < 4; i++) {
      this.#neutral(i, at, goal)
      this.x[i] = goal.x
      this.z[i] = goal.z
      this.yaw[i] = goal.yaw
      this.y[i] = this.heel[i] = this.flex[i] = this.air[i] = 0
    }
  }

  get aloft() {
    return this.air[0] + this.air[1] + this.air[2] + this.air[3]
  }

  #off(i: number) {
    const dx = goal.x - this.x[i]
    const dz = goal.z - this.z[i]
    return Math.sqrt(dx * dx + dz * dz)
  }

  settled(at: Step, loose = this.#stride.loose) {
    if (this.aloft) return false
    for (let i = 0; i < 4; i++) {
      this.#neutral(i, at, goal)
      if (this.#off(i) > loose || Math.abs(wrapAngle(goal.yaw - this.yaw[i])) > 0.16) return false
    }
    return true
  }

  step(dt: number, speed: number, here: Step, ahead: Ahead) {
    const { long, seconds, lift, same, slow } = this.#stride
    const moving = speed > 0.06
    if (moving && !this.#going && !this.aloft) this.phase = this.phase < 0.5 ? 0.495 : 0.995
    this.#going = moving
    if (!moving && this.settled(here)) {
      for (let i = 0; i < 4; i++) this.heel[i] += (0 - this.heel[i]) * Math.min(1, dt * 4)
      return
    }
    const rate = Math.max(speed / long, slow / seconds)
    const travel = speed / rate
    this.phase = (this.phase + dt * rate) % 1
    for (let i = 0; i < 4; i++) {
      const u = (this.phase - ORDER[i] + 1) % 1
      const hind = i > 1 ? 1 : 0
      if (u < SWING) {
        if (this.#idle[i]) continue
        if (!this.air[i]) {
          this.#neutral(i, here, goal)
          if (!moving && this.#off(i) < same && Math.abs(wrapAngle(goal.yaw - this.yaw[i])) < 0.12) {
            this.#idle[i] = 1
            continue
          }
          this.air[i] = 1
          this.#fromX[i] = this.x[i]
          this.#fromZ[i] = this.z[i]
          this.#fromYaw[i] = this.yaw[i]
        }
        const k = u / SWING
        ahead((SWING - u) * travel + STANCE * 0.5 * travel, goal)
        this.#neutral(i, goal, goal)
        const dx = goal.x - this.#fromX[i]
        const dz = goal.z - this.#fromZ[i]
        const far = Math.sqrt(dx * dx + dz * dz)
        this.#long[i] = far
        const t = ease(0.03, 1, k ** 0.92)
        this.x[i] = lerp(this.#fromX[i], goal.x, t)
        this.z[i] = lerp(this.#fromZ[i], goal.z, t)
        this.yaw[i] = this.#fromYaw[i] + wrapAngle(goal.yaw - this.#fromYaw[i]) * t
        const high = lift[hind] * clamp(far / (long * 0.8), 0.3, 1)
        this.y[i] = high * Math.sin(Math.PI * k ** 0.82) ** 1.25
        this.flex[i] = 1.42 * clamp(far / (long * 0.7), 0.35, 1) * Math.sin(Math.PI * k ** 0.8) ** 1.3
        const start = TOE_OFF * clamp(far / long, 0.2, 1)
        this.heel[i] = lerp(start, 1.15 * clamp(far / long, 0.25, 1), ease(0, 0.34, k)) * (1 - ease(0.36, 0.84, k)) - 0.13 * ease(0.62, 0.86, k) * (1 - ease(0.9, 1, k))
      } else {
        this.#idle[i] = 0
        if (this.air[i]) {
          this.air[i] = 0
          this.y[i] = this.flex[i] = 0
          this.landed(i, this.x[i], this.z[i], this.#long[i])
        }
        const peel = moving ? clamp((u - PEEL) / (1 - PEEL), 0, 1) : 0
        this.heel[i] += (TOE_OFF * peel * peel * clamp(travel / long, 0, 1) - this.heel[i]) * Math.min(1, dt * 14)
      }
    }
  }
}
