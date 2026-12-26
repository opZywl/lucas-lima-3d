import { ANKLE, HIP_WIDE } from './bones.ts'
import type { Shape } from './shape.ts'

export interface Gait {
  duty: number
  rise: number
  toe: number
  heel: number
  wide: number
  step: number
  grow: number
}

export type Floor = (x: number, z: number, y: number) => number

const TOE = 0.15
const HEEL = 0.075
const PIVOT = 0.1
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const ease = (u: number) => u * u * (3 - 2 * u)
const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)

export class Foot {
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  fromX = 0
  fromY = 0
  fromZ = 0
  fromYaw = 0
  toX = 0
  toY = 0
  toZ = 0
  toYaw = 0
  swing = -1
  high = 0
}

export class Steps {
  readonly right = new Foot()
  readonly left = new Foot()
  readonly out = new Float64Array(10)
  phase = 0
  moving = false
  landed = 0
  #shape: Shape
  #turn = 0
  #seen = 0
  #fresh = true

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

  #side(sign: number, gait: Gait, extra: number) {
    const { tall, hips } = this.#shape
    return sign * (HIP_WIDE * (0.4 + 0.6 * hips[0]) * gait.wide + extra) * tall
  }

  #home(foot: Foot, sign: number, x: number, y: number, z: number, yaw: number, gait: Gait, spreadX: number, spreadZ: number, toeOut: number, floor: Floor) {
    const side = this.#side(sign, gait, spreadX)
    const ahead = spreadZ * this.#shape.tall
    foot.toX = x + Math.cos(yaw) * side - Math.sin(yaw) * ahead
    foot.toZ = z - Math.sin(yaw) * side - Math.cos(yaw) * ahead
    foot.toY = floor(foot.toX, foot.toZ, y)
    foot.toYaw = yaw - sign * toeOut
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

  #fly(foot: Foot, rise: number) {
    const u = foot.swing
    const e = ease(u)
    foot.x = foot.fromX + (foot.toX - foot.fromX) * e
    foot.z = foot.fromZ + (foot.toZ - foot.fromZ) * e
    const up = Math.max(0, foot.toY - foot.fromY)
    const climb = up > 0.02 ? ease(clamp(u * 1.7, 0, 1)) : ease(clamp(u * 1.4 - 0.4, 0, 1))
    foot.high = rise * Math.sin(Math.PI * Math.pow(u, 0.82))
    foot.y = foot.fromY + (foot.toY - foot.fromY) * climb + foot.high
    foot.yaw = foot.fromYaw + wrap(foot.toYaw - foot.fromYaw) * e
  }

  update(dt: number, x: number, y: number, z: number, yaw: number, vx: number, vz: number, gait: Gait, stand: { x: number; z: number; out: number }[], floor: Floor) {
    const { right, left } = this
    const { tall } = this.#shape
    if (this.#fresh) {
      this.#fresh = false
      this.#home(right, 1, x, y, z, yaw, gait, stand[0].x, stand[0].z, stand[0].out, floor)
      this.#home(left, -1, x, y, z, yaw, gait, stand[1].x, stand[1].z, stand[1].out, floor)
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
      const rate = this.cadence(gait, speed)
      this.phase = (this.phase + rate * dt) % 1
      this.#march(right, this.phase, 1, rate, x, y, z, yaw, vx, vz, gait, floor)
      this.#march(left, (this.phase + 0.5) % 1, -1, rate, x, y, z, yaw, vx, vz, gait, floor)
    } else {
      this.#settle(right, left, 1, dt, x, y, z, yaw, gait, stand[0], floor)
      this.#settle(left, right, -1, dt, x, y, z, yaw, gait, stand[1], floor)
    }
    this.#report(right, 0, x, y, z, yaw, tall)
    this.#report(left, 5, x, y, z, yaw, tall)
  }

  #march(foot: Foot, p: number, sign: number, rate: number, x: number, y: number, z: number, yaw: number, vx: number, vz: number, gait: Gait, floor: Floor) {
    const { duty } = gait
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
    if (u < 0.9 || foot.toY === undefined) {
      const ahead = clamp((1 - p + duty * 0.5) / Math.max(rate, 0.2), 0, 1.1)
      const turn = yaw + this.#turn * ahead * 0.6
      const middle = yaw + this.#turn * ahead * 0.3
      const speed = Math.sqrt(vx * vx + vz * vz)
      const drift = Math.atan2(-vx, -vz) - yaw
      const way = middle + drift
      const side = this.#side(sign, gait, 0)
      foot.toX = x - Math.sin(way) * speed * ahead + Math.cos(turn) * side
      foot.toZ = z - Math.cos(way) * speed * ahead - Math.sin(turn) * side
      foot.toY = floor(foot.toX, foot.toZ, y)
      foot.toYaw = turn - sign * 0.1
    }
    this.#fly(foot, gait.rise * this.#shape.tall)
    const off = 1 - ease(clamp(u / 0.55, 0, 1))
    const on = ease(clamp((u - 0.45) / 0.55, 0, 1))
    foot.pitch = -gait.toe * off * (1 + u * 0.6) + gait.heel * on
  }

  #settle(foot: Foot, other: Foot, sign: number, dt: number, x: number, y: number, z: number, yaw: number, gait: Gait, stand: { x: number; z: number; out: number }, floor: Floor) {
    const { tall } = this.#shape
    foot.pitch += (0 - foot.pitch) * Math.min(1, dt * 14)
    if (foot.swing >= 0) {
      this.#home(foot, sign, x, y, z, yaw, gait, stand.x, stand.z, stand.out, floor)
      foot.swing = Math.min(1, foot.swing + dt / 0.24)
      this.#fly(foot, 0.055 * tall)
      if (foot.swing >= 1) this.#plant(foot)
      return
    }
    if (other.swing >= 0) return
    this.#home(foot, sign, x, y, z, yaw, gait, stand.x, stand.z, stand.out, floor)
    const off = Math.sqrt((foot.toX - foot.x) ** 2 + (foot.toZ - foot.z) ** 2) / tall
    if (off > 0.09 || Math.abs(wrap(foot.toYaw - foot.yaw)) > 0.55) this.#lift(foot)
  }

  #report(foot: Foot, o: number, x: number, y: number, z: number, yaw: number, tall: number) {
    const { out } = this
    const size = this.#shape.foot
    const dx = foot.x - x
    const dz = foot.z - z
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const turn = wrap(foot.yaw - yaw)
    const { pitch } = foot
    const angle = Math.abs(pitch)
    const arm = (pitch < 0 ? TOE : HEEL) * size
    const slide = (arm * (1 - Math.cos(angle)) + PIVOT * size * Math.sin(angle)) * (pitch < 0 ? 1 : -1)
    const rise = arm * Math.sin(angle) + PIVOT * size * (Math.cos(angle) - 1)
    out[o] = (c * dx - s * dz) / tall - Math.sin(turn) * slide
    out[o + 1] = (foot.y - y) / tall + rise
    out[o + 2] = (s * dx + c * dz) / tall - Math.cos(turn) * slide
    out[o + 3] = pitch
    out[o + 4] = turn
  }

  low(y: number) {
    return (Math.min(this.right.y - this.right.high, this.left.y - this.left.high) - y) / this.#shape.tall
  }
}

export const ANKLE_HIGH = ANKLE
