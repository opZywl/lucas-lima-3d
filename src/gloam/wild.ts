import type { Ground } from './shove.ts'

const CELL = 1
const TILE = 4
const FAR = 4
const STEEP = 0.95
const KNEE = 0.35
const TALL = 2.4
export const SHUT = 30

export interface Block {
  shape: string
  at?: readonly number[]
  half?: readonly number[]
  radius?: number
  height?: number
  yaw?: number
  quat?: readonly number[]
  points?: ArrayLike<number>
}

type Solid = { x: number; z: number; r: number; ring: Float32Array | null }

function hull(points: [number, number][]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length > 1) {
        const [ax, az] = out[out.length - 2]
        const [bx, bz] = out[out.length - 1]
        if ((bx - ax) * (p[1] - az) - (bz - az) * (p[0] - ax) > 1e-6) break
        out.pop()
      }
      out.push(p)
    }
    out.pop()
    return out
  }
  return Float32Array.from([...half(sorted), ...half(sorted.reverse())].flat())
}

function away({ x, z, r, ring }: Solid, px: number, pz: number) {
  if (!ring) return Math.hypot(px - x, pz - z) - r
  let inside = true
  let best = Infinity
  const n = ring.length
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j]
    const az = ring[j + 1]
    const ex = ring[i] - ax
    const ez = ring[i + 1] - az
    const dx = px - ax
    const dz = pz - az
    if (ex * dz - ez * dx < 0) inside = false
    const t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / (ex * ex + ez * ez || 1)))
    best = Math.min(best, Math.hypot(dx - ex * t, dz - ez * t))
  }
  return inside ? -best : best
}

export class Wild {
  readonly nx: number
  readonly nz: number
  readonly clear: Float32Array
  readonly toll: Float32Array
  readonly route = new Float32Array(1200)
  size = 0
  readonly #x: number
  readonly #z: number
  readonly #ground: Ground
  readonly #solids: Solid[] = []
  readonly #tiles = new Map<number, number[]>()
  readonly #cost: Float32Array
  readonly #from: Int32Array
  readonly #mark: Int32Array
  readonly #heap: Int32Array
  readonly #rank: Float32Array
  #count = 0
  #turn = 0

  constructor(box: readonly [number, number, number, number], ground: Ground, open: (x: number, z: number) => boolean) {
    this.#x = box[0]
    this.#z = box[1]
    this.#ground = ground
    this.nx = Math.ceil((box[2] - box[0]) / CELL)
    this.nz = Math.ceil((box[3] - box[1]) / CELL)
    const n = this.nx * this.nz
    this.clear = new Float32Array(n)
    this.toll = new Float32Array(n)
    this.#cost = new Float32Array(n)
    this.#from = new Int32Array(n)
    this.#mark = new Int32Array(n)
    this.#heap = new Int32Array(n)
    this.#rank = new Float32Array(n)
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const x = this.#x + (i + 0.5) * CELL
        const z = this.#z + (j + 0.5) * CELL
        const slope = Math.hypot(ground(x + 0.7, z) - ground(x - 0.7, z), ground(x, z + 0.7) - ground(x, z - 0.7)) / 1.4
        this.clear[j * this.nx + i] = open(x, z) && slope < STEEP ? FAR : -1
        this.toll[j * this.nx + i] = Math.max(0, slope - 0.35) * 2.2
      }
  }

  post(x: number, z: number, r: number) {
    this.#put({ x, z, r, ring: null }, x - r, z - r, x + r, z + r)
  }

  block({ at = [0, 0, 0], half, radius = 0, height = 0, yaw, quat, points }: Block) {
    let low = Infinity
    let high = -Infinity
    let corners: [number, number][] = []
    if (points) {
      for (let i = 0; i < points.length; i += 3) {
        corners.push([at[0] + points[i], at[2] + points[i + 2]])
        low = Math.min(low, at[1] + points[i + 1])
        high = Math.max(high, at[1] + points[i + 1])
      }
    } else if (half) {
      const turn = yaw ?? (quat ? Math.atan2(2 * (quat[0] * quat[2] + quat[3] * quat[1]), 1 - 2 * (quat[0] * quat[0] + quat[1] * quat[1])) : 0)
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [at[0] + a * half[0] * c + b * half[2] * s, at[2] - a * half[0] * s + b * half[2] * c])
      low = at[1] - half[1]
      high = at[1] + half[1]
    } else {
      low = at[1] - (height ? height / 2 : radius)
      high = at[1] + (height ? height / 2 : radius)
    }
    const x = corners.length ? corners.reduce((sum, [v]) => sum + v, 0) / corners.length : at[0]
    const z = corners.length ? corners.reduce((sum, [, v]) => sum + v, 0) / corners.length : at[2]
    if (!this.holds(x, z)) return
    const soil = this.#ground(x, z)
    if (high < soil + KNEE || low > soil + TALL) return
    if (!corners.length) return this.post(x, z, radius)
    const ring = hull(corners)
    if (ring.length < 6) return
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i])
      x1 = Math.max(x1, ring[i])
      z0 = Math.min(z0, ring[i + 1])
      z1 = Math.max(z1, ring[i + 1])
    }
    this.#put({ x, z, r: 0, ring }, x0, z0, x1, z1)
  }

  #put(solid: Solid, x0: number, z0: number, x1: number, z1: number) {
    const index = this.#solids.push(solid) - 1
    const { nx, nz, clear } = this
    const cell = (v: number, from: number, size: number) => Math.floor((v - from) / size)
    for (let j = cell(z0 - FAR, this.#z, TILE); j <= cell(z1 + FAR, this.#z, TILE); j++)
      for (let i = cell(x0 - FAR, this.#x, TILE); i <= cell(x1 + FAR, this.#x, TILE); i++) {
        const key = j * 4096 + i
        const list = this.#tiles.get(key)
        if (list) list.push(index)
        else this.#tiles.set(key, [index])
      }
    for (let j = Math.max(0, cell(z0 - FAR, this.#z, CELL)); j <= Math.min(nz - 1, cell(z1 + FAR, this.#z, CELL)); j++)
      for (let i = Math.max(0, cell(x0 - FAR, this.#x, CELL)); i <= Math.min(nx - 1, cell(x1 + FAR, this.#x, CELL)); i++) {
        const k = j * nx + i
        clear[k] = Math.min(clear[k], away(solid, this.#x + (i + 0.5) * CELL, this.#z + (j + 0.5) * CELL))
      }
  }

  holds(x: number, z: number) {
    return x > this.#x && z > this.#z && x < this.#x + this.nx * CELL && z < this.#z + this.nz * CELL
  }

  #cell(x: number, z: number) {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.#x) / CELL)))
    const j = Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.#z) / CELL)))
    return j * this.nx + i
  }

  tax(x: number, z: number, r: number, toll: number) {
    for (let dz = -r; dz <= r; dz += CELL) for (let dx = -r; dx <= r; dx += CELL) if (dx * dx + dz * dz <= r * r && this.holds(x + dx, z + dz)) this.toll[this.#cell(x + dx, z + dz)] = toll
  }

  open(x: number, z: number, r: number) {
    return this.holds(x, z) && this.clear[this.#cell(x, z)] >= 0 && this.room(x, z) >= r
  }

  room(x: number, z: number) {
    const list = this.#tiles.get(Math.floor((z - this.#z) / TILE) * 4096 + Math.floor((x - this.#x) / TILE))
    let best = FAR
    if (list) for (let i = 0; i < list.length; i++) best = Math.min(best, away(this.#solids[list[i]], x, z))
    return best
  }

  push(x: number, z: number, r: number, out: { x: number; z: number }) {
    out.x = x
    out.z = z
    const list = this.#tiles.get(Math.floor((z - this.#z) / TILE) * 4096 + Math.floor((x - this.#x) / TILE))
    if (!list) return false
    let hit = false
    for (let i = 0; i < list.length; i++) {
      const solid = this.#solids[list[i]]
      const lack = r - away(solid, out.x, out.z)
      if (lack <= 0) continue
      hit = true
      const e = 0.05
      const gx = away(solid, out.x + e, out.z) - away(solid, out.x - e, out.z)
      const gz = away(solid, out.x, out.z + e) - away(solid, out.x, out.z - e)
      const long = Math.hypot(gx, gz) || 1
      out.x += (gx / long) * lack
      out.z += (gz / long) * lack
    }
    return hit
  }

  straight(ax: number, az: number, bx: number, bz: number, r: number, tax?: (x: number, z: number) => number) {
    const long = Math.hypot(bx - ax, bz - az)
    const steps = Math.max(1, Math.ceil(long / 0.5))
    for (let i = 0; i <= steps; i++) {
      const x = ax + ((bx - ax) * i) / steps
      const z = az + ((bz - az) * i) / steps
      if (!this.open(x, z, r) || (tax && tax(x, z) >= SHUT)) return false
    }
    return true
  }

  near(x: number, z: number, r: number, out: { x: number; z: number }, reach = 7) {
    for (let far = 0; far <= reach; far += 0.7) {
      const count = far ? Math.ceil(far * 6) : 1
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2
        const px = x + Math.cos(a) * far
        const pz = z + Math.sin(a) * far
        if (!this.open(px, pz, r)) continue
        out.x = px
        out.z = pz
        return true
      }
    }
    return false
  }

  #rise(at: number) {
    const heap = this.#heap
    const rank = this.#rank
    let i = this.#count++
    while (i) {
      const up = (i - 1) >> 1
      if (rank[heap[up]] <= rank[at]) break
      heap[i] = heap[up]
      i = up
    }
    heap[i] = at
  }

  #pop() {
    const heap = this.#heap
    const rank = this.#rank
    const top = heap[0]
    const last = heap[--this.#count]
    let i = 0
    for (;;) {
      let down = i * 2 + 1
      if (down >= this.#count) break
      if (down + 1 < this.#count && rank[heap[down + 1]] < rank[heap[down]]) down++
      if (rank[heap[down]] >= rank[last]) break
      heap[i] = heap[down]
      i = down
    }
    heap[i] = last
    return top
  }

  path(ax: number, az: number, bx: number, bz: number, r: number, shy = 1.6, tax?: (x: number, z: number) => number, most = Infinity) {
    this.size = 0
    const { nx, nz, clear, toll } = this
    const cost = this.#cost
    const from = this.#from
    const mark = this.#mark
    const rank = this.#rank
    const start = this.#cell(ax, az)
    const goal = this.#cell(bx, bz)
    const turn = (this.#turn += 2)
    const gi = goal % nx
    const gj = (goal / nx) | 0
    this.#count = 0
    cost[start] = 0
    from[start] = -1
    mark[start] = turn
    rank[start] = 0
    this.#rise(start)
    let best = start
    let nearest = Infinity
    let left = most
    while (this.#count && left-- > 0) {
      const at = this.#pop()
      if (mark[at] === turn + 1) continue
      mark[at] = turn + 1
      const i = at % nx
      const j = (at / nx) | 0
      const gap = Math.hypot(gi - i, gj - j)
      if (gap < nearest) {
        nearest = gap
        best = at
      }
      if (at === goal) break
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue
          const ni = i + di
          const nj = j + dj
          if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue
          const next = nj * nx + ni
          if (mark[next] === turn + 1) continue
          const wide = clear[next]
          if (wide < r && next !== goal && at !== start) continue
          if (di && dj && (clear[j * nx + ni] < r * 0.7 || clear[nj * nx + i] < r * 0.7)) continue
          const tight = Math.max(0, shy + r - wide) / shy
          const pay = cost[at] + (di && dj ? 1.4142 : 1) * (1 + tight * tight * 1.6 + toll[next] + (tax ? tax(this.#x + (ni + 0.5) * CELL, this.#z + (nj + 0.5) * CELL) : 0))
          if (mark[next] === turn && pay >= cost[next]) continue
          cost[next] = pay
          from[next] = at
          mark[next] = turn
          rank[next] = pay + Math.hypot(gi - ni, gj - nj)
          this.#rise(next)
        }
    }
    const { route } = this
    let count = 0
    for (let at = best; at >= 0 && count < 580; at = from[at]) count++
    let k = count - 1
    for (let at = best; at >= 0 && k >= 0; at = from[at], k--) {
      route[k * 2] = this.#x + ((at % nx) + 0.5) * CELL
      route[k * 2 + 1] = this.#z + (((at / nx) | 0) + 0.5) * CELL
    }
    route[0] = ax
    route[1] = az
    if (best === goal && count > 1) {
      route[(count - 1) * 2] = bx
      route[(count - 1) * 2 + 1] = bz
    }
    this.size = count
    this.#pull(r, tax)
    return best === goal
  }

  #pull(r: number, tax?: (x: number, z: number) => number) {
    const { route } = this
    let kept = 1
    let at = 0
    while (at < this.size - 1) {
      let next = at + 1
      for (let k = Math.min(this.size - 1, at + 14); k > at + 1; k--) {
        if (!this.straight(route[at * 2], route[at * 2 + 1], route[k * 2], route[k * 2 + 1], r + 0.15, tax)) continue
        next = k
        break
      }
      at = next
      route[kept * 2] = route[at * 2]
      route[kept * 2 + 1] = route[at * 2 + 1]
      kept++
    }
    this.size = kept
  }
}
