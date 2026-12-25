import type { Surface } from '../types.ts'
import type { BodyState } from './body.ts'
import { BUMP, DROOP, RADIUS, TRAVEL, restLoad, type Seat } from './car.ts'
import { clamp, vec } from './math.ts'
import { ripple, SURFACES } from './surfaces.ts'
import { Tyre } from './tyre.ts'
import type { Physics } from './world.ts'

const HEADROOM = 0.14
const TOP = RADIUS + BUMP + HEADROOM
const SPAN = TRAVEL + HEADROOM
const PROBES = [
  { along: 0, side: 0 },
  { along: 0.3, side: -0.05 },
  { along: -0.3, side: 0.05 },
  { along: 0.16, side: 0.06 },
  { along: -0.16, side: -0.06 }
].map((probe) => ({ ...probe, drop: Math.sqrt(RADIUS * RADIUS - probe.along * probe.along) }))

const FLAT = 0.012
const STOP_AT = TRAVEL - 0.045
const DROOP_PACE = 4.2
const CORNER_MASS = 430
const STIFF = { front: restLoad({ x: 0, z: 0, front: true }) / DROOP, rear: restLoad({ x: 0, z: 0, front: false }) / DROOP }

export class Wheel {
  readonly seat: Seat
  readonly tyre = new Tyre()
  readonly rest: number
  steer = 0
  angle = 0
  travel = DROOP
  contact = false
  surface: Surface = 'asphalt'
  load = 0
  dynamic = -1
  point = vec()
  normal = vec(0, 1, 0)
  ahead = vec(0, 0, -1)
  side = vec(1, 0, 0)
  velocity = vec()
  closing = 0
  #support = 0
  #top = vec()
  #origin = vec()
  #down = vec()
  #ground = vec()
  #found = new Float64Array(3)

  constructor(seat: Seat) {
    this.seat = seat
    this.rest = restLoad(seat)
  }

  probe(physics: Physics, state: BodyState, ignore: number, dt: number) {
    const { right, up, back } = state
    const sin = Math.sin(this.steer)
    const cos = Math.cos(this.steer)
    const hx = -right.x * sin - back.x * cos
    const hy = -right.y * sin - back.y * cos
    const hz = -right.z * sin - back.z * cos
    const sx = right.x * cos - back.x * sin
    const sy = right.y * cos - back.y * sin
    const sz = right.z * cos - back.z * sin
    const top = state.toWorld(this.seat.x, TOP, this.seat.z, this.#top)
    this.#down.x = -up.x
    this.#down.y = -up.y
    this.#down.z = -up.z
    let length = SPAN
    let touched = false
    let struck = -1
    let atX = 0
    let atZ = 0
    const { normal } = this
    let nx = up.x
    let ny = up.y
    let nz = up.z
    const found = this.#found
    for (let i = 0; i < PROBES.length; i++) {
      if (i === 3 && Math.abs(found[1] + found[2] - 2 * found[0]) < FLAT) break
      const { along, side, drop } = PROBES[i]
      if (i < 3) found[i] = i * 9
      this.#origin.x = top.x + hx * along + sx * side
      this.#origin.y = top.y + hy * along + sy * side
      this.#origin.z = top.z + hz * along + sz * side
      const hit = physics.cast(this.#origin, this.#down, SPAN + drop, 'wheel', ignore)
      if (!hit) continue
      if (i < 3) found[i] = hit.distance
      if (hit.distance - drop >= length) continue
      const { normal: n } = hit
      if (n.x * up.x + n.y * up.y + n.z * up.z < 0.3) continue
      length = hit.distance - drop
      touched = true
      nx = n.x
      ny = n.y
      nz = n.z
      struck = hit.collider
      atX = hit.point.x
      atZ = hit.point.z
      this.dynamic = hit.dynamic
    }
    if (touched) {
      this.surface = physics.surfaceOf(struck, atX, atZ)
      const feel = SURFACES[this.surface]
      length = Math.max(0, length - ripple(top.x, top.z, feel.wave) * feel.bump)
    }
    const upright = up.y > 0.4
    if (touched && upright) {
      const pace = Math.abs(state.velocity.x * hx + state.velocity.y * hy + state.velocity.z * hz)
      let support = top.y - up.y * (length + RADIUS)
      if (this.contact) support = Math.min(support, this.#support + (pace * 1.7 + 0.6) * dt)
      this.#support = support
      length = clamp((top.y - support) / up.y - RADIUS, 0, SPAN)
    }
    const before = this.travel
    const wanted = SPAN - length
    const lowest = before - DROOP_PACE * dt
    const met = this.contact
    this.contact = touched && wanted > 0 && wanted >= lowest
    this.travel = Math.max(wanted, lowest, 0)
    const blend = met && this.contact ? 0.4 : 1
    normal.x += (nx - normal.x) * blend
    normal.y += (ny - normal.y) * blend
    normal.z += (nz - normal.z) * blend
    const size = Math.sqrt(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z) || 1
    normal.x /= size
    normal.y /= size
    normal.z /= size
    const reach = SPAN - this.travel + RADIUS
    this.point.x = top.x - up.x * reach
    this.point.y = top.y - up.y * reach
    this.point.z = top.z - up.z * reach
    if (!this.contact) {
      this.load = 0
      this.closing = 0
      this.dynamic = -1
      return
    }
    state.velocityAt(this.point, this.velocity)
    if (this.dynamic >= 0) {
      const ground = physics.dynamics.bodies[this.dynamic].velocityAtPoint(this.point, this.#ground)
      this.velocity.x -= ground.x
      this.velocity.y -= ground.y
      this.velocity.z -= ground.z
    }
    const dot = hx * normal.x + hy * normal.y + hz * normal.z
    const ax = hx - normal.x * dot
    const ay = hy - normal.y * dot
    const az = hz - normal.z * dot
    const long = Math.sqrt(ax * ax + ay * ay + az * az) || 1
    this.ahead.x = ax / long
    this.ahead.y = ay / long
    this.ahead.z = az / long
    this.side.x = this.ahead.y * normal.z - this.ahead.z * normal.y
    this.side.y = this.ahead.z * normal.x - this.ahead.x * normal.z
    this.side.z = this.ahead.x * normal.y - this.ahead.y * normal.x
    this.closing = -(this.velocity.x * normal.x + this.velocity.y * normal.y + this.velocity.z * normal.z)
    const profile = met ? clamp((this.travel - before) / dt - this.closing, -1.2, 1.2) * 0.6 : 0
    this.load = this.#spring(this.closing + profile, dt)
  }

  #spring(rate: number, dt: number) {
    const stiff = this.seat.front ? STIFF.front : STIFF.rear
    const spring = this.travel * stiff
    const pace = Math.abs(rate)
    const damper = rate > 0 ? (2700 * rate) / (1 + pace / 1.2) + 1300 * rate : (4800 * rate) / (1 + pace / 2) + 700 * rate
    const over = this.travel - STOP_AT
    let stop = 0
    if (over > 0) {
      stop = over * 60000 + over * over * 2.9e6
      stop = rate > 0 ? stop + 14000 * rate * Math.min(1, over / 0.05) : stop * 0.3
    }
    const most = this.rest * 1.6 + (CORNER_MASS * Math.max(0, rate + 0.35)) / dt
    return clamp(spring + damper + stop, 0, Math.max(most, spring))
  }

  reset(spin = 0) {
    this.tyre.reset(spin)
    this.angle = 0
    this.steer = 0
    this.travel = DROOP
    this.contact = false
    this.load = 0
    this.dynamic = -1
  }
}
