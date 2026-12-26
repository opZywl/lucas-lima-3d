import { clamp } from '../math.ts'

export type Spot = readonly number[]

export class Route {
  readonly length: number
  readonly closed: boolean
  readonly count: number
  readonly #spots: Float32Array
  readonly #step: number

  constructor(points: readonly Spot[], closed: boolean, step = 4) {
    this.closed = closed
    const dense = weave(points, closed)
    const run = [0]
    for (let i = 3; i < dense.length; i += 3) run.push(run[run.length - 1] + Math.hypot(dense[i] - dense[i - 3], dense[i + 1] - dense[i - 2], dense[i + 2] - dense[i - 1]))
    this.length = run[run.length - 1]
    this.count = Math.max(2, Math.round(this.length / step))
    this.#step = this.length / this.count
    this.#spots = new Float32Array((this.count + 1) * 3)
    let k = 0
    for (let i = 0; i <= this.count; i++) {
      const want = Math.min(this.length, i * this.#step)
      while (k < run.length - 2 && run[k + 1] < want) k++
      const t = clamp((want - run[k]) / (run[k + 1] - run[k] || 1), 0, 1)
      for (let c = 0; c < 3; c++) this.#spots[i * 3 + c] = dense[k * 3 + c] + (dense[k * 3 + 3 + c] - dense[k * 3 + c]) * t
    }
  }

  at(along: number, out: Float32Array | number[]) {
    const s = this.closed ? along - this.length * Math.floor(along / this.length) : clamp(along, 0, this.length)
    const i = Math.min(this.count - 1, Math.floor(s / this.#step))
    const t = s / this.#step - i
    const spots = this.#spots
    for (let c = 0; c < 3; c++) out[c] = spots[i * 3 + c] + (spots[i * 3 + 3 + c] - spots[i * 3 + c]) * t
    return out
  }

  near(x: number, y: number, z: number, from = 0, to = this.length, every = 4) {
    let best = from
    let least = Infinity
    for (let s = from; s <= to; s += every) {
      this.at(s, probe)
      const d = (probe[0] - x) ** 2 + (probe[1] - y) ** 2 + (probe[2] - z) ** 2
      if (d < least) {
        least = d
        best = s
      }
    }
    return best
  }
}

const probe = [0, 0, 0]

function weave(points: readonly Spot[], closed: boolean, parts = 14) {
  const n = points.length
  const read = (i: number) => (closed ? points[((i % n) + n) % n] : points[clamp(i, 0, n - 1)])
  const out: number[] = []
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const p = [read(i - 1), read(i), read(i + 1), read(i + 2)]
    const gap = (a: Spot, b: Spot) => Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))
    const t1 = gap(p[0], p[1])
    const t2 = t1 + gap(p[1], p[2])
    const t3 = t2 + gap(p[2], p[3])
    for (let k = 0; k < parts; k++) {
      const t = t1 + ((t2 - t1) * k) / parts
      for (let c = 0; c < 3; c++) {
        const a1 = ((t1 - t) * p[0][c] + t * p[1][c]) / t1
        const a2 = ((t2 - t) * p[1][c] + (t - t1) * p[2][c]) / (t2 - t1)
        const a3 = ((t3 - t) * p[2][c] + (t - t2) * p[3][c]) / (t3 - t2)
        const b1 = ((t2 - t) * a1 + t * a2) / t2
        const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1)
        out.push(((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1))
      }
    }
  }
  const end = closed ? points[0] : points[n - 1]
  out.push(end[0], end[1], end[2])
  return Float32Array.from(out)
}
