import { MathUtils } from 'three/webgpu'
import type { Engine } from '../core/engine'

const PERIOD = 1.2
const LOW = 47
const HIGH = 57
const BUSY = 0.72

export class Pace {
  enabled = true
  #engine: Engine
  #ceiling: number
  #floor: number
  #clock = 0
  #slow = 0
  #quick = 0
  #patience = 6
  #raised = false

  constructor(engine: Engine) {
    this.#engine = engine
    this.#ceiling = engine.quality.pixelRatio
    this.#floor = Math.max(0.5, this.#ceiling * 0.55)
  }

  get struggling() {
    return this.#engine.ratio <= this.#floor + 0.01 && 1 / this.#engine.average < 30
  }

  update(dt: number) {
    this.#clock += dt
    if (!this.enabled || this.#clock < PERIOD) return
    this.#clock = 0
    const engine = this.#engine
    const rate = 1 / engine.average
    const drawing = engine.work < engine.average * BUSY
    this.#slow = rate < LOW && drawing ? this.#slow + 1 : 0
    this.#quick = rate > HIGH ? this.#quick + 1 : 0
    if (this.#slow >= 2 && engine.ratio > this.#floor) {
      if (this.#raised) this.#patience = Math.min(120, this.#patience * 2)
      this.#raised = false
      this.#slow = 0
      engine.ratio = Math.max(this.#floor, engine.ratio * MathUtils.clamp(Math.sqrt(rate / 58), 0.76, 0.94))
    } else if (this.#quick >= this.#patience && engine.ratio < this.#ceiling) {
      this.#quick = 0
      this.#raised = true
      engine.ratio = Math.min(this.#ceiling, engine.ratio * 1.1)
    }
  }
}
