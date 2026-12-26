import type { ExitSpec } from './exits.ts'

export type Point = { x: number; y: number; z: number }

const CUTS = 180
const FINE = 1400

const basis = (knots: Float64Array, count: number, t: number, out: Float64Array) => {
  let span = 3
  while (span < count - 1 && t >= knots[span + 1]) span++
  out[0] = 1
  for (let degree = 1; degree <= 3; degree++) {
    let saved = 0
    for (let r = 0; r < degree; r++) {
      const right = knots[span + r + 1]
      const left = knots[span + 1 - degree + r]
      const share = right > left ? out[r] / (right - left) : 0
      out[r] = saved + (right - t) * share
      saved = (t - left) * share
    }
    out[degree] = saved
  }
  return span
}

export class Route {
  readonly spec: ExitSpec
  readonly length: number
  readonly far: number
  readonly ux: number
  readonly uz: number
  #along = new Float32Array(CUTS + 1)
  #high = new Float32Array(CUTS + 1)

  constructor(spec: ExitSpec) {
    this.spec = spec
    const { dock, pad, knots: control } = spec
    this.far = Math.hypot(pad[0] - dock[0], pad[2] - dock[1])
    this.ux = (pad[0] - dock[0]) / this.far
    this.uz = (pad[2] - dock[1]) / this.far
    const count = control.length
    const knots = new Float64Array(count + 4)
    for (let i = 0; i < count - 2; i++) knots[i + 3] = i / (count - 3)
    knots.fill(1, count + 1)
    const weights = new Float64Array(4)
    const s = new Float64Array(FINE + 1)
    const y = new Float64Array(FINE + 1)
    const run = new Float64Array(FINE + 1)
    for (let i = 0; i <= FINE; i++) {
      const span = basis(knots, count, Math.min(i / FINE, 1 - 1e-9), weights)
      for (let k = 0; k < 4; k++) {
        s[i] += control[span - 3 + k][0] * weights[k]
        y[i] += control[span - 3 + k][1] * weights[k]
      }
      if (i) run[i] = run[i - 1] + Math.hypot(s[i] - s[i - 1], y[i] - y[i - 1])
    }
    this.length = run[FINE]
    let at = 0
    for (let i = 0; i <= CUTS; i++) {
      const want = (this.length * i) / CUTS
      while (at < FINE - 1 && run[at + 1] < want) at++
      const share = Math.min(1, (want - run[at]) / Math.max(1e-9, run[at + 1] - run[at]))
      this.#along[i] = s[at] + (s[at + 1] - s[at]) * share
      this.#high[i] = y[at] + (y[at + 1] - y[at]) * share
    }
  }

  at(distance: number, out: Point) {
    const place = Math.min(Math.max(distance / this.length, 0), 1) * CUTS
    const i = Math.min(CUTS - 1, Math.floor(place))
    const t = place - i
    const s = this.#bend(this.#along, i, t)
    out.x = this.spec.dock[0] + this.ux * s
    out.y = this.#bend(this.#high, i, t)
    out.z = this.spec.dock[1] + this.uz * s
    return out
  }

  along(distance: number) {
    const place = Math.min(Math.max(distance / this.length, 0), 1) * CUTS
    const i = Math.min(CUTS - 1, Math.floor(place))
    return this.#bend(this.#along, i, place - i)
  }

  #bend(list: Float32Array, i: number, t: number) {
    const b = list[i]
    const c = list[i + 1]
    const a = i > 0 ? list[i - 1] : b
    const d = i < CUTS - 1 ? list[i + 2] : c
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  }
}
