import { quat, vec, type Quat, type Vec } from '../../physics/math.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { Physics } from '../../physics/world.ts'

const DOWN = vec(0, -1, 0)
const DEEP = 60
const CELL = 2.2
const SPAN = 8
const SIDE = SPAN * 2 + 1
const OUT = 15.4
const RISE = 0.8
const DROP = 1.7
const HEAD = 1.7
const ROOM = { x: 0.95, y: 0.5, z: 0.95 }
const BODY = { x: 0.98, y: 0.55, z: 2.02 }
const WHEEL = { x: 0.82, z: 1.3 }
const FLOATS = 1.2
const EVEN = 0.55
const FLAT = 0.84
const STEPS = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1]
const LEVEL: Quat = quat()

export interface Haven extends Vec {
  yaw: number
  afloat: boolean
}

export class Footing {
  readonly haven: Haven = { x: 0, y: 0, z: 0, yaw: 0, afloat: false }
  readonly under = { y: 0, up: 1, depth: -Infinity }
  readonly physics: Physics
  #vehicle: Vehicle
  #from = vec()
  #turn = quat()
  #tall = new Float32Array(SIDE * SIDE)
  #known = new Uint8Array(SIDE * SIDE)
  #open = new Uint16Array(SIDE * SIDE)

  constructor(vehicle: Vehicle) {
    this.#vehicle = vehicle
    this.physics = vehicle.physics
  }

  floor(x: number, y: number, z: number) {
    const { physics, under } = this
    const from = this.#from
    from.x = x
    from.y = y
    from.z = z
    const hit = physics.cast(from, DOWN, DEEP, 'solid', this.#vehicle.body.handle)
    const land = hit ? y - hit.distance : physics.ground.height(x, z)
    const level = physics.water.still(x, z)
    under.depth = level - land
    under.up = hit ? hit.normal.y : 1
    under.y = land
    if (level > land) {
      under.y = level
      under.up = 1
    }
    return under.y
  }

  room(x: number, y: number, z: number, yaw: number) {
    const from = this.#from
    const turn = this.#turn
    from.x = x
    from.y = y + 1.12
    from.z = z
    turn.y = Math.sin(yaw / 2)
    turn.w = Math.cos(yaw / 2)
    return !this.physics.occupied(from, turn, BODY)
  }

  even(x: number, y: number, z: number, yaw: number) {
    const { under } = this
    const middle = this.floor(x, y, z)
    const wet = under.depth > FLOATS
    if (under.up < FLAT) return false
    const rx = Math.cos(yaw)
    const rz = -Math.sin(yaw)
    for (let i = 0; i < 4; i++) {
      const side = i & 1 ? WHEEL.x : -WHEEL.x
      const along = i & 2 ? WHEEL.z : -WHEEL.z
      const floor = this.floor(x + rx * side - rz * along, y, z + rz * side + rx * along)
      if (Math.abs(floor - middle) > EVEN || under.up < FLAT || under.depth > FLOATS !== wet) return false
    }
    under.y = middle
    under.depth = wet ? Infinity : -Infinity
    return this.room(x, middle, z, yaw)
  }

  leads(x: number, y: number, z: number) {
    const { physics, under } = this
    const from = this.#from
    const tall = this.#tall
    const known = this.#known
    const open = this.#open
    known.fill(0)
    let count = 1
    open[0] = SPAN * SIDE + SPAN
    known[open[0]] = 1
    tall[open[0]] = y
    while (count) {
      let best = 0
      let far = -1
      for (let i = 0; i < count; i++) {
        const dx = (open[i] % SIDE) - SPAN
        const dz = Math.floor(open[i] / SIDE) - SPAN
        const reach = dx * dx + dz * dz
        if (reach <= far) continue
        far = reach
        best = i
      }
      const cell = open[best]
      open[best] = open[--count]
      const column = cell % SIDE
      const row = Math.floor(cell / SIDE)
      for (let s = 0; s < STEPS.length; s += 2) {
        const i = column + STEPS[s]
        const j = row + STEPS[s + 1]
        const next = j * SIDE + i
        if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || known[next]) continue
        const px = x + (i - SPAN) * CELL
        const pz = z + (j - SPAN) * CELL
        const floor = this.floor(px, tall[cell] + HEAD, pz)
        const change = floor - tall[cell]
        const reach = s < 8 ? 1 : Math.SQRT2
        if (change > RISE * reach || change < -DROP * reach) continue
        known[next] = 1
        from.x = px
        from.y = floor + 0.95
        from.z = pz
        if (physics.occupied(from, LEVEL, ROOM)) continue
        if (Math.hypot(px - x, pz - z) > OUT) return true
        tall[next] = floor
        open[count++] = next
      }
    }
    under.y = y
    return false
  }

  keep(x: number, y: number, z: number, yaw: number, afloat: boolean) {
    const { haven } = this
    haven.x = x
    haven.y = y
    haven.z = z
    haven.yaw = yaw
    haven.afloat = afloat
  }
}
