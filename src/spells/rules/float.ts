import { GRAVITY } from '../../physics/car.ts'
import { approach, clamp, ease, unit, vec } from '../../physics/math.ts'
import { PACE } from '../../physics/pace.ts'
import type { Vehicle } from '../../physics/vehicle.ts'
import type { Footing } from './footing.ts'
import { Hold, type Pedals, type Rule } from './hold.ts'

const HIGH = 2.5
const STIFF = 15
const DAMPING = 5.6
const LIFT = 7
const FALL = 4.2
const SWIM = 10
const DASH = 15
const BACK = 4.5
const GLIDE = 1.7
const TURN = 1.35
const LEDGE = 0.9
const FOLLOW = 0.5
const DIP = 0.16
const NOSE = 2.35
const LOOK = 9
const AGAIN = 0.12
const STRAY = 2.6
const HOMEWARD = 9
const PATIENCE = 6
const SETTLE = 6
const STROKE = 1.5
const UP = vec(0, 1, 0)

export class Float implements Rule {
  over = false
  sinking = false
  level: number
  readonly hold = new Hold()
  readonly pedals = { throttle: 0, brake: 0, steer: 0, boost: false }
  #vehicle: Vehicle
  #footing: Footing
  #age = 0
  #left: number
  #proven: boolean
  #good = false
  #led = false
  #next = 0
  #checked = vec(Infinity, 0, 0)
  #way = vec()
  #from = vec()
  #limit = Infinity
  #waiting = 0
  #settled = 0

  constructor(vehicle: Vehicle, footing: Footing, seconds: number) {
    this.#vehicle = vehicle
    this.#footing = footing
    this.#left = seconds
    const { at } = this.hold.read(vehicle)
    this.level = footing.floor(at.x, at.y + 0.8, at.z)
    this.#proven = at.y - this.level < 1.4
  }

  finish() {
    this.#left = Math.min(this.#left, 0)
  }

  steer(input: Pedals) {
    const { pedals } = this
    pedals.throttle = input.throttle
    pedals.brake = input.brake
    pedals.steer = input.steer
    pedals.boost = input.boost
    input.throttle = input.brake = input.handbrake = input.hop = 0
    input.boost = false
    input.lift.fill(0)
  }

  #ahead() {
    const { at, go } = this.hold
    const pace = Math.hypot(go.x, go.z)
    this.#limit = Infinity
    if (pace < 0.3) return
    const from = this.#from
    const way = this.#way
    way.x = go.x / pace
    way.z = go.z / pace
    from.x = at.x
    from.y = at.y + 0.9
    from.z = at.z
    const hit = this.#footing.physics.cast(from, way, LOOK, 'solid', this.#vehicle.body.handle)
    if (hit) this.#limit = Math.max(0.4, (hit.distance - NOSE) * 2.4)
  }

  #roof() {
    const { at } = this.hold
    const from = this.#from
    from.x = at.x
    from.y = at.y + 1.1
    from.z = at.z
    const hit = this.#footing.physics.cast(from, UP, 6, 'solid', this.#vehicle.body.handle)
    return hit ? from.y + hit.distance - 2.5 : Infinity
  }

  #follow(real: number) {
    const footing = this.#footing
    const { at, go } = this.hold
    const floor = footing.floor(at.x, at.y + 0.8, at.z)
    const change = floor - this.level
    if (change > LEDGE) return
    if (change > -LEDGE) this.level = approach(this.level, floor, (0.8 + Math.hypot(go.x, go.z) * FOLLOW) * real)
    else {
      this.level = approach(this.level, floor, FALL * real)
      this.#proven = false
    }
    if (this.#proven || Math.abs(floor - this.level) > LEDGE) return
    this.#proven = footing.under.depth > 0 || floor - footing.physics.ground.height(at.x, at.z) < 0.4
  }

  #mark() {
    const footing = this.#footing
    const { at, yaw } = this.hold
    this.#good = this.#proven && footing.even(at.x, at.y + 0.6, at.z, yaw) && Math.abs(footing.under.y - this.level) < LEDGE
    if (!this.#good) return
    const { y, depth } = footing.under
    const last = this.#checked
    if (!this.#led || Math.hypot(at.x - last.x, at.z - last.z) > STRAY) {
      this.#led = footing.leads(at.x, y, at.z)
      last.x = at.x
      last.z = at.z
    }
    this.#good = this.#led
    if (this.#good) footing.keep(at.x, y, at.z, yaw, depth > 0)
  }

  #home(real: number) {
    const { haven } = this.#footing
    const { at, go } = this.hold
    const x = haven.x - at.x
    const z = haven.z - at.z
    const far = Math.hypot(x, z)
    this.level = approach(this.level, haven.y, 5 * real)
    const pace = far > 0.01 ? Math.min(HOMEWARD / far, 2.2) : 0
    const k = ease(4, real)
    go.x += (x * pace - go.x) * k
    go.z += (z * pace - go.z) * k
    return far
  }

  #brake(real: number, rate: number) {
    const slow = Math.exp(-rate * real)
    this.hold.drive(this.hold.ahead * slow, this.hold.aside * slow)
  }

  #swim(real: number, wish: number) {
    const { hold } = this
    let ahead = hold.ahead + (wish - hold.ahead) * ease(GLIDE, real)
    let aside = hold.aside * Math.exp(-2.4 * real)
    const pace = Math.hypot(ahead, aside)
    if (pace > this.#limit) {
      const slow = Math.max(this.#limit / pace, 1 - 9 * real)
      ahead *= slow
      aside *= slow
    }
    hold.drive(ahead, aside)
  }

  #rise(real: number) {
    const { at, go } = this.hold
    let goal = Math.min(this.level + HIGH, this.#roof()) + Math.sin(this.#age * 2.1) * 0.14
    if (this.#age < DIP) goal = at.y - 0.4
    go.y += clamp((goal - at.y) * STIFF - go.y * DAMPING, -60, 60) * real
    go.y = clamp(go.y, -FALL, LIFT)
  }

  #sink(real: number) {
    const { at, go } = this.hold
    this.#settled += real
    this.#brake(real, 5)
    const gap = at.y - this.#footing.floor(at.x, at.y + 0.8, at.z)
    go.y += (-clamp(gap * 1.1, 0.9, FALL) - go.y) * ease(6, real)
  }

  after(real: number, dt: number) {
    const vehicle = this.#vehicle
    const input = this.pedals
    const { go, ahead } = this.hold.read(vehicle)
    this.#age += real
    this.#left -= real
    if (!this.sinking) this.#follow(real)
    this.#next -= real
    if (this.#next <= 0) {
      this.#next = AGAIN
      this.#mark()
      this.#ahead()
    }
    let turn = -input.steer * TURN * (ahead < -0.4 ? -1 : 1) * (0.45 + 0.55 * unit(Math.abs(ahead) / 3))
    let calm = 0
    let wish = 0
    if (this.sinking) {
      this.#sink(real)
      calm = unit(this.#settled)
      turn = 0
    } else {
      if (this.#left > 0) {
        wish = input.throttle * (input.boost ? DASH : SWIM) - input.brake * BACK
        this.#swim(real, wish)
      } else turn = this.#land(real, turn)
      this.#rise(real)
    }
    const bank = input.steer * 0.17 * unit(Math.abs(ahead) / 4) + Math.sin(this.#age * 1.7) * 0.05
    const nose = Math.sin(this.#age * 1.23) * 0.055 + clamp((wish - ahead) * 0.018, -0.12, 0.12) + clamp(go.y * 0.03, -0.1, 0.14)
    this.hold.stand(nose * (1 - calm), bank * (1 - calm), turn, 7, ease(9, real) * unit(this.#age / 0.5))
    this.hold.write(vehicle, GRAVITY * dt)
    this.#paddle(real, wish)
    if (this.sinking && this.#down()) this.over = true
  }

  #paddle(real: number, wish: number) {
    const share = ease(3, real)
    for (const wheel of this.#vehicle.wheels) if (!wheel.contact) wheel.whirl += ((wish * STROKE) / PACE - wheel.whirl) * share
  }

  #land(real: number, turn: number) {
    const { hold } = this
    this.#waiting += real
    if (this.#waiting > PATIENCE) this.over = true
    if (this.#good) {
      this.#brake(real, 3)
      if (Math.hypot(hold.go.x, hold.go.z) < 1.2) this.sinking = true
      return turn * 0.4
    }
    const far = this.#home(real)
    const off = this.#footing.haven.yaw - hold.yaw
    if (far < 0.4 && Math.abs(hold.at.y - this.level - HIGH) < 1) this.sinking = true
    return clamp(Math.atan2(Math.sin(off), Math.cos(off)) * 3, -2.4, 2.4)
  }

  #down() {
    const { wheels, state } = this.#vehicle
    let touching = 0
    for (const { contact } of wheels) if (contact) touching++
    return touching > 2 || state.afloat === true || this.#settled > SETTLE
  }
}
