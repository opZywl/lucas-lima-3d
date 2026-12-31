import { clamp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import { Route } from '../../wings/sky/route.ts'
import { plan, span } from '../ways.ts'

export type DockId = 'shore' | 'terrace' | 'ward'
export type RideId = 'up' | 'down' | 'out'

export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  speed: number
}

export interface Shot {
  angle: number
  lift: number
  far: number
  high: number
  lead: number
  fov: number
}

type Key = readonly [share: number, value: number]
type Frame = readonly [share: number, angle: number, lift: number, far: number, high: number, lead: number, fov: number, moon: number]

interface Script {
  readonly pace: readonly Key[]
  readonly lean: readonly Key[]
  readonly show: readonly Key[]
  readonly shots: readonly Frame[]
}

export const RIDES: readonly RideId[] = ['up', 'down', 'out']
export const FROM: Record<DockId, RideId> = { shore: 'up', terrace: 'down', ward: 'out' }
export const MOONWARD = -2.443
const RAD = Math.PI / 180
const SWAY = 9
const PUSH = 3.4
const PULL = 3
const CREEP = 0.7
const TURN = 15
const DRIFT = 6
const COLUMNS = 8

export const SCRIPTS: Record<RideId, Script> = {
  up: {
    pace: [[0, 9], [0.08, 11], [0.17, 11], [0.24, 14], [0.36, 19], [0.5, 22], [0.62, 21], [0.7, 18], [0.78, 18], [0.9, 13], [1, 8]],
    lean: [[0, 1], [0.24, 1], [0.32, 0.45], [0.6, 0.4], [0.67, 0.06], [0.85, 0.06], [0.92, 0.7], [1, 1]],
    show: [[0, 0], [0.63, 0], [0.7, 0.48], [0.765, 0.48], [0.83, 0], [1, 0]],
    shots: [
      [0, 26, 0.34, 10.5, 1.6, 0, 52, 0],
      [0.05, 32, 0.22, 12.5, 1.7, 1, 52, 0],
      [0.1, 18, 0.13, 12, 1.6, 2, 54, 0],
      [0.15, 0, 0.13, 9.6, 1.4, 2, 58, 0],
      [0.19, 0, 0.15, 10, 1.5, 2, 58, 0],
      [0.25, 26, 0.17, 13, 1.7, 3, 56, 0],
      [0.33, 58, 0.2, 15, 1.8, 1, 54, 0],
      [0.44, 68, 0.24, 17, 2, 1, 54, 0],
      [0.55, 62, 0.22, 17, 2, 1, 54, 0],
      [0.63, 96, 0.08, 17, 1.9, 0, 52, 0.15],
      [0.7, 0, -0.35, 28, 1.3, 0, 24, 1],
      [0.765, 0, -0.35, 28, 1.3, 0, 23, 1],
      [0.8, 40, 0.06, 21, 1.6, 0, 40, 0.5],
      [0.84, 74, 0.3, 16, 1.8, 1, 54, 0],
      [0.91, 44, 0.34, 15, 1.9, 2, 54, 0],
      [0.96, 34, 0.56, 13, 1.7, 0, 52, 0],
      [1, 30, 0.7, 11.5, 1.4, 0, 52, 0]
    ]
  },
  down: {
    pace: [[0, 8], [0.08, 14], [0.2, 20], [0.45, 16], [0.7, 14], [0.9, 11], [1, 7]],
    lean: [[0, 1], [1, 1]],
    show: [[0, 0], [1, 0]],
    shots: [
      [0, -30, 0.74, 11.5, 1.4, 0, 52, 0],
      [0.05, -34, 0.56, 13, 1.6, 1, 52, 0],
      [0.12, -34, 0.3, 15, 2, 2, 54, 0],
      [0.2, 12, 0.34, 14, 2, 4, 58, 0],
      [0.34, 34, 0.24, 16, 2.2, 3, 54, 0],
      [0.5, 10, 0.4, 15, 2, 4, 56, 0],
      [0.68, -36, 0.34, 16, 2.1, 3, 54, 0],
      [0.84, -12, 0.3, 14, 1.9, 2, 54, 0],
      [1, 18, 0.36, 11, 1.6, 0, 52, 0]
    ]
  },
  out: {
    pace: [[0, 6], [0.1, 10], [0.25, 20], [0.5, 18], [0.8, 13], [1, 7]],
    lean: [[0, 1], [1, 1]],
    show: [[0, 0], [1, 0]],
    shots: [
      [0, 20, 0.5, 11, 1.6, 0, 54, 0],
      [0.1, 26, 0.46, 14, 1.8, 1, 54, 0],
      [0.25, 10, 0.36, 14, 2, 4, 60, 0],
      [0.42, 24, 0.2, 15, 2.1, 3, 54, 0],
      [0.62, 20, 0.22, 15, 2.1, 3, 54, 0],
      [0.82, -24, 0.3, 15, 2, 2, 54, 0],
      [1, 18, 0.36, 11, 1.6, 0, 52, 0]
    ]
  }
}

const keyed = (keys: readonly Key[], at: number) => {
  let i = 1
  while (i < keys.length - 1 && keys[i][0] < at) i++
  return lerp(keys[i - 1][1], keys[i][1], ease(keys[i - 1][0], keys[i][0], at))
}

const steady = (before: number, after: number) => (before * after <= 0 ? 0 : (2 * before * after) / (before + after))

const softened = (list: Float64Array, reach: number, rounds: number) => {
  let from = list
  for (let r = 0; r < rounds; r++) {
    const to = new Float64Array(from.length)
    for (let i = 0; i < from.length; i++) {
      const wide = Math.min(reach, i, from.length - 1 - i)
      let sum = 0
      for (let k = -wide; k <= wide; k++) sum += from[i + k]
      to[i] = sum / (wide * 2 + 1)
    }
    from = to
  }
  return from
}

export class Course {
  readonly id: RideId
  readonly from: DockId
  readonly to: DockId
  readonly time: number
  readonly length: number
  readonly drops: readonly (readonly number[])[]
  readonly gates: readonly number[]
  readonly #table: Float32Array
  readonly #count: number
  readonly #shots: readonly Frame[]
  readonly #moonward: number

  constructor(id: RideId, { from, to, points, drops, gates } = plan.rides[id], docks = plan.docks) {
    const { pace, lean, show, shots } = SCRIPTS[id]
    const route = new Route(points, false, 0.5)
    const n = Math.ceil(route.length)
    const step = route.length / n
    this.id = id
    this.from = from as DockId
    this.to = to as DockId
    this.drops = drops
    this.length = route.length
    this.#count = n
    this.#shots = shots
    const spots = Array.from({ length: n + 1 }, (_, i) => route.at(i * step, [0, 0, 0]) as number[])
    const heads = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) {
      const k = clamp(i, 8, n - 9)
      const [a, b] = [spots[Math.max(0, k - 2)], spots[Math.min(n, k + 4)]]
      const head = Math.atan2(a[0] - b[0], a[2] - b[2])
      heads[i] = i ? heads[i - 1] + wrapAngle(head - heads[i - 1]) : head
    }
    const [first, last] = [docks[from][3], docks[to][3]]
    this.gates = gates.map(([x, z]) => spots.reduce((best, spot, i) => (span(spot[0] - x, spot[2] - z) < span(spots[best][0] - x, spots[best][2] - z) ? i : best), 0) * step)
    const yaws = heads.map((_, i) => {
      const at = i * step
      const head = heads[Math.round(Math.max(0, i - this.tight(at, 8, 18) * DRIFT))]
      const leave = 1 - ease(1, TURN, at)
      const land = ease(route.length - TURN, route.length - 1, at)
      return head + wrapAngle(first - heads[0]) * leave + wrapAngle(last - heads[n]) * land
    })
    const yaw = softened(yaws, 4, 2)
    const limit = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) {
      const [a, b, c] = [spots[Math.max(0, i - 4)], spots[i], spots[Math.min(n, i + 4)]]
      const bend = Math.abs(wrapAngle(Math.atan2(c[0] - b[0], c[2] - b[2]) - Math.atan2(b[0] - a[0], b[2] - a[2]))) / Math.max(1, span(c[0] - b[0], c[2] - b[2]))
      limit[i] = Math.min(keyed(pace, i / n), i > 4 && i < n - 4 ? Math.sqrt(SWAY / Math.max(0.004, bend)) : 99)
    }
    limit[0] = limit[n] = CREEP
    for (let i = 1; i <= n; i++) limit[i] = Math.min(limit[i], Math.sqrt(limit[i - 1] ** 2 + 2 * PUSH * step))
    for (let i = n - 1; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * PULL * step))
    const slopes = softened(Float64Array.from(spots, (_, i) => {
      const [a, b] = [spots[Math.max(0, i - 2)], spots[Math.min(n, i + 2)]]
      return Math.atan2(b[1] - a[1], Math.max(0.5, span(b[0] - a[0], b[2] - a[2])))
    }), 5, 2)
    const banks = softened(yaw.map((_, i) => clamp((yaw[Math.min(n, i + 2)] - yaw[Math.max(0, i - 2)]) * limit[i] * limit[i] * 0.022, -0.6, 0.6)), 6, 2)
    const peak = shots.reduce((best, shot) => (shot[7] > best[7] ? shot : best))
    const facing = yaw[Math.round(peak[0] * n)]
    const moonward = facing + wrapAngle(MOONWARD - facing)
    const table = new Float32Array((n + 1) * COLUMNS)
    let time = 0
    for (let i = 0; i <= n; i++) {
      if (i) time += (2 * step) / (limit[i] + limit[i - 1])
      const calm = ease(0, 12, i * step) * (1 - ease(route.length - 14, route.length - 2, i * step))
      const level = 1 - this.tight(i * step, 6, 13)
      const tilt = keyed(show, i / n)
      const seen = moonward - yaw[i]
      const pitch = clamp(slopes[i] * 0.55, -0.3, 0.34) * calm + tilt * Math.cos(seen)
      const roll = banks[i] * calm * level * keyed(lean, i / n) - tilt * Math.sin(seen)
      table.set([...spots[i], yaw[i], pitch, roll, limit[i], time], i * COLUMNS)
    }
    this.#table = table
    this.time = time
    this.#moonward = moonward
  }

  way(time: number) {
    const table = this.#table
    let low = 0
    let high = this.#count
    while (high - low > 1) {
      const mid = (low + high) >> 1
      if (table[mid * COLUMNS + 7] <= time) low = mid
      else high = mid
    }
    const a = table[low * COLUMNS + 7]
    const b = table[high * COLUMNS + 7]
    return ((low + clamp((time - a) / (b - a || 1), 0, 1)) * this.length) / this.#count
  }

  at(way: number, out: Pose) {
    const table = this.#table
    const f = clamp((way / this.length) * this.#count, 0, this.#count)
    const i = Math.min(this.#count - 1, Math.floor(f))
    const t = f - i
    const a = i * COLUMNS
    const b = a + COLUMNS
    out.x = lerp(table[a], table[b], t)
    out.y = lerp(table[a + 1], table[b + 1], t)
    out.z = lerp(table[a + 2], table[b + 2], t)
    out.yaw = lerp(table[a + 3], table[b + 3], t)
    out.pitch = lerp(table[a + 4], table[b + 4], t)
    out.roll = lerp(table[a + 5], table[b + 5], t)
    out.speed = lerp(table[a + 6], table[b + 6], t)
    return out
  }

  tight(way: number, from = 9, to = 20) {
    let most = 0
    for (const gate of this.gates) most = Math.max(most, 1 - ease(from, to, Math.abs(way - gate)))
    return most
  }

  open(way: number) {
    for (const [a, b] of this.drops) if (way > a && way < b) return true
    return false
  }

  shot(way: number, yaw: number, out: Shot) {
    const shots = this.#shots
    const share = clamp(way / this.length, 0, 1)
    let i = 1
    while (i < shots.length - 1 && shots[i][0] < share) i++
    const pick = (k: number) => shots[clamp(k, 0, shots.length - 1)]
    const [p, a, b, q] = [pick(i - 2), pick(i - 1), pick(i), pick(i + 1)]
    const wide = b[0] - a[0]
    const t = clamp((share - a[0]) / wide, 0, 1)
    const t2 = t * t
    const t3 = t2 * t
    const read = (k: number) => {
      const slope = (b[k] - a[k]) / wide
      const into = steady((a[k] - p[k]) / (a[0] - p[0] || 1), slope) * wide
      const from = steady(slope, (q[k] - b[k]) / (q[0] - b[0] || 1)) * wide
      return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * into + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * from
    }
    const moon = clamp(read(7), 0, 1)
    out.angle = yaw + (this.#moonward - yaw) * moon + read(1) * RAD
    out.lift = read(2)
    out.far = read(3)
    out.high = read(4)
    out.lead = read(5)
    out.fov = read(6)
    return out
  }
}
