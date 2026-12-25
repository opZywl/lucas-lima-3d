import type { Spot3 } from './gate.ts'

const SETTLE = 3.2
const LEFT = 16
const TILT = 0.82
const SHIFT = 0.9

export interface PinState extends Spot3 {
  up: number
}

export interface PinHome extends Spot3 {
  id: number
}

export type PinNews = { fallen: number } | 'reset' | null

export class PinDeck {
  readonly homes: PinHome[]
  #clock = -1
  #told = false

  constructor(homes: PinHome[]) {
    this.homes = homes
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
    if (this.#clock < 0) {
      if (stirred) this.#clock = 0
      return null
    }
    this.#clock += dt
    if (!this.#told) {
      if (this.#clock < SETTLE) return null
      this.#told = true
      if (fallen) return { fallen }
      return null
    }
    if (away > LEFT && this.#clock > SETTLE + 2.5) {
      this.#clock = -1
      this.#told = false
      return 'reset'
    }
    return null
  }
}
