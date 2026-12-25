import { RADIUS } from './car.ts'

const RELAX_X = 0.24
const RELAX_Y = 0.3
const DEEP = 4
const SPREAD = 1.6
const SHARE = 412
export const WHEEL_INERTIA = 1.7
const YIELD = 1 / SHARE + (RADIUS * RADIUS) / WHEEL_INERTIA

export class Tyre {
  spin = 0
  fx = 0
  fy = 0
  slip = 0
  slipX = 0
  slide = 0
  #along = 0
  #across = 0

  solve(dt: number, vx: number, vy: number, load: number, limit: number, peakX: number, peakY: number, tail: number) {
    const slideX = vx - this.spin * RADIUS
    const rolling = Math.max(Math.abs(vx), Math.abs(this.spin * RADIUS))
    this.#along = (this.#along - slideX * dt) / (1 + (rolling * dt) / RELAX_X)
    this.#across = (this.#across - vy * dt) / (1 + (rolling * dt) / RELAX_Y)
    let sx = this.#along / (RELAX_X * peakX)
    let sy = this.#across / (RELAX_Y * peakY)
    let slip = Math.sqrt(sx * sx + sy * sy)
    if (slip > DEEP) {
      const k = DEEP / slip
      this.#along *= k
      this.#across *= k
      sx *= k
      sy *= k
      slip = DEEP
    }
    const over = (slip - 1) / SPREAD
    const gain = slip < 1 ? 1.5 - 0.5 * slip * slip : (tail + (1 - tail) / (1 + over * over)) / slip
    const calm = load * 2.4 / (1 + rolling * rolling * 0.35)
    let fx = limit * gain * sx - (calm * slideX) / (1 + calm * YIELD * dt)
    let fy = limit * gain * sy - (calm * vy) / (1 + (calm / SHARE) * dt)
    const force = Math.sqrt(fx * fx + fy * fy)
    if (force > limit) {
      fx *= limit / force
      fy *= limit / force
    }
    this.fx = fx
    this.fy = fy
    this.slip = slip
    this.slipX = sx
    this.slide = Math.sqrt(slideX * slideX + vy * vy)
  }

  turn(dt: number, torque: number, brake: number) {
    this.spin += (dt * (torque - this.fx * RADIUS)) / WHEEL_INERTIA
    const hold = (dt * brake) / WHEEL_INERTIA
    if (Math.abs(this.spin) <= hold) this.spin = 0
    else this.spin -= Math.sign(this.spin) * hold
  }

  loose() {
    this.#along = this.#across = 0
    this.fx = this.fy = this.slip = this.slipX = this.slide = 0
  }

  reset(spin = 0) {
    this.loose()
    this.spin = spin
  }
}
