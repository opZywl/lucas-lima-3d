import type { Spot3 } from '../../happenings/reach.ts'

export interface Touch extends Spot3 {
  age: number
  force: number
  reach: number
}

export const TOUCHES = 8
export const LASTS = 2.8

export class Shell {
  readonly at: Spot3
  readonly radius: number
  readonly height: number
  readonly touches: Touch[] = Array.from({ length: TOUCHES }, () => ({ x: 0, y: -900, z: 0, age: LASTS, force: 0, reach: 1 }))
  #next = 0

  constructor(at: Spot3, radius: number, height: number) {
    this.at = at
    this.radius = radius
    this.height = height
  }

  #share({ x, y, z }: Spot3) {
    const { at, radius, height } = this
    const dx = (x - at.x) / radius
    const dy = Math.max(0, y - at.y) / height
    const dz = (z - at.z) / radius
    return Math.sqrt(dx * dx + dy * dy + dz * dz)
  }

  holds(spot: Spot3) {
    return this.#share(spot) < 1
  }

  away(spot: Spot3) {
    return (this.#share(spot) - 1) * this.radius
  }

  touch(spot: Spot3, force: number, reach: number) {
    const { at, touches } = this
    const share = this.#share(spot)
    const touch = touches[this.#next]
    this.#next = (this.#next + 1) % TOUCHES
    touch.x = at.x
    touch.y = at.y + this.height
    touch.z = at.z
    if (share > 0.05) {
      touch.x = at.x + (spot.x - at.x) / share
      touch.y = spot.y > at.y ? at.y + (spot.y - at.y) / share : spot.y
      touch.z = at.z + (spot.z - at.z) / share
    }
    touch.age = 0
    touch.force = force
    touch.reach = reach
  }

  step(dt: number) {
    for (const touch of this.touches) touch.age += dt
  }
}
