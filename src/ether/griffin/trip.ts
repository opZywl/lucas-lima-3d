import { clamp, damp, ease, lerp } from '../../wings/math.ts'
import { Route, type Spot } from '../../wings/sky/route.ts'
import { CRUISE } from './plan.ts'
import ways from './ways.json' with { type: 'json' }

export type Place = 'home' | 'gate' | 'ward'
export type Start = Place | 'dawn'

interface Perch {
  x: number
  y: number
  z: number
  yaw: number
}

const spots = Object.fromEntries(Object.entries(ways.places).map(([name, { at, yaw }]) => [name, { x: at[0], y: at[1], z: at[2], yaw }])) as Record<Place, Perch>
const loop = new Route(ways.loop, true, 2)
const routes = Object.fromEntries(Object.entries(ways.ways).map(([name, points]) => [name, new Route(points as Spot[], false, 1)])) as Record<`${Start}.${'go' | 'land'}`, Route>
const end = (route: Route, at: number) => {
  const p = route.at(at, [0, 0, 0])
  return loop.near(p[0] as number, p[1] as number, p[2] as number, 0, loop.length, 0.5)
}
const joins = Object.fromEntries(Object.entries(routes).map(([name, route]) => [name, end(route, name.endsWith('go') ? route.length : 0)])) as Record<string, number>
const SHOW = [219.7, 35.2, 37.2] as const
const HOLD = 3.4
const FACE = 0.7
const show = routes['dawn.go'].near(...SHOW, 0, 130, 0.5)
const a = new Float32Array(3)
const b = new Float32Array(3)

export class Trip {
  from: Start = 'home'
  to: Place = 'home'
  x = 0
  y = 0
  z = 0
  yaw = 0
  speed = 0
  slope = 0
  effort = 1
  flare = 0
  hover = 0
  tight = 0
  leap = 0
  show = 0
  along = 0
  over = false
  readonly end: Perch = { x: 0, y: 0, z: 0, yaw: 0 }
  #go = routes['home.go']
  #land = routes['home.land']
  #ring = 0
  #held = 0

  spot(place: Place) {
    return spots[place]
  }

  plan(from: Start, to: Place, rounds: number) {
    this.from = from
    this.to = to
    this.#go = routes[`${from}.go`]
    this.#land = routes[`${to}.land`]
    const start = joins[`${from}.go`]
    let gap = joins[`${to}.land`] - start
    while (gap < 60) gap += loop.length
    this.#ring = gap + loop.length * Math.max(0, rounds - 1)
    this.along = 0
    this.#held = 0
    this.speed = 0
    this.over = false
    const spot = spots[to]
    Object.assign(this.end, spot)
    this.#land.at(this.#land.length - 6, a)
    this.end.yaw = Math.atan2(a[0] - spot.x, a[2] - spot.z)
  }

  get length() {
    return this.#go.length + this.#ring + this.#land.length
  }

  get left() {
    return this.length - this.along
  }

  get nearing() {
    return this.left < 14
  }

  at(s: number, out: Float32Array) {
    const first = this.#go.length
    if (s < first) return this.#go.at(s, out)
    if (s < first + this.#ring) return loop.at(joins[`${this.from}.go`] + s - first, out)
    return this.#land.at(s - first - this.#ring, out)
  }

  start() {
    this.speed = this.from === 'dawn' ? 17 : 7.5
    this.at(0, a)
    this.at(5, b)
    this.x = a[0]
    this.y = a[1]
    this.z = a[2]
    this.slope = Math.atan2(b[1] - a[1], 5)
    this.yaw = Math.atan2(a[0] - b[0], a[2] - b[2])
  }

  step(dt: number) {
    const { left } = this
    this.at(this.along + 4, b)
    this.at(this.along, a)
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const flat = Math.sqrt(dx * dx + dz * dz)
    const slope = Math.atan2(dy, Math.max(flat, 0.2))
    this.slope += (slope - this.slope) * damp(3.2, dt)
    if (flat > 1 && left > 5) this.yaw = Math.atan2(-dx, -dz)
    const steep = clamp((Math.abs(slope) - 0.45) / 0.7, 0, 1)
    const cruise = lerp(CRUISE, slope > 0 ? 6.4 : 8, steep)
    const dawn = this.from === 'dawn'
    const ahead = show - this.along
    const held = dawn && ahead < 1 && this.#held < HOLD
    if (held) this.#held += dt
    const ready = held ? 0.3 : dawn ? (ahead > 0 ? Math.min(17, Math.sqrt(0.4 + 9 * ahead)) : 4 - ahead * 0.6) : this.along < 8 ? lerp(8, 5.4, this.along / 8) : 1 + this.along * 0.55
    const want = Math.min(dawn && ahead > 0 ? 17 : cruise, ready, Math.sqrt(2 + 2 * 2.7 * Math.max(0, left)))
    this.speed += clamp(want - this.speed, -7 * dt, 4.6 * dt)
    this.along = Math.min(this.length, this.along + this.speed * dt)
    this.at(this.along, a)
    this.x = a[0]
    this.y = a[1]
    this.z = a[2]
    this.show = dawn ? (ahead > 0 ? 1 - ease(1, 13, ahead) : held ? 1 : 1 - ease(1.5, 9, -ahead)) : 0
    if (this.show > 0.4) this.yaw = FACE
    this.leap = Math.max(dawn ? 0 : 1 - ease(6.4, 8.2, this.along), 1 - ease(5.4, 8.4, left))
    this.flare = Math.max(1 - ease(5, 26, left), this.show * 0.9)
    this.hover = Math.max(steep * (slope > 0 ? 1 : 0.6), dawn ? this.show : 1 - ease(4, 16, this.along))
    this.tight = Math.max(dawn ? 0 : 1 - ease(8, 24, this.along), 1 - ease(6, 20, left))
    const lazy = Math.sin(this.along * 0.045) > 0.1 ? 0 : 0.55
    this.effort = Math.max(lazy, 0.1 + slope * 2.4 + (want - this.speed) * 0.25, this.hover, this.flare * 0.9)
    this.over = left < 0.06
  }
}
