export const TAU = Math.PI * 2
export const clamp = (x: number, low = 0, high = 1) => (x < low ? low : x > high ? high : x)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => {
  const k = clamp(t)
  return k * k * (3 - 2 * k)
}
export const wrap = (a: number) => {
  const t = (a + Math.PI) % TAU
  return (t < 0 ? t + TAU : t) - Math.PI
}
export const toward = (value: number, goal: number, step: number) => (value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step))
export const settle = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz)

export const seeded = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export type Random = () => number

export const bounce = (t: number) => {
  if (t <= 0) return 0
  if (t < 1) return t * t
  const after = t - 1
  if (after < 0.55) return 1 - 0.16 * (1 - ((after - 0.275) / 0.275) ** 2)
  if (after < 0.85) return 1 - 0.05 * (1 - ((after - 0.7) / 0.15) ** 2)
  return 1
}

export interface Mover {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly vx: number
  readonly vz: number
}

export function swept(car: Mover, x: number, z: number, seconds = 0.09) {
  const dx = car.vx * seconds
  const dz = car.vz * seconds
  const long = dx * dx + dz * dz
  const t = long > 1e-6 ? clamp(((x - car.x) * dx + (z - car.z) * dz) / long) : 0
  return Math.hypot(car.x + dx * t - x, car.z + dz * t - z)
}
