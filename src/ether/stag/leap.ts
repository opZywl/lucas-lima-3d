import { clamp, curve, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Feet } from '../feet.ts'
import type { Step } from '../way.ts'

export const GATHER = 3.1
export const PUSH = 1
export const AIR = 4.5
export const RUN = 1.6
export const PACE = 9.8
export const CENTRE = [0, 21.5, -1] as const
const BACK = -1.4
const LOW = -3
const TOP = 16.5
const DOWN = -0.3
const SINK = 0.5
const RISE = 1.9
const PULL = (8 * (TOP - 0.9)) / AIR ** 2
const LIFT = (() => {
  let up = (PULL * AIR) / 2
  for (let i = 0; i < 20; i++) up = (DOWN - LOW - (up * PUSH) / 3) / AIR + (PULL * AIR) / 2
  return up
})()
const START = BACK + (PACE * PUSH) / 3
const FIRST = LOW + (LIFT * PUSH) / 3
const FALL = PULL * AIR - LIFT
export const REACH = START + PACE * AIR + (PACE * RUN) / 3
export const END = AIR + SINK + RISE
export const LOOSE = AIR + 0.75

export const arcAlong = (t: number) => START + PACE * t
export const arcHigh = (t: number) => FIRST + LIFT * t - (PULL * t * t) / 2

export const along = (t: number) => {
  if (t < -PUSH) return BACK * ease(-GATHER, -PUSH - 0.2, t)
  if (t < 0) return BACK + (PACE * (t + PUSH) ** 3) / (3 * PUSH * PUSH)
  if (t < AIR) return arcAlong(t)
  const s = Math.min(t - AIR, RUN)
  return arcAlong(AIR) + ((PACE * RUN) / 3) * (1 - (1 - s / RUN) ** 3)
}

export const high = (t: number) => {
  if (t < -PUSH) return LOW * ease(-GATHER + 0.4, -PUSH - 0.1, t)
  if (t < 0) return LOW + (LIFT * (t + PUSH) ** 3) / (3 * PUSH * PUSH)
  if (t < AIR) return arcHigh(t)
  const s = t - AIR
  if (s < SINK) return DOWN - FALL * (s - (s / SINK) ** 3 * SINK + ((s / SINK) ** 4 * SINK) / 2)
  return (DOWN - (FALL * SINK) / 2) * (1 - ease(SINK, SINK + RISE, s))
}

export const tip = (t: number) => {
  if (t < -PUSH) return -0.08 * ease(-GATHER + 0.3, -GATHER + 1.3, t) + 0.13 * ease(-2.1, -PUSH, t)
  if (t < 0) return 0.05 + 0.37 * ease(-PUSH, -0.05, t)
  if (t < AIR + 0.1) return 0.42 * Math.cos(Math.PI * clamp((t + 0.02) / (AIR + 0.1), 0, 1) ** 0.92)
  return -0.42 * (1 - ease(AIR + 0.1, AIR + 1.4, t))
}

const OFF = [-0.6, 0] as const
const ON = [AIR - 0.28, AIR + 0.38] as const
const LATE = 0.07
const AHEAD = [12.4, -4.2] as const
const RAISE = [
  [-0.6, 0.4, -0.1, 5.4, 0.3, 8, 1, 8.6, 2.6, 7.6, 3.6, 2.6, 4.22, 0.4],
  [0, 0.4, 0.6, 2, 1.3, 5.4, 2.4, 7.6, 3.5, 7.8, 4.2, 4.4, 4.88, 0.5]
] as const
const PLACE = [
  [-0.6, -8.55, -0.1, -7.2, 0.3, -7.4, 1, -8, 2.6, -8.6, 3.6, -12.4, 4.22, -11.4],
  [0, 7.95, 0.6, 13, 1.3, 11.5, 2.4, 8.2, 3.5, 6, 4.2, 4.4, 4.88, 4.6]
] as const
const HEEL = [
  [-0.95, 0, -0.6, 0.5, -0.1, 1.2, 1, 1.35, 2.8, 1.1, 3.7, 0.1, 4.22, -0.12, 4.5, 0],
  [-0.5, 0, 0, 0.95, 0.6, 1.25, 2.4, 1.1, 3.6, 0.7, 4.4, -0.05, 4.88, -0.1, 5.1, 0]
] as const
const FLEX = [-0.6, 0.1, -0.1, 1.5, 0.4, 2, 1.2, 2.1, 2.6, 1.9, 3.5, 0.5, 4.22, 0] as const
export const NECK = [
  [-3.1, 0, -2, 0.14, -1, 0.18, 0, -0.2, 1, -0.36, 2.6, -0.34, 3.8, 0.02, 4.7, 0.18, 5.3, -0.12, 6.4, 0.2, 6.9, 0.18],
  [-3.1, 0, -2, 0.1, -1, 0.14, 0, -0.16, 1, -0.3, 2.6, -0.28, 3.8, 0.02, 4.7, 0.14, 5.3, -0.1, 6.4, 0.16, 6.9, 0.14],
  [-3.1, 0, -2, 0.02, -1, 0, 0, -0.06, 1, -0.16, 2.6, -0.18, 3.8, 0, 4.7, 0.06, 5.3, -0.05, 6.4, 0.1, 6.9, 0.08],
  [-3.1, 0, -2, -0.08, -1, -0.12, 0, 0.12, 1, 0.1, 2.6, 0, 3.8, 0, 4.7, -0.02, 5.3, 0.02, 6.4, 0.06, 6.9, 0.06],
  [-3.1, 0, -2, -0.16, -1, -0.2, 0, 0.3, 1, 0.3, 2.6, 0.04, 3.8, -0.06, 4.7, -0.12, 5.3, 0.08, 6.4, 0.16, 6.9, 0.14]
] as const
export const ARCH = [-3.1, 0, -1.3, 0.09, -0.1, -0.13, 1.2, 0.02, 2.4, 0.09, 3.7, 0.02, 4.7, -0.08, 5.8, 0.02, 6.6, 0] as const

const from: Step = { x: 0, z: 0, yaw: 0 }

export class Leap {
  time = 9
  along = 0
  high = 0
  tip = 0
  arch = 0
  landed: (hind: boolean, x: number, z: number) => void = () => {}
  sprung: (x: number, z: number) => void = () => {}
  readonly origin: Step = { x: 0, z: 0, yaw: 0 }
  #x = new Float64Array(4)
  #z = new Float64Array(4)
  #down = new Uint8Array(4)

  get done() {
    return this.time >= END
  }

  get airborne() {
    return this.time > 0 && this.time < AIR
  }

  begin(at: Step, end: Step, feet: Feet) {
    this.time = -GATHER
    this.origin.x = at.x
    this.origin.z = at.z
    this.origin.yaw = Math.atan2(at.x - end.x, at.z - end.z)
    for (let i = 0; i < 4; i++) {
      this.#x[i] = feet.x[i]
      this.#z[i] = feet.z[i]
      this.#down[i] = 1
    }
  }

  step(dt: number, feet: Feet) {
    const before = this.time
    const t = (this.time = before + dt)
    this.along = along(t)
    this.high = high(t)
    this.tip = tip(t)
    this.arch = curve(ARCH, t)
    if (before < 0 && t >= 0) this.sprung((feet.x[2] + feet.x[3]) / 2, (feet.z[2] + feet.z[3]) / 2)
    if (t < LOOSE) for (let i = 0; i < 4; i++) this.#foot(i, t, feet)
  }

  place(here: Step) {
    const { time, origin } = this
    const k = ease(-GATHER, -PUSH, time) * (1 - ease(AIR + 0.4, AIR + RUN, time))
    this.#lay(0, this.along, from)
    here.x += (from.x - here.x) * k
    here.z += (from.z - here.z) * k
    here.yaw += wrapAngle(origin.yaw - here.yaw) * k
  }

  #spot(side: number, y: number, z: number, out: Step) {
    const { origin } = this
    const c = Math.cos(this.tip)
    const s = Math.sin(this.tip)
    const dy = y - CENTRE[1]
    const dz = z - CENTRE[2]
    const far = this.along - CENTRE[2] - dz * c - dy * s
    this.#lay(side, far, out)
    return CENTRE[1] + this.high + dy * c - dz * s
  }

  #lay(side: number, far: number, out: Step) {
    const { x, z, yaw } = this.origin
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    out.x = x + side * c - far * s
    out.z = z - side * s - far * c
    return out
  }

  #foot(i: number, t: number, feet: Feet) {
    const hind = i > 1 ? 1 : 0
    const side = (i & 1 ? -1 : 1) * (hind ? 2.5 : 2.3)
    const off = OFF[hind] + (i & 1 ? 0.04 : 0)
    const on = ON[hind] + (i & 1 ? LATE : 0)
    feet.yaw[i] = this.origin.yaw
    feet.heel[i] = curve(HEEL[hind], t)
    feet.flex[i] = hind ? 0 : curve(FLEX, t)
    feet.y[i] = 0
    if (t <= off) return
    if (t >= on) {
      if (this.#down[i]) return
      this.#lay(side, along(on) + AHEAD[hind], from)
      feet.x[i] = from.x
      feet.z[i] = from.z
      feet.air[i] = 0
      this.#down[i] = 1
      this.landed(hind === 1, from.x, from.z)
      return
    }
    feet.air[i] = 1
    this.#down[i] = 0
    const y = this.#spot(side, curve(RAISE[hind], t), curve(PLACE[hind], t), from)
    const leave = ease(off, off + 0.42, t)
    const { x, z } = from
    this.#lay(side, along(on) + AHEAD[hind], from)
    const near = ease(on - 0.5, on, t)
    feet.x[i] = lerp(lerp(this.#x[i], x, leave), from.x, near)
    feet.z[i] = lerp(lerp(this.#z[i], z, leave), from.z, near)
    feet.y[i] = Math.max(0, lerp(y * leave, 0, near))
  }
}
