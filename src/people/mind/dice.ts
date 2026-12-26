export type Luck = () => number

export const TAU = Math.PI * 2
export const wrap = (a: number) => a - TAU * Math.round(a / TAU)
export const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)
export const span = (x: number, z: number) => Math.sqrt(x * x + z * z)
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}

export const dice = (seed: number): Luck => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
