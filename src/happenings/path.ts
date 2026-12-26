export type Triple = readonly [number, number, number]

export interface Step {
  x: number
  y: number
  z: number
  dx: number
  dz: number
}

export const blankStep = (): Step => ({ x: 0, y: 0, z: 0, dx: 0, dz: -1 })

export class Path {
  readonly points: readonly Triple[]
  readonly length: number
  #marks: Float64Array

  constructor(points: readonly Triple[]) {
    this.points = points
    this.#marks = new Float64Array(points.length)
    let run = 0
    for (let i = 1; i < points.length; i++) {
      run += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2])
      this.#marks[i] = run
    }
    this.length = run
  }

  sample(at: number, out: Step): Step {
    const { points } = this
    const marks = this.#marks
    const goal = Math.min(Math.max(at, 0), this.length)
    let low = 0
    let high = points.length - 1
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (marks[middle] <= goal) low = middle
      else high = middle
    }
    const a = points[low]
    const b = points[high]
    const span = marks[high] - marks[low] || 1
    const k = (goal - marks[low]) / span
    out.x = a[0] + (b[0] - a[0]) * k
    out.y = a[1] + (b[1] - a[1]) * k
    out.z = a[2] + (b[2] - a[2]) * k
    out.dx = (b[0] - a[0]) / span
    out.dz = (b[2] - a[2]) / span
    const over = at - goal
    if (over) {
      out.x += out.dx * over
      out.z += out.dz * over
    }
    return out
  }

  nearest(x: number, z: number) {
    const { points } = this
    let best = Infinity
    let at = 0
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]
      const b = points[i]
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const long = ex * ex + ez * ez || 1
      const k = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[2]) * ez) / long))
      const gap = Math.hypot(a[0] + ex * k - x, a[2] + ez * k - z)
      if (gap >= best) continue
      best = gap
      at = this.#marks[i - 1] + (this.#marks[i] - this.#marks[i - 1]) * k
    }
    return { at, gap: best }
  }

  turned() {
    return new Path([...this.points].reverse())
  }

  slice(from: number, to: number) {
    const step = blankStep()
    const points: Triple[] = []
    const count = Math.max(1, Math.round(Math.abs(to - from) / 4))
    for (let i = 0; i <= count; i++) {
      this.sample(from + ((to - from) * i) / count, step)
      points.push([step.x, step.y, step.z])
    }
    return new Path(points)
  }
}

export interface Lane {
  name: string
  path: Path
}

export function closestLane(lanes: readonly Lane[], x: number, z: number) {
  let found: { lane: Lane; at: number; gap: number } | null = null
  for (const lane of lanes) {
    const { at, gap } = lane.path.nearest(x, z)
    if (!found || gap < found.gap) found = { lane, at, gap }
  }
  return found
}

export function stretch(path: Path, at: number, dx: number, dz: number, lead: number, length: number): Path | null {
  if (path.length < length * 0.6) return null
  const step = path.sample(at, blankStep())
  const forward = step.dx * dx + step.dz * dz >= 0
  const room = { ahead: path.length - at, behind: at }
  const wanted = lead + length
  const way = forward ? (room.ahead >= wanted || room.ahead >= room.behind ? 1 : -1) : room.behind >= wanted || room.behind >= room.ahead ? -1 : 1
  const free = way > 0 ? room.ahead : room.behind
  const begin = Math.min(lead, Math.max(0, free - length))
  const run = Math.min(length, free - begin)
  if (run < length * 0.45) return null
  return path.slice(at + way * begin, at + way * (begin + run))
}
