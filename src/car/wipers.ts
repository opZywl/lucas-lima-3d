import { ease } from './springs.ts'

export class Wipers {
  angle = 0
  cleared = 0
  #phase = 0
  #rest = 0
  #extra = 0

  sweep(times: number) {
    this.#extra = Math.max(this.#extra, times)
  }

  step(dt: number, need: number) {
    const active = need > 0.05 || this.#extra > 0 || this.#phase > 0
    if (active && this.#rest <= 0) {
      this.#phase += dt * (need > 0.6 || this.#extra > 0 ? 1.05 : 0.78)
      if (this.#phase >= 1) {
        this.#phase = 0
        this.#extra = Math.max(0, this.#extra - 1)
        this.#rest = this.#extra > 0 ? 0 : need > 0.6 ? 0.05 : need > 0.05 ? 2.6 - need * 2.4 : 0
      }
    }
    this.#rest = Math.max(0, this.#rest - dt)
    const swing = 0.5 - 0.5 * Math.cos(this.#phase * Math.PI * 2)
    this.angle = swing * swing * (3 - 2 * swing)
    this.cleared += ((this.#phase > 0 ? 1 : 0) - this.cleared) * ease(this.#phase > 0 ? 5 : 0.05, dt)
  }
}
