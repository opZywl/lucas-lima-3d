import { ease } from '../../physics/math.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { Footing } from './footing.ts'
import { Hold, type Rule } from './hold.ts'

const HOPS = 3
const LIFT = 30.2
const LEAST = 7
const LAND = 17
const NEAR = 4.2
const PRESSED = 0.5
const ALOFT = 0.2
const WIDE = 21

export class Jump implements Rule {
  over = false
  left = HOPS
  aloft = false
  readonly hold = new Hold()
  #vehicle: Vehicle
  #footing: Footing
  #landed: (last: boolean) => void
  #pressed = 0
  #flown = 0
  #due = false
  #off: () => void

  constructor(vehicle: Vehicle, footing: Footing, landed: (last: boolean) => void = () => {}) {
    this.#vehicle = vehicle
    this.#footing = footing
    this.#landed = landed
    this.#off = vehicle.physics.events.on('hop', () => {
      if (this.#pressed > 0 && this.left > 0) this.#due = true
    })
  }

  get busy() {
    return this.aloft || this.#due
  }

  finish() {
    this.left = 0
    if (!this.busy) this.stop()
  }

  stop() {
    this.#off()
    this.over = true
  }

  #rein(real: number) {
    const { at, go } = this.hold.read(this.#vehicle)
    const pace = Math.hypot(go.x, go.z)
    const fast = go.y < -LAND && at.y - this.#footing.floor(at.x, at.y + 0.8, at.z) < NEAR
    if (pace <= WIDE && !fast) return
    if (pace > WIDE) {
      const slow = 1 - (1 - WIDE / pace) * ease(4, real)
      go.x *= slow
      go.z *= slow
    }
    if (fast) go.y += (-LAND - go.y) * ease(16, real)
    this.hold.write(this.#vehicle)
  }

  after(real: number) {
    const vehicle = this.#vehicle
    this.#pressed = Number(vehicle.input.hop) > 0.5 ? PRESSED : this.#pressed - real
    if (this.#due) {
      this.#due = false
      const { go } = this.hold.read(vehicle)
      if (go.y > LEAST) {
        go.y = Math.max(LIFT, go.y)
        this.hold.write(vehicle)
        this.left--
        this.aloft = true
      }
    }
    if (!this.aloft) return
    if (vehicle.airTime > 0) {
      this.#flown = Math.max(this.#flown, vehicle.airTime)
      this.#rein(real)
    } else if (this.#flown > ALOFT) {
      this.#flown = 0
      this.aloft = false
      this.#landed(this.left === 0)
      if (this.left === 0) this.stop()
    }
  }
}
