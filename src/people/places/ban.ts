import { PEAK } from '../../hunt/peak/plan.ts'

export const ROOM = 149

export const barred = (x: number, z: number) => (x - PEAK.x) * (x - PEAK.x) + (z - PEAK.z) * (z - PEAK.z) < ROOM * ROOM
