import { clamp } from '../../wings/math.ts'
import { LEVEL } from './plan.ts'

export const RING_LIFE = 3.4
export const RING_REACH = 15.5
const EDGE = 14
const MOST = 6
const LIFT = 2.3
const DRIVE = 1.15

export interface Boat {
  linvel(): { x: number; y: number; z: number }
  setLinvel(v: { x: number; y: number; z: number }, wake: boolean): void
}

export const scaleOf = (power: number) => Math.max(0, power - 1) * 2.2 + 1

export const reachOf = (age: number, power: number) => {
  const k = clamp(1 - age / RING_LIFE, 0, 1)
  return (EDGE * (1 - k * k) + 0.4) * scaleOf(power)
}

export class Waves {
  #x = new Float64Array(MOST)
  #z = new Float64Array(MOST)
  #age = new Float64Array(MOST).fill(99)
  #power = new Float64Array(MOST)
  #next = 0
  readonly #v = { x: 0, y: 0, z: 0 }

  start(x: number, z: number, power: number) {
    const i = this.#next
    this.#next = (i + 1) % MOST
    this.#x[i] = x
    this.#z[i] = z
    this.#age[i] = 0
    this.#power[i] = power
  }

  step(dt: number, x: number, y: number, z: number, afloat: boolean, body: Boat) {
    let hit = 0
    for (let i = 0; i < MOST; i++) {
      const was = this.#age[i]
      if (was > RING_LIFE) continue
      const age = (this.#age[i] = was + dt)
      if (!afloat || y > LEVEL + 3) continue
      const power = this.#power[i]
      const dx = x - this.#x[i]
      const dz = z - this.#z[i]
      const far = Math.max(0.5, Math.sqrt(dx * dx + dz * dz))
      if (far < reachOf(was, power) && was > 0) continue
      if (far >= reachOf(age, power)) continue
      const left = power * (1 - 0.65 * (far / (EDGE * scaleOf(power))))
      const v = body.linvel()
      this.#v.x = v.x + (dx / far) * DRIVE * left
      this.#v.y = Math.max(v.y, 0) + LIFT * left
      this.#v.z = v.z + (dz / far) * DRIVE * left
      body.setLinvel(this.#v, true)
      hit = Math.max(hit, left)
    }
    return hit
  }
}
