import { clamp, span } from './dice.ts'

const STEP = 0.5
const ROUNDS = 6
const SEARCH = 4.5

export class Route {
  readonly loop: boolean
  readonly total: number
  readonly count: number
  readonly step: number
  readonly x: Float32Array
  readonly z: Float32Array
  px = 0
  pz = 0
  dx = 0
  dz = 0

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
    this.z = z
  }

  mend(open: (x: number, z: number) => boolean) {
    const { count, x, z, loop } = this
    const push = new Float32Array(count + 1)
    let sign = 1
    let worst = 0
    for (let i = 0; i <= count; i++) {
      if (open(x[i], z[i])) continue
      const [nx, nz] = this.#across(i)
      for (let far = 0.3; far <= SEARCH; far += 0.3) {
        const way = open(x[i] + nx * far * sign, z[i] + nz * far * sign) ? sign : open(x[i] - nx * far * sign, z[i] - nz * far * sign) ? -sign : 0
        if (!way) continue
        sign = way
        push[i] = way * (far + 0.25)
        worst = Math.max(worst, far)
        break
      }
    }
    if (!worst) return 0
    const wide = Math.ceil(5 / this.step)
    const eased = push.map((_, i) => {
      let best = 0
      for (let k = -wide; k <= wide; k++) {
        const j = loop ? (i + k + count) % count : i + k
        if (j < 0 || j > count) continue
        const u = Math.abs(k) / wide
        const v = push[j] * (1 - u * u * (3 - 2 * u))
        if (Math.abs(v) > Math.abs(best)) best = v
      }
      return best
    })
    const sides = eased.map((_, i) => this.#across(i)[0])
    const deeps = eased.map((_, i) => this.#across(i)[1])
    for (let i = 0; i <= count; i++) {
      x[i] += sides[i] * eased[i]
      z[i] += deeps[i] * eased[i]
    }
    return worst
  }

  #across(i: number) {
    const { x, z, count, loop } = this
    const a = i > 0 ? i - 1 : loop ? count - 1 : 0
    const b = i < count ? i + 1 : loop ? 1 : count
    const dx = x[b] - x[a]
    const dz = z[b] - z[a]
    const size = span(dx, dz) || 1
    return [-dz / size, dx / size]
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
    this.pz = this.z[i] + dz * t
    this.dx = dx / size
    this.dz = dz / size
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
