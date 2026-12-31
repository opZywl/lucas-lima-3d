import { clamp } from '../wings/math.ts'

export type Ground = (x: number, z: number) => number

const STEP = 0.75
const CLIMB = 0.42
const DROP = 0.9

export function space(ground: Ground, x: number, z: number, dx: number, dz: number, most: number) {
  const start = ground(x, z)
  let last = start
  for (let far = STEP; far <= most + 1.5; far += STEP) {
    for (const side of [0, 1.1, -1.1]) {
      const y = ground(x + dx * far - dz * side, z + dz * far + dx * side)
      if (side === 0) {
        if (Math.abs(y - last) > CLIMB * STEP || y < start - DROP) return Math.max(0, far - STEP - 1.5)
        last = y
      } else if (Math.abs(y - last) > 0.8) return Math.max(0, far - STEP - 1.5)
    }
  }
  return most
}

interface Body {
  linvel(): { x: number; y: number; z: number }
  setLinvel(v: { x: number; y: number; z: number }, wake: boolean): void
}

const HOLD = 0.34
const FRICTION = 7

export class Shove {
  #left = 0
  #dx = 0
  #dz = 0
  #speed = 0
  readonly #v = { x: 0, y: 0, z: 0 }

  get on() {
    return this.#left > 0
  }

  push(dx: number, dz: number, far: number) {
    const long = Math.hypot(dx, dz)
    if (long < 0.01 || far < 0.4) return
    this.#dx = dx / long
    this.#dz = dz / long
    this.#speed = clamp(Math.sqrt(2 * FRICTION * far) * 0.86, 0, 7.5)
    this.#left = HOLD
  }

  step(dt: number, body: Body) {
    if (this.#left <= 0) return
    this.#left -= dt
    const v = body.linvel()
    const along = v.x * this.#dx + v.z * this.#dz
    const lack = this.#speed - along
    if (lack <= 0) return
    const give = lack * Math.min(1, dt * 14)
    this.#v.x = v.x + this.#dx * give
    this.#v.y = v.y
    this.#v.z = v.z + this.#dz * give
    body.setLinvel(this.#v, true)
  }
}
