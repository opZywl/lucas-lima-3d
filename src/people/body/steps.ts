import { HIP_WIDE } from './bones.ts'
import type { Shape } from './shape.ts'
import { REAL } from '../real.ts'

export interface Gait {
  duty: number
  rise: number
  toe: number
  heel: number
  wide: number
  step: number
  grow: number
}

export interface Body {
  x: number
  y: number
  z: number
  yaw: number
  vx: number
  vz: number
}

export interface Hold {
  x: number
  z: number
  out: number
}

export type Floor = (foot: Foot, body: Body) => void

const TOE = 0.15
const HEEL = 0.075
const PIVOT = 0.1
const SHUFFLE = 0.055
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const ease = (u: number) => u * u * (3 - 2 * u)
const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)

export class Foot {
  x = REAL
  y = REAL
  z = REAL
  yaw = REAL
  pitch = REAL
  fromX = REAL
  fromY = REAL
  fromZ = REAL
  fromYaw = REAL
  toX = REAL
  toY = REAL
  toZ = REAL
  toYaw = REAL
  swing = REAL
  high = REAL

  constructor() {
    this.swing = -1
  }
}

export class Steps {
  readonly right = new Foot()
  readonly left = new Foot()
  readonly out = new Float64Array(10)
  phase = REAL
  moving = false
  landed = 0
  #shape: Shape
  #turn = REAL
  #seen = REAL
  #rate = REAL
  #fresh = true
  #rested = false
  #restX = REAL
  #restZ = REAL
  #restYaw = REAL
  #restGait: Gait | null = null
  #restStand: Hold[] | null = null

  constructor(shape: Shape) {
    this.#shape = shape
  }

  dress(shape: Shape) {
    this.#shape = shape
    this.#fresh = true
  }

  reset() {
    this.#fresh = true
  }

  cadence(gait: Gait, speed: number) {
    const { tall, stride } = this.#shape
    const size = tall * (0.45 * stride + 0.55)
    const step = size * (gait.step + (gait.grow * speed) / Math.sqrt(size))
    return speed / (2 * step)
  }

  #home(foot: Foot, sign: number, body: Body, gait: Gait, stand: Hold, floor: Floor) {
    const { tall, hips } = this.#shape
    const { yaw } = body
    const side = sign * (HIP_WIDE * (0.4 + 0.6 * hips[0]) * gait.wide + stand.x) * tall
    const ahead = stand.z * tall
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    foot.toX = body.x + c * side - s * ahead
    foot.toZ = body.z - s * side - c * ahead
    floor(foot, body)
    foot.toYaw = yaw - sign * stand.out
  }

  #plant(foot: Foot) {
    foot.x = foot.toX
    foot.y = foot.toY
    foot.z = foot.toZ
    foot.yaw = foot.toYaw
    foot.swing = -1
    foot.high = 0
    this.landed++
  }

  #lift(foot: Foot) {
    foot.fromX = foot.x
    foot.fromY = foot.y
    foot.fromZ = foot.z
    foot.fromYaw = foot.yaw
    foot.swing = 0
  }

  #fly(foot: Foot, gait: Gait | null) {
    const u = foot.swing
    const e = ease(u)
    foot.x = foot.fromX + (foot.toX - foot.fromX) * e
    foot.z = foot.fromZ + (foot.toZ - foot.fromZ) * e
    const up = Math.max(0, foot.toY - foot.fromY)
    const climb = up > 0.02 ? ease(clamp(u * 1.7, 0, 1)) : ease(clamp(u * 1.4 - 0.4, 0, 1))
    foot.high = (gait ? gait.rise : SHUFFLE) * this.#shape.tall * Math.sin(Math.PI * Math.pow(u, 0.82))
    foot.y = foot.fromY + (foot.toY - foot.fromY) * climb + foot.high
    foot.yaw = foot.fromYaw + wrap(foot.toYaw - foot.fromYaw) * e
  }

  update(dt: number, body: Body, gait: Gait, stand: Hold[], floor: Floor) {
    const { right, left } = this
    const { x, z, yaw, vx, vz } = body
    if (this.#fresh) {
      this.#fresh = this.#rested = false
      this.#home(right, 1, body, gait, stand[0], floor)
      this.#home(left, -1, body, gait, stand[1], floor)
      this.#plant(right)
      this.#plant(left)
      right.pitch = left.pitch = 0
      this.moving = false
      this.#seen = yaw
      this.#turn = 0
    }
    if (dt > 0) this.#turn += (clamp(wrap(yaw - this.#seen) / dt, -5, 5) - this.#turn) * Math.min(1, dt * 9)
    this.#seen = yaw
    const speed = Math.sqrt(vx * vx + vz * vz)
    const walk = speed > 0.16
    if (walk && !this.moving) {
      this.moving = true
      const fx = vx / speed
      const fz = vz / speed
      const r = (right.x - x) * fx + (right.z - z) * fz
      const l = (left.x - x) * fx + (left.z - z) * fz
      this.phase = right.swing >= 0 ? gait.duty + right.swing * (1 - gait.duty) : left.swing >= 0 ? gait.duty + left.swing * (1 - gait.duty) - 0.5 : r < l ? gait.duty : gait.duty - 0.5
      this.phase -= Math.floor(this.phase)
    } else if (!walk && this.moving) this.moving = false

    if (this.moving) {
      this.#rested = false
      this.#rate = this.cadence(gait, speed)
      this.phase = (this.phase + this.#rate * dt) % 1
      this.#march(right, 1, body, gait, floor)
      this.#march(left, -1, body, gait, floor)
    } else if (this.#rested && x === this.#restX && z === this.#restZ && yaw === this.#restYaw && gait === this.#restGait && stand === this.#restStand) {
      const calm = Math.min(1, dt * 14)
      right.pitch += (0 - right.pitch) * calm
      left.pitch += (0 - left.pitch) * calm
    } else {
      const down = right.swing < 0 && left.swing < 0
      this.#settle(right, left, 1, dt, body, gait, stand[0], floor)
      this.#settle(left, right, -1, dt, body, gait, stand[1], floor)
      this.#rested = down && right.swing < 0 && left.swing < 0
      this.#restX = x
      this.#restZ = z
      this.#restYaw = yaw
      this.#restGait = gait
      this.#restStand = stand
    }
    this.#report(right, 0, body)
    this.#report(left, 5, body)
  }

  #march(foot: Foot, sign: number, body: Body, gait: Gait, floor: Floor) {
    const { duty } = gait
    const p = sign > 0 ? this.phase : (this.phase + 0.5) % 1
    if (p < duty) {
      if (foot.swing >= 0) {
        foot.swing = 1
        this.#plant(foot)
      }
      const s = p / duty
      const strike = gait.heel * (1 - ease(clamp(s / 0.16, 0, 1)))
      const push = gait.toe * ease(clamp((s - 0.58) / 0.42, 0, 1))
      foot.pitch = strike - push
      return
    }
    const u = (p - duty) / (1 - duty)
    if (foot.swing < 0) this.#lift(foot)
    foot.swing = u
    if (u < 0.9) {
      const { tall, hips } = this.#shape
      const { x, z, yaw, vx, vz } = body
      const ahead = clamp((1 - p + duty * 0.5) / Math.max(this.#rate, 0.2), 0, 1.1)
      const turn = yaw + this.#turn * ahead * 0.6
      const middle = yaw + this.#turn * ahead * 0.3
      const speed = Math.sqrt(vx * vx + vz * vz)
      const drift = Math.atan2(-vx, -vz) - yaw
      const way = middle + drift
      const side = sign * (HIP_WIDE * (0.4 + 0.6 * hips[0]) * gait.wide) * tall
      foot.toX = x - Math.sin(way) * speed * ahead + Math.cos(turn) * side
      foot.toZ = z - Math.cos(way) * speed * ahead - Math.sin(turn) * side
      floor(foot, body)
      foot.toYaw = turn - sign * 0.1
    }
    this.#fly(foot, gait)
    const off = 1 - ease(clamp(u / 0.55, 0, 1))
    const on = ease(clamp((u - 0.45) / 0.55, 0, 1))
    foot.pitch = -gait.toe * off * (1 + u * 0.6) + gait.heel * on
  }

  #settle(foot: Foot, other: Foot, sign: number, dt: number, body: Body, gait: Gait, stand: Hold, floor: Floor) {
    foot.pitch += (0 - foot.pitch) * Math.min(1, dt * 14)
    if (foot.swing >= 0) {
      this.#home(foot, sign, body, gait, stand, floor)
      foot.swing = Math.min(1, foot.swing + dt / 0.24)
      this.#fly(foot, null)
      if (foot.swing >= 1) this.#plant(foot)
      return
    }
    if (other.swing >= 0) return
    this.#home(foot, sign, body, gait, stand, floor)
    const off = Math.sqrt((foot.toX - foot.x) ** 2 + (foot.toZ - foot.z) ** 2) / this.#shape.tall
    if (off > 0.09 || Math.abs(wrap(foot.toYaw - foot.yaw)) > 0.55) this.#lift(foot)
  }

  #report(foot: Foot, o: number, body: Body) {
    const { out } = this
    const { tall, foot: size } = this.#shape
    const { yaw } = body
    const dx = foot.x - body.x
    const dz = foot.z - body.z
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const turn = wrap(foot.yaw - yaw)
    const { pitch } = foot
    const angle = Math.abs(pitch)
    const arm = (pitch < 0 ? TOE : HEEL) * size
    const slide = (arm * (1 - Math.cos(angle)) + PIVOT * size * Math.sin(angle)) * (pitch < 0 ? 1 : -1)
    const rise = arm * Math.sin(angle) + PIVOT * size * (Math.cos(angle) - 1)
    out[o] = (c * dx - s * dz) / tall - Math.sin(turn) * slide
    out[o + 1] = (foot.y - body.y) / tall + rise
    out[o + 2] = (s * dx + c * dz) / tall - Math.cos(turn) * slide
    out[o + 3] = pitch
    out[o + 4] = turn
  }

  low({ y }: Body) {
    return (Math.min(this.right.y - this.right.high, this.left.y - this.left.high) - y) / this.#shape.tall
  }
}
