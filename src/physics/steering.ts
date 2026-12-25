import { BASE, TRACK } from './car.ts'
import { approach, clamp, ease, mix, unit } from './math.ts'

const LOCK = 0.62
const G = 9.81

export class Steering {
  angle = 0
  left = 0
  right = 0
  #aim = 0

  update(dt: number, input: number, speed: number, drift: number, grip: number, peak: number) {
    const pace = Math.abs(speed)
    const target = clamp(input, -1, 1)
    const returning = Math.abs(target) < Math.abs(this.#aim) || target * this.#aim < 0
    const rate = returning ? mix(6.5, 5, unit(pace / 30)) : mix(4.6, 2.6, unit(pace / 32))
    this.#aim = approach(this.#aim, target, rate * dt)
    const shaped = this.#aim * mix(1, 0.75 + 0.25 * Math.abs(this.#aim), unit(pace / 14))
    const reach = this.reach(pace, grip, peak)
    const counter = speed > 3 ? drift * unit((pace - 3) / 5) : 0
    const wanted = clamp(shaped * reach + counter, -LOCK, LOCK)
    this.angle += (wanted - this.angle) * ease(26, dt)
    const turn = Math.tan(this.angle) / BASE
    const spread = (turn * TRACK * (1 - unit((pace - 6) / 10))) / 2
    this.left = Math.atan((BASE * turn) / (1 - spread))
    this.right = Math.atan((BASE * turn) / (1 + spread))
  }

  reach(pace: number, grip: number, peak: number) {
    const hold = Math.atan((BASE * grip * G) / Math.max(1, pace * pace))
    return Math.min(LOCK, hold + peak * 0.52)
  }

  get effort() {
    return Math.abs(this.#aim)
  }

  reset() {
    this.angle = this.left = this.right = this.#aim = 0
  }
}
