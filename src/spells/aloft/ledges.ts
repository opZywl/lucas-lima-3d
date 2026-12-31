import type { Ground } from '../../types.ts'
import type { Physics } from '../../physics/world.ts'
import type { Flock } from './flock.ts'
import { DOWN, roomy } from './room.ts'

const ROOM = 0.8
const EDGE = 0.6
const EDGES = [EDGE, 0, -EDGE, 0, 0, EDGE, 0, -EDGE]
const SIDES = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]
const HALL = 5
const STEP = 0.14
const LOW = 0.35
const HIGH = 3.4
const DEEP = 60
const WANTED = 6
const TRIES = 170
const APART = 3
const GOLDEN = 2.39996

export class Ledges {
  readonly flock: Flock
  #physics: Physics
  #ground: Ground
  #tried = 0
  #level: number
  readonly #from = { x: 0, y: 0, z: 0 }

  constructor(flock: Flock, physics: Physics, ground: Ground) {
    this.flock = flock
    this.#physics = physics
    this.#ground = ground
    const { x, y, z, radius } = flock.nest
    this.#level = SIDES.map(([dx, dz]) => this.#floor(x + dx * radius, z + dz * radius)).sort((a, b) => a - b)[SIDES.length >> 1]
    flock.within = y - this.#level > HALL
  }

  get done() {
    return this.#tried >= TRIES || this.flock.seats.length >= WANTED
  }

  #floor(x: number, z: number) {
    const from = this.#from
    from.x = x
    from.y = this.flock.nest.y
    from.z = z
    const hit = this.#physics.cast(from, DOWN, DEEP, 'solid')
    return Math.max(this.#ground.height(x, z), hit ? hit.point.y : -Infinity)
  }

  #flat(x: number, y: number, z: number) {
    for (let i = 0; i < EDGES.length; i += 2) if (Math.abs(this.#floor(x + EDGES[i], z + EDGES[i + 1]) - y) > STEP) return false
    const from = this.#from
    from.x = x
    from.y = y + ROOM + 0.02
    from.z = z
    return roomy(this.#physics, from, ROOM)
  }

  look(tries: number) {
    const { flock } = this
    const { nest, seats, within } = flock
    const [near, far] = within ? [nest.radius * 0.2, nest.radius * 0.9] : [nest.radius + 0.5, nest.radius + 9]
    for (let i = 0; i < tries && !this.done; i++) {
      const n = this.#tried++
      const angle = n * GOLDEN
      const reach = near + (far - near) * ((n * 0.618) % 1)
      const [x, z] = [nest.x + Math.sin(angle) * reach, nest.z + Math.cos(angle) * reach]
      if (seats.some((seat) => Math.hypot(seat.x - x, seat.z - z) < APART)) continue
      const y = this.#floor(x, z)
      const lift = y - (within ? this.#level : this.#ground.height(x, z))
      if (lift > HIGH || this.#physics.water.still(x, z) > y - 0.05) continue
      if (this.#flat(x, y, z)) flock.settle({ x, y, z, yaw: angle * 1.7, raised: lift > LOW, taken: false })
    }
  }
}
