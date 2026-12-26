export type Dice = () => number

export const dice = (seed: number): Dice => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const TAU = Math.PI * 2
export const wrap = (a: number) => a - TAU * Math.round(a / TAU)
export const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)
export const smooth = (x: number) => x * x * (3 - 2 * x)
export const follow = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
