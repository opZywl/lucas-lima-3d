import { CELL, GROUND, HALF, SIDE, STEPS, pack, type Lane } from '../src/ui/map/ways.ts'
import { HAVEN, RING } from '../src/shores/rules/current.ts'

interface Plan {
  roads: Record<string, { width: number; surface: string; points: number[][] }>
  river: number[][]
  pads: { x: number; z: number; radius: number }[]
  lanes: number[][][]
}

const RISE = 0.66
const LANE = 0.9
const DEEP = -0.15
const SHOAL = 11
const PULL = 588
const HUB = [0, 62]
const BENT = 0.15

export function waysOf(tops: Float32Array, size: number, { roads, river, pads, lanes }: Plan, trunks: ArrayLike<number>): { cells: Uint8Array; packed: Uint8Array } {
  const floor = Float32Array.from(tops, (y) => Math.max(y, DEEP))
  const wet = new Uint8Array(tops.length)
  const lane = new Uint8Array(tops.length)
  const texel = (x: number, z: number) => Math.min(size - 1, Math.max(0, Math.floor(z + HALF))) * size + Math.min(size - 1, Math.max(0, Math.floor(x + HALF)))
  const stamp = (x: number, z: number, reach: number, write: (at: number) => void) => {
    const span = Math.ceil(reach)
    for (let b = -span; b <= span; b++) for (let a = -span; a <= span; a++) if (a * a + b * b <= reach * reach) write(texel(x + a, z + b))
  }
  for (const [x, y, z, reach] of river) if (y > 0.05) stamp(x, z, reach + 1.6, (at) => (wet[at] = 1))
  for (const { width, surface, points } of Object.values(roads)) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.7))
      for (let k = 0; k <= parts; k++) {
        const t = k / parts
        stamp(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, width / 2, (at) => {
          floor[at] = a[1] + (b[1] - a[1]) * t
          wet[at] = 0
          lane[at] = surface === 'asphalt' ? 1 : 2
        })
      }
    }
  }
  const count = new Float32Array(SIDE * SIDE)
  for (let i = 0; i < trunks.length; i += 2) {
    const a = Math.floor((trunks[i] + HALF) / CELL)
    const b = Math.floor((trunks[i + 1] + HALF) / CELL)
    if (a > 0 && b > 0 && a < SIDE && b < SIDE) count[b * SIDE + a]++
  }
  const crowd = (i: number, j: number) => {
    let sum = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (i + a >= 0 && j + b >= 0 && i + a < SIDE && j + b < SIDE) sum += count[(j + b) * SIDE + i + a] * (a || b ? 0.5 : 1)
    return sum
  }
  const beside = (x: number, z: number) => {
    for (let k = 0; k < 12; k++) if (floor[texel(x + Math.cos((k * Math.PI) / 6) * SHOAL, z + Math.sin((k * Math.PI) / 6) * SHOAL)] > 0.3) return true
    return false
  }
  const kindOf = (x: number, z: number, i: number, j: number) => {
    for (const [a, b] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const road = lane[texel(x + a, z + b)]
      if (road) return road === 1 ? GROUND.asphalt : GROUND.dirt
    }
    const y = floor[texel(x, z)]
    if (y < 0) {
      const home = Math.hypot(x - HAVEN.x, z - HAVEN.z) < HAVEN.reach
      if (Math.hypot(x, z) > Math.min(PULL, RING) && !home) return GROUND.current
      return beside(x, z) ? GROUND.shoal : GROUND.sea
    }
    if (pads.some((pad) => Math.hypot(x - pad.x, z - pad.z) < pad.radius * 0.96)) return GROUND.open
    const trees = crowd(i, j)
    if (trees >= 3) return GROUND.thick
    if (trees >= 1.5) return GROUND.wood
    if (trees >= 0.5) return GROUND.light
    return z > 262 && y < 7 ? GROUND.sand : GROUND.meadow
  }
  const clear = (ax: number, az: number, bx: number, bz: number) => {
    const run = Math.hypot(bx - ax, bz - az)
    const sx = (-(bz - az) / run) * LANE
    const sz = ((bx - ax) / run) * LANE
    const parts = Math.ceil(run)
    for (const side of [-1, 0, 1]) {
      let last = NaN
      for (let k = 0; k <= parts; k++) {
        const at = texel(ax + ((bx - ax) * k) / parts + sx * side, az + ((bz - az) * k) / parts + sz * side)
        if (wet[at]) return false
        if (Math.abs(floor[at] - last) > RISE) return false
        last = floor[at]
      }
    }
    return true
  }
  const cells = new Uint8Array(SIDE * SIDE)
  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++) {
      const x = (i + 0.5) * CELL - HALF
      const z = (j + 0.5) * CELL - HALF
      let links = 0
      for (let step = 0; step < 4; step++) {
        const [dx, dz] = STEPS[step]
        if (i + dx < 0 || i + dx >= SIDE || j + dz >= SIDE) continue
        if (clear(x, z, x + dx * CELL, z + dz * CELL)) links |= 1 << step
      }
      cells[j * SIDE + i] = kindOf(x, z, i, j) | (links << 4)
    }
  }
  const link = (from: number, to: number) => {
    const step = STEPS.findIndex(([dx, dz]) => dz * SIDE + dx === to - from)
    if (step < 0) return
    if (step < 4) cells[from] |= 1 << (4 + step)
    else cells[to] |= 1 << step
  }
  for (const lane of lanes) {
    let last = -1
    for (let i = 1; i < lane.length; i++) {
      const [a, b] = [lane[i - 1], lane[i]]
      const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5))
      for (let k = 0; k <= parts; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / parts
        const z = a[1] + ((b[1] - a[1]) * k) / parts
        const cell = Math.floor((z + HALF) / CELL) * SIDE + Math.floor((x + HALF) / CELL)
        if (cell === last) continue
        const kind = cells[cell] & 15
        if (kind >= GROUND.open && (kind < GROUND.sea || floor[texel(x, z)] > 0)) cells[cell] = (cells[cell] & 240) | GROUND.dirt
        if (last >= 0) link(last, cell)
        last = cell
      }
    }
  }
  whole(cells)
  return { cells, packed: pack(cells, lanes.map(slim)) }
}

function slim(lane: Lane): Lane {
  if (lane.length < 3) return lane
  const [a, b] = [lane[0], lane[lane.length - 1]]
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  let far = 0
  let most = BENT
  for (let i = 1; i < lane.length - 1; i++) {
    const away = Math.abs((lane[i][0] - a[0]) * (b[1] - a[1]) - (lane[i][1] - a[1]) * (b[0] - a[0])) / run
    if (away > most) [far, most] = [i, away]
  }
  return far ? [...slim(lane.slice(0, far + 1)).slice(0, -1), ...slim(lane.slice(far))] : [a, b]
}

export function whole(cells: Uint8Array) {
  const seen = new Uint8Array(cells.length)
  const open = [Math.floor((HUB[1] + HALF) / CELL) * SIDE + Math.floor((HUB[0] + HALF) / CELL)]
  seen[open[0]] = 1
  while (open.length) {
    const cell = open.pop()!
    for (let step = 0; step < 8; step++) {
      const next = cell + STEPS[step][1] * SIDE + STEPS[step][0]
      if (next < 0 || next >= cells.length || seen[next] || !((step < 4 ? cells[cell] >> (4 + step) : cells[next] >> step) & 1)) continue
      seen[next] = 1
      open.push(next)
    }
  }
  for (let i = 0; i < cells.length; i++) if (!seen[i]) cells[i] &= 15
}
