import type { ColliderData } from '../../biomes/data.ts'
import type { Ground } from '../../types.ts'
import { barred } from '../places/ban.ts'
import { span } from './dice.ts'

const CELL = 4
const SIDE = 256
const HALF = SIDE / 2
export const BODY = 0.27
const HUGE = 90
export const STEP_UP = 0.46
const HEAD = 1.55
const WALKABLE = 0.72
const CLIMB = 0.62
const WADE = 0.3

export interface Slab {
  owner: number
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

const within = (s: Slab, dx: number, dz: number, pad: number) => {
  if (s.round > 0) return dx * dx + dz * dz <= (s.round + pad) * (s.round + pad)
  const a = dx * s.cos + dz * s.sin
  if (a > s.hx + pad || a < -s.hx - pad) return false
  const b = dz * s.cos - dx * s.sin
  return b <= s.hz + pad && b >= -s.hz - pad
}

export const blocks = (s: Slab, x: number, y: number, z: number, pad: number) => {
  if (s.low > y + HEAD) return false
  const dx = x - s.x
  const dz = z - s.z
  return within(s, dx, dz, pad) && s.top + s.sx * dx + s.sz * dz > y + STEP_UP
}

const cellOf = (x: number, z: number) => {
  const i = Math.floor(x / CELL) + HALF
  const j = Math.floor(z / CELL) + HALF
  return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i
}

export const axesOf = ([x, y, z, w]: readonly number[]) => [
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
  #laid: Slab[] | null = null
  owner = -1

  constructor(ground: Ground) {
    this.ground = ground
  }

  add(list: readonly ColliderData[], fixed = true) {
    for (const item of list) this.#take(item, fixed)
  }

  heap(list: readonly ColliderData[]) {
    const laid: Slab[] = (this.#laid = [])
    this.add(list, false)
    this.#laid = null
    return laid
  }

  put(slabs: readonly Slab[]) {
    for (const slab of slabs) this.#over(slab, true)
  }

  lift(slabs: readonly Slab[]) {
    for (const slab of slabs) this.#over(slab, false)
  }

  #over(slab: Slab, on: boolean) {
    const reach = (slab.round || span(slab.hx, slab.hz)) + 0.4
    for (let i = Math.floor((slab.x - reach) / CELL); i <= Math.floor((slab.x + reach) / CELL); i++) {
      for (let j = Math.floor((slab.z - reach) / CELL); j <= Math.floor((slab.z + reach) / CELL); j++) {
        const at = cellOf(i * CELL + 1, j * CELL + 1)
        if (at < 0) continue
        const list = (this.#slabs[at] ??= [])
        if (on) list.push(slab)
        else {
          const k = list.indexOf(slab)
          if (k < 0) continue
          list[k] = list[list.length - 1]
          list.pop()
        }
      }
    }
  }

  trunk(x: number, y: number, z: number, radius: number, tall = 3) {
    this.#lay({ x, z, round: radius, cos: 1, sin: 0, hx: radius, hz: radius, top: y + tall, low: y - 1, sx: 0, sz: 0, walk: false })
  }

  #take({ shape, at = [0, 0, 0], quat = [0, 0, 0, 1], half, radius = 0.5, height = 1, points, indices }: ColliderData, fixed: boolean) {
    if (shape === 'mesh') return this.#mesh(points ?? [], indices ?? [], at)
    const axes = axesOf(quat)
    if (shape === 'cylinder' && Math.abs(axes[1][1]) > 0.9) {
      this.#lay({ x: at[0], z: at[2], round: radius, cos: 1, sin: 0, hx: radius, hz: radius, top: at[1] + height / 2, low: at[1] - height / 2, sx: 0, sz: 0, walk: fixed && radius > 0.4 })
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
      this.#lay({ x: rect.x, z: rect.z, round: 0, cos: rect.cos, sin: rect.sin, hx: rect.hx, hz: rect.hz, top, low, sx: 0, sz: 0, walk: fixed })
      return
    }
    this.#box(at, axes, shape === 'cylinder' ? [radius, height / 2, radius] : (half ?? [0.5, 0.5, 0.5]), fixed)
  }

  #box(at: readonly number[], axes: number[][], half: readonly number[], fixed: boolean) {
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
    const walk = fixed && up[1] > WALKABLE
    const sx = walk ? -up[0] / up[1] : 0
    const sz = walk ? -up[2] / up[1] : 0
    const rise = half[k] * up[1] - sx * up[0] * half[k] - sz * up[2] * half[k]
    this.#lay({ x: at[0], z: at[2], round: 0, cos, sin, hx, hz, top: walk ? at[1] + rise : at[1] + tall, low: at[1] - tall, sx, sz, walk })
  }

  #lay(size: Omit<Slab, 'owner'>) {
    const slab: Slab = { owner: -1, ...size }
    if (!((slab.round || span(slab.hx, slab.hz)) < HUGE)) return
    this.#over(slab, true)
    this.#laid?.push(slab)
  }

  #spread<T>(grid: (T[] | null)[], item: T, x0: number, x1: number, z0: number, z1: number) {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
        const at = cellOf(x * CELL + 1, z * CELL + 1)
        if (at >= 0) (grid[at] ??= []).push(item)
      }
    }
  }

  #mesh(points: readonly number[], indices: readonly number[], [ox, oy, oz]: readonly number[]) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3
      const b = indices[i + 1] * 3
      const c = indices[i + 2] * 3
      const ax = points[a] + ox
      const ay = points[a + 1] + oy
      const az = points[a + 2] + oz
      const bx = points[b] + ox
      const by = points[b + 1] + oy
      const bz = points[b + 2] + oz
      const cx = points[c] + ox
      const cy = points[c + 1] + oy
      const cz = points[c + 2] + oz
      const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
      const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
      const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      const size = Math.sqrt(nx * nx + ny * ny + nz * nz)
      if (size < 1e-6) continue
      if (Math.abs(ny) / size < WALKABLE) {
        this.#pane(ax, ay, az, bx, by, bz, cx, cy, cz)
        continue
      }
      const sx = -nx / ny
      const sz = -nz / ny
      const facet: Facet = { ax, az, bx, bz, cx, cz, y: ay - sx * ax - sz * az, sx, sz }
      this.#spread(this.#facets, facet, Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(az, bz, cz), Math.max(az, bz, cz))
    }
  }

  #pane(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) {
    const ab = span(bx - ax, bz - az)
    const bc = span(cx - bx, cz - bz)
    const ca = span(ax - cx, az - cz)
    const size = Math.max(ab, bc, ca)
    if (size < 0.05) return
    const cos = (size === ab ? bx - ax : size === bc ? cx - bx : ax - cx) / size
    const sin = (size === ab ? bz - az : size === bc ? cz - bz : az - cz) / size
    const ua = ax * cos + az * sin
    const ub = bx * cos + bz * sin
    const uc = cx * cos + cz * sin
    const va = az * cos - ax * sin
    const vb = bz * cos - bx * sin
    const vc = cz * cos - cx * sin
    const u0 = Math.min(ua, ub, uc)
    const u1 = Math.max(ua, ub, uc)
    const v0 = Math.min(va, vb, vc)
    const v1 = Math.max(va, vb, vc)
    const u = (u0 + u1) / 2
    const v = (v0 + v1) / 2
    this.#lay({ x: u * cos - v * sin, z: u * sin + v * cos, round: 0, cos, sin, hx: (u1 - u0) / 2, hz: (v1 - v0) / 2, top: Math.max(ay, by, cy), low: Math.min(ay, by, cy), sx: 0, sz: 0, walk: false })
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
        if (!within(s, dx, dz, 0)) continue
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
    if (at < 0 || barred(x, z)) return true
    const slabs = this.#slabs[at]
    if (!slabs) return false
    for (let i = 0; i < slabs.length; i++) {
      if (!blocks(slabs[i], x, y, z, pad)) continue
      this.owner = slabs[i].owner
      return true
    }
    return false
  }

  inside(x: number, y: number, z: number) {
    if (y < this.ground.height(x, z)) return true
    const at = cellOf(x, z)
    const slabs = at < 0 ? null : this.#slabs[at]
    if (!slabs) return false
    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i]
      if (s.low <= y && s.top >= y && within(s, x - s.x, z - s.z, 0)) return true
    }
    return false
  }

  wet(x: number, z: number) {
    return this.ground.water(x, z) - this.ground.height(x, z)
  }

  open(x: number, y: number, z: number) {
    return this.roomy(x, y, z, BODY)
  }

  roomy(x: number, y: number, z: number, room: number) {
    const floor = this.floor(x, z, y)
    return Math.abs(floor - y) < 0.95 && floor > this.ground.water(x, z) - WADE && !this.hit(x, y, z, room)
  }

  step(x: number, z: number, y: number, room = BODY) {
    const floor = this.floor(x, z, y)
    return Math.abs(floor - y) < CLIMB && floor > this.ground.water(x, z) - WADE && !this.hit(x, floor, z, room) ? floor : NaN
  }

  paved(x: number, z: number) {
    return this.ground.surface(x, z) === 'asphalt'
  }
}
