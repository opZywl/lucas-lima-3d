import { PEAK } from '../../hunt/peak/plan.ts'

export const ROOM = 149
export const WOODS = { west: 188, east: 354, north: -218, south: -110 } as const

const peak = (x: number, z: number) => (x - PEAK.x) * (x - PEAK.x) + (z - PEAK.z) * (z - PEAK.z) < ROOM * ROOM

const woods = (x: number, z: number) => x > WOODS.west && x < WOODS.east && z > WOODS.north && z < WOODS.south

export const barred = (x: number, z: number) => peak(x, z) || woods(x, z)
