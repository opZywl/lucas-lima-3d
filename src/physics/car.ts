export interface Seat {
  x: number
  z: number
  front: boolean
}

export const SEATS: Seat[] = [
  { x: -0.82, z: -1.3, front: true },
  { x: 0.82, z: -1.3, front: true },
  { x: -0.82, z: 1.3, front: false },
  { x: 0.82, z: 1.3, front: false }
]

export const MASS = 1650
export const GRAVITY = 9.81
export const CENTRE = { x: 0, y: 0.58, z: -0.05 }
export const INERTIA = { x: 2450, y: 2500, z: 780 }
export const RADIUS = 0.42
export const BASE = 2.6
export const TRACK = 1.64

export const DROOP = 0.12
export const BUMP = 0.14
export const TRAVEL = DROOP + BUMP

export const FRONT_REST = (MASS * GRAVITY * (BASE / 2 - CENTRE.z)) / BASE / 2
export const REAR_REST = (MASS * GRAVITY * (BASE / 2 + CENTRE.z)) / BASE / 2
export const restLoad = (seat: Seat) => (seat.front ? FRONT_REST : REAR_REST)
