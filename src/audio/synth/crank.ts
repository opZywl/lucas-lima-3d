import { between, CHUNK, Dice, mix, soften, wave } from './parts.ts'
import type { Temper } from './temper.ts'

const FIRING = [0, 2, 3, 1]
const STRENGTH = [1, 0.92, 1.06, 0.95]
const BREATH = [1, 0.94, 1.03, 0.97]
const RUNNER = [0.0001, 0.0003, 0.00018, 0.00039]
const PUSH = 1.25
const REACH = 9
const FINE = 256
const STEEP = 5.5
const BLOWDOWN = Float32Array.from({ length: REACH * FINE + 2 }, (_, i) => 1.72 * (1 - Math.exp((-STEEP * i) / FINE)) * Math.exp(-i / FINE))

class Pulse {
  age = 1
  swing = 9
  size = 0
  sharp = 1
}

export class Crank {
  flow = new Float32Array(CHUNK)
  phase = new Float32Array(CHUNK)
  breath = 1
  ticked = -1
  #rate: number
  #dice: Dice
  #pulses = [new Pulse(), new Pulse(), new Pulse()]
  #slot = 0
  #fired = 0
  #cycle = 0

  constructor(rate: number, dice: Dice) {
    this.#rate = rate
    this.#dice = dice
  }

  turn(temper: Temper, count: number) {
    const { flow, phase } = this
    const step = 1 / this.#rate
    const turn = (temper.revs * step) / 30
    const rise = 1 / (mix(0.0021, 0.00082, temper.pace) * mix(1.35, 0.85, temper.work))
    const push = mix(0.12, 0.2, temper.pace)
    this.ticked = -1
    flow.fill(0, 0, count)
    let cycle = this.#cycle
    for (let i = 0; i < count; i++) {
      cycle += turn
      if (cycle >= 1) {
        cycle -= 1
        this.#fire(temper, cycle / turn)
        this.ticked = i
      }
      phase[i] = cycle
      let sum = 0
      for (let n = 0; n < 3; n++) {
        const pulse = this.#pulses[n]
        pulse.age += step
        pulse.swing += turn
        if (pulse.age <= 0) continue
        const x = pulse.age * rise * pulse.sharp
        if (x < REACH) {
          const at = x * FINE
          const from = at | 0
          sum += pulse.size * (BLOWDOWN[from] + (BLOWDOWN[from + 1] - BLOWDOWN[from]) * (at - from))
        }
        if (pulse.swing < PUSH) sum += pulse.size * push * wave((0.5 * pulse.swing) / PUSH)
      }
      flow[i] = sum
    }
    this.#cycle = cycle
  }

  #fire(temper: Temper, late: number) {
    const dice = this.#dice
    this.#fired = (this.#fired + 1) & 3
    this.#slot = (this.#slot + 1) % 3
    const cylinder = FIRING[this.#fired]
    const pulse = this.#pulses[this.#slot]
    const rough = mix(0.16, 0.085, between(temper.revs, 900, 3000))
    const wander = ((dice.noise() + dice.noise()) * 1.3) / (6 * temper.revs)
    pulse.age = late / this.#rate - RUNNER[cylinder] - 0.0002 + soften(wander * 3000) / 3000
    pulse.swing = 0
    pulse.size = STRENGTH[cylinder] * (1 + dice.noise() * rough) * mix(0.42, 1, temper.work) * (1 - 0.4 * temper.cut)
    pulse.sharp = 1 + dice.noise() * 0.14
    if (temper.heat > 0.04 && dice.unit() < temper.crackle) {
      pulse.size *= 1.9 + 3 * dice.unit() * temper.heat
      pulse.sharp = 1.6 + dice.unit() * 0.8
    }
    this.breath = BREATH[cylinder]
  }
}
