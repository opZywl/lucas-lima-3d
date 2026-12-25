import { RADIUS } from './car.ts'
import { ease, mix, unit } from './math.ts'

const IDLE = 780
export const REDLINE = 6500
const STALL = 2700
const CRUISE = 5200
const GEARS = [22.4, 15.4, 11.3, 8.7, 6.7, 5.15]
const REVERSE = 25
const LOSS = 0.88
const SHIFT = 0.15
const TO_RPM = 30 / Math.PI

const CURVE: [number, number][] = [
  [0, 165],
  [1000, 196],
  [2000, 262],
  [3000, 296],
  [4000, 304],
  [5000, 288],
  [5800, 260],
  [6500, 205]
]
const PEAK = 304

const engineTorque = (rpm: number) => {
  for (let i = 1; i < CURVE.length; i++) {
    const [high, above] = CURVE[i]
    if (rpm > high) continue
    const [low, below] = CURVE[i - 1]
    return mix(below, above, (rpm - low) / (high - low))
  }
  return 0
}

export class Drivetrain {
  gear = 1
  reverse = false
  rpm = IDLE
  load = 0
  #clutch = 0
  #wait = 0

  get ratio() {
    return this.reverse ? REVERSE : GEARS[this.gear - 1]
  }

  choose(dt: number, speed: number, drive: number, reverse: boolean, grounded: boolean) {
    this.#clutch = Math.max(0, this.#clutch - dt)
    this.#wait = Math.max(0, this.#wait - dt)
    if (reverse !== this.reverse) {
      this.reverse = reverse
      this.gear = 1
      this.#clutch = 0.1
      return
    }
    if (reverse || this.#wait > 0 || !grounded) return
    const revs = (Math.max(0, speed) / RADIUS) * TO_RPM
    const up = mix(2900, 5900, unit(drive))
    const down = mix(1900, 4300, unit(drive))
    if (this.gear < GEARS.length && revs * GEARS[this.gear - 1] > up) this.#move(1)
    else if (this.gear > 1 && revs * GEARS[this.gear - 2] < down) this.#move(-1)
  }

  torque(spin: number, drive: number, boost: number) {
    const revs = Math.abs(spin) * this.ratio * TO_RPM
    if (drive <= 0 || revs > REDLINE) return 0
    const turning = Math.max(revs, mix(IDLE, STALL, drive))
    const slip = this.#clutch > 0 ? 0.25 : 1
    return engineTorque(turning) * drive * boost * slip * this.ratio * LOSS * (this.reverse ? -1 : 1)
  }

  braking(spin: number, drive: number) {
    const revs = Math.abs(spin) * this.ratio * TO_RPM
    return (1 - unit(drive * 4)) * unit((revs - 700) / 900) * (14 + 40 * (revs / REDLINE)) * this.ratio
  }

  sound(dt: number, spin: number, drive: number, boost: number) {
    const revs = Math.abs(spin) * this.ratio * TO_RPM
    const aim = Math.min(REDLINE, Math.max(revs, mix(IDLE, STALL, unit(drive) * unit(1.3 - revs / 4000))))
    this.rpm += (aim - this.rpm) * ease(this.#clutch > 0 ? 9 : 16, dt)
    const work = drive > 0 && this.#clutch <= 0 ? unit((engineTorque(this.rpm) / PEAK) * drive * boost) : 0
    this.load += (work - this.load) * ease(14, dt)
  }

  reset(speed = 0) {
    this.gear = 1
    this.reverse = false
    while (this.gear < GEARS.length && (speed / RADIUS) * TO_RPM * this.ratio > CRUISE) this.gear++
    this.rpm = Math.max(IDLE, (speed / RADIUS) * TO_RPM * this.ratio)
    this.load = 0
    this.#clutch = this.#wait = 0
  }

  #move(step: number) {
    this.gear += step
    this.#clutch = SHIFT
    this.#wait = step > 0 ? 0.4 : 0.22
  }
}
