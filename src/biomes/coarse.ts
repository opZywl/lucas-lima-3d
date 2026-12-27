import type { Rest } from '../core/rest'
import type { Slice, Spot } from './slice.ts'

export interface Fabric {
  index: Uint32Array
  slices: Slice[]
  first: number
  last: number
  points: ArrayLike<number>
  step: number
  unit: number
  middle: Spot
  normals: ArrayLike<number>
  codes: ArrayLike<number>
}

export interface Coarse {
  spots: number[]
  looks: number[]
  index: number[]
  counts: number[]
}

export const GRAIN = 0.5
const BIG = 0.6
const LONG = 1.5
const WIDTH = 0.06
const EVEN = 0.3
const HALF = 32768
const BITE = 4096
const SHIFT = 4096
const WIDE = 8192
const KINDS = 524288

class Ledger {
  readonly #keys: Float64Array
  readonly #ids: Int32Array
  readonly #mask: number
  size = 0

  constructor(most: number) {
    const room = 2 ** Math.ceil(Math.log2(most * 1.4 + 8))
    this.#keys = new Float64Array(room).fill(-1)
    this.#ids = new Int32Array(room)
    this.#mask = room - 1
  }

  find(key: number, mix: number) {
    const mask = this.#mask
    let at = (mix ^ (mix >>> 15)) & mask
    while (this.#keys[at] !== key) {
      if (this.#keys[at] < 0) {
        this.#keys[at] = key
        return (this.#ids[at] = this.size++)
      }
      at = (at + 1) & mask
    }
    return this.#ids[at]
  }
}

const length = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

const facing = (x: number, y: number, z: number) => {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  const az = Math.abs(z)
  if (ay >= ax && ay >= az) return y < 0 ? 3 : 2
  if (ax >= az) return x < 0 ? 1 : 0
  return z < 0 ? 5 : 4
}

export async function coarse({ index, slices, first, last, points, step, unit, middle, normals, codes }: Fabric, rest: Rest): Promise<Coarse | null> {
  const many = last - first
  const base = first * step
  const old = new Float64Array(3)
  const now = new Float64Array(3)
  const turn = (p: number, q: number, r: number, to: Float64Array) => {
    const ux = points[q] - points[p]
    const uy = points[q + 1] - points[p + 1]
    const uz = points[q + 2] - points[p + 2]
    const vx = points[r] - points[p]
    const vy = points[r + 1] - points[p + 1]
    const vz = points[r + 2] - points[p + 2]
    to[0] = uy * vz - uz * vy
    to[1] = uz * vx - ux * vz
    to[2] = ux * vy - uy * vx
  }
  const apart = (a: number, b: number) => {
    const p = base + a * step
    const q = base + b * step
    return length(points[p] - points[q], points[p + 1] - points[q + 1], points[p + 2] - points[q + 2])
  }
  const sites = new Ledger(many)
  const siteOf = new Int32Array(many)
  const seen = new Int32Array(many)
  let beat = 0
  for (let i = 0, p = base; i < many; i++, p += step) {
    const x = points[p] + HALF
    const y = points[p + 1] + HALF
    const z = points[p + 2] + HALF
    const site = sites.find((x * 65536 + y) * 65536 + z, Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791))
    siteOf[i] = site
    seen[site] = i
    if (++beat % BITE) continue
    const pause = rest()
    if (pause) await pause
  }
  const own = new Float32Array(many)
  const weight = new Float32Array(sites.size)
  const lean = new Float32Array(sites.size * 3)
  let whole = 0
  let faces = 0
  for (const { start, count } of slices) {
    faces += count / 3
    for (let i = start; i < start + count; i += 3) {
      turn(index[i] * step, index[i + 1] * step, index[i + 2] * step, old)
      const nx = old[0]
      const ny = old[1]
      const nz = old[2]
      const size = length(nx, ny, nz)
      whole += size
      for (let k = 0; k < 3; k++) {
        const vertex = index[i + k] - first
        const site = siteOf[vertex]
        own[vertex] += size
        weight[site] += size
        lean[site * 3] += nx
        lean[site * 3 + 1] += ny
        lean[site * 3 + 2] += nz
      }
      if (++beat % BITE) continue
      const pause = rest()
      if (pause) await pause
    }
  }
  if ((whole / 2) * unit * unit > faces * BIG) return null
  const cells = new Ledger(sites.size)
  const cellOf = new Int32Array(sites.size)
  const sides = new Float32Array(sites.size * 6)
  const scale = unit / GRAIN
  for (let site = 0; site < sites.size; site++) {
    const p = base + seen[site] * step
    const x = Math.floor(points[p] * scale + middle.x / GRAIN) + SHIFT
    const y = Math.floor(points[p + 1] * scale + middle.y / GRAIN) + SHIFT
    const z = Math.floor(points[p + 2] * scale + middle.z / GRAIN) + SHIFT
    const cell = cells.find((x * WIDE + y) * WIDE + z, Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791))
    cellOf[site] = cell
    sides[cell * 6 + facing(lean[site * 3], lean[site * 3 + 1], lean[site * 3 + 2])] += weight[site]
    if (++beat % BITE) continue
    const pause = rest()
    if (pause) await pause
  }
  const thin = new Int8Array(cells.size).fill(-1)
  for (let cell = 0; cell < cells.size; cell++) {
    let most = 0
    for (let axis = 0; axis < 3; axis++) {
      const front = sides[cell * 6 + axis * 2]
      const back = sides[cell * 6 + axis * 2 + 1]
      const less = Math.min(front, back)
      if (less <= most || less < Math.max(front, back) * EVEN) continue
      most = less
      thin[cell] = axis
    }
  }
  const spots = new Int32Array(cells.size * 2).fill(-1)
  const spotOf = new Int32Array(sites.size)
  for (let site = 0; site < sites.size; site++) {
    const cell = cellOf[site]
    const spot = cell * 2 + (thin[cell] >= 0 && lean[site * 3 + thin[cell]] < 0 ? 1 : 0)
    if (spots[spot] < 0 || weight[site] > weight[spots[spot]]) spots[spot] = site
    spotOf[site] = spot
  }
  const kinds = new Ledger(many)
  const lookOf = new Int32Array(many)
  const heavy = new Int32Array(many)
  for (let i = 0, n = first * 4; i < many; i++, n += 4) {
    const spot = spotOf[siteOf[i]]
    const kind = (facing(normals[n], normals[n + 1], normals[n + 2]) << 16) | (codes[n + 1] << 8) | codes[n]
    const size = kinds.size
    const look = kinds.find(spot * KINDS + kind, Math.imul(spot, 2654435761) ^ Math.imul(kind, 40503))
    if (look === size || own[i] > own[heavy[look]]) heavy[look] = i
    lookOf[i] = look
    if (++beat % BITE) continue
    const pause = rest()
    if (pause) await pause
  }
  const out: Coarse = { spots: [], looks: [], index: [], counts: [] }
  const named = new Int32Array(kinds.size).fill(-1)
  const name = (look: number, spot: number) => {
    if (named[look] < 0) {
      named[look] = out.spots.length
      out.spots.push(first + seen[spots[spot]])
      out.looks.push(first + heavy[look])
    }
    return named[look]
  }
  for (const { start, count } of slices) {
    const before = out.index.length
    for (let i = start; i < start + count; i += 3) {
      if (++beat % BITE === 0) {
        const pause = rest()
        if (pause) await pause
      }
      const a = index[i] - first
      const b = index[i + 1] - first
      const c = index[i + 2] - first
      const one = spotOf[siteOf[a]]
      const two = spotOf[siteOf[b]]
      const three = spotOf[siteOf[c]]
      const flat = one === two || two === three || one === three
      const tight = one >> 1 === two >> 1 ? one >> 1 : two >> 1 === three >> 1 ? two >> 1 : one >> 1 === three >> 1 ? one >> 1 : -1
      const slim = tight >= 0 && thin[tight] >= 0
      if (flat && !slim) continue
      turn(base + a * step, base + b * step, base + c * step, old)
      if (slim) {
        const long = Math.max(apart(a, b), apart(b, c), apart(c, a)) * unit
        if (long > LONG && length(old[0], old[1], old[2]) * unit * unit > WIDTH * long) {
          out.index.push(~(first + a), ~(first + b), ~(first + c))
          continue
        }
        if (flat) continue
      }
      turn(base + seen[spots[one]] * step, base + seen[spots[two]] * step, base + seen[spots[three]] * step, now)
      const back = old[0] * now[0] + old[1] * now[1] + old[2] * now[2] < 0
      const i1 = name(lookOf[a], one)
      const i2 = name(lookOf[b], two)
      const i3 = name(lookOf[c], three)
      if (back) out.index.push(i1, i3, i2)
      else out.index.push(i1, i2, i3)
    }
    out.counts.push(out.index.length - before)
  }
  return out
}
