import { TAU, clamp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Runner } from '../skin/runner.ts'

const HIPS = 0
const CHEST = 1
const APART = 0.42
const KICK = 0.5
const TUCK = 0.55

export class Hop {
  on = false
  u = 0
  readonly #from = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly #to = { x: 0, y: 0, z: 0, turn: 0 }
  readonly #before = new Float32Array(12)
  #rise = 1
  #span = 0.6
  #time = 0

  begin(quad: Runner, x: number, z: number, yaw: number, rise: number, span: number, side: number) {
    const from = this.#from
    const to = this.#to
    from.x = quad.x
    from.y = quad.y
    from.z = quad.z
    from.yaw = quad.yaw
    to.x = x
    to.y = quad.floor(x, z)
    to.z = z
    const turn = wrapAngle(yaw - quad.yaw)
    to.turn = turn * side < 0 && Math.abs(turn) > 1.2 ? turn + side * TAU : turn
    this.#rise = rise
    this.#span = span
    this.#time = this.u = 0
    this.on = true
    const { gait } = quad
    for (let i = 0; i < 4; i++) {
      this.#before[i * 3] = gait.x[i]
      this.#before[i * 3 + 1] = gait.y[i]
      this.#before[i * 3 + 2] = gait.z[i]
    }
    quad.free(true)
  }

  step(dt: number, quad: Runner) {
    const from = this.#from
    const to = this.#to
    this.#time += dt
    const u = (this.u = clamp(this.#time / this.#span, 0, 1))
    quad.x = lerp(from.x, to.x, u)
    quad.z = lerp(from.z, to.z, u)
    quad.y = lerp(from.y, to.y, u) + 4 * this.#rise * u * (1 - u)
    quad.yaw = wrapAngle(from.yaw + to.turn * ease(0.04, 0.9, u))
    quad.speed = 0
    quad.vx = (to.x - from.x) / this.#span
    quad.vz = (to.z - from.z) / this.#span
    quad.tilt = -0.62 * ease(0, 0.16, u) * (1 - ease(0.3, 0.72, u)) + 0.24 * ease(0.5, 0.8, u) * (1 - ease(0.86, 1, u))
    quad.roll = 0.16 * Math.sin(u * TAU) * Math.sign(to.turn || 1)
    quad.flex = -0.22 * ease(0, 0.2, u) * (1 - ease(0.6, 0.95, u))
    quad.hips = quad.chest = 0.1 * Math.sin(Math.PI * u)
    const { gait } = quad
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    const open = ease(0.02, 0.24, u) * (1 - ease(0.72, 1, u))
    const hold = 1 - ease(0, 0.14, u)
    for (let i = 0; i < 4; i++) {
      const sole = gait.soles[i]
      const beat = Math.sin(u * TAU * 2.5 + (i % 2) * Math.PI + (i > 1 ? 1.1 : 0))
      const sx = sole.x * (1 + APART * open)
      const sz = sole.z * (1 + 0.24 * open) + beat * KICK * open
      const px = quad.x + sx * c + sz * s
      const pz = quad.z - sx * s + sz * c
      const py = quad.y + open * (TUCK + 0.2 * beat)
      gait.x[i] = lerp(px, this.#before[i * 3], hold)
      gait.y[i] = lerp(py, this.#before[i * 3 + 1], hold)
      gait.z[i] = lerp(pz, this.#before[i * 3 + 2], hold)
      gait.yaw[i] = quad.yaw
      gait.air[i] = u < 0.05 || u > 0.96 ? 0 : 0.2 + u * 0.6
    }
    if (u < 1) return false
    this.on = false
    quad.free(false)
    quad.tilt = quad.flex = quad.roll = 0
    quad.springs.kick(CHEST, -3)
    quad.springs.kick(HIPS, -2.6)
    return true
  }
}
