import { clamp, unit, vec } from '../../physics/math.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { Footing } from './footing.ts'
import { Hold, type Pedals, type Rule } from './hold.ts'
import { Lane } from './lane.ts'

const TOP = 46
const WILD = 30
const SLOW = 13
const AHEAD = 1.05
const LOOK = 60
const NOSE = 2.6
const EASE = 40
const SPARE = 1.5
const HARD = 90
const KICK = 13
const PUSH = 16
const HOLDING = 1.4
const HAND = 2.6
const RAYS = [0, 0, 0.95, 0, -0.95, 0, 0.3, 0.22, -0.3, -0.22]

export class Turbo implements Rule {
  over = false
  cap = TOP
  readonly hold = new Hold()
  readonly lane: Lane
  #vehicle: Vehicle
  #footing: Footing
  #free = new Float32Array(RAYS.length / 2).fill(LOOK)
  #ray = 0
  #fast = false
  #age = 0
  #from = vec()
  #way = vec()

  constructor(vehicle: Vehicle, footing: Footing) {
    this.#vehicle = vehicle
    this.#footing = footing
    this.lane = new Lane(footing.physics)
  }

  finish() {
    this.over = true
  }

  steer(input: Pedals) {
    if (input.brake < 0.1 && this.#age < HOLDING) input.throttle = 1
    input.boost = input.throttle > 0.1
    if (this.#fast) input.throttle = 0
    if (this.lane.on) input.steer = clamp(input.steer - this.lane.turn * HAND * (1 - Math.abs(input.steer)), -1, 1)
  }

  #look() {
    const { at, go, yaw } = this.hold
    const pace = Math.hypot(go.x, go.z)
    if (pace < 4) {
      this.#free.fill(LOOK)
      return LOOK
    }
    const way = this.#way
    const from = this.#from
    const ray = this.#ray
    this.#ray = (ray + 1) % this.#free.length
    const side = RAYS[ray * 2]
    const fan = RAYS[ray * 2 + 1]
    const x = go.x / pace
    const z = go.z / pace
    way.x = x * Math.cos(fan) - z * Math.sin(fan)
    way.z = z * Math.cos(fan) + x * Math.sin(fan)
    way.y = clamp(go.y / pace, -0.3, 0.3)
    from.x = at.x + Math.cos(yaw) * side
    from.y = at.y + 0.85
    from.z = at.z - Math.sin(yaw) * side
    const long = fan ? LOOK * 0.4 : LOOK
    const hit = this.#footing.physics.cast(from, way, long, 'fixed', this.#vehicle.body.handle)
    this.#free[ray] = hit ? Math.max(0, hit.distance - NOSE) * (fan ? 1.5 : 1) : LOOK
    let least = LOOK
    for (const free of this.#free) least = Math.min(least, free)
    return least
  }

  after(real: number) {
    const vehicle = this.#vehicle
    const { input } = vehicle
    const hold = this.hold.read(vehicle)
    const { at, go } = hold
    const rolling = vehicle.airTime === 0
    if (this.#age === 0 && hold.ahead > -2 && rolling) hold.drive(hold.ahead + KICK, hold.aside)
    this.#age += real
    const pace = Math.hypot(go.x, go.z)
    const { lane } = this
    lane.step(at.x, at.y, at.z, hold.yaw, pace, real)
    const free = this.#look()
    const open = clamp(SLOW + (free - 4) * AHEAD, SLOW, TOP)
    this.cap = Math.min(open, lane.on ? Math.max(SLOW, lane.cap) : WILD, TOP * clamp(1.13 - Math.abs(lane.turn) * 1.3, 0.28, 1))
    this.#fast = pace > this.cap + SPARE
    if (pace > this.cap) {
      const slow = 1 - Math.min(pace - this.cap, (open < TOP ? HARD : EASE) * real) / pace
      go.x *= slow
      go.z *= slow
    } else if (rolling && input.throttle > 0.1 && hold.ahead > 0) hold.drive(hold.ahead + PUSH * unit((this.cap - pace) / 12) * real, hold.aside)
    hold.write(vehicle)
  }
}
