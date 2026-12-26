const PULL = 11
const LOSS = 0.3
const MOST = 4.5
const CLEAR = 0.38
const HEARD = 0.75

export class Toll {
  angle = 0
  speed = 0
  tongue = 0
  #before = 0
  #under = false

  get swing() {
    return Math.sqrt(this.speed * this.speed + 2 * PULL * (1 - Math.cos(this.angle)))
  }

  shove(way: number, pace: number) {
    this.speed = way * Math.min(MOST, 1.7 + pace * 0.42)
    return Math.min(1, 0.45 + pace * 0.07)
  }

  step(dt: number, under: number, pace: number): number {
    let loud = 0
    if (under && !this.#under) loud = this.shove(under, pace)
    this.#under = under !== 0
    const slices = Math.max(1, Math.ceil(dt / 0.01))
    const h = dt / slices
    for (let i = 0; i < slices; i++) {
      this.speed += (-PULL * Math.sin(this.angle) - LOSS * this.speed) * h
      this.angle += this.speed * h
    }
    if (under && this.angle * under < CLEAR) {
      this.angle += (CLEAR * under - this.angle) * Math.min(1, dt * 16)
      if (this.speed * under < 0) this.speed *= 0.4
    }
    if (!under && this.#before * this.angle < 0 && Math.abs(this.speed) > HEARD) loud = Math.max(loud, Math.min(1, Math.abs(this.speed) / 5))
    this.#before = this.angle
    this.tongue += (-this.speed * 0.1 - this.tongue) * Math.min(1, dt * 9)
    return loud
  }
}
