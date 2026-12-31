import { clamp } from '../wings/math.ts'

export interface Spot {
  x: number
  z: number
}

export interface Rock extends Spot {
  r: number
  low: boolean
}

export interface Bowl extends Spot {
  tag: 'R' | 'M' | 'L'
}

export interface Den {
  stone: Spot & { y: number }
  bed: Spot & { yaw: number }
  gate: Spot
  center: Spot
  room: number
  reach: number
  rocks: readonly Rock[]
  bowls: readonly Bowl[]
  soil(x: number, z: number): number
  floor(x: number, z: number): number
}

export interface Pack {
  points: readonly { name: string; at: readonly number[]; yaw?: number; radius?: number }[]
  instances: Record<string, readonly (readonly number[])[]>
  colliders: readonly { at?: readonly number[]; half?: readonly number[]; radius?: number }[]
}

const BOWLS = [['tigela_try', 'R'], ['tigela_catch', 'M'], ['tigela_finally', 'L']] as const
const STRAW = 0.24

export function denOf(pack: Pack | undefined, pad: Spot & { radius: number }, ground: (x: number, z: number) => number): Den {
  const { x, z, radius: room } = pad
  const point = (name: string) => pack?.points.find((item) => item.name === name)
  const ring = point('chain')
  const straw = point('bed')
  const stone = ring ? { x: ring.at[0], y: ring.at[1], z: ring.at[2] } : { x: x - 8, y: ground(x - 8, z - 4) + 0.25, z: z - 4 }
  const bed = straw ? { x: straw.at[0], z: straw.at[2], yaw: straw.yaw ?? Math.PI } : { x: x - 5.5, z: z - 11.5, yaw: Math.PI }
  const rocks: Rock[] = []
  for (const { at, half, radius } of pack?.colliders ?? []) {
    if (!at || Math.hypot(at[0] - x, at[2] - z) > room + 6 || at[1] > ground(at[0], at[2]) + 6) continue
    const r = radius ?? (half ? Math.min(2.4, Math.hypot(half[0], half[2])) : 1)
    rocks.push({ x: at[0], z: at[2], r, low: false })
  }
  if (!rocks.length) rocks.push({ x: stone.x - 1, z: stone.z - 0.6, r: 1.6, low: false })
  const bowls: Bowl[] = []
  for (const [name, tag] of BOWLS) {
    for (const [bx, , bz] of pack?.instances[name] ?? []) {
      bowls.push({ x: bx, z: bz, tag })
      rocks.push({ x: bx, z: bz, r: 1.3, low: true })
    }
  }
  let gate = { x: bed.x + 3, z: bed.z + 6.2 }
  for (const [wx, , wz] of pack?.instances.roda ?? []) {
    rocks.push({ x: wx, z: wz, r: 0.9, low: true })
    const wall = rocks.filter(({ x, z, low }) => !low && Math.hypot(x - stone.x, z - stone.z) < 4).reduce((a, b) => (Math.hypot(a.x - bed.x, a.z - bed.z) < Math.hypot(b.x - bed.x, b.z - bed.z) ? a : b))
    gate = { x: (wall.x + wall.r + wx - 0.9) / 2, z: (wall.z + wz) / 2 }
  }
  const c = Math.cos(bed.yaw)
  const s = Math.sin(bed.yaw)
  const soil = (px: number, pz: number) => {
    const dx = px - bed.x
    const dz = pz - bed.z
    const q = ((dx * c - dz * s) / 4.7) ** 2 + ((dx * s + dz * c) / 3.5) ** 2
    return ground(px, pz) + (q < 1 ? STRAW * clamp((1 - Math.sqrt(q)) / 0.2, 0, 1) : 0)
  }
  const lows = rocks.filter(({ low }) => low)
  const floor = (px: number, pz: number) => {
    let high = 0
    for (let i = 0; i < lows.length; i++) {
      const rock = lows[i]
      const far = (px - rock.x) ** 2 + (pz - rock.z) ** 2
      if (far < rock.r * rock.r) high = Math.max(high, Math.min(1, (rock.r - Math.sqrt(far)) * 4) * (rock.r > 1 ? 0.38 : 0.26))
    }
    return soil(px, pz) + high
  }
  return { stone, bed, gate, center: { x, z }, room, reach: ring?.radius ?? 14, rocks, bowls, soil, floor }
}
