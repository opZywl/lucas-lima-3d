import type { Ground } from '../types'

export type RiverPoint = [number, number, number, number]
type Land = Pick<Ground, 'height'>

export interface Site {
  top: [number, number, number]
  foot: [number, number, number]
  ahead: [number, number]
  aside: [number, number]
  reach: number
  footReach: number
  footAhead: [number, number]
}

export interface Column {
  start: [number, number, number]
  speed: number
  flow: number
  path: Float32Array
  landing: [number, number, number]
  time: number
}

export interface Sheet {
  positions: number[]
  water: number[]
  traits: number[]
  index: number[]
}

const GRAVITY = 9.81
const TICK = 0.02
const FIELDS = 5
const STRIDE = 0.62

export function findFalls(river: RiverPoint[], steep = 0.55): Site[] {
  const sites: Site[] = []
  let from = -1
  const slope = (i: number) => {
    const a = river[Math.max(0, i - 1)]
    const b = river[Math.min(river.length - 1, i + 1)]
    return (a[1] - b[1]) / (Math.hypot(b[0] - a[0], b[2] - a[2]) || 1)
  }
  const heading = (i: number): [number, number] => {
    const a = river[Math.max(0, i - 1)]
    const b = river[Math.min(river.length - 1, i + 1)]
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    return [(b[0] - a[0]) / run, (b[2] - a[2]) / run]
  }
  for (let i = 0; i < river.length; i++) {
    const falling = slope(i) > steep && i < river.length - 1
    if (falling && from < 0) from = i
    if (falling || from < 0) continue
    const top = river[from]
    const foot = river[i]
    const ahead = heading(from)
    if (top[1] - foot[1] > 3) {
      sites.push({ top: [top[0], top[1], top[2]], foot: [foot[0], foot[1], foot[2]], ahead, aside: [-ahead[1], ahead[0]], reach: top[3] + 2.4, footReach: foot[3] + 2.4, footAhead: heading(i) })
    }
    from = -1
  }
  return sites
}

const normalAt = (land: Land, x: number, z: number) => {
  const dx = land.height(x - 0.6, z) - land.height(x + 0.6, z)
  const dz = land.height(x, z - 0.6) - land.height(x, z + 0.6)
  const length = Math.hypot(dx, 1.2, dz)
  return [dx / length, 1.2 / length, dz / length]
}

export function trace(land: Land, start: [number, number, number], velocity: [number, number, number], pool: number, rows: number, skin = 0.12, drag = 1.1, limit = 3.4): { path: Float32Array; time: number } {
  let [x, y, z] = start
  let [vx, vy, vz] = velocity
  const steps: number[] = [x, y, z, 0, 0]
  let time = 0
  let contact = 0
  while (y > pool - 0.05 && time < limit) {
    vy -= GRAVITY * TICK
    x += vx * TICK
    y += vy * TICK
    z += vz * TICK
    time += TICK
    const floor = land.height(x, z) + skin
    let touching = 0
    if (y < floor && floor > pool - 0.4) {
      const [nx, ny, nz] = normalAt(land, x, z)
      const push = (floor - y) * ny
      x += nx * push
      y += ny * push
      z += nz * push
      const into = vx * nx + vy * ny + vz * nz
      if (into < 0) {
        vx -= nx * into
        vy -= ny * into
        vz -= nz * into
      }
      const keep = Math.exp(-drag * TICK)
      vx *= keep
      vy *= keep
      vz *= keep
      touching = 1
    }
    contact += (touching - contact) * 0.18
    steps.push(x, y, z, time, contact)
  }
  const count = steps.length / FIELDS
  const path = new Float32Array(rows * FIELDS)
  for (let r = 0; r < rows; r++) {
    const at = (r / (rows - 1)) * (count - 1)
    const i = Math.min(count - 2, Math.floor(at))
    const k = at - i
    for (let f = 0; f < FIELDS; f++) path[r * FIELDS + f] = count < 2 ? steps[f] : steps[i * FIELDS + f] * (1 - k) + steps[(i + 1) * FIELDS + f] * k
  }
  return { path, time }
}

const smooth = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

export function columns(land: Land, site: Site, count: number, rows: number, haste: number, shift: number): Column[] {
  const list: Column[] = []
  for (let i = 0; i < count; i++) {
    const a = ((i / (count - 1)) * 2 - 1) * site.reach
    const x = site.top[0] + site.aside[0] * a
    const z = site.top[2] + site.aside[1] * a
    const deep = site.top[1] - land.height(x, z)
    const flow = smooth(-0.1, 0.75, deep)
    const wobble = Math.sin(a * 1.9 + shift * 7) * 0.16 + Math.sin(a * 4.3 + shift * 3) * 0.08
    const speed = (1.35 + 2.35 * flow) * (haste + wobble)
    const start: [number, number, number] = [x, Math.max(site.top[1], land.height(x, z) + 0.05), z]
    const fan = 0.055 * a
    const { path, time } = trace(land, start, [(site.ahead[0] + site.aside[0] * fan) * speed, 0, (site.ahead[1] + site.aside[1] * fan) * speed], site.foot[1], rows)
    const last = (rows - 1) * FIELDS
    list.push({ start, speed, flow, path, landing: [path[last], path[last + 1], path[last + 2]], time })
  }
  return list
}

export function weaveSheet(out: Sheet, list: Column[], site: Site, rows: number, layer: number, lead: number) {
  const first = out.positions.length / 3
  const lines = rows + lead
  list.forEach((column, i) => {
    const across = (i / (list.length - 1) - 0.5) * 2 * site.reach
    const rim = Math.min(i, list.length - 1 - i) / 3
    for (let r = 0; r < lines; r++) {
      if (r < lead) {
        const back = (lead - r) * STRIDE
        out.positions.push(column.start[0] - site.ahead[0] * back, column.start[1] + 0.03 + back * 0.012, column.start[2] - site.ahead[1] * back)
        out.water.push(across, -back / Math.max(1.2, column.speed), column.flow * Math.min(1, rim), layer)
        out.traits.push(0, 1 - back / (lead * STRIDE), column.speed, 0)
        continue
      }
      const at = (r - lead) * FIELDS
      out.positions.push(column.path[at], column.path[at + 1], column.path[at + 2])
      out.water.push(across, column.path[at + 3], column.flow * Math.min(1, rim), layer)
      out.traits.push(column.path[at + 4], 1, column.speed, (r - lead) / (rows - 1))
    }
  })
  for (let i = 0; i < list.length - 1; i++) {
    if (list[i].flow <= 0 && list[i + 1].flow <= 0) continue
    for (let r = 0; r < lines - 1; r++) {
      const a = first + i * lines + r
      const b = a + lines
      out.index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
}

export interface Trickle {
  x: number
  z: number
  width: number
}

export function seeps(land: Land, site: Site): Trickle[] {
  const found: Trickle[] = []
  const middle = (site.top[1] + site.foot[1]) / 2
  for (const side of [-1, 1]) {
    for (const out of [0.82, 1.02, 1.25, 1.52, 1.86]) {
      const a = side * out * site.reach
      let best: Trickle | null = null
      let steepest = 0.8
      for (let k = 0; k < 16; k++) {
        const s = k * 0.4 - 1.4
        const x = site.top[0] + site.aside[0] * a + site.ahead[0] * s
        const z = site.top[2] + site.aside[1] * a + site.ahead[1] * s
        const y = land.height(x, z)
        if (y < middle - 1 || y > site.top[1] + 0.9) continue
        const drop = (y - land.height(x + site.ahead[0], z + site.ahead[1])) / 1
        if (drop > steepest) {
          steepest = drop
          best = { x, z, width: 0.2 + ((out * 7.3) % 1) * 0.3 }
        }
      }
      if (best) found.push(best)
    }
  }
  return found
}

export function weaveTrickle(out: Sheet, land: Land, site: Site, trickle: Trickle, rows: number, tag: number) {
  const start: [number, number, number] = [trickle.x, land.height(trickle.x, trickle.z) + 0.1, trickle.z]
  const { path } = trace(land, start, [site.ahead[0] * 0.9, 0, site.ahead[1] * 0.9], site.foot[1], rows, 0.1, 2.6, 5)
  const first = out.positions.length / 3
  for (let r = 0; r < rows; r++) {
    const at = r * FIELDS
    const next = Math.min(rows - 1, r + 1) * FIELDS
    const before = Math.max(0, r - 1) * FIELDS
    const dx = path[next] - path[before]
    const dz = path[next + 2] - path[before + 2]
    const run = Math.hypot(dx, dz)
    const ax = run > 0.02 ? -dz / run : site.aside[0]
    const az = run > 0.02 ? dx / run : site.aside[1]
    const spread = trickle.width * (0.65 + (r / rows) * 1.1)
    for (let s = -1; s <= 1; s++) {
      const x = path[at] + ax * s * spread
      const z = path[at + 2] + az * s * spread
      const hug = path[at + 4] > 0.35 ? Math.max(path[at + 1] - 0.4, land.height(x, z) + 0.09) : path[at + 1]
      out.positions.push(x, hug, z)
      out.water.push(tag * 3.1 + s * spread, path[at + 3], s === 0 ? 0.72 : 0, 4)
      out.traits.push(1, Math.min(1, r / 3), 1, r / (rows - 1))
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < 2; s++) {
      const a = first + r * 3 + s
      out.index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    }
  }
}

export interface Basin {
  positions: number[]
  churn: number[]
  room: number[]
  index: number[]
}

export function weaveBasin(land: Land, site: Site, landings: [number, number, number][], cells: number): Basin {
  const out: Basin = { positions: [], churn: [], room: [], index: [] }
  const level = site.foot[1]
  const wide = site.footReach + 0.6
  const behind = 3.4
  const front = 17
  const columnsCount = cells
  const rowsCount = Math.round(cells * 0.95)
  const [ax, az] = site.footAhead
  for (let j = 0; j <= rowsCount; j++) {
    const s = -behind + ((behind + front) * j) / rowsCount
    for (let i = 0; i <= columnsCount; i++) {
      const a = ((i / columnsCount) * 2 - 1) * wide
      const x = site.foot[0] - az * a + ax * s
      const z = site.foot[2] + ax * a + az * s
      let gap = 1e9
      let from = landings[0]
      for (const landing of landings) {
        const d = Math.hypot(x - landing[0], z - landing[2])
        if (d < gap) {
          gap = d
          from = landing
        }
      }
      const dx = x - from[0] + ax * (0.6 + gap * 0.35)
      const dz = z - from[2] + az * (0.6 + gap * 0.35)
      const run = Math.hypot(dx, dz) || 1
      out.positions.push(x, level, z)
      out.churn.push(gap, dx / run, dz / run, s)
      out.room.push(smooth(0.05, 1.3, level - land.height(x, z)) * smooth(1, 0.86, Math.abs(a) / wide))
      if (i < columnsCount && j < rowsCount) {
        const at = j * (columnsCount + 1) + i
        const next = at + columnsCount + 1
        if (land.height(x, z) < level + 1.6) out.index.push(at, next, at + 1, at + 1, next, next + 1)
      }
    }
  }
  return out
}
