import type { BiomeData } from '../../biomes/data.ts'
import { TAU } from '../math.ts'

export interface Rink {
  at: number[]
  half: number[]
  loop: number[]
}

export interface Disc {
  x: number
  z: number
  r: number
}

const POINTS = 104
const ROUNDS = 220
const ROOM = 1.5
const PERSON = 0.9
const STEP = 0.35

export function obstacles({ at, half }: Rink, { colliders, spots }: Pick<BiomeData, 'colliders' | 'spots'>): Disc[] {
  const near = (x: number, z: number) => Math.abs(x - at[0]) < half[0] + 6 && Math.abs(z - at[2]) < half[1] + 6
  const out: Disc[] = []
  for (const { at: place, half: size, radius = 0.4, height = 1 } of colliders) {
    if (!place) continue
    const [x, y, z] = place
    const reach = size ? Math.hypot(size[0], size[2]) : radius
    const tall = size ? size[1] : height / 2
    if (near(x, z) && reach < 9 && y + tall > at[1] + STEP && y - tall < at[1] + 1.5) out.push({ x, z, r: reach })
  }
  for (const spot of spots) if (near(spot.at[0], spot.at[2])) out.push({ x: spot.at[0], z: spot.at[2], r: PERSON })
  return out
}

export function around({ at, half, loop }: Rink, discs: Disc[]): number[][] {
  const home = Array.from({ length: POINTS }, (_, i) => {
    const turn = (i / POINTS) * TAU
    return [at[0] + Math.cos(turn) * loop[0], at[1], at[2] + Math.sin(turn) * loop[1]]
  })
  const path = home.map((point) => [...point])
  for (let round = 0; round < ROUNDS; round++) {
    path.forEach((p, i) => {
      const a = path[(i + POINTS - 1) % POINTS]
      const b = path[(i + 1) % POINTS]
      for (const k of [0, 2]) p[k] += ((a[k] + b[k]) / 2 - p[k]) * 0.3 + (home[i][k] - p[k]) * 0.05
      const wide = Math.hypot((p[0] - at[0]) / half[0], (p[2] - at[2]) / half[1])
      if (wide > 1) {
        p[0] = at[0] + (p[0] - at[0]) / wide
        p[2] = at[2] + (p[2] - at[2]) / wide
      }
      for (const { x, z, r } of discs) {
        const dx = p[0] - x
        const dz = p[2] - z
        const gap = Math.hypot(dx, dz) || 1e-3
        const push = r + ROOM - gap
        if (push <= 0) continue
        p[0] += (dx / gap) * push
        p[2] += (dz / gap) * push
      }
    })
  }
  return path
}
