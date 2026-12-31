import { GRAVITY } from '../../physics/car.ts'
import { clamp, ease, unit } from '../../physics/math.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { Footing } from './footing.ts'
import { Hold, type Pedals, type Rule } from './hold.ts'

const HEAVY = 0.11
const RISE = 9.4
const FIRST = 7.4
const SINK = 3
const LEAF = 1.8
const LOW = 5
const PACE = 12.5
const THIN = 1.5
const TURN = 1.1
const HIGH = 9
const LAST = 7
const IDLE = 0.3

export class Feather implements Rule {
  over = false
  readonly hold = new Hold()
  #vehicle: Vehicle
  #footing: Footing
  #first = true
  #aloft = 0
  #sway = 0
  #left: number
  #late = 0
  #pull = 0

  constructor(vehicle: Vehicle, footing: Footing, seconds: number) {
    this.#vehicle = vehicle
    this.#footing = footing
    this.#left = seconds
  }

  get aloft() {
    return this.#aloft > 0.1
  }

  finish() {
    this.#left = Math.min(this.#left, 0)
  }

  steer(input: Pedals) {
    if (!this.aloft) return
    this.#pull = input.throttle - input.brake * 0.6
    input.throttle *= IDLE
    input.brake = input.handbrake = input.hop = 0
  }

  after(real: number, dt: number) {
    const vehicle = this.#vehicle
    this.#left -= real
    if (this.#left <= 0) {
      this.#late += real
      if (vehicle.airTime === 0 || this.#late > LAST) {
        this.over = true
        return
      }
    }
    if (this.#first) {
      this.#first = false
      const { go } = this.hold.read(vehicle)
      go.y = Math.max(go.y, FIRST)
      this.hold.write(vehicle)
      return
    }
    if (vehicle.airTime === 0) {
      this.#aloft = 0
      this.hold.loose()
      return
    }
    this.#aloft += real
    const { input } = vehicle
    const hold = this.hold.read(vehicle)
    const { at, go } = hold
    const gap = at.y - this.#footing.floor(at.x, at.y + 0.8, at.z)
    const near = unit(1 - gap / LOW) * unit(-go.y)
    this.#sway += real * (1.6 + near)
    const leaf = Math.sin(this.#sway * 2) * near
    const most = gap > HIGH ? 0 : RISE
    if (go.y > most) go.y += (most - go.y) * ease(14, real)
    const fall = SINK + (LEAF - SINK) * unit(1 - gap / LOW)
    if (go.y < -fall) go.y += (-fall - go.y) * ease(5, real)
    const pace = Math.hypot(hold.ahead, hold.aside)
    const slow = pace > PACE ? 1 - (1 - PACE / pace) * ease(THIN, real) : 1
    hold.drive(hold.ahead * slow + this.#pull * 4 * real, hold.aside * slow * Math.exp(-1.2 * real) + leaf * 5 * real)
    const share = ease(4, real) * unit(this.#aloft / 0.3)
    hold.stand(clamp(go.y * 0.03, -0.12, 0.2) + Math.cos(this.#sway * 1.3) * 0.08 * near, leaf * 0.3 + input.steer * 0.12, -input.steer * TURN, 5, share)
    hold.write(vehicle, GRAVITY * dt * (1 - HEAVY))
  }
}
