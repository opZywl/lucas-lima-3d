import { clamp, damp } from '../math.ts'

export class Lag {
  readonly sway: Float32Array
  readonly dip: Float32Array

  constructor(count: number) {
    this.sway = new Float32Array(count)
    this.dip = new Float32Array(count)
  }

  pull(sway: number, dip: number, rate: number, dt: number, most = 0.6) {
    const soft = damp(rate, dt)
    sway = clamp(sway, -most, most)
    dip = clamp(dip, -most, most)
    for (let i = 0; i < this.sway.length; i++) {
      this.sway[i] += (sway - this.sway[i]) * soft
      this.dip[i] += (dip - this.dip[i]) * soft
      sway = this.sway[i]
      dip = this.dip[i]
    }
  }

  clear() {
    this.sway.fill(0)
    this.dip.fill(0)
  }
}
