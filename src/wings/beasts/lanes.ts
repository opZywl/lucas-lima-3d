import { clamp } from '../math.ts'

export const GAP = 4
export const BINS = 20
export const RISE = 0.25
export const LOWEST = 2.3
export const SHUT = 255
const BUCKET = 16
const REACH = 9.5

interface Road {
  points: number[][]
  width: number
}

export const strips = (roads: Record<string, Road>) => {
  const out: number[][][] = []
  for (const { points } of Object.values(roads)) {
    const line: number[][] = []
    let next = 0
    let run = 0
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, az] = points[i - 1]
      const [bx, by, bz] = points[i]
      const long = Math.hypot(bx - ax, bz - az)
      if (long < 1e-6) continue
      while (next <= run + long) {
        const k = (next - run) / long
        line.push([ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k, Math.atan2(ax - bx, az - bz)])
        next += GAP
      }
      run += long
    }
    out.push(line)
  }
  return out
}

export class Lanes {
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly yaw: Float32Array
  readonly first: Int32Array
  readonly last: Int32Array
  readonly count: number
  low: Uint8Array
  high: Uint8Array
  base: Uint8Array
  #grid = new Map<number, number[]>()

  constructor(roads: Record<string, Road>, table?: Uint8Array) {
    const lines = strips(roads)
    const count = lines.reduce((sum, line) => sum + line.length, 0)
    this.count = count
    this.x = new Float32Array(count)
    this.y = new Float32Array(count)
    this.z = new Float32Array(count)
    this.yaw = new Float32Array(count)
    this.first = new Int32Array(count)
    this.last = new Int32Array(count)
    this.low = table ? table.slice(0, count * BINS) : new Uint8Array(count * BINS)
    this.high = table ? table.slice(count * BINS, count * BINS * 2) : new Uint8Array(count * BINS).fill(SHUT)
    this.base = new Uint8Array(count * BINS)
    if (table) this.base.set(table.subarray(count * BINS * 2, count * BINS * 3))
    let at = 0
    for (const line of lines) {
      const from = at
      for (const [x, y, z, yaw] of line) {
        this.x[at] = x
        this.y[at] = y
        this.z[at] = z
        this.yaw[at] = yaw
        this.first[at] = from
        this.last[at] = from + line.length - 1
        const key = this.#key(x, z)
        const list = this.#grid.get(key)
        if (list) list.push(at)
        else this.#grid.set(key, [at])
        at++
      }
    }
  }

  #key(x: number, z: number) {
    return (Math.floor(x / BUCKET) + 512) * 1024 + Math.floor(z / BUCKET) + 512
  }

  locate(x: number, z: number, y = NaN, yaw = NaN) {
    let best = -1
    let least = REACH * REACH
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const list = this.#grid.get(this.#key(x + i * BUCKET, z + j * BUCKET))
        if (!list) continue
        for (const at of list) {
          const dx = this.x[at] - x
          const dz = this.z[at] - z
          if (Math.abs(this.y[at] - y) > 4) continue
          const lean = yaw === yaw ? (1 - Math.abs(Math.cos(this.yaw[at] - yaw))) * 70 : 0
          const own = dx * dx + dz * dz + lean
          if (own < least) {
            least = own
            best = at
          }
        }
      }
    }
    return best
  }

  side(at: number, x: number, z: number) {
    return (x - this.x[at]) * Math.cos(this.yaw[at]) - (z - this.z[at]) * Math.sin(this.yaw[at])
  }

  band(at: number, lat: number, half: number, out: number[] | Float32Array) {
    const from = clamp(Math.floor(lat - half + BINS / 2), 0, BINS - 1)
    const to = clamp(Math.floor(lat + half + BINS / 2), 0, BINS - 1)
    let low = 0
    let high = SHUT
    for (let k = from; k <= to; k++) {
      const own = at * BINS + k
      if (this.low[own] > low) low = this.low[own]
      if (this.high[own] < high) high = this.high[own]
    }
    const fits = low < SHUT && low <= high
    out[0] = fits ? low * RISE : Infinity
    out[1] = high === SHUT ? Infinity : high * RISE
    return fits
  }

  stands(at: number, lat: number, half: number) {
    const from = clamp(Math.floor(lat - half + BINS / 2), 0, BINS - 1)
    const to = clamp(Math.floor(lat + half + BINS / 2), 0, BINS - 1)
    let most = 0
    for (let k = from; k <= to; k++) most = Math.max(most, this.base[at * BINS + k])
    return most * RISE
  }

  need(at: number, lat: number, half: number) {
    this.band(at, lat, half, pair)
    return pair[0]
  }
}

const pair = [0, 0]
