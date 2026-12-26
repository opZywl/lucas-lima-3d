import type { Layout } from '../core/layout'
import type { CarState } from '../types'
import type { Ledger } from './ledger.ts'

const TICK = 0.25
const JUMP = 45
const ASHORE = 6
const SPRING = 30
const RIM = 300
const BANK = 7

export class Voyage {
  #ledger: Ledger
  #river: Layout['river']
  #fall = 0
  #clock = 0
  #dry = Infinity
  #x = NaN
  #z = NaN
  #from = Infinity
  #last = -1
  #turn = 0
  #angle = NaN

  constructor(ledger: Ledger, river: Layout['river']) {
    this.#ledger = ledger
    this.#river = river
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
