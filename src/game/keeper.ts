import type { Spot3 } from './gate.ts'

export interface Leash {
  far: number
  patience: number
  clear: number
  lost: number
  floor: number
}

const STILL = 0.7
const ROOM = 5

export const flat = (a: Spot3, b: Spot3) => Math.hypot(a.x - b.x, a.z - b.z)

export class Keeper {
  readonly home: Spot3
  speed = 0
  alone = 0
  quiet = 99
  readonly #leash: Leash
  readonly #before: Spot3

  constructor(home: Spot3, leash: Leash) {
    this.home = { ...home }
    this.#leash = leash
    this.#before = { ...home }
  }

  update(dt: number, now: Spot3, car: Spot3) {
    const { home } = this
    const { far, patience, clear, lost, floor } = this.#leash
    const before = this.#before
    this.speed = dt > 0 ? Math.hypot(now.x - before.x, now.z - before.z) / dt : 0
    before.x = now.x
    before.z = now.z
    this.quiet = this.speed > STILL ? 0 : this.quiet + dt
    const strayed = Math.hypot(now.x - home.x, now.y - home.y, now.z - home.z)
    if (strayed < far) {
      this.alone = 0
      return false
    }
    const sunk = now.y < floor
    this.alone += dt * (sunk || strayed > lost ? 3 : this.speed < STILL ? 1 : 0.25)
    if (this.alone < patience) return false
    return flat(home, car) > ROOM && (sunk || strayed > lost || flat(now, car) > clear)
  }

  back() {
    this.alone = 0
    this.quiet = 99
    this.speed = 0
    this.#before.x = this.home.x
    this.#before.z = this.home.z
  }
}
