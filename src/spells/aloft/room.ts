import type { Spot3 } from '../../happenings/reach.ts'
import type { Physics } from '../../physics/world.ts'

export const DOWN = { x: 0, y: -1, z: 0 }
const WAYS = [DOWN, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }]

export const roomy = (physics: Physics, at: Spot3, reach: number) => WAYS.every((way) => !physics.cast(at, way, reach, 'solid'))
