import type { ColliderData } from '../../biomes/data.ts'
import type { Ground } from '../../types.ts'

const CELL = 4
const SIDE = 256
const HALF = SIDE / 2
const BODY = 0.27
const HUGE = 90
export const STEP_UP = 0.46
const HEAD = 1.55
const WALKABLE = 0.72

interface Slab {
  x: number
  z: number
  round: number
  cos: number
  sin: number
  hx: number
  hz: number
  top: number
  low: number
  sx: number
  sz: number
  walk: boolean
}

interface Facet {
  ax: number
  az: number
  bx: number
  bz: number
  cx: number
  cz: number
  y: number
  sx: number
  sz: number
}

const cellOf = (x: number, z: number) => {
  const i = Math.floor(x / CELL) + HALF
  const j = Math.floor(z / CELL) + HALF
  return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i
}

const axesOf = ([x, y, z, w]: readonly number[]) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
]

const rectOf = (points: readonly number[]) => {
  let best = { area: Infinity, x: 0, z: 0, cos: 1, sin: 0, hx: 0, hz: 0 }
  for (let turn = 0; turn < 90; turn += 5) {
    const cos = Math.cos((turn * Math.PI) / 180)
    const sin = Math.sin((turn * Math.PI) / 180)
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = 0; i < points.length; i += 3) {
      const a = points[i] * cos + points[i + 2] * sin
      const b = points[i + 2] * cos - points[i] * sin
      a0 = Math.min(a0, a)
      a1 = Math.max(a1, a)
      b0 = Math.min(b0, b)
      b1 = Math.max(b1, b)
    }
    const area = (a1 - a0) * (b1 - b0)
    if (area >= best.area - 1e-6) continue
    const a = (a0 + a1) / 2
    const b = (b0 + b1) / 2
    best = { area, x: a * cos - b * sin, z: a * sin + b * cos, cos, sin, hx: (a1 - a0) / 2, hz: (b1 - b0) / 2 }
  }
  return best
}

export class Solids {
  readonly ground: Ground
  readonly #slabs: (Slab[] | null)[] = new Array(SIDE * SIDE).fill(null)
  readonly #facets: (Facet[] | null)[] = new Array(SIDE * SIDE).fill(null)

  constructor(ground: Ground) {
    this.ground = ground
  }

  add(list: readonly ColliderData[]) {
    for (const item of list) this.#take(item)
  }

  trunk(x: number, y: number, z: number, radius: number) {
    this.#lay({ x, z, round: radius, cos: 1, sin: 0, hx: radius, hz: radius, top: y + 3, low: y - 1, sx: 0, sz: 0, walk: false })
  }

  #take({ shape, at = [0, 0, 0], quat = [0, 0, 0, 1], half, radius = 0.5, height = 1, points, indices }: ColliderData) {
    if (shape === 'mesh') return this.#mesh(points ?? [], indices ?? [], at)
    const axes = axesOf(quat)
    if (shape === 'cylinder' && Math.abs(axes[1][1]) > 0.9) {
      this.#lay({ x: at[0], z: at[2], round: radius, cos: 1, sin: 0, hx: radius, hz: radius, top: at[1] + height / 2, low: at[1] - height / 2, sx: 0, sz: 0, walk: radius > 0.4 })
      return
    }
    if (shape === 'ball') {
      this.#lay({ x: at[0], z: at[2], round: radius, cos: 1, sin: 0, hx: radius, hz: radius, top: at[1] + radius, low: at[1] - radius, sx: 0, sz: 0, walk: false })
      return
    }
    if (shape === 'hull') {
      if (!points?.length) return
      const moved = points.map((v, i) => v + at[i % 3])
      const rect = rectOf(moved)
      let [low, top] = [Infinity, -Infinity]
      for (let i = 1; i < moved.length; i += 3) {
        low = Math.min(low, moved[i])
        top = Math.max(top, moved[i])
      }
      this.#lay({ x: rect.x, z: rect.z, round: 0, cos: rect.cos, sin: rect.sin, hx: rect.hx, hz: rect.hz, top, low, sx: 0, sz: 0, walk: true })
      return
    }
    this.#box(at, axes, shape === 'cylinder' ? [radius, height / 2, radius] : (half ?? [0.5, 0.5, 0.5]))
  }

  #box(at: readonly number[], axes: number[][], half: readonly number[]) {
    let k = 0
    for (let i = 1; i < 3; i++) if (Math.abs(axes[i][1]) > Math.abs(axes[k][1])) k = i
    const flip = axes[k][1] < 0 ? -1 : 1
    const up = axes[k].map((v) => v * flip)
    const a = axes[(k + 1) % 3]
    const b = axes[(k + 2) % 3]
    const lead = Math.hypot(a[0], a[2]) >= Math.hypot(b[0], b[2]) ? a : b
    const size = Math.hypot(lead[0], lead[2]) || 1
    const cos = lead[0] / size
    const sin = lead[2] / size
    let [hx, hz, tall] = [0, 0, 0]
    for (let i = 0; i < 3; i++) {
      hx += half[i] * Math.abs(axes[i][0] * cos + axes[i][2] * sin)
      hz += half[i] * Math.abs(axes[i][2] * cos - axes[i][0] * sin)
      tall += half[i] * Math.abs(axes[i][1])
    }
    const walk = up[1] > WALKABLE
    const sx = walk ? -up[0] / up[1] : 0
    const sz = walk ? -up[2] / up[1] : 0
    const rise = half[k] * up[1] - sx * up[0] * half[k] - sz * up[2] * half[k]
    this.#lay({ x: at[0], z: at[2], round: 0, cos, sin, hx, hz, top: walk ? at[1] + rise : at[1] + tall, low: at[1] - tall, sx, sz, walk })
  }

  #lay(slab: Slab) {
    const reach = slab.round || Math.hypot(slab.hx, slab.hz)
    if (!(reach < HUGE)) return
    this.#spread(this.#slabs, slab, slab.x - reach - 0.4, slab.x + reach + 0.4, slab.z - reach - 0.4, slab.z + reach + 0.4)
  }

  #spread<T>(grid: (T[] | null)[], item: T, x0: number, x1: number, z0: number, z1: number) {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
        const at = cellOf(x * CELL + 1, z * CELL + 1)
        if (at >= 0) (grid[at] ??= []).push(item)
      }
    }
  }

  #mesh(points: readonly number[], indices: readonly number[], at: readonly number[]) {
    const p = (i: number, k: number) => points[indices[i] * 3 + k] + at[k]
    for (let i = 0; i < indices.length; i += 3) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p(i, 0), p(i, 1), p(i, 2), p(i + 1, 0), p(i + 1, 1), p(i + 1, 2), p(i + 2, 0), p(i + 2, 1), p(i + 2, 2)]
      const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
      const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
      const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      const size = Math.hypot(nx, ny, nz)
      if (size < 1e-6 || Math.abs(ny) / size < WALKABLE) continue
      const sx = -nx / ny
      const sz = -nz / ny
      const facet: Facet = { ax, az, bx, bz, cx, cz, y: ay - sx * ax - sz * az, sx, sz }
      this.#spread(this.#facets, facet, Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(az, bz, cz), Math.max(az, bz, cz))
    }
  }

  floor(x: number, z: number, y: number) {
    const ground = this.ground.height(x, z)
    const at = cellOf(x, z)
    if (at < 0) return ground
    let best = ground
    const most = y + STEP_UP
    const slabs = this.#slabs[at]
    if (slabs) {
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i]
        if (!s.walk) continue
        const dx = x - s.x
        const dz = z - s.z
        if (s.round > 0) {
          if (dx * dx + dz * dz > s.round * s.round) continue
        } else {
          const a = dx * s.cos + dz * s.sin
          if (a > s.hx || a < -s.hx) continue
          const b = dz * s.cos - dx * s.sin
          if (b > s.hz || b < -s.hz) continue
        }
        const top = s.top + s.sx * dx + s.sz * dz
        if (top > best && top <= most) best = top
      }
    }
    const facets = this.#facets[at]
    if (facets) {
      for (let i = 0; i < facets.length; i++) {
        const f = facets[i]
        const top = f.y + f.sx * x + f.sz * z
        if (top <= best || top > most) continue
        const a = (f.bx - f.ax) * (z - f.az) - (f.bz - f.az) * (x - f.ax)
        const b = (f.cx - f.bx) * (z - f.bz) - (f.cz - f.bz) * (x - f.bx)
        const c = (f.ax - f.cx) * (z - f.cz) - (f.az - f.cz) * (x - f.cx)
        if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) best = top
      }
    }
    return best
  }

  hit(x: number, y: number, z: number, pad = BODY) {
    const at = cellOf(x, z)
    if (at < 0) return true
    const slabs = this.#slabs[at]
    if (!slabs) return false
    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i]
      if (s.low > y + HEAD) continue
      const dx = x - s.x
      const dz = z - s.z
      if (s.round > 0) {
        if (dx * dx + dz * dz > (s.round + pad) * (s.round + pad)) continue
      } else {
        const a = dx * s.cos + dz * s.sin
        if (a > s.hx + pad || a < -s.hx - pad) continue
        const b = dz * s.cos - dx * s.sin
        if (b > s.hz + pad || b < -s.hz - pad) continue
      }
      if (s.top + s.sx * dx + s.sz * dz > y + STEP_UP) return true
    }
    return false
  }

  wet(x: number, z: number) {
    return this.ground.water(x, z) - this.ground.height(x, z)
  }

  open(x: number, y: number, z: number) {
    if (this.wet(x, z) > 0.3 || this.hit(x, y, z)) return false
    return Math.abs(this.floor(x, z, y) - y) < 0.95
  }

  roomy(x: number, y: number, z: number, room: number) {
    return this.wet(x, z) < 0.3 && !this.hit(x, y, z, room) && Math.abs(this.floor(x, z, y) - y) < 0.95
  }

  paved(x: number, z: number) {
    return this.ground.surface(x, z) === 'asphalt'
  }
}
