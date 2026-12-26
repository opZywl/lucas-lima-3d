import { unit } from './math.ts'

const HARMLESS = 9
const HARM = 0.38
const AT = 31
const CURVE = 1.42
const REST = 4
const HEAL = 0.05
const BOMB = 0.44
const BOMB_POWER = 9

export class Damage {
  value = 0
  #calm = 0

  crash(speed: number) {
    if (speed <= HARMLESS) return
    this.#take(HARM * ((speed - HARMLESS) / AT) ** CURVE)
  }

  blast(power: number) {
    this.#take((BOMB * power) / BOMB_POWER)
  }

  heal(dt: number) {
    this.#calm += dt
    if (this.#calm > REST) this.value = Math.max(0, this.value - HEAL * dt)
  }

  reset() {
    this.value = 0
    this.#calm = 0
  }

  #take(amount: number) {
    this.#calm = 0
    this.value = unit(this.value + amount)
  }
}
