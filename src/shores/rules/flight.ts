import type { Point, Route } from './route.ts'

export type Turn = { x: number; y: number; z: number; w: number }
export type Drop = { x: number; y: number; z: number }
export type Ending = 'flying' | 'landed' | 'dropped'

export const HOOK = 1.15
export const GRAB = 0.62
export const REST = 0.3
export const DROOP = 0.24
const RISE = 0.24
const FALL = 0.44
const WAVE = 3
const LOOSE = 0.13
const ROPE = 6.4
const MOST = 0.34
const SETTLE = 2.6
const MIND = 0.55
const HOMING = 40
const TAU = Math.PI * 2

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}
const swell = (u: number) => u * u * u - (u * u * u * u) / 2
const near = (angle: number) => angle - TAU * Math.round(angle / TAU)

export const airtime = (length: number) => Math.min(9.4, Math.max(7, 4.5 + length / 74))

export const travelled = (share: number) => {
  const t = clamp(share)
  const whole = 1 - (RISE + FALL) / 2
  if (t < RISE) return (RISE * swell(t / RISE)) / whole
  if (t < 1 - FALL) return (RISE / 2 + t - RISE) / whole
  return 1 - (FALL * swell((1 - t) / FALL)) / whole
}

export class Flight {
  readonly route: Route
  readonly up: boolean
  readonly airtime: number
  readonly leave: Drop = { x: 0, y: 0, z: 0 }
  time = 0
  hang = false
  state: Ending = 'flying'
  pull = 0
  way = 0
  swingX = 0
  swingZ = 0
  shake = 0
  berth: { readonly y: number } | null = null
  #start: Point = { x: 0, y: 0, z: 0 }
  #from: Turn = { x: 0, y: 0, z: 0, w: 1 }
  #yaw = 0
  #travel = 0
  #end = 0
  #offX = 0
  #offY = 0
  #offZ = 0
  #speedX = 0
  #speedZ = 0
  #lastS = 0
  #lastV = 0
  #here: Point = { x: 0, y: 0, z: 0 }
  #free = false
  #back = 0
  #since = 0
  #gone = 0
  #pace = 0
  #part = 0
  #turn = 0
  #facing = 0
  #home = 0

  constructor(route: Route, up: boolean, position: Point, rotation: Turn, calm = false) {
    this.route = route
    this.up = up
    this.airtime = airtime(route.length)
    const { spec } = route
    const start = this.#start
    start.x = position.x
    start.y = position.y
    start.z = position.z
    const from = this.#from
    from.x = rotation.x
    from.y = rotation.y
    from.z = rotation.z
    from.w = rotation.w
    const backX = 2 * (rotation.x * rotation.z + rotation.y * rotation.w)
    const backZ = 1 - 2 * (rotation.x * rotation.x + rotation.y * rotation.y)
    this.#yaw = Math.atan2(backX, backZ)
    const way = up ? 1 : -1
    this.#travel = this.#yaw + near(Math.atan2(-route.ux * way, -route.uz * way) - this.#yaw)
    this.#end = this.#travel + near((up ? spec.yaw : spec.sea) - this.#travel)
    const first = route.at(up ? 0 : route.length, this.#here)
    this.#offX = start.x - first.x
    this.#offY = start.y - first.y
    this.#offZ = start.z - first.z
    this.way = up ? 0 : route.length
    this.#lastS = route.along(this.way)
    this.#speedZ = calm ? 0 : 1.15
    this.#speedX = calm ? 0 : 0.4
  }

  get turned() {
    return this.#back > 0
  }

  get ends(): 'sea' | 'land' {
    return this.up !== this.turned ? 'land' : 'sea'
  }

  get whole() {
    return this.turned ? this.#since + this.#back : this.airtime
  }

  get total() {
    return HOOK + this.whole + REST
  }

  get left() {
    return Math.max(0, HOOK + this.whole - this.time)
  }

  get last() {
    return this.turned ? this.#home : this.#end
  }

  get share() {
    const t = this.time - HOOK
    return this.turned ? this.#part + (1 - this.#part) * clamp((t - this.#since) / this.#back) : clamp(t / this.airtime)
  }

  get returns() {
    return this.state === 'flying' && !this.#free && !this.turned && this.time > HOOK && this.time - HOOK < this.airtime * MIND
  }

  peek(ahead: number, out: Point) {
    const t = Math.min(this.whole, Math.max(0, this.time - HOOK + ahead))
    const gone = this.#along(t)
    return this.route.at(this.up ? gone : this.route.length - gone, out)
  }

  drop(x: number, y: number, z: number) {
    if (this.state !== 'flying') return false
    this.leave.x = x
    this.leave.y = y
    this.leave.z = z
    this.#free = true
    return true
  }

  back(berth: { readonly y: number } | null) {
    if (!this.returns) return false
    const { airtime, route, up } = this
    const t = this.time - HOOK
    const step = 1 / 240
    this.#part = this.share
    this.#gone = travelled(t / airtime) * route.length
    this.#pace = ((travelled((t + step) / airtime) - travelled(t / airtime)) * route.length) / step
    this.#since = t
    this.#turn = this.#facing
    this.#home = this.#turn + near((up ? route.spec.sea : route.spec.yaw) - this.#turn)
    this.#back = Math.max(3.4, 2.6 + this.#gone / HOMING)
    this.berth = berth
    return true
  }

  carry(real: number, position: Point, rotation: Turn) {
    if (this.#free) {
      this.state = 'dropped'
      return false
    }
    this.time += real
    const t = this.time - HOOK
    if (t < 0) {
      this.#hook(position, rotation)
      return true
    }
    this.hang = true
    const { route, up, whole } = this
    const left = whole - t
    const gone = this.#along(t)
    const way = (this.way = up ? gone : route.length - gone)
    route.at(way, position)
    this.#sway(real, route.along(way), left)
    const near = 1 - smooth(t / 1.5)
    const close = smooth((2.4 - left) / 2.2)
    this.pull = 1
    const pop = 1.25 * (1 - Math.exp(-5.2 * t) * Math.cos(8.2 * t)) * (1 - smooth((t - 0.5) / 1.6))
    const tiltX = MOST * Math.tanh(this.swingX / MOST)
    const tiltZ = MOST * Math.tanh(this.swingZ / MOST)
    const along = Math.sin(tiltX) * ROPE * 0.6
    const aside = Math.sin(tiltZ) * ROPE * 0.6
    const { ux, uz } = route
    position.x += this.#offX * near + ux * along - uz * aside
    position.z += this.#offZ * near + uz * along + ux * aside
    position.y += this.#offY * near + pop + ((this.berth?.y ?? 0) + DROOP) * close + DROOP * (1 - close) * (1 - near) + (2 - Math.cos(tiltX) - Math.cos(tiltZ)) * ROPE * 0.6
    if (this.turned) this.#facing = this.#turn + (this.#home - this.#turn) * smooth((t - this.#since) / (this.#back - 0.4))
    else {
      const away = this.#yaw + (this.#travel - this.#yaw) * smooth(t / 2.6)
      this.#facing = away + (this.#end - away) * smooth((3.4 - left) / 3)
    }
    const yaw = this.#facing + Math.sin(t * 1.3) * 0.2 * smooth(t / 2) * smooth((left - 0.6) / 2)
    this.#pose(yaw, -(ux * Math.sin(tiltX) - uz * Math.sin(tiltZ)), -(uz * Math.sin(tiltX) + ux * Math.sin(tiltZ)), rotation)
    if (left > -REST) return true
    this.leave.x = this.leave.z = 0
    this.leave.y = -0.4
    this.state = 'landed'
    return false
  }

  #along(t: number) {
    const { route, airtime } = this
    if (!this.turned) return travelled(t / airtime) * route.length
    const u = clamp((t - this.#since) / this.#back)
    const rest = (1 - u) ** 3
    return Math.min(route.length, rest * (this.#gone * (1 + 3 * u) + this.#pace * this.#back * u))
  }

  #hook(position: Point, rotation: Turn) {
    const { time } = this
    const start = this.#start
    const from = this.#from
    const press = time > GRAB ? Math.exp(-7 * (time - GRAB)) * Math.sin(Math.min(Math.PI, (time - GRAB) * 9)) : 0
    this.pull = smooth((time - GRAB - 0.1) / (HOOK - GRAB - 0.1))
    position.x = start.x
    position.y = start.y - press * 0.16
    position.z = start.z
    const flat = smooth((time - GRAB) / (HOOK - GRAB))
    const half = this.#yaw / 2
    const same = from.y * Math.sin(half) + from.w * Math.cos(half) < 0 ? -1 : 1
    const y = Math.sin(half) * same
    const w = Math.cos(half) * same
    rotation.x = from.x * (1 - flat)
    rotation.y = from.y + (y - from.y) * flat
    rotation.z = from.z * (1 - flat)
    rotation.w = from.w + (w - from.w) * flat
    const size = Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w)
    rotation.x /= size
    rotation.y /= size
    rotation.z /= size
    rotation.w /= size
  }

  #sway(real: number, s: number, left: number) {
    const v = (s - this.#lastS) / Math.max(real, 1e-5)
    const push = Math.max(-26, Math.min(26, (v - this.#lastV) / Math.max(real, 1e-5)))
    this.#lastS = s
    this.#lastV = v
    const calm = smooth(1 - left / SETTLE)
    const damp = 2 * WAVE * (LOOSE + calm * 0.9)
    this.#speedX += (-WAVE * WAVE * this.swingX - damp * this.#speedX - push * 0.075 * (1 - calm)) * real
    this.#speedZ += (-WAVE * WAVE * this.swingZ - damp * this.#speedZ) * real
    this.swingX += this.#speedX * real
    this.swingZ += this.#speedZ * real
  }

  #pose(yaw: number, upX: number, upZ: number, out: Turn) {
    const lean = Math.min(0.9, Math.hypot(upX, upZ))
    const angle = Math.asin(lean) / 2
    const size = lean > 1e-6 ? Math.sin(angle) / lean : 0
    const tx = upZ * size
    const tz = -upX * size
    const tw = Math.cos(angle)
    const sy = Math.sin(yaw / 2)
    const cy = Math.cos(yaw / 2)
    out.x = tx * cy - tz * sy
    out.y = tw * sy
    out.z = tz * cy + tx * sy
    out.w = tw * cy
  }
}
