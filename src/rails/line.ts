export interface Spot {
  x: number
  y: number
  z: number
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export class Line {
  readonly long: number
  readonly count: number
  readonly marks: Float64Array
  #points: Float64Array
  #index = 0
  #part = 0

  constructor(points: readonly (readonly number[])[]) {
    const n = points.length
    this.count = n
    this.#points = new Float64Array(n * 3)
    this.marks = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) this.#points[i * 3 + k] = points[i][k]
    for (let i = 0; i < n; i++) {
      const a = points[i]
      const b = points[(i + 1) % n]
      this.marks[i + 1] = this.marks[i] + Math.hypot(b[0] - a[0], b[2] - a[2])
    }
    this.long = this.marks[n]
  }

  wrap(s: number) {
    const rest = s % this.long
    return rest < 0 ? rest + this.long : rest
  }

  ahead(from: number, to: number) {
    return this.wrap(to - from)
  }

  #find(s: number) {
    const at = this.wrap(s)
    let i = clamp(Math.floor((at / this.long) * this.count), 0, this.count - 1)
    while (i > 0 && this.marks[i] > at) i--
    while (i < this.count - 1 && this.marks[i + 1] <= at) i++
    this.#index = i
    this.#part = (at - this.marks[i]) / (this.marks[i + 1] - this.marks[i])
  }

  #curve(k: number) {
    const n = this.count
    const i = this.#index
    const t = this.#part
    const p = this.#points
    const a = p[((i - 1 + n) % n) * 3 + k]
    const b = p[i * 3 + k]
    const c = p[((i + 1) % n) * 3 + k]
    const d = p[((i + 2) % n) * 3 + k]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  }

  #slope(k: number) {
    const n = this.count
    const i = this.#index
    const t = this.#part
    const p = this.#points
    const a = p[((i - 1 + n) % n) * 3 + k]
    const b = p[i * 3 + k]
    const c = p[((i + 1) % n) * 3 + k]
    const d = p[((i + 2) % n) * 3 + k]
    return 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t)
  }

  at<T extends Spot>(s: number, out: T, side = 0, up = 0): T {
    this.#find(s)
    out.x = this.#curve(0)
    out.y = this.#curve(1) + up
    out.z = this.#curve(2)
    if (side) {
      const x = this.#slope(0)
      const z = this.#slope(2)
      const size = Math.hypot(x, z)
      out.x -= (z / size) * side
      out.z += (x / size) * side
    }
    return out
  }

  way<T extends Spot>(s: number, out: T): T {
    this.#find(s)
    const x = this.#slope(0)
    const y = this.#slope(1)
    const z = this.#slope(2)
    const size = Math.hypot(x, y, z)
    out.x = x / size
    out.y = y / size
    out.z = z / size
    return out
  }

  yaw(s: number) {
    this.#find(s)
    return Math.atan2(-this.#slope(0), -this.#slope(2))
  }

  bend(s: number, reach = 3) {
    const turn = this.yaw(s + reach) - this.yaw(s - reach)
    return (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) / (reach * 2)
  }

  near(x: number, z: number) {
    const p = this.#points
    let best = 0
    let least = Infinity
    for (let i = 0; i < this.count; i++) {
      const j = (i + 1) % this.count
      const ax = p[i * 3]
      const az = p[i * 3 + 2]
      const dx = p[j * 3] - ax
      const dz = p[j * 3 + 2] - az
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
      const far = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2
      if (far < least) {
        least = far
        best = this.marks[i] + t * (this.marks[i + 1] - this.marks[i])
      }
    }
    return this.wrap(best)
  }
}
