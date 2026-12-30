import type { CarState, Surface } from '../types'
import type { Ledger } from './ledger.ts'

export interface Span {
  id: string
  half: number
  points: readonly (readonly number[])[]
}

const TICK = 0.5
const CROSS = 0.1
const SLIDE = 0.34
const SLIDE_SPEED = 6
const GRACE = 0.3
const PEAK = 78
const FLY = 18
const WET = 0.12

const LOOSE: Partial<Record<Surface, string>> = { snow: 'snow', ice: 'ice', sand: 'sand', wetsand: 'sand', dirt: 'mud', mud: 'mud' }
const SCALE: Record<string, number> = { snow: 0.001, sand: 0.001, ice: 1, mud: 1 }

export class Driving {
  #ledger: Ledger
  #spans: Span[]
  #entry: number[]
  #sums = new Map<string, number>()
  #clock = 0
  #watch = 0
  #slide = 0
  #lost = 0
  #still = 0
  #icy = false
  #takeoff = 0
  #aloft = false
  biome = 'lucas'

  constructor(ledger: Ledger, bridges: Span[], tunnels: Span[]) {
    this.#ledger = ledger
    this.#spans = [...bridges, ...tunnels]
    this.#entry = this.#spans.map(() => -1)
  }

  get takeoff() {
    return this.#takeoff
  }

  #sum(stat: string, amount: number) {
    this.#sums.set(stat, (this.#sums.get(stat) ?? 0) + amount)
  }

  update(dt: number, car: CarState, active: boolean) {
    if (!active) return
    const { position, velocity, forward, wheels, submerged } = car
    const pace = Math.hypot(velocity.x, velocity.z)
    let touching = 0
    let surface: Surface | null = null
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      touching++
      surface = wheel.surface
    }
    this.#sum('minutes', dt / 60)
    this.#still = pace < 0.35 && !car.airborne ? this.#still + dt : 0
    if (touching >= 2 && submerged < 0.4) this.#roll(dt, pace, surface, car)
    this.#drift(dt, pace, touching, surface, velocity.x * forward.z - velocity.z * forward.x)
    this.#fly(dt, car, touching)
    if (submerged > WET) this.#sum('swim', dt)
    this.#watch += dt
    if (this.#watch > CROSS) {
      this.#watch = 0
      this.#cross(position.x, position.y, position.z)
    }
    this.#clock += dt
    if (this.#clock < TICK) return
    this.#clock = 0
    this.#ledger.reach('speed', Math.round(pace * 3.6))
    if (this.#still > 5) this.#ledger.reach('still', this.#still)
    if (submerged > WET && this.biome === 'serra' && pace > 1) this.#ledger.reach('ford', 1)
    for (const [stat, amount] of this.#sums) if (amount > 0) this.#ledger.add(stat, amount)
    this.#sums.clear()
  }

  leapt(meters: number) {
    if (meters >= FLY && this.#takeoff > PEAK) this.#ledger.reach('freefly', 1)
  }

  #roll(dt: number, pace: number, surface: Surface | null, car: CarState) {
    const step = pace * dt
    this.#sum('km', step / 1000)
    const backwards = car.velocity.x * car.forward.x + car.velocity.z * car.forward.z < -0.5
    if (backwards && car.reverse) this.#sum('reverse', step)
    const loose = surface && LOOSE[surface]
    if (loose) this.#sum(loose, step * SCALE[loose])
  }

  #drift(dt: number, pace: number, touching: number, surface: Surface | null, across: number) {
    const sliding = touching >= 2 && pace > SLIDE_SPEED && Math.abs(across) / pace > SLIDE
    if (sliding) {
      if (!this.#slide) this.#icy = surface === 'ice'
      this.#slide += dt
      this.#lost = 0
      this.#icy = this.#icy && surface === 'ice'
      return
    }
    if (!this.#slide) return
    this.#lost += dt
    if (this.#lost < GRACE) return
    this.#ledger.reach('drift', this.#slide)
    if (this.#icy) this.#ledger.reach('skate', this.#slide)
    this.#slide = this.#lost = 0
  }

  #fly(dt: number, car: CarState, touching: number) {
    const aloft = car.airborne && touching === 0 && car.submerged < 0.05
    if (aloft) {
      if (!this.#aloft) this.#takeoff = car.position.y
      this.#sum('air', dt / 60)
    }
    this.#aloft = aloft
  }

  #cross(x: number, y: number, z: number) {
    this.#spans.forEach((span, i) => {
      const last = span.points.length - 1
      let best = Infinity
      let at = -1
      span.points.forEach((point, k) => {
        const gap = Math.hypot(point[0] - x, point[2] - z)
        if (gap < best && Math.abs(point[1] - y) < 5) {
          best = gap
          at = k
        }
      })
      if (at < 0 || best > span.half + 3) {
        this.#entry[i] = -1
        return
      }
      const share = last ? at / last : 0
      const side = share < 0.3 ? 0 : share > 0.7 ? 1 : -1
      if (side < 0) return
      if (this.#entry[i] < 0) this.#entry[i] = side
      else if (this.#entry[i] !== side) {
        this.#ledger.mark(span.id.split(':')[0], span.id)
        this.#entry[i] = side
      }
    })
  }
}
