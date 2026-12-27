export const NIGHT = 0
export const FUSE = 4
export const EYE = 8
export const LOOK = 16
export const RIM = 20
export const FLASH = 24

export const SCALE = 3

export const STARS: readonly (readonly [number, number])[] = [
  [1.35, 0.85], [2.05, 0.1], [2.95, 0.55], [3.75, -0.15], [4.6, 0.45], [5.45, -0.05], [6.25, 0.75],
  [2.3, 1.45], [3.15, 1.2], [3.3, 1.75], [1.75, -0.85], [2.75, -0.8]
]
export const LINES: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [7, 8], [8, 9], [9, 7], [10, 11]]

export const CHEEKS = [[1.0, -3.3, 0.034], [0.93, -3.1, 0.026], [1.12, -3.12, 0.022], [1.06, -2.93, 0.018]] as const
export const MOUTH = [[-5.2, 0.8], [-4.9, 0.775], [-4.6, 0.745], [-4.25, 0.735], [-3.95, 0.765], [-3.7, 0.84], [-3.5, 0.92], [-3.3, 0.95]] as const
export const PIXEL = 0.0009
export const FRECKLE = 0.17

export const BROW = -3.4
export const TAIL = 4.7
