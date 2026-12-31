import type { BiomeId } from '../types.ts'
import { overshoot, unit } from './springs.ts'

export const LOADS: BiomeId[] = ['lucas', 'natal', 'praia', 'serra', 'mistico']
const LEAVE = 0.16
const GAP = 0.09
const SETTLE = 1.1

export class Load {
  shown: BiomeId
  wanted: BiomeId
  still = false
  readonly sizes = [1, 1, 1, 1]
  landed = false
  #clock = SETTLE + GAP * 4
  #leaving = false

  constructor(first: BiomeId) {
    this.shown = this.wanted = first
  }

  get full() {
    const [a, b, c, d] = this.sizes
    return a > 0.004 || b > 0.004 || c > 0.004 || d > 0.004
  }

  get busy() {
    return this.#leaving || this.#clock < SETTLE + GAP * 4
  }

  step(dt: number) {
    this.landed = false
    if (!this.#leaving && this.shown !== this.wanted) {
      this.#leaving = true
      this.#clock = 0
    }
    const before = this.#clock
    this.#clock += dt
    const { sizes } = this
    if (this.#leaving) {
      const t = this.still ? 1 : unit(this.#clock / LEAVE)
      sizes.fill((1 - t) * (1 + 1.4 * t))
      if (t < 1) return
      this.shown = this.wanted
      this.#leaving = false
      this.#clock = this.still ? SETTLE * 2 : 0
      sizes.fill(this.still ? 1 : 0)
      return
    }
    for (let i = 0; i < 4; i++) {
      const at = this.#clock - i * GAP
      sizes[i] = overshoot(at)
      if (before - i * GAP < 0.12 && at >= 0.12) this.landed = true
    }
  }
}
