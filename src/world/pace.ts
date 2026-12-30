import type { Quality } from '../types'
import { lend } from '../core/rest.ts'

export interface Paced {
  readonly average: number
  readonly work: number
  readonly quality: Pick<Quality, 'mobile' | 'pixelRatio' | 'tier'>
  ratio: number
}

const PERIOD = 1.5
const LOW = 44
const KEEN = 54
const HIGH = 56
const HELD = 30
const NEAR = 1.5
const BUSY = 0.72
const DESK = [1, 0.84, 0.7, 0.58]
const HAND = [1, 0.84, 0.7, 0.56, 0.47, 0.39]
const PLAIN = 1.1
const CRISP = 1.3
const TIRED = 3
const DOUBT = 2
const RESTED = 18
const EAGER = 6
const TRIES = 2
const SMOOTH = 13.5
const LEAST = 3
const MOST = 8

const held = (rate: number) => Math.abs(rate - HELD) < NEAR

export class Pace {
  enabled = true
  readonly #engine: Paced
  readonly #steps: number[]
  readonly #start: number
  #clock = 0
  #slow = 0
  #quick = 0
  #step = 0
  #patience: number
  #tries = 0
  #raised = false
  #probe: 'due' | 'open' | 'done' = 'due'
  #capped = false

  constructor(engine: Paced) {
    const { mobile, pixelRatio, tier } = engine.quality
    this.#engine = engine
    this.#steps = mobile ? HAND : DESK
    this.#patience = mobile ? EAGER : RESTED
    const aim = tier === 'low' || tier === 'medium' ? PLAIN : CRISP
    this.#start = mobile ? this.#steps.findIndex((share) => share * pixelRatio < aim) : 0
    this.#go(this.#start)
  }

  update(dt: number) {
    this.#clock += dt
    if (!this.enabled || this.#clock < PERIOD) return
    this.#clock = 0
    const engine = this.#engine
    if (engine.quality.mobile) lend(Math.min(MOST, Math.max(LEAST, SMOOTH - engine.work * 1000)))
    const rate = 1 / engine.average
    const sharper = this.#step < this.#start
    const drawing = engine.work < engine.average * BUSY
    this.#slow = rate < (sharper ? KEEN : LOW) && drawing ? this.#slow + 1 : 0
    this.#quick = rate > HIGH ? this.#quick + 1 : 0
    if (this.#quick) this.#capped = false
    if (this.#probe === 'open') this.#judge(rate)
    else if (this.#slow >= (sharper ? DOUBT : TIRED)) this.#ease(rate)
    else if (this.#quick >= this.#patience && this.#step > 0 && this.#tries < TRIES) this.#go(this.#step - 1, true)
  }

  #judge(rate: number) {
    if (this.#slow < DOUBT && !this.#quick) return
    this.#probe = 'done'
    if (!held(rate)) return
    this.#capped = true
    this.#go(this.#start)
  }

  #ease(rate: number) {
    if (this.#raised) {
      this.#tries++
      this.#patience *= 2
    }
    const last = this.#steps.length - 1
    if (this.#capped || this.#step === last) return
    if (this.#probe === 'due' && held(rate)) {
      this.#probe = 'open'
      this.#go(last)
    } else this.#go(this.#step + 1)
  }

  #go(step: number, raised = false) {
    this.#slow = this.#quick = 0
    this.#raised = raised
    this.#step = step
    this.#engine.ratio = this.#steps[step]
  }
}
