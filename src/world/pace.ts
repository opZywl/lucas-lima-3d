import type { Engine } from '../core/engine'
import { lend } from '../core/rest'

const PERIOD = 1.5
const LOW = 44
const HIGH = 56
const BUSY = 0.72
const STEPS = [1, 0.84, 0.7, 0.58]
const TIRED = 3
const RESTED = 18
const TRIES = 2
const SMOOTH = 13.5
const LEAST = 3
const MOST = 8

export class Pace {
  enabled = true
  #engine: Engine
  #clock = 0
  #slow = 0
  #quick = 0
  #step = 0
  #patience = RESTED
  #tries = 0
  #raised = false

  constructor(engine: Engine) {
    this.#engine = engine
  }

  get struggling() {
    return this.#step === STEPS.length - 1 && 1 / this.#engine.average < 30
  }

  update(dt: number) {
    this.#clock += dt
    if (!this.enabled || this.#clock < PERIOD) return
    this.#clock = 0
    const engine = this.#engine
    if (engine.quality.mobile) lend(Math.min(MOST, Math.max(LEAST, SMOOTH - engine.work * 1000)))
    const rate = 1 / engine.average
    const drawing = engine.work < engine.average * BUSY
    this.#slow = rate < LOW && drawing ? this.#slow + 1 : 0
    this.#quick = rate > HIGH ? this.#quick + 1 : 0
    if (this.#slow >= TIRED && this.#step < STEPS.length - 1) this.#move(1)
    else if (this.#quick >= this.#patience && this.#step > 0 && this.#tries < TRIES) this.#move(-1)
  }

  #move(way: 1 | -1) {
    if (way > 0 && this.#raised) this.#tries++
    if (way < 0) this.#patience *= 2
    this.#raised = way < 0
    this.#slow = this.#quick = 0
    this.#step += way
    this.#engine.ratio = STEPS[this.#step]
  }
}
