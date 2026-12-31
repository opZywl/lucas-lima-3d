import { TAU } from '../../wings/math.ts'

const LEVELS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 2.9], [6, 4.4], [15, 8.6], [29, 16.5], [45, 27]],
  [[0, 2.9], [3.2, 5.2], [8.5, 10.6], [19, 19], [34, 30]]
]
export const WINDS = 16
export const RAYS = WINDS * LEVELS.length
export const wind = (k: number) => ((k % WINDS) * TAU) / WINDS
export const rayOf = (spot: ArrayLike<number>, k: number) => LEVELS[k < WINDS ? 0 : 1].map(([out, up]) => [spot[0] - Math.sin(wind(k)) * out, spot[1] + up, spot[2] - Math.cos(wind(k)) * out])
