import type { Spot3 } from '../../happenings/reach.ts'
import type { Physics } from '../../physics/world.ts'
import type { Guest } from '../aloft/flock.ts'
import { DOWN } from '../aloft/room.ts'
import type { Shell } from './shell.ts'

export const FALL = 8
export const FUSE = 1.5
const AHEAD = 6.5
const LEAD = 1.5
const LEVEL = 1.5
const GIRTH = 0.7
const EDGES = [[0, 0], [GIRTH, 0], [-GIRTH, 0], [0, GIRTH], [0, -GIRTH]]
const TURNS = [0.4, -0.4, 0.85, -0.85, 1.4, -1.4, 2.4, -2.4]

export const surprise = (shell: Shell, physics: Physics, guest: Guest, forward: { x: number; z: number }): Spot3 | null => {
  const heading = Math.atan2(forward.x, forward.z)
  for (const turn of TURNS) {
    const reach = AHEAD + (Math.abs(turn) < 1 ? guest.pace * LEAD : 0)
    const x = guest.x + Math.sin(heading + turn) * reach
    const z = guest.z + Math.cos(heading + turn) * reach
    const floors = EDGES.map(([dx, dz]) => physics.cast({ x: x + dx, y: guest.y + FALL + 1, z: z + dz }, DOWN, FALL + 4, 'solid')?.point.y ?? -Infinity)
    const high = Math.max(...floors)
    if (floors.some((floor) => Math.abs(floor - guest.y) > LEVEL || high - floor > 0.4)) continue
    const spot = { x, y: high + GIRTH, z }
    if (shell.holds(spot)) return spot
  }
  return null
}
