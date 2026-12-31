import { wrapAngle } from '../wings/math.ts'

export interface Step {
  x: number
  z: number
  yaw: number
}

const FINE = 12

export class Way {
  readonly length: number
  readonly loop: number
  #x: Float64Array
  #z: Float64Array
  #yaw: Float64Array
  #gap: number

  constructor(points: readonly (readonly [number, number])[], from = 0) {
    const closed = points.slice(from)
    const at = (i: number) => (i < points.length ? points[Math.max(i, 0)] : closed[(i - points.length) % closed.length])
    const before = (i: number) => (i > 0 ? at(i - 1) : [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]])
    const line: number[][] = []
    const marks: number[] = []
    let sum = 0
    for (let i = 0; i < points.length; i++) {
      const [a, b, c, d] = [before(i), at(i), at(i + 1), at(i + 2)]
      if (i === from) marks.push(line.length)
      for (let k = 0; k < FINE; k++) {
        const t = k / FINE
        const mix = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
        line.push([mix(0), mix(1)])
      }
    }
    line.push([...closed[0]])
    const far = [0]
    for (let i = 1; i < line.length; i++) far.push((sum += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])))
    this.length = sum
    this.loop = far[marks[0]]
    const count = Math.ceil(sum / 0.5)
    this.#gap = sum / count
    this.#x = new Float64Array(count + 1)
    this.#z = new Float64Array(count + 1)
    this.#yaw = new Float64Array(count + 1)
    for (let i = 0, k = 0; i <= count; i++) {
      const s = i * this.#gap
      while (k < far.length - 2 && far[k + 1] < s) k++
      const t = (s - far[k]) / Math.max(far[k + 1] - far[k], 1e-9)
      this.#x[i] = line[k][0] + (line[k + 1][0] - line[k][0]) * t
      this.#z[i] = line[k][1] + (line[k + 1][1] - line[k][1]) * t
    }
    const reach = Math.round(5 / this.#gap)
    const spot = (i: number) => (i < 0 ? -1 : i <= count ? i : i - count + Math.round(this.loop / this.#gap))
    let last = 0
    for (let i = 0; i <= count; i++) {
      const p = Math.max(spot(i - reach), 0)
      const q = spot(i + reach)
      const yaw = Math.atan2(-(this.#x[q] - this.#x[p]), -(this.#z[q] - this.#z[p]))
      last = i ? last + wrapAngle(yaw - last) : yaw
      this.#yaw[i] = last
    }
  }

  wrap(s: number) {
    return s < this.length ? s : this.loop + ((s - this.length) % (this.length - this.loop))
  }

  at(s: number, out: Step) {
    const f = this.wrap(Math.max(s, 0)) / this.#gap
    const i = Math.min(Math.floor(f), this.#x.length - 2)
    const t = f - i
    out.x = this.#x[i] + (this.#x[i + 1] - this.#x[i]) * t
    out.z = this.#z[i] + (this.#z[i + 1] - this.#z[i]) * t
    out.yaw = this.#yaw[i] + (this.#yaw[i + 1] - this.#yaw[i]) * t
    return out
  }

  near(x: number, z: number) {
    let best = 1e9
    let found = 0
    for (let i = 0; i < this.#x.length; i += 2) {
      const far = Math.hypot(this.#x[i] - x, this.#z[i] - z)
      if (far < best) [best, found] = [far, i * this.#gap]
    }
    const spot: Step = { x: 0, z: 0, yaw: 0 }
    const middle = found
    for (let s = middle - 1; s <= middle + 1; s += 0.01) {
      this.at(s, spot)
      const far = Math.hypot(spot.x - x, spot.z - z)
      if (far < best) [best, found] = [far, s]
    }
    return Math.max(found, 0)
  }
}
