import type { Point } from './voices.ts'

export interface Hollow {
  width: number
  points: [number, number, number][]
  depth?: number
}

interface Tube {
  points: Hollow['points']
  walked: number[]
  reach: number
  depth: number
  box: { west: number; east: number; north: number; south: number }
}

const DOOR = 9
const BELOW = 3
const ROOF = 7
const EASE = 4
const FAINT = 0.004

const measure = ({ width, points, depth = 1 }: Hollow): Tube => {
  const reach = width / 2 + 1
  const walked = [0]
  for (let i = 1; i < points.length; i++) walked.push(walked[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]))
  const xs = points.map(([x]) => x)
  const zs = points.map(([, , z]) => z)
  return { points, walked, reach, depth, box: { west: Math.min(...xs) - reach, east: Math.max(...xs) + reach, north: Math.min(...zs) - reach, south: Math.max(...zs) + reach } }
}

export class Hollows {
  depth = 0
  #tubes: Tube[]

  constructor(hollows: Hollow[] = []) {
    this.#tubes = hollows.filter(({ points }) => points.length > 1).map(measure)
  }

  get any() {
    return this.#tubes.length > 0
  }

  update(at: Point, asked: number, dt: number) {
    let target = asked
    for (const tube of this.#tubes) target = Math.max(target, this.#inside(tube, at))
    this.depth += (target - this.depth) * (1 - Math.exp(-dt * EASE))
    if (target === 0 && this.depth < FAINT) this.depth = 0
    return this.depth
  }

  #inside({ points, walked, reach, depth, box }: Tube, { x, y, z }: Point) {
    if (x < box.west || x > box.east || z < box.north || z > box.south) return 0
    let gap = Infinity
    let along = 0
    let floor = 0
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, az] = points[i - 1]
      const dx = points[i][0] - ax
      const dz = points[i][2] - az
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      const off = Math.hypot(x - ax - dx * t, z - az - dz * t)
      if (off >= gap) continue
      gap = off
      along = walked[i - 1] + (walked[i] - walked[i - 1]) * t
      floor = ay + (points[i][1] - ay) * t
    }
    if (gap > reach || y < floor - BELOW || y > floor + ROOF) return 0
    return depth * Math.min(1, Math.min(along, walked[walked.length - 1] - along) / DOOR)
  }
}
