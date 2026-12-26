import { clamp, span } from './dice.ts'
import { REAL } from '../real.ts'

const STEP = 0.5
const ROUNDS = 6

export class Route {
  readonly loop: boolean
  readonly total: number
  readonly count: number
  readonly step: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  px = REAL
  py = REAL
  pz = REAL
  dx = REAL
  dz = REAL

  constructor(path: [number, number][], loop: boolean) {
    const keys = loop ? [...path, path[0]] : path
    const marks = [0]
    for (let i = 1; i < keys.length; i++) marks.push(marks[i - 1] + span(keys[i][0] - keys[i - 1][0], keys[i][1] - keys[i - 1][1]))
    this.loop = loop
    this.total = marks[marks.length - 1]
    this.count = Math.max(2, Math.ceil(this.total / STEP))
    this.step = this.total / this.count
    let x = new Float32Array(this.count + 1)
    let z = new Float32Array(this.count + 1)
    for (let i = 0, k = 0; i <= this.count; i++) {
      const s = i * this.step
      while (k < keys.length - 2 && marks[k + 1] < s) k++
      const t = clamp((s - marks[k]) / Math.max(marks[k + 1] - marks[k], 1e-6), 0, 1)
      x[i] = keys[k][0] + (keys[k + 1][0] - keys[k][0]) * t
      z[i] = keys[k][1] + (keys[k + 1][1] - keys[k][1]) * t
    }
    const n = this.count
    for (let pass = 0; pass < ROUNDS; pass++) {
      const nx = x.slice()
      const nz = z.slice()
      for (let i = loop ? 0 : 1; i < n; i++) {
        const a = i ? i - 1 : n - 1
        nx[i] = (x[a] + 2 * x[i] + x[i + 1]) / 4
        nz[i] = (z[a] + 2 * z[i] + z[i + 1]) / 4
      }
      if (loop) {
        nx[n] = nx[0]
        nz[n] = nz[0]
      }
      x = nx
      z = nz
    }
    this.x = x
    this.y = new Float32Array(n + 1)
    this.z = z
  }

  rise(high: number, floor: (x: number, z: number, y: number) => number) {
    const { x, y, z, count } = this
    y[0] = floor(x[0], z[0], high)
    for (let i = 1; i <= count; i++) y[i] = floor(x[i], z[i], y[i - 1])
  }

  wrap(s: number) {
    return this.loop ? ((s % this.total) + this.total) % this.total : clamp(s, 0, this.total)
  }

  pendulum(s: number) {
    if (this.loop) return this.wrap(s)
    const lap = this.total * 2
    const at = ((s % lap) + lap) % lap
    return at > this.total ? lap - at : at
  }

  sample(s: number) {
    const f = this.wrap(s) / this.step
    const i = Math.min(Math.floor(f), this.count - 1)
    const t = f - i
    const dx = this.x[i + 1] - this.x[i]
    const dz = this.z[i + 1] - this.z[i]
    const size = span(dx, dz) || 1
    this.px = this.x[i] + dx * t
    this.py = this.y[i] + (this.y[i + 1] - this.y[i]) * t
    this.pz = this.z[i] + dz * t
    this.dx = dx / size
    this.dz = dz / size
  }

  stroll(home: { start: number; dir: number; cruise: number }, time: number) {
    this.sample(this.pendulum(home.start + home.dir * home.cruise * time))
  }

  nearest(x: number, z: number) {
    let best = 0
    let gap = Infinity
    for (let i = 0; i <= this.count; i++) {
      const d = (this.x[i] - x) * (this.x[i] - x) + (this.z[i] - z) * (this.z[i] - z)
      if (d >= gap) continue
      gap = d
      best = i
    }
    return best * this.step
  }
}
