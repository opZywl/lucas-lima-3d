import { clamp, damp, ease, lerp } from '../../wings/math.ts'
import type { Runner } from '../skin/runner.ts'

const HIPS = 0
const CHEST = 1
const REACH: readonly (readonly [u: number, x: number, y: number, z: number])[] = [
  [0, 0.42, 0, -1.2], [0.1, 0.4, 0.75, -1.35], [0.3, 0.34, 1.05, -2.15], [0.62, 0.34, 0.62, -2.35], [0.86, 0.4, 0.2, -1.75], [1, 0.42, 0, -1.2]
]
const PUSH: readonly (readonly [u: number, x: number, y: number, z: number])[] = [
  [0, 0.43, 0, 1.34], [0.1, 0.42, 0.02, 2.05], [0.26, 0.38, 0.62, 2.75], [0.55, 0.36, 0.95, 2.45], [0.82, 0.4, 0.95, 1.6], [1, 0.42, 0.72, 0.95]
]

export interface Mark {
  x: number
  y: number
  z: number
}

function along(keys: typeof REACH, u: number, k: 1 | 2 | 3) {
  let i = 1
  while (i < keys.length - 1 && keys[i][0] < u) i++
  const a = keys[i - 1]
  const b = keys[i]
  const t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1)
  return lerp(a[k], b[k], t * t * (3 - 2 * t))
}

export class Leap {
  on = false
  u = 0
  landed = false
  readonly to: Mark = { x: 0, y: 0, z: 0 }
  readonly #from: Mark = { x: 0, y: 0, z: 0 }
  #time = 0
  #span = 1
  #rise = 1
  #yaw = 0
  #pace = 10
  #before = new Float32Array(12)

  begin(quad: Runner, x: number, y: number, z: number, pace: number, rise = 1) {
    const from = this.#from
    from.x = quad.x
    from.y = quad.y
    from.z = quad.z
    this.to.x = x
    this.to.y = y
    this.to.z = z
    const far = Math.hypot(x - quad.x, z - quad.z)
    const climb = y - quad.y
    this.#rise = rise + Math.max(0, Math.abs(climb) * 0.25)
    this.#span = Math.max(far / pace, 0.42 + Math.sqrt(Math.max(0, climb + rise) / 14))
    this.#pace = far / this.#span
    this.#yaw = Math.atan2(quad.x - x, quad.z - z)
    this.#time = 0
    this.u = 0
    this.on = true
    this.landed = false
    const { gait } = quad
    for (let i = 0; i < 4; i++) {
      this.#before[i * 3] = gait.x[i] - quad.x
      this.#before[i * 3 + 1] = gait.y[i] - quad.y
      this.#before[i * 3 + 2] = gait.z[i] - quad.z
    }
    quad.free(true)
  }

  get pace() {
    return this.#pace
  }

  step(dt: number, quad: Runner) {
    const from = this.#from
    const { to } = this
    this.#time += dt
    const u = (this.u = clamp(this.#time / this.#span, 0, 1))
    const { gait, springs } = quad
    const top = 4 * this.#rise
    quad.yaw += Math.atan2(Math.sin(this.#yaw - quad.yaw), Math.cos(this.#yaw - quad.yaw)) * damp(16, dt)
    quad.x = lerp(from.x, to.x, u)
    quad.z = lerp(from.z, to.z, u)
    quad.y = lerp(from.y, to.y, u) + top * u * (1 - u)
    quad.speed = this.#pace
    quad.vx = (to.x - from.x) / this.#span
    quad.vz = (to.z - from.z) / this.#span
    const climb = (to.y - from.y + top * (1 - 2 * u)) / this.#span
    const slope = Math.atan2(climb, this.#pace)
    quad.tilt = clamp(slope * 0.72, -0.62, 0.62) * ease(0, 0.12, u) * (1 - ease(0.86, 1, u) * 0.75)
    quad.flex = -0.16 * ease(0.05, 0.25, u) * (1 - ease(0.55, 0.85, u)) + 0.2 * ease(0.7, 0.95, u)
    quad.hips = 0.1 * ease(0, 0.2, u) - 0.12 * ease(0.8, 1, u)
    quad.chest = 0.12 * ease(0, 0.2, u) - 0.3 * ease(0.8, 1, u)
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    const low = Math.sin(quad.tilt)
    const hold = 1 - ease(0, 0.16, u)
    for (let i = 0; i < 4; i++) {
      const keys = i < 2 ? REACH : PUSH
      const lag = i % 2 ? 0.035 : 0
      const k = clamp(u - lag * Math.sin(Math.PI * u), 0, 1)
      const x = along(keys, k, 1) * (i % 2 ? -1 : 1)
      const y = along(keys, k, 2)
      const z = along(keys, k, 3)
      const open = ease(0.02, 0.2, u) * (1 - ease(0.84, 1, u))
      const px = x * c + z * s
      const pz = -x * s + z * c
      const py = y - z * low * open
      gait.x[i] = quad.x + lerp(px, this.#before[i * 3], hold)
      gait.y[i] = quad.y + lerp(py, this.#before[i * 3 + 1], hold)
      gait.z[i] = quad.z + lerp(pz, this.#before[i * 3 + 2], hold)
      gait.yaw[i] = quad.yaw
      gait.air[i] = u < 0.06 || (u > 0.97 && i < 2) ? 0 : i < 2 ? 0.25 + u * 0.7 : 0.12 + u * 0.5
    }
    if (u < 1) return false
    this.on = false
    this.landed = true
    quad.free(false)
    quad.tilt = quad.flex = quad.hips = quad.chest = 0
    springs.kick(CHEST, -clamp(-climb * 0.32, 1.2, 4))
    springs.kick(HIPS, -clamp(-climb * 0.16, 0.4, 2))
    return true
  }
}
