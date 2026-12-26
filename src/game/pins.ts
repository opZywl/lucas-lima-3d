import type { Spot3 } from './gate.ts'

const SETTLE = 3.2
const AT_ONCE = 0.45
const LEFT = 16
const TILT = 0.82
const SHIFT = 0.9

export interface PinState extends Spot3 {
  up: number
}

export interface PinHome extends Spot3 {
  id: number
}

export type PinNews = { fallen: number; again?: boolean } | 'reset' | null

export class PinDeck {
  readonly homes: PinHome[]
  down = 0
  #clock = -1
  #told = -1
  #settle = 0

  constructor(homes: PinHome[]) {
    this.homes = homes
  }

  get fresh() {
    return this.#clock < 0
  }

  update(dt: number, read: (id: number) => PinState, away: number): PinNews {
    let fallen = 0
    let stirred = 0
    for (const home of this.homes) {
      const now = read(home.id)
      const shift = Math.hypot(now.x - home.x, now.y - home.y, now.z - home.z)
      if (now.up < TILT || shift > SHIFT) fallen++
      if (shift > 0.06 || now.up < 0.99) stirred++
    }
    this.#settle = fallen === this.down ? this.#settle + dt : 0
    this.down = fallen
    if (this.#clock < 0) {
      if (stirred) this.#clock = 0
      return null
    }
    this.#clock += dt
    if (this.#told < 0) {
      if (this.#clock < SETTLE && !(fallen === this.homes.length && this.#settle > AT_ONCE)) return null
      this.#told = fallen
      return fallen ? { fallen } : null
    }
    if (fallen > this.#told && this.#settle > 1) {
      const first = this.#told === 0
      this.#told = fallen
      return first ? { fallen } : { fallen, again: true }
    }
    if (away > LEFT && this.#clock > SETTLE + 2.5) {
      this.#clock = -1
      this.#told = -1
      return stirred ? 'reset' : null
    }
    return null
  }
}
