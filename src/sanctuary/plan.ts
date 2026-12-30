export const CENTRE = { x: -606, y: 0, z: -40 } as const
export const BREATH = 14
export const SPAN = 164
export const REACH = { crown: 62, hall: 34, silent: 260, dark: 140, load: 520, solid: 300, life: 170, shade: 480 } as const
export const TAU = Math.PI * 2
export const DEG = Math.PI / 180
export const GATE = 170 * DEG
export const ARRIVAL = { x: -518, z: -34, yaw: 90 * DEG } as const
export const ARCH = [[60.5, -1.6, 35.2, 4.7], [64.2, 6.4, 31.4, 4.3], [69.6, 12.8, 26.4, 3.9], [75.6, 12.9, 21, 3.6], [81, 6.2, 16.6, 3.3], [84.6, -2.4, 14, 3]] as const
export const LEE = { inner: 43, outer: 84 } as const

export type Vec = [number, number, number]

export interface Plan {
  pools: [number, number, number, number][]
  nests: Vec[]
  geysers: [number, number][]
  baskets: [number, number][]
  isle: Vec
  blades: [number, number, number, number, number][]
  neck: [Vec, Vec, Vec, Vec]
  eye: Vec
  gaze: Vec
  hinge: Vec
  lamps: [number, number, number, number][]
  way: Vec[]
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const polar = (deg: number, r: number, y = 0): Vec => [Math.cos(deg * DEG) * r, y, Math.sin(deg * DEG) * r]
export const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
