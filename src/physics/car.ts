export interface Seat {
  x: number
  z: number
  front: boolean
}

export type Stance = 'low' | 'side' | 'mid' | 'high'

export const SEATS: Seat[] = [
  { x: -0.82, z: -1.3, front: true },
  { x: 0.82, z: -1.3, front: true },
  { x: -0.82, z: 1.3, front: false },
  { x: 0.82, z: 1.3, front: false }
]

export const MASS = 1650
export const GRAVITY = 9.81
export const CENTRE = { x: 0, y: 0.78, z: 0 }
export const SWING = MASS * 0.834
export const INERTIA = { x: SWING, y: SWING, z: SWING }
export const RADIUS = 0.42
export const BASE = 2.6
export const TRACK = 1.64
export const HALF = { x: 0.9, y: 0.62, z: 2.075 }
export const MIDDLE = 1.1

export const LEGS: Record<Stance, { free: number; stiff: number }> = {
  low: { free: 0.265, stiff: 9.25 },
  side: { free: 0.63, stiff: 12.8 },
  mid: { free: 0.77, stiff: 13.9 },
  high: { free: 1.35, stiff: 18.5 }
}
