const STEP = 0.008

export class Spring {
  value = 0
  speed = 0
  #pull: number
  #drag: number

  constructor(hertz: number, damping: number) {
    const omega = Math.PI * 2 * hertz
    this.#pull = omega * omega
    this.#drag = 2 * damping * omega
  }

  step(target: number, dt: number) {
    const count = Math.max(1, Math.ceil(dt / STEP))
    const h = dt / count
    for (let i = 0; i < count; i++) {
      this.speed += ((target - this.value) * this.#pull - this.speed * this.#drag) * h
      this.value += this.speed * h
    }
    return this.value
  }

  hold(low: number, high: number) {
    if (this.value < low) {
      this.value = low
      if (this.speed < 0) this.speed *= -0.3
    } else if (this.value > high) {
      this.value = high
      if (this.speed > 0) this.speed *= -0.3
    }
    return this.value
  }

  reset(value = 0) {
    this.value = value
    this.speed = 0
  }
}

export const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value)
export const unit = (value: number) => clamp(value, 0, 1)
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (value: number, low: number, high: number) => {
  const t = unit((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}
export const turnOf = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))

export const overshoot = (time: number) => (time <= 0 ? 0 : time > 1.1 ? 1 : 1 - Math.exp(-7 * time) * Math.cos(13 * time))
