import { clamp, damp, ease, lerp } from '../../wings/math.ts'
import { Route, type Spot } from '../../wings/sky/route.ts'
import { CRUISE, HAUL } from './plan.ts'
import ways from './ways.json' with { type: 'json' }

export type Place = 'home' | 'gate' | 'ward'
export type Goal = Place | 'drop'
export type Start = Place | 'dawn' | 'homelift' | 'wardlift'

interface Perch {
  x: number
  y: number
  z: number
  yaw: number
}

const spots = Object.fromEntries(Object.entries(ways.places).map(([name, { at, yaw }]) => [name, { x: at[0], y: at[1], z: at[2], yaw }])) as Record<Goal, Perch>
const loop = new Route(ways.loop, true, 2)
const routes = Object.fromEntries(Object.entries(ways.ways).map(([name, points]) => [name, new Route(points as Spot[], false, 1)])) as Record<`${Start}.go` | `${Goal}.land`, Route>
const end = (route: Route, at: number) => {
  const p = route.at(at, [0, 0, 0])
  return loop.near(p[0] as number, p[1] as number, p[2] as number, 0, loop.length, 0.5)
}
const joins = Object.fromEntries(Object.entries(routes).map(([name, route]) => [name, end(route, name.endsWith('go') ? route.length : 0)])) as Record<string, number>
const SHOW = [219.7, 35.2, 37.2] as const
const HOLD = 3.4
const FACE = 0.7
const OPEN = [24, 88] as const
const SOON = 45
const SINK = spots.drop.y - spots.ward.y
const halts: Partial<Record<Start, number>> = {
  dawn: routes['dawn.go'].near(...SHOW, 0, 130, 0.5),
  homelift: routes['homelift.go'].near(266, 52.6, 153.4, 0, 60, 0.1),
  wardlift: routes['wardlift.go'].near(303.2, 36.6, 104.2, 0, 20, 0.1)
}
const a = new Float32Array(3)
const b = new Float32Array(3)

export class Trip {
  from: Start = 'home'
  to: Goal = 'home'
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
  wait = false
  near = 0
  top = CRUISE
  readonly halt: Perch = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly end: Perch = { x: 0, y: 0, z: 0, yaw: 0 }
  #go = routes['home.go']
  #land = routes['home.land']
  #ring = 0
  #held = 0
  #stop = 0
  #sink = 0
  #risen = false

  spot(place: Goal) {
    return spots[place]
  }

  plan(from: Start, to: Goal, rounds: number, yaw = 0) {
    const lift = to === 'drop'
    this.from = from
    this.to = to
    this.#go = routes[`${from}.go`]
    this.#land = routes[`${to}.land`]
    const start = joins[`${from}.go`]
    let gap = joins[`${to}.land`] - start
    while (gap < 60) gap += loop.length
    this.#ring = lift ? 0 : gap + loop.length * Math.max(0, rounds - 1)
    this.#stop = halts[from] ?? 0
    this.#held = this.#sink = 0
    this.#risen = false
    this.top = lift ? HAUL : CRUISE
    this.along = this.speed = 0
    this.over = false
    this.wait = lift
    const spot = spots[to]
    Object.assign(this.end, spot)
    this.#land.at(this.#land.length - 6, a)
    this.end.yaw = Math.atan2(a[0] - spot.x, a[2] - spot.z)
    this.at(this.#stop, a)
    this.at(this.#stop - 9, b)
    const { halt } = this
    halt.x = a[0]
    halt.y = a[1]
    halt.z = a[2]
    halt.yaw = (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 > 1 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : yaw
  }

  settle() {
    if (this.to !== 'drop') return
    this.to = 'ward'
    this.end.y = spots.ward.y
    this.#sink = SINK
    this.top = CRUISE
    this.wait = false
  }

  get gate() {
    if (this.to !== 'drop') return -1
    const along = this.along - this.#go.length
    return along < OPEN[0] - SOON || along > OPEN[1] ? -1 : clamp((along - OPEN[0]) / (OPEN[1] - OPEN[0]), 0, 1)
  }

  get waiting() {
    return this.wait && this.#stop - this.along < 0.3 && this.speed < 0.7
  }

  get length() {
    return this.#go.length + this.#ring + this.#land.length
  }

  get first() {
    return this.#go.length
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

  start(yaw: number, risen = false) {
    this.#risen = risen
    this.along = risen ? SINK : 0
    this.speed = this.from === 'dawn' ? 17 : risen ? 1 : 7.5
    this.at(this.along, a)
    this.at(this.along + 5, b)
    this.x = a[0]
    this.y = a[1]
    this.z = a[2]
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]]
    this.slope = Math.atan2(b[1] - a[1], 5)
    this.yaw = dx * dx + dz * dz > 1 ? Math.atan2(-dx, -dz) : yaw
  }

  #ready(ahead: number, held: boolean) {
    const { along } = this
    if (this.from === 'dawn') return held ? 0.3 : ahead > 0 ? Math.min(17, Math.sqrt(0.4 + 9 * ahead)) : 4 - ahead * 0.6
    if (held) return Math.max(0, ahead) * 1.6
    const leap = this.#risen ? 1 + along * 0.5 : along < 8 ? lerp(8, 5.4, along / 8) : 1 + along * 0.55
    if (this.#stop === 0) return leap
    return ahead > 0 ? Math.min(leap, Math.sqrt(0.1 + 9 * ahead)) : 1.6 - ahead * 0.62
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
    const lift = this.to === 'drop'
    const cruise = lerp(this.top * (lift ? 1 - clamp(slope * 0.5, -0.12, 0.3) : 1), slope > 0 ? 6.4 : 8, steep)
    const dawn = this.from === 'dawn'
    const halt = this.#stop
    const ahead = halt - this.along
    const held = halt > 0 && ahead < 1 && (dawn ? this.#held < HOLD : this.wait)
    if (held) this.#held += dt
    const want = Math.min(dawn && ahead > 0 ? 17 : cruise, this.#ready(ahead, held), Math.sqrt((lift ? 0.2 : 2) + 2 * 2.7 * Math.max(0, left)))
    this.speed += clamp(want - this.speed, -7 * dt, 4.6 * dt)
    this.along = Math.min(this.wait ? halt : this.length, this.along + this.speed * dt)
    this.at(this.along, a)
    this.x = a[0]
    this.y = a[1] - this.#sink * (1 - ease(0, 16, left))
    this.z = a[2]
    this.show = dawn ? (ahead > 0 ? 1 - ease(1, 13, ahead) : held ? 1 : 1 - ease(1.5, 9, -ahead)) : 0
    if (this.show > 0.4) this.yaw = FACE
    const near = (this.near = halt > 0 && !dawn ? 1 - ease(1, 11, Math.abs(ahead)) : 0)
    const loose = halt > 0 ? Math.min(6.4, halt * 0.3) : 6.4
    this.leap = Math.max(dawn || this.#risen ? 0 : 1 - ease(loose, loose + 1.8, this.along), lift ? 0 : 1 - ease(5.4, 8.4, left))
    this.flare = Math.max((1 - ease(5, 26, left)) * (lift ? ease(0, 7, left) : 1), this.show * 0.9, near * 0.5)
    this.hover = Math.max(steep * (slope > 0 ? 1 : 0.6), dawn ? this.show : 1 - ease(4, 16, this.along), near)
    this.tight = Math.max(dawn ? 0 : 1 - ease(8, 24, this.along), 1 - ease(6, 20, left)) * (1 - near)
    const lazy = Math.sin(this.along * 0.045) > 0.1 ? 0 : 0.55
    this.effort = Math.max(lazy, 0.1 + slope * 2.4 + (want - this.speed) * 0.25, this.hover, this.flare * 0.9)
    this.over = left < 0.06
  }
}
