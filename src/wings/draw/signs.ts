export const NIGHT = 0
export const FUSE = 4
export const EYE = 8
export const LOOK = 16
export const RIM = 20
export const FLASH = 24
export const CLOSE = 28
export const GRIP = 32

export const SCALE = 8.2
const SLANT = 0.4712
export const almond = (x: number, y: number, z: number) => {
  const flat = Math.hypot(x, z)
  const aside = [z / flat, 0, -x / flat]
  const rise = [y * aside[2], z * aside[0] - x * aside[2], -y * aside[0]]
  const [c, s] = [Math.cos(SLANT), Math.sin(SLANT)]
  return { aside, long: aside.map((v, i) => v * c - rise[i] * s), tall: rise.map((v, i) => v * c + aside[i] * s) }
}
export const PIXEL = 0.0009
export const BEND = 5.28
export const WRAP = 1.45
export const WRIST = [9.3, 2.2, -3] as const
export const VEINS: readonly (readonly (readonly [number, number])[])[] = [
  [[1.15, -1.75], [4.65, -0.45], [9.3, -3], [14.9, -3.1], [17.7, -1.3], [19.6, 2]],
  [[9.3, -3], [11.4, -1.1], [13.6, 1.2], [15.5, 3.9], [16.7, 6.8]],
  [[9.3, -3], [10.2, -0.2], [11.35, 2.5], [12.2, 5.3], [12.7, 8.2]],
  [[9.3, -3], [9.1, -0.3], [8.95, 2.3], [8.6, 4.95], [8.1, 7.5]]
]
