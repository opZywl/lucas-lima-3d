import type { Surface } from '../types.ts'
import type { BodyState } from './body.ts'
import { LEGS, MASS, RADIUS, type Seat, type Stance } from './car.ts'
import { vec } from './math.ts'
import type { Physics } from './world.ts'

const HEAD = 0.5
const TOP = RADIUS + HEAD
const PROBES = [0, 0.27, -0.27].map((along) => ({ along, arch: Math.sqrt(RADIUS * RADIUS - along * along) }))
const STEEP = 0.3
const SINK = 4.4
const RISE = 1.9
const REIN = 7.9
const SOFT = 0.1
const STOP = 70
const MOST = 46
const BURIED = 0.1

export class Wheel {
  readonly seat: Seat
  stance: Stance = 'low'
  steer = 0
  angle = 0
  whirl = 0
  drop = 0
  contact = false
  surface: Surface = 'asphalt'
  load = 0
  slip = 0
  dynamic = -1
  forward = 0
  sideways = 0
  running = 0
  stretch = 0
  sliding = 0
  point = vec()
  normal = vec(0, 1, 0)
  ahead = vec(0, 0, -1)
  side = vec(1, 0, 0)
  velocity = vec()
  ground = vec()
  #top = vec()
  #origin = vec()
  #down = vec()

  constructor(seat: Seat) {
    this.seat = seat
  }

  probe(physics: Physics, state: BodyState, ignore: number) {
    const { right, up, back } = state
    const { normal, point } = this
    const { stiff } = LEGS[this.stance]
    const free = this.#free()
    const sin = Math.sin(this.steer)
    const cos = Math.cos(this.steer)
    const hx = -right.x * sin - back.x * cos
    const hy = -right.y * sin - back.y * cos
    const hz = -right.z * sin - back.z * cos
    const top = state.toWorld(this.seat.x, TOP, this.seat.z, this.#top)
    this.#down.x = -up.x
    this.#down.y = -up.y
    this.#down.z = -up.z
    const span = HEAD + free
    let length = span
    let struck = -1
    let atX = 0
    let atZ = 0
    this.dynamic = -1
    for (const { along, arch } of PROBES) {
      this.#origin.x = top.x + hx * along
      this.#origin.y = top.y + hy * along
      this.#origin.z = top.z + hz * along
      const hit = physics.cast(this.#origin, this.#down, length + arch, 'wheel', ignore)
      if (!hit || hit.distance - arch >= length) continue
      const { normal: n } = hit
      if (n.x * up.x + n.y * up.y + n.z * up.z < STEEP) continue
      length = Math.max(0, hit.distance - arch)
      normal.x = n.x
      normal.y = n.y
      normal.z = n.z
      struck = hit.collider
      atX = hit.point.x
      atZ = hit.point.z
      this.dynamic = hit.dynamic
    }
    this.contact = struck >= 0
    this.load = 0
    const reach = length + RADIUS
    point.x = top.x - up.x * reach
    point.y = top.y - up.y * reach
    point.z = top.z - up.z * reach
    if (!this.contact) {
      normal.x = up.x
      normal.y = up.y
      normal.z = up.z
      return
    }
    this.drop = length - HEAD
    this.surface = physics.surfaceOf(struck, atX, atZ)
    state.velocityAt(point, this.velocity)
    const { ground } = this
    ground.x = ground.y = ground.z = 0
    if (this.dynamic >= 0) {
      physics.dynamics.bodies[this.dynamic].velocityAtPoint(point, ground)
      this.velocity.x -= ground.x
      this.velocity.y -= ground.y
      this.velocity.z -= ground.z
    }
    const lean = hx * normal.x + hy * normal.y + hz * normal.z
    const ax = hx - normal.x * lean
    const ay = hy - normal.y * lean
    const az = hz - normal.z * lean
    const size = Math.sqrt(ax * ax + ay * ay + az * az) || 1
    this.ahead.x = ax / size
    this.ahead.y = ay / size
    this.ahead.z = az / size
    this.side.x = this.ahead.y * normal.z - this.ahead.z * normal.y
    this.side.y = this.ahead.z * normal.x - this.ahead.x * normal.z
    this.side.z = this.ahead.x * normal.y - this.ahead.y * normal.x
    const facing = Math.max(0.1, normal.x * up.x + normal.y * up.y + normal.z * up.z)
    const rate = -(this.velocity.x * normal.x + this.velocity.y * normal.y + this.velocity.z * normal.z) / facing
    const over = -this.drop - SOFT
    const stop = over > 0 ? STOP * over : 0
    this.load = MASS * Math.min(MOST, Math.max(0, (stiff * (free - this.drop)) / facing + rate * (rate > 0 ? SINK : over > 0 ? REIN : RISE) + stop)) * (length < BURIED ? 0.25 + (length / BURIED) * 0.75 : 1)
  }

  hang(step: number) {
    if (this.contact) return
    this.drop += (this.#free() - this.drop) * (1 - Math.exp(-step * 20))
  }

  #free() {
    return Math.max(LEGS[this.stance].free, LEGS.low.free + this.stretch)
  }

  reset(turn = 0) {
    this.stance = 'low'
    this.angle = this.steer = this.drop = this.load = this.slip = this.forward = this.sideways = this.running = this.sliding = this.stretch = 0
    this.whirl = turn
    this.contact = false
    this.dynamic = -1
  }
}
