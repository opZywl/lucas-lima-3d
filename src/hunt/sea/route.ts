import { clamp, facing, wrap } from '../maths.ts'

export interface Fix {
  x: number
  z: number
  yaw: number
}

const STEP = 2

export class Route {
  readonly length: number
  readonly closed: boolean
  readonly #xs: Float32Array
  readonly #zs: Float32Array
  readonly #yaws: Float32Array
  readonly #count: number
  readonly #step: number

  constructor(points: readonly (readonly number[])[], closed: boolean) {
    this.closed = closed
    const n = points.length
    const at = (i: number) => (closed ? points[((i % n) + n) % n] : i < 0 ? [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]] : i >= n ? [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]] : points[i])
    const fine: number[] = []
    const spans = closed ? n : n - 1
    for (let i = 0; i < spans; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      for (let k = 0; k < 8; k++) {
        const t = k / 8
        for (const axis of [0, 1]) fine.push(0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t))
      }
    }
    const end = closed ? points[0] : points[n - 1]
    fine.push(end[0], end[1])
    const marks = [0]
    for (let i = 2; i < fine.length; i += 2) marks.push(marks[marks.length - 1] + Math.hypot(fine[i] - fine[i - 2], fine[i + 1] - fine[i - 1]))
    this.length = marks[marks.length - 1]
    const count = Math.max(2, Math.round(this.length / STEP))
    this.#count = count
    this.#step = this.length / count
    this.#xs = new Float32Array(count + 1)
    this.#zs = new Float32Array(count + 1)
    this.#yaws = new Float32Array(count + 1)
    let j = 0
    for (let i = 0; i <= count; i++) {
      const s = i * this.#step
      while (j < marks.length - 2 && marks[j + 1] < s) j++
      const t = clamp((s - marks[j]) / (marks[j + 1] - marks[j] || 1))
      this.#xs[i] = fine[j * 2] + (fine[j * 2 + 2] - fine[j * 2]) * t
      this.#zs[i] = fine[j * 2 + 1] + (fine[j * 2 + 3] - fine[j * 2 + 1]) * t
    }
    for (let i = 0; i <= count; i++) {
      const a = closed ? (i - 1 + count) % count : Math.max(0, i - 1)
      const b = closed ? (i + 1) % count : Math.min(count, i + 1)
      this.#yaws[i] = facing(this.#xs[b] - this.#xs[a], this.#zs[b] - this.#zs[a])
    }
  }

  at(s: number, out: Fix) {
    const { length } = this
    if (!this.closed && s < 0) {
      out.yaw = this.#yaws[0]
      out.x = this.#xs[0] - Math.sin(out.yaw) * s
      out.z = this.#zs[0] - Math.cos(out.yaw) * s
      return out
    }
    const place = this.closed ? ((s % length) + length) % length : clamp(s, 0, length)
    const u = place / this.#step
    const i = Math.min(this.#count - 1, Math.floor(u))
    const t = u - i
    out.x = this.#xs[i] + (this.#xs[i + 1] - this.#xs[i]) * t
    out.z = this.#zs[i] + (this.#zs[i + 1] - this.#zs[i]) * t
    out.yaw = wrap(this.#yaws[i] + wrap(this.#yaws[i + 1] - this.#yaws[i]) * t)
    return out
  }

  near(x: number, z: number) {
    let best = Infinity
    let at = 0
    for (let i = 0; i < this.#count; i++) {
      const away = (this.#xs[i] - x) ** 2 + (this.#zs[i] - z) ** 2
      if (away < best) {
        best = away
        at = i
      }
    }
    return at * this.#step
  }

  bend(s: number) {
    this.at(s, ahead)
    const { yaw } = ahead
    this.at(s + 6, ahead)
    return Math.abs(wrap(ahead.yaw - yaw)) / 6
  }
}

const ahead = { x: 0, z: 0, yaw: 0 }
