import type { Trip } from '../griffin/trip.ts'
import { CRUISE } from '../griffin/plan.ts'
import { AIR, CENTRE, GATHER, REACH } from './leap.ts'
import type { Stand } from './path.ts'
import { LEVEL, STANDS } from './plan.ts'

const SOON = [1.5, 3.9] as const
const PATIENT = 72
const WAIT = 96
const WINGS = 24
const ROOF = LEVEL + 72
const LANDING = 17
const LIFTOFF = 12
const LANE = 42
const LOOKS = 12

export interface Scene {
  due: ((stand: Stand) => number) | null
  flight: Trip | null
  x: number
  y: number
  z: number
  carried: boolean
}

const point = new Float32Array(3)

export const beside = (stand: Stand, x: number, z: number, from = 0, to = REACH) => {
  const { at, way } = STANDS[stand]
  const dx = x - at[0]
  const dz = z - at[1]
  const along = Math.max(from, Math.min(to, dx * way[0] + dz * way[1]))
  return Math.sqrt((dx - way[0] * along) ** 2 + (dz - way[1] * along) ** 2)
}

export const crossed = (stand: Stand, flight: Trip) => {
  for (let i = 0; i < LOOKS; i++) {
    const far = flight.along + i * CRUISE
    if (far > flight.length) break
    flight.at(far, point)
    if (point[1] < ROOF && beside(stand, point[0], point[2], -8, REACH + 8) < WINGS) return true
  }
  return false
}

export const roomy = (stand: Stand, { x, y, z, carried, flight }: Scene) => {
  if (flight && crossed(stand, flight)) return false
  if (carried) return beside(stand, x, z, -10, REACH + 10) > LANE
  if (y > LEVEL + CENTRE[1]) return true
  return beside(stand, x, z, REACH - 4, REACH + 4) > LANDING && beside(stand, x, z, -6, 6) > LIFTOFF
}

export const ready = (stand: Stand, scene: Scene, waited: number) => {
  if (!roomy(stand, scene)) return false
  const due = scene.due ? scene.due(stand) : Infinity
  if (due > SOON[0] && due < SOON[1]) return true
  return due <= SOON[0] || due > PATIENT || waited > WAIT
}

export const UNDER = GATHER + AIR / 2
