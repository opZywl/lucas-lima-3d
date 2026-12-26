import type { Spot } from './spots.ts'

export type DoorKind = 'balloon' | 'ramp' | 'beach'

export interface Door {
  id: string
  kind: DoorKind
  x: number
  z: number
  color: string
}

export interface Way {
  door: Door
  dx: number
  dz: number
  away: number
  clear: boolean
}

type Ground = (x: number, z: number) => number

export const BEACH: Door = { id: 'beach', kind: 'beach', x: 14, z: 372, color: '#ffb521' }
const STRIDE = 7
const SHORE = 34
const WET = -0.7

const open = (x: number, z: number, door: Door, ground: Ground) => {
  const dx = door.x - x
  const dz = door.z - z
  const away = Math.hypot(dx, dz)
  for (let at = STRIDE; at < away - SHORE; at += STRIDE) if (ground(x + (dx * at) / away, z + (dz * at) / away) > WET) return false
  return true
}

export const nearest = (x: number, z: number, doors: readonly Door[]) => {
  let best: Door | null = null
  let least = Infinity
  for (const door of doors) {
    const gap = (door.x - x) ** 2 + (door.z - z) ** 2
    if (gap >= least) continue
    least = gap
    best = door
  }
  return best
}

export const wayOut = (x: number, z: number, doors: readonly Door[], ground: Ground): Way | null => {
  const sorted = doors.map((door) => ({ door, away: Math.hypot(door.x - x, door.z - z) })).sort((a, b) => a.away - b.away)
  for (const { door, away } of sorted) {
    if (away < 1 || !open(x, z, door, ground)) continue
    return { door, dx: (door.x - x) / away, dz: (door.z - z) / away, away, clear: true }
  }
  if (!sorted.length) return null
  const { door, away } = sorted[0]
  const far = Math.hypot(x, z) || 1
  const side = Math.sign(x * door.z - z * door.x) || 1
  return { door, dx: (-z / far) * side, dz: (x / far) * side, away, clear: false }
}

export const aims = (signs: readonly Spot[], doors: readonly Door[], ground: Ground) => signs.map(([x, z]) => wayOut(x, z, doors, ground))
