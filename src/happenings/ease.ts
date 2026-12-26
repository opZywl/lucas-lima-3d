export const clamp = (value: number, low = 0, high = 1) => (value < low ? low : value > high ? high : value)
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (k: number) => {
  const t = clamp(k)
  return t * t * (3 - 2 * t)
}
export const backOut = (k: number, over = 1.7) => {
  const t = clamp(k) - 1
  return 1 + (over + 1) * t * t * t + over * t * t
}
export const elastic = (k: number) => {
  const t = clamp(k)
  return t === 0 || t === 1 ? t : 2 ** (-9 * t) * Math.sin((t * 9 - 0.75) * ((2 * Math.PI) / 3)) + 1
}
export const damp = (value: number, goal: number, rate: number, dt: number) => goal + (value - goal) * Math.exp(-rate * dt)

export class Spring {
  value: number
  speed = 0
  goal: number
  readonly stiff: number
  readonly damping: number

  constructor(value = 0, stiff = 160, damping = 11) {
    this.value = this.goal = value
    this.stiff = stiff
    this.damping = damping
  }

  step(dt: number) {
    const slices = Math.max(1, Math.ceil(dt / 0.012))
    const h = dt / slices
    for (let i = 0; i < slices; i++) {
      this.speed += ((this.goal - this.value) * this.stiff - this.speed * this.damping) * h
      this.value += this.speed * h
    }
    return this.value
  }
}

export function seeded(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
