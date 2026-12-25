import type { Spot3 } from './gate.ts'

const SHORTEST = 0.75
const NEAREST = 7

export interface Leap {
  meters: number
  seconds: number
}

export class Jump {
  #from: Spot3 | null = null
  #seconds = 0

  update(dt: number, airborne: boolean, at: Spot3): Leap | null {
    if (airborne) {
      if (!this.#from) {
        this.#from = { x: at.x, y: at.y, z: at.z }
        this.#seconds = 0
      }
      this.#seconds += dt
      return null
    }
    const from = this.#from
    this.#from = null
    if (!from || this.#seconds < SHORTEST) return null
    const meters = Math.hypot(at.x - from.x, at.z - from.z)
    return meters >= NEAREST ? { meters, seconds: this.#seconds } : null
  }

  cancel() {
    this.#from = null
  }
}
