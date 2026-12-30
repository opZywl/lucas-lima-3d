import lair from '../../shared/lair.json' with { type: 'json' }
import { PACE } from '../physics/pace.ts'
import type { Vehicle } from '../physics/vehicle.ts'
import type { Physics, PhysicsPart } from '../physics/world.ts'

type Spot = { x: number; y: number; z: number }

const { points, round: ROUND, from: FROM } = lair.slide
const GRAVITY = 9.81
const WIDE = ROUND + 1.2
const LOW = -1.2
const HIGH = 6.5
const SOFT = 3
const RIM = 1.12
const OWN = 1.7
const NEAR = 5.5
const AHEAD = 0.62
const TURN = 9
const LEVEL = 5
const TIPPED = 0.16
const SETTLE = 1.6
const LEAST = 17 / PACE
const LAST = 31 / PACE
const MOST = 39 / PACE
const RUSH = 47 / PACE
const SHOVE = 4.4
const RUNUP = 45
const COAST = 3.1
const DRAG = 0.8
const WHOLE = 26
const FLOAT = 3.7
const FALLING = 2.6
const GLIDE = 1.6
const STRAIGHT = 1.4
const HOLD = 9
const HELD = 1.5 * PACE
const PLOUGH = 0.42
const CALM = 14 / PACE

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const unit = (v: number) => clamp(v, 0, 1)
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

const spline = (at: number, k: number) => {
  const i = clamp(Math.floor(at), 0, points.length - 2)
  const t = at - i
  const a = points[Math.max(0, i - 1)][k]
  const b = points[i][k]
  const c = points[i + 1][k]
  const d = points[Math.min(points.length - 1, i + 2)][k]
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
}

const trace = () => {
  const every = 12
  const fine = Array.from({ length: (points.length - 1) * every + 1 }, (_, i) => [0, 1, 2].map((k) => spline(i / every, k)))
  const far = [0]
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][2] - fine[i - 1][2]))
  const long = far[far.length - 1]
  const count = Math.round(long)
  const spots = new Float64Array((count + 1) * 3)
  for (let i = 0, j = 0; i <= count; i++) {
    const goal = (i * long) / count
    while (j < far.length - 2 && far[j + 1] < goal) j++
    const t = (goal - far[j]) / (far[j + 1] - far[j])
    for (let k = 0; k < 3; k++) spots[i * 3 + k] = mix(fine[j][k], fine[j + 1][k], t)
  }
  const ways = new Float64Array((count + 1) * 3)
  for (let i = 0; i <= count; i++) {
    const a = Math.max(0, i - 1) * 3
    const b = Math.min(count, i + 1) * 3
    const size = Math.hypot(spots[b] - spots[a], spots[b + 1] - spots[a + 1], spots[b + 2] - spots[a + 2])
    for (let k = 0; k < 3; k++) ways[i * 3 + k] = (spots[b + k] - spots[a + k]) / size
  }
  const bends = new Float64Array(count + 1)
  for (let i = 0; i <= count; i++) {
    const a = Math.max(0, i - 3) * 3
    const b = Math.min(count, i + 3) * 3
    bends[i] = Math.atan2(ways[a + 2] * ways[b] - ways[a] * ways[b + 2], ways[a] * ways[b] + ways[a + 2] * ways[b + 2]) / ((b - a) / 3)
  }
  return { count, spots, ways, bends }
}

const { count, spots, ways, bends } = trace()
export const LONG = count

const [west, east, north, south] = [0, 2].flatMap((k) => {
  const list = points.map((one) => one[k])
  return [Math.min(...list) - 9, Math.max(...list) + 9]
})

export interface Seat {
  at: number
  aside: number
  high: number
}

export function seatOf({ x, y, z }: Spot, last = -1, out: Seat = { at: 0, aside: 0, high: 0 }) {
  const [a, b] = last < 0 ? [0, count] : [Math.max(0, Math.floor(last) - 8), Math.min(count, Math.ceil(last) + 8)]
  let near = Infinity
  let best = a
  for (let i = a; i <= b; i++) {
    const far = (spots[i * 3] - x) ** 2 + (spots[i * 3 + 2] - z) ** 2 + ((spots[i * 3 + 1] - y) * 0.6) ** 2
    if (far >= near) continue
    near = far
    best = i
  }
  const k = best * 3
  const dx = x - spots[k]
  const dz = z - spots[k + 2]
  const flat = Math.hypot(ways[k], ways[k + 2])
  const along = (dx * ways[k] + dz * ways[k + 2]) / flat
  out.at = best + along
  out.aside = (dz * ways[k] - dx * ways[k + 2]) / flat
  out.high = y - spots[k + 1] - (along * ways[k + 1]) / flat
  return out
}

export const spotAt = (at: number, k: number) => {
  const i = clamp(Math.floor(at), 0, count - 1)
  return mix(spots[i * 3 + k], spots[i * 3 + 3 + k], at - i)
}
const wayAt = (at: number, k: number) => {
  const i = clamp(Math.floor(at), 0, count - 1)
  return mix(ways[i * 3 + k], ways[i * 3 + 3 + k], clamp(at - i, 0, 1))
}
const bendAt = (at: number) => bends[clamp(Math.round(at), 0, count)]
const curl = (at: number) => unit((at - FROM) / 12) * unit((count - at) / 14)

const dot = (a: Spot, b: Spot) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: Spot, b: Spot, out: Spot) => {
  out.x = a.y * b.z - a.z * b.y
  out.y = a.z * b.x - a.x * b.z
  out.z = a.x * b.y - a.y * b.x
  return out
}
const add = (to: Spot, way: Spot, much: number) => {
  to.x += way.x * much
  to.y += way.y * much
  to.z += way.z * much
}
const spot = (): Spot => ({ x: 0, y: 0, z: 0 })

export class Slide implements PhysicsPart {
  state: 'off' | 'ride' | 'leap' | 'land' = 'off'
  pace = 0
  rides = 0
  readonly seat: Seat = { at: -1, aside: 0, high: 0 }
  #vehicle: Vehicle
  #detach: () => void
  #way = 1
  #whole = false
  #flown = 0
  #ahead = spot()
  #up = spot()
  #tangent = spot()
  #side = spot()
  #slope = spot()
  #goal = spot()
  #axis = spot()

  constructor(physics: Physics, vehicle: Vehicle) {
    this.#vehicle = vehicle
    this.#detach = physics.attach(this)
  }

  before(dt: number) {
    const { body, ride, wrecked } = this.#vehicle
    if (ride || wrecked) return this.#leave()
    if (this.state === 'leap') return this.#fly(dt)
    if (this.state === 'land') return this.#hold(dt)
    const p = body.translation()
    if (p.x < west || p.x > east || p.z < north || p.z > south) return this.#leave()
    const riding = this.state === 'ride'
    const { at, aside, high } = seatOf(p, riding ? this.seat.at : -1, this.seat)
    if (riding && at > count - 0.6 && this.pace > 0) return this.#jump()
    if (at < FROM || at > count - 0.6 || Math.abs(aside) > WIDE || high < LOW || high > HIGH) return this.#leave()
    this.#pose()
    this.#face(at)
    const v = body.linvel()
    const w = body.angvel()
    const along = dot(v, this.#tangent)
    const faced = dot(this.#ahead, this.#tangent)
    if (!riding || Math.abs(faced) > 0.35) this.#way = faced < 0 ? -1 : 1
    this.#whole = riding ? this.#whole : at < WHOLE
    this.state = 'ride'
    this.pace = along * PACE
    const share = unit((at - FROM) / SOFT)
    const reach = NEAR + Math.max(0, along) * AHEAD
    const wide = this.#aim(p, at + reach, along)
    add(w, this.#up, this.#turning(w, along) * ease(TURN, dt) * share)
    this.#right(w, at, aside, dt, share)
    body.setAngvel(w, true)
    const slip = dot(v, this.#slope)
    const home = clamp((wide - aside) * (Math.max(0, along) / reach) * 0.9, -5, 5)
    add(v, this.#slope, clamp((home - slip) * ease(SETTLE, dt), -9 * dt, 9 * dt) * share)
    add(v, this.#tangent, this.#push(at, along) * dt)
    body.setLinvel(v, true)
  }

  #pose() {
    const { x, y, z, w } = this.#vehicle.body.rotation()
    const ahead = this.#ahead
    ahead.x = -2 * (x * z + w * y)
    ahead.y = -2 * (y * z - w * x)
    ahead.z = 2 * (x * x + y * y) - 1
    const up = this.#up
    up.x = 2 * (x * y - w * z)
    up.y = 1 - 2 * (x * x + z * z)
    up.z = 2 * (y * z + w * x)
  }

  #face(at: number) {
    const t = this.#tangent
    t.x = wayAt(at, 0)
    t.y = wayAt(at, 1)
    t.z = wayAt(at, 2)
    const flat = Math.hypot(t.x, t.z)
    this.#side.x = -t.z / flat
    this.#side.z = t.x / flat
  }

  #aim(p: Spot, goal: number, along: number) {
    const lean = clamp(Math.atan((along * along * bendAt(goal)) / GRAVITY), -RIM, RIM) * curl(goal)
    const wide = clamp(Math.sin(lean) * ROUND + this.#vehicle.input.steer * OWN, -ROUND * 0.9, ROUND * 0.9)
    const x = wayAt(goal, 0)
    const z = wayAt(goal, 2)
    const flat = Math.hypot(x, z)
    this.#goal.x = spotAt(goal, 0) - (z / flat) * wide - p.x
    this.#goal.y = spotAt(goal, 1) + (1 - Math.cos(lean)) * ROUND - p.y
    this.#goal.z = spotAt(goal, 2) + (x / flat) * wide - p.z
    return wide
  }

  #turning(w: Spot, along: number) {
    const goal = this.#goal
    const gap = Math.atan2(dot(cross(this.#ahead, goal, this.#axis), this.#up) * this.#way, dot(this.#ahead, goal) * this.#way)
    const wanted = (2 * Math.max(Math.abs(along), 3) * Math.sin(clamp(gap, -1.4, 1.4))) / Math.hypot(goal.x, goal.y, goal.z) + gap * 0.8
    return clamp(wanted, -4, 4) - dot(w, this.#up)
  }

  #right(w: Spot, at: number, aside: number, dt: number, share: number) {
    const tilt = Math.asin(clamp(aside / ROUND, -0.96, 0.96)) * curl(at)
    const side = this.#side
    const t = this.#tangent
    const slope = this.#slope
    slope.x = Math.cos(tilt) * side.x
    slope.y = Math.sin(tilt)
    slope.z = Math.cos(tilt) * side.z
    const normal = cross(slope, t, this.#goal)
    const axis = cross(this.#up, normal, this.#axis)
    const size = Math.hypot(axis.x, axis.y, axis.z)
    if (size < TIPPED) return
    axis.x /= size
    axis.y /= size
    axis.z /= size
    add(w, axis, (Math.atan2(size, dot(this.#up, normal)) * LEVEL - dot(w, axis)) * ease(LEVEL * 2, dt) * share)
  }

  #push(at: number, along: number) {
    const { input } = this.#vehicle
    const most = input.boost ? RUSH : MOST
    const drag = along > most ? (along - most) * DRAG : 0
    const uphill = this.#way < 0
    if ((input.brake > 0.1 && !uphill) || Number(input.handbrake) > 0.1) return -drag
    const least = mix(LEAST, LAST, unit((at - count + RUNUP) / (RUNUP * 0.5)))
    const shove = SHOVE * (uphill ? 2 : 1) * unit((least - along) / 2)
    return shove + (uphill || input.throttle < 0.1 ? COAST * unit(at - FROM) : 0) - drag
  }

  #jump() {
    this.state = 'leap'
    this.#flown = 0
    if (this.#whole) this.rides++
  }

  #fly(dt: number) {
    const { body, wheels } = this.#vehicle
    this.#flown += dt
    if (this.#flown > 0.4 && (this.#flown > FALLING * PACE || wheels.some((wheel) => wheel.contact))) return this.#touch()
    const v = body.linvel()
    v.y += FLOAT * dt
    body.setLinvel(v, true)
    this.#level(dt, GLIDE)
    this.#point(v, dt)
  }

  #point(v: Spot, dt: number) {
    const { body } = this.#vehicle
    const { x, z } = this.#ahead
    if (Math.hypot(x, z) < 0.5) return
    const gap = Math.atan2((z * v.x - x * v.z) * this.#way, (x * v.x + z * v.z) * this.#way)
    const w = body.angvel()
    w.y += (gap * STRAIGHT - w.y) * ease(GLIDE, dt)
    body.setAngvel(w, true)
  }

  #touch() {
    this.#leave()
    this.state = 'land'
    this.#flown = 0
  }

  #hold(dt: number) {
    this.#flown += dt
    if (this.#flown > HELD) return this.#leave()
    this.#level(dt, HOLD)
    const { body, wheels } = this.#vehicle
    if (!wheels.some((wheel) => wheel.contact && wheel.surface === 'snow')) return
    const v = body.linvel()
    const fast = Math.hypot(v.x, v.z)
    if (fast < CALM) return
    const much = Math.max(CALM / fast, Math.exp(-PLOUGH * dt))
    v.x *= much
    v.z *= much
    body.setLinvel(v, true)
  }

  #level(dt: number, rate: number) {
    this.#pose()
    const { body } = this.#vehicle
    const { x, y, z } = this.#up
    const size = Math.hypot(x, z)
    if (size < 0.03) return
    const axis = this.#axis
    axis.x = -z / size
    axis.y = 0
    axis.z = x / size
    const w = body.angvel()
    add(w, axis, (Math.atan2(size, y) * LEVEL - dot(w, axis)) * ease(rate, dt))
    body.setAngvel(w, true)
  }

  #leave() {
    this.state = 'off'
    this.seat.at = -1
    this.pace = 0
    this.#whole = false
  }

  dispose() {
    this.#detach()
  }
}
