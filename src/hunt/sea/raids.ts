import { clamp, type Random } from '../maths.ts'
import type { Blow, Flock, Quarry, Spot } from '../pact.ts'
import type { Ship } from './ship.ts'

const NEAR = 450
const REACH = 330
const FIRST = [16, 34] as const
const NEXT = [90, 150] as const
const AGAIN = 3
const PASS = 7
const ASK = 0.8
const LOST = 18
const LONGEST = 70
const TRUCE = [195, 265] as const

export interface Raid {
  readonly ship: Ship
  kin: 'breu' | 'brasa'
  passes: number
  age: number
  since: number
  held: boolean
}

export interface View {
  readonly x: number
  readonly z: number
  readonly fx: number
  readonly fz: number
}

export class Target implements Quarry {
  readonly id: string
  readonly radius: number
  readonly mast: number
  readonly coastal: boolean
  readonly #ship: Ship
  readonly #raids: Raids

  constructor(ship: Ship, raids: Raids) {
    this.id = ship.id
    this.radius = ship.radius
    this.mast = ship.mast
    this.coastal = ship.coastal
    this.#ship = ship
    this.#raids = raids
  }

  get x() {
    return this.#ship.x
  }

  get y() {
    return this.#ship.y
  }

  get z() {
    return this.#ship.z
  }

  get yaw() {
    return this.#ship.yaw
  }

  get vx() {
    return this.#ship.vx
  }

  get vz() {
    return this.#ship.vz
  }

  get sound() {
    return this.#ship.sound && this.#raids.mark === this.#ship
  }

  hit(blow: Blow, at: Spot, power: number) {
    this.#ship.hit(blow, at, power)
  }
}

export class Raids {
  now: Raid | null = null
  mark: Ship | null = null
  count = 0
  wait: number
  readonly #random: Random
  readonly #targets = new Map<Ship, Target>()
  #ask = 0

  constructor(random: Random) {
    this.#random = random
    this.wait = FIRST[0] + random() * (FIRST[1] - FIRST[0])
  }

  enlist(ships: readonly Ship[]) {
    return ships.map((ship) => {
      const target = new Target(ship, this)
      this.#targets.set(ship, target)
      return target
    })
  }

  step(dt: number, ships: readonly Ship[], flock: Flock | null, view: View, busy = false) {
    if (this.now) return this.#press(this.now, dt, flock)
    if (busy) return
    let near = false
    for (const ship of ships) if (ship.sound && Math.hypot(ship.x - view.x, ship.z - view.z) < NEAR) near = true
    if (!near || !flock) return
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = AGAIN
    const ship = this.pick(ships, view)
    if (!ship) return
    this.mark = ship
    const kin = flock.assault(this.#targets.get(ship)!)
    if (!kin) {
      this.mark = null
      return
    }
    this.count++
    this.now = { ship, kin, passes: 1, age: 0, since: 0, held: false }
  }

  #press(now: Raid, dt: number, flock: Flock | null) {
    const { ship } = now
    if (!now.held) {
      now.age += dt
      now.since += dt
    }
    if (ship.mode === 'wreck' || ship.mode === 'away') return this.#over(true)
    if (ship.lent || now.age > LONGEST || now.since > LOST) return this.#over(ship.heat > 0)
    this.#ask -= dt
    if (now.since < PASS || this.#ask > 0 || !flock) return
    this.#ask = ASK
    const kin = flock.assault(this.#targets.get(ship)!)
    if (!kin) return
    now.kin = kin
    now.passes++
    now.since = 0
  }

  #over(paid: boolean) {
    const { ship } = this.now!
    if (paid && ship.coastal) ship.truce = TRUCE[0] + this.#random() * (TRUCE[1] - TRUCE[0])
    this.now = null
    this.mark = null
    this.wait = paid ? NEXT[0] + this.#random() * (NEXT[1] - NEXT[0]) : AGAIN * 4
  }

  pick(ships: readonly Ship[], { x, z, fx, fz }: View) {
    let best: Ship | null = null
    let most = -Infinity
    for (const ship of ships) {
      if (!ship.sound || ship.mode !== 'sail' || ship.lent || ship.truce > 0) continue
      const dx = ship.x - x
      const dz = ship.z - z
      const away = Math.hypot(dx, dz) || 1
      if (away > REACH) continue
      const ahead = (dx * fx + dz * fz) / away
      const score = -Math.abs(away - 150) / 150 + ahead * 0.9 + (ship.kind === 'patrol' ? 0.6 : 0) + this.#random() * 0.35 - clamp((40 - away) / 40)
      if (score > most) {
        most = score
        best = ship
      }
    }
    return best
  }
}
