import { clearings } from './build.ts'
import { EXITS } from './exits.ts'

export const CLEARINGS: [number, number, number][] = clearings(EXITS)
export const LAWNS: [number, number, number, number, number][] = CLEARINGS.map(([x, z, r]) => [x, z, r * 0.72, r * 0.72, 0])
