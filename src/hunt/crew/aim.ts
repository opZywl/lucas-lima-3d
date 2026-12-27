import type { Prey } from '../pact.ts'
import type { Fx } from '../show/fx.ts'
import type { Hand } from './hand.ts'
import type { Mark, Sling } from './sling.ts'

export interface Point {
  x: number
  y: number
  z: number
}

export interface Threat extends Readonly<Point> {
  readonly away: number
  readonly prey: Prey | null
}

export interface Sighting extends Point {
  away: number
  prey: Prey | null
}

export const sighting = (): Sighting => ({ x: 0, y: 0, z: 0, away: 0, prey: null })

export function note(out: Sighting, prey: Prey, away: number): Threat {
  out.x = prey.x
  out.y = prey.y
  out.z = prey.z
  out.away = away
  out.prey = prey
  return out
}

export interface Boat extends Readonly<Point> {
  readonly vx: number
  readonly vz: number
  readonly near: boolean
}

export const REACH = 130
export const SHY = 78
const BEATS = [0, 0.24, 0.48, 1, 1.24, 1.48, 2, 2.24, 2.48]

export function spy(prey: readonly Prey[], x: number, y: number, z: number, out: Sighting, reach = REACH): Threat | null {
  let best: Prey | null = null
  let most = reach
  for (const one of prey) {
    if (!one.free || one.y < -1) continue
    const away = Math.hypot(one.x - x, one.y - y, one.z - z)
    if (away >= most) continue
    most = away
    best = one
  }
  return best && note(out, best, most)
}

export class Follow implements Mark {
  readonly prey: Prey
  readonly luck: number | undefined

  constructor(prey: Prey, luck?: number) {
    this.prey = prey
    this.luck = luck
  }

  get x() {
    return this.prey.x
  }

  get y() {
    return this.prey.y
  }

  get z() {
    return this.prey.z
  }

  get vx() {
    return this.prey.vx
  }

  get vy() {
    return this.prey.vy
  }

  get vz() {
    return this.prey.vz
  }

  aboard() {
    return this.prey.free
  }
}

export class Chase implements Mark {
  readonly prey = null
  readonly vy = 0
  readonly #boat: Boat

  constructor(boat: Boat) {
    this.#boat = boat
  }

  get x() {
    return this.#boat.x
  }

  get y() {
    return this.#boat.y
  }

  get z() {
    return this.#boat.z
  }

  get vx() {
    return this.#boat.vx
  }

  get vz() {
    return this.#boat.vz
  }

  aboard() {
    return this.#boat.near
  }
}

export function drill(hand: Hand, sling: Sling, close: boolean, alert: boolean) {
  const { state } = sling
  hand.swivel = sling.turn
  hand.play(state === 'pull' || state === 'hold' ? 'pull' : state === 'swing' ? 'aim' : state === 'load' ? 'haul' : close ? 'panic' : alert ? 'point' : 'idle')
}

export class Bell {
  #age = 9
  readonly #fx: Fx

  constructor(fx: Fx) {
    this.#fx = fx
  }

  ring() {
    if (this.#age > 3) this.#age = 0
  }

  step(dt: number, x: number, y: number, z: number) {
    if (this.#age > 3) return
    const last = this.#age
    this.#age += dt
    for (const beat of BEATS) if (last <= beat && this.#age > beat) this.#fx.sound('metal', x, y, z, 0.5, 2.3, 34)
  }
}
