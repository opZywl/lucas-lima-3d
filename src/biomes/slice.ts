import type { Rest } from '../core/rest'

export interface Spot {
  x: number
  y: number
  z: number
}

export interface Roof {
  x: number
  z: number
  side: number
  tops: Float32Array
}

export interface Slice {
  start: number
  count: number
  center: [number, number, number]
  arm: [number, number, number]
  radius: number
  roof: Roof | null
}

export interface Sheet {
  index: Uint32Array
  start: number
  end: number
  points: ArrayLike<number>
  step: number
  unit: number
  middle: Spot
  low: Spot
  high: Spot
}

export const SIDE = 32
export const WORTH = 400
export const PLOT = 8
const ACROSS = 8
const EAVE = (ACROSS * PLOT - SIDE) / 2
const LOOSE = 0.5
const BITE = 8192

const spread = (value: number) => {
  let out = 0
  for (let bit = 0; bit < 12; bit++) out |= ((value >> bit) & 1) << (bit * 2)
  return out
}

export async function slice({ index, start, end, points, step, unit, middle, low: floor, high: roof }: Sheet, rest: Rest): Promise<Slice[]> {
  const many = (end - start) / 3
  const west = Math.floor(floor.x / SIDE)
  const north = Math.floor(floor.z / SIDE)
  const columns = Math.floor(roof.x / SIDE) - west + 1
  const rows = Math.floor(roof.z / SIDE) - north + 1
  const cells = new Uint16Array(many)
  const sizes = new Uint32Array(columns * rows)
  const edges = new Float32Array(columns * rows * 6)
  const roofs = new Float32Array(columns * rows * ACROSS * ACROSS).fill(-Infinity)
  const wild = new Uint8Array(columns * rows)
  const lift = (cell: number, x0: number, z0: number, x1: number, z1: number, top: number) => {
    const west0 = (west + (cell % columns)) * SIDE - EAVE
    const north0 = (north + Math.floor(cell / columns)) * SIDE - EAVE
    const i0 = Math.floor((x0 - LOOSE - west0) / PLOT)
    const i1 = Math.floor((x1 + LOOSE - west0) / PLOT)
    const j0 = Math.floor((z0 - LOOSE - north0) / PLOT)
    const j1 = Math.floor((z1 + LOOSE - north0) / PLOT)
    if (i0 < 0 || j0 < 0 || i1 >= ACROSS || j1 >= ACROSS) {
      wild[cell] = 1
      return
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = (cell * ACROSS + j) * ACROSS + i
      if (top > roofs[at]) roofs[at] = top
    }
  }
  for (let cell = 0; cell < sizes.length; cell++) edges.fill(Infinity, cell * 6, cell * 6 + 3).fill(-Infinity, cell * 6 + 3, cell * 6 + 6)
  const within = (value: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor(value / SIDE)))
  for (let t = 0; t < many; t++) {
    const at = start + t * 3
    const a = index[at] * step
    const b = index[at + 1] * step
    const c = index[at + 2] * step
    const column = within(((points[a] + points[b] + points[c]) / 3) * unit + middle.x - west * SIDE, columns)
    const row = within(((points[a + 2] + points[b + 2] + points[c + 2]) / 3) * unit + middle.z - north * SIDE, rows)
    const cell = row * columns + column
    cells[t] = cell
    sizes[cell]++
    for (let k = 0; k < 3; k++) {
      const p = points[a + k]
      const q = points[b + k]
      const r = points[c + k]
      const low = cell * 6 + k
      edges[low] = Math.min(edges[low], p, q, r)
      edges[low + 3] = Math.max(edges[low + 3], p, q, r)
    }
    lift(
      cell,
      Math.min(points[a], points[b], points[c]) * unit + middle.x,
      Math.min(points[a + 2], points[b + 2], points[c + 2]) * unit + middle.z,
      Math.max(points[a], points[b], points[c]) * unit + middle.x,
      Math.max(points[a + 2], points[b + 2], points[c + 2]) * unit + middle.z,
      Math.max(points[a + 1], points[b + 1], points[c + 1]) * unit + middle.y
    )
    if (t % BITE) continue
    const pause = rest()
    if (pause) await pause
  }
  const order = [...sizes.keys()].filter((cell) => sizes[cell]).sort((a, b) => spread(a % columns) + spread((a / columns) | 0) * 2 - spread(b % columns) - spread((b / columns) | 0) * 2)
  const heads = new Uint32Array(sizes.length)
  const reach = new Float32Array(sizes.length)
  let head = start
  for (const cell of order) {
    heads[cell] = head
    head += sizes[cell] * 3
  }
  const old = index.slice(start, end)
  for (let t = 0; t < many; t++) {
    const cell = cells[t]
    const low = cell * 6
    for (let k = 0; k < 3; k++) {
      const vertex = old[t * 3 + k]
      index[heads[cell]++] = vertex
      const x = points[vertex * step] - (edges[low] + edges[low + 3]) / 2
      const y = points[vertex * step + 1] - (edges[low + 1] + edges[low + 4]) / 2
      const z = points[vertex * step + 2] - (edges[low + 2] + edges[low + 5]) / 2
      reach[cell] = Math.max(reach[cell], x * x + y * y + z * z)
    }
    if (t % BITE) continue
    const pause = rest()
    if (pause) await pause
  }
  return order.map((cell) => {
    const low = cell * 6
    const count = sizes[cell] * 3
    const mid = (k: number) => ((edges[low + k] + edges[low + k + 3]) / 2) * unit
    const arm = (k: number) => ((edges[low + k + 3] - edges[low + k]) / 2) * unit
    const roof = wild[cell] ? null : { x: (west + (cell % columns)) * SIDE - EAVE, z: (north + Math.floor(cell / columns)) * SIDE - EAVE, side: ACROSS, tops: roofs.slice(cell * ACROSS * ACROSS, (cell + 1) * ACROSS * ACROSS) }
    return { start: heads[cell] - count, count, center: [middle.x + mid(0), middle.y + mid(1), middle.z + mid(2)], arm: [arm(0), arm(1), arm(2)], radius: Math.sqrt(reach[cell]) * unit, roof }
  })
}
