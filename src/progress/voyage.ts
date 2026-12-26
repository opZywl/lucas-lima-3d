import type { Layout } from '../core/layout'
import type { CarState } from '../types'
import type { Ledger } from './ledger.ts'

const TICK = 0.25
const JUMP = 45
const ASHORE = 6
const SPRING = 30
const RIM = 300
const BANK = 7
const DOOR = 16
const CLIMB = 25

export interface Landing {
  id: string
  x: number
  z: number
}

export class Voyage {
  #ledger: Ledger
  #river: Layout['river']
  #landings: Landing[]
  #door: Landing | null = null
  #since = 0
  #fall = 0
  #clock = 0
  #dry = Infinity
  #x = NaN
  #z = NaN
  #from = Infinity
  #last = -1
  #turn = 0
  #angle = NaN

  constructor(ledger: Ledger, river: Layout['river'], landings: Landing[] = []) {
    this.#ledger = ledger
    this.#river = river
    this.#landings = landings
    let most = 0
    for (let i = 1; i < river.length; i++) {
      const drop = river[i - 1][1] - river[i][1]
      if (drop <= most) continue
      most = drop
      this.#fall = i
    }
  }

  update(dt: number, car: Pick<CarState, 'position' | 'afloat'>) {
    this.#clock += dt
    if (this.#clock < TICK) return
    const { x, z } = car.position
    const moved = Math.hypot(x - this.#x, z - this.#z)
    this.#land(x, z, moved, car.afloat === true)
    this.#dry = car.afloat ? 0 : this.#dry + this.#clock
    this.#clock = 0
    this.#x = x
    this.#z = z
    if (!(moved < JUMP) || this.#dry > ASHORE) {
      this.#from = Infinity
      this.#last = -1
      this.#turn = 0
      this.#angle = NaN
      return
    }
    if (car.afloat) {
      this.#ledger.reach('splash', 1)
      if (moved > 0.2) this.#ledger.add('sail', moved / 1000)
    }
    this.#descend(x, z)
    this.#circle(x, z)
  }

  #land(x: number, z: number, moved: number, afloat: boolean) {
    if (!(moved < JUMP)) this.#door = null
    if (afloat) {
      this.#door = this.#landings.find((landing) => Math.hypot(landing.x - x, landing.z - z) < DOOR) ?? null
      this.#since = 0
      return
    }
    if (!this.#door) return
    this.#since += this.#clock
    if (this.#since > CLIMB) this.#door = null
    else if (Math.hypot(this.#door.x - x, this.#door.z - z) > DOOR) {
      this.#ledger.mark('ashore', this.#door.id)
      this.#door = null
    }
  }

  #descend(x: number, z: number) {
    const river = this.#river
    let at = -1
    let best = Infinity
    for (let i = 0; i < river.length; i++) {
      const gap = Math.hypot(river[i][0] - x, river[i][2] - z) - river[i][3]
      if (gap >= best) continue
      best = gap
      at = i
    }
    if (best > BANK) return
    if (this.#last >= 0 && this.#last < this.#fall && at >= this.#fall) this.#ledger.reach('barrel', 1)
    this.#last = at
    this.#from = Math.min(this.#from, at)
    if (this.#from <= SPRING && at >= river.length * 0.9) this.#ledger.reach('descent', 1)
  }

  #circle(x: number, z: number) {
    if (Math.hypot(x, z) < RIM) {
      this.#turn = 0
      this.#angle = NaN
      return
    }
    const angle = Math.atan2(z, x)
    const step = angle - this.#angle
    if (step === step) this.#turn += Math.atan2(Math.sin(step), Math.cos(step))
    this.#angle = angle
    if (Math.abs(this.#turn) < Math.PI * 2) return
    this.#ledger.reach('around', 1)
    this.#turn = 0
  }
}
