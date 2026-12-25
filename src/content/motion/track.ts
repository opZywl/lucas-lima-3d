export type Point = ArrayLike<number>

const near = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.05

function bend(p0: Point, p1: Point, p2: Point, p3: Point, t: number, out: number[]) {
  const gap = (a: Point, b: Point) => Math.max(1e-4, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))
  const t1 = gap(p0, p1)
  const t2 = t1 + gap(p1, p2)
  const t3 = t2 + gap(p2, p3)
  const at = t1 + (t2 - t1) * t
  for (let k = 0; k < 3; k++) {
    const a1 = (p0[k] * (t1 - at) + p1[k] * at) / t1
    const a2 = (p1[k] * (t2 - at) + p2[k] * (at - t1)) / (t2 - t1)
    const a3 = (p2[k] * (t3 - at) + p3[k] * (at - t2)) / (t3 - t2)
    const b1 = (a1 * (t2 - at) + a2 * at) / t2
    const b2 = (a2 * (t3 - at) + a3 * (at - t1)) / (t3 - t1)
    out[k] = (b1 * (t2 - at) + b2 * (at - t1)) / (t2 - t1)
  }
  return out
}

export class Track {
  readonly closed: boolean
  readonly length: number
  readonly step: number
  readonly count: number
  readonly nodes: Float32Array
  readonly low = [Infinity, Infinity, Infinity]
  readonly high = [-Infinity, -Infinity, -Infinity]

  constructor(source: Point[], closed?: boolean, step = 0.4) {
    let points = source.filter((point, i) => point.length > 2 && Number.isFinite(point[0] + point[1] + point[2]) && (i === 0 || !near(point, source[i - 1])))
    const loops = points.length > 3 && near(points[0], points[points.length - 1])
    if (loops) points = points.slice(0, -1)
    this.closed = (closed ?? loops) && points.length > 2
    if (points.length < 2) points = [points[0] ?? [0, 0, 0], points[0] ? [points[0][0], points[0][1], points[0][2] - 0.1] : [0, 0, -0.1]]
    const n = points.length
    const pick = (i: number): Point => {
      if (this.closed) return points[((i % n) + n) % n]
      if (i < 0) return [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1], 2 * points[0][2] - points[1][2]]
      if (i >= n) return [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1], 2 * points[n - 1][2] - points[n - 2][2]]
      return points[i]
    }
    const dense: number[] = []
    const reach: number[] = []
    const spot = [0, 0, 0]
    let total = 0
    const spans = this.closed ? n : n - 1
    for (let i = 0; i < spans; i++) {
      const a = pick(i)
      const b = pick(i + 1)
      const cuts = Math.max(6, Math.min(400, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / (step * 0.4))))
      for (let j = i ? 1 : 0; j <= cuts; j++) {
        bend(pick(i - 1), a, b, pick(i + 2), j / cuts, spot)
        const last = dense.length - 3
        if (last >= 0) total += Math.hypot(spot[0] - dense[last], spot[1] - dense[last + 1], spot[2] - dense[last + 2])
        dense.push(spot[0], spot[1], spot[2])
        reach.push(total)
      }
    }
    this.length = total
    this.count = Math.max(4, Math.min(20000, Math.round(total / step)))
    this.step = total / this.count
    this.nodes = new Float32Array((this.count + 1) * 3)
    let cursor = 0
    for (let i = 0; i <= this.count; i++) {
      const aim = i * this.step
      while (cursor < reach.length - 2 && reach[cursor + 1] < aim) cursor++
      const span = reach[cursor + 1] - reach[cursor] || 1
      const t = Math.min(1, Math.max(0, (aim - reach[cursor]) / span))
      for (let k = 0; k < 3; k++) {
        const value = dense[cursor * 3 + k] + (dense[cursor * 3 + 3 + k] - dense[cursor * 3 + k]) * t
        this.nodes[i * 3 + k] = value
        this.low[k] = Math.min(this.low[k], value)
        this.high[k] = Math.max(this.high[k], value)
      }
    }
  }

  wrap(distance: number) {
    if (!this.closed) return Math.min(this.length, Math.max(0, distance))
    const rest = distance % this.length
    return rest < 0 ? rest + this.length : rest
  }

  at(distance: number, out: Float32Array | number[], seat = 0) {
    const along = this.wrap(distance) / this.step
    const cell = Math.min(this.count - 1, Math.floor(along))
    const t = along - cell
    const { nodes, count, closed } = this
    const before = cell > 0 ? cell - 1 : closed ? count - 1 : -1
    const after = cell + 2 <= count ? cell + 2 : closed ? 1 : -1
    const t2 = t * t
    const t3 = t2 * t
    for (let k = 0; k < 3; k++) {
      const p1 = nodes[cell * 3 + k]
      const p2 = nodes[cell * 3 + 3 + k]
      const p0 = before >= 0 ? nodes[before * 3 + k] : 2 * p1 - p2
      const p3 = after >= 0 ? nodes[after * 3 + k] : 2 * p2 - p1
      out[seat + k] = p1 + 0.5 * ((p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3)
    }
    return out
  }
}
