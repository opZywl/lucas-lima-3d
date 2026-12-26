import { triangles } from './fisica.glb.mjs'

const CELL = 0.35
const SPAN = 8192
const DEPTH = 0.9
const LOW = -0.4
const HIGH = 1.4
const FOOT = -1.6
const LID = 12
const SEAL = 3
const SLACK = [0.5, 0.8]
const GRAND = 14
const SPARSE = 4
const ANGLES = 16
const DEEPEST = 14
const CORNERS = 9
const SPECK = 0.06
const LEAST = 0.3

const keyOf = (x, z) => (Math.floor(x / CELL) + SPAN / 2) * SPAN + Math.floor(z / CELL) + SPAN / 2
const columnOf = (key) => Math.floor(key / SPAN) - SPAN / 2
const rowOf = (key) => (key % SPAN) - SPAN / 2
const middle = (key) => [(columnOf(key) + 0.5) * CELL, (rowOf(key) + 0.5) * CELL]

const cluster = (cells, reach) => {
  const steps = []
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) if ((i || j) && i * i + j * j <= reach * reach + 1) steps.push(i * SPAN + j)
  const left = new Set(cells)
  const groups = []
  while (left.size) {
    const [first] = left
    left.delete(first)
    const group = [first]
    for (let i = 0; i < group.length; i++) for (const by of steps) if (left.delete(group[i] + by)) group.push(group[i] + by)
    groups.push(group)
  }
  return groups
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
const hullOf = (points) => {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => {
    const out = []
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half(sorted.toReversed())]
}
const fewer = (ring) => {
  while (ring.length > 3) {
    const loss = ring.map((p, i) => cross(ring.at(i - 1), p, ring[(i + 1) % ring.length]) / 2)
    const least = loss.indexOf(Math.min(...loss))
    if (ring.length <= CORNERS && loss[least] > SPECK) break
    ring.splice(least, 1)
  }
  return ring
}

const far = (wide, tall, filled) => {
  const out = new Float32Array(wide * tall).fill(1e6)
  for (let i = 0; i < out.length; i++) if (filled(i)) out[i] = 0
  const pass = (from, to, by, near) => {
    for (let j = from[1]; j !== to[1]; j += by)
      for (let i = from[0]; i !== to[0]; i += by) {
        const at = j * wide + i
        for (const [di, dj, cost] of near) {
          const x = i + di
          const y = j + dj
          if (x >= 0 && y >= 0 && x < wide && y < tall) out[at] = Math.min(out[at], out[y * wide + x] + cost)
        }
      }
  }
  const D = Math.SQRT2
  pass([0, 0], [wide, tall], 1, [[-1, 0, 1], [0, -1, 1], [-1, -1, D], [1, -1, D]])
  pass([wide - 1, tall - 1], [-1, -1], -1, [[1, 0, 1], [0, 1, 1], [1, 1, D], [-1, 1, D]])
  return out
}

const silhouette = (group) => {
  const columns = group.map(columnOf)
  const rows = group.map(rowOf)
  const pad = SEAL + 2
  const left = Math.min(...columns) - pad
  const top = Math.min(...rows) - pad
  const wide = Math.max(...columns) - left + pad + 1
  const tall = Math.max(...rows) - top + pad + 1
  const seen = new Uint8Array(wide * tall)
  group.forEach((_, i) => (seen[(rows[i] - top) * wide + columns[i] - left] = 1))
  const near = far(wide, tall, (i) => seen[i])
  const open = [0]
  const outside = new Uint8Array(wide * tall)
  outside[0] = 1
  while (open.length) {
    const at = open.pop()
    const i = at % wide
    const j = (at - i) / wide
    for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const next = y * wide + x
      if (x < 0 || y < 0 || x >= wide || y >= tall || outside[next] || near[next] <= SEAL) continue
      outside[next] = 1
      open.push(next)
    }
  }
  const back = far(wide, tall, (i) => outside[i])
  const solid = new Uint8Array(wide * tall)
  for (let i = 0; i < solid.length; i++) solid[i] = seen[i] || (!outside[i] && back[i] > SEAL) ? 1 : 0
  return { left, top, wide, tall, solid, gap: far(wide, tall, (i) => solid[i]) }
}

const shell = (cells) => {
  const ends = new Map()
  for (const [i, j] of cells) {
    const end = ends.get(j)
    if (!end) ends.set(j, [i, i])
    else (end[0] = Math.min(end[0], i)), (end[1] = Math.max(end[1], i))
  }
  return hullOf([...ends].flatMap(([j, [a, b]]) => [[a, j], [a, j + 1], [b + 1, j], [b + 1, j + 1]]))
}

const covers = (ring, x, y) => ring.every((p, k) => cross(p, ring[(k + 1) % ring.length], [x, y]) > 0)
const drowned = (ring, waters) => waters.filter(([x, y]) => covers(ring, x, y))
const most = (waters) => waters.reduce((best, water) => (water[2] > best[2] ? water : best), [0, 0, 0])

const carve = (cells, waters, depth, out) => {
  const ring = shell(cells)
  const inside = drowned(ring, waters)
  if (!inside.length || depth === DEEPEST || cells.length < 8) {
    out.push({ ring, cells })
    return
  }
  const [x, y] = most(inside)
  let best = null
  for (let k = 0; k < ANGLES; k++) {
    const nx = Math.cos((k * Math.PI) / ANGLES)
    const ny = Math.sin((k * Math.PI) / ANGLES)
    const sides = [[], []]
    for (const cell of cells) sides[(cell[0] + 0.5 - x) * nx + (cell[1] + 0.5 - y) * ny > 0 ? 1 : 0].push(cell)
    if (!sides[0].length || !sides[1].length) continue
    const [a, b] = sides.map((side) => {
      const left = drowned(shell(side), inside)
      return most(left)[2] * 4 + Math.sqrt(left.length)
    })
    const score = a + b
    if (!best || score < best.score) best = { score, sides }
  }
  if (!best) out.push({ ring, cells })
  else for (const side of best.sides) carve(side, inside, depth + 1, out)
}

const boxOf = (ring) => [0, 1].map((k) => ring.reduce((span, p) => [Math.min(span[0], p[k]), Math.max(span[1], p[k])], [Infinity, -Infinity]))
const mend = (parts, waters) => {
  const list = parts.map((part) => ({ ...part, box: boxOf(part.ring) }))
  list.sort((a, b) => a.cells.length - b.cells.length)
  for (let i = 0; i < list.length; i++) {
    const one = list[i]
    let best = null
    for (let j = 0; j < list.length; j++) {
      const two = list[j]
      if (i === j || [0, 1].some((k) => one.box[k][0] > two.box[k][1] + SEAL || two.box[k][0] > one.box[k][1] + SEAL)) continue
      const ring = hullOf([...one.ring, ...two.ring])
      if (drowned(ring, waters).length) continue
      if (!best || two.cells.length < list[best.j].cells.length) best = { j, ring }
    }
    if (!best) continue
    const two = list[best.j]
    list[best.j] = { ring: best.ring, cells: [...two.cells, ...one.cells], box: boxOf(best.ring) }
    list.splice(i, 1)
    list.sort((a, b) => a.cells.length - b.cells.length)
    i = -1
  }
  return list
}

export const findShoals = ({ ground, regions, soft, surfaceOf, known }) => {
  const cells = new Map()
  const tags = []
  for (const { id, instances, bodies = {}, movers = [] } of regions) {
    const loose = new Set([...Object.keys(bodies), ...movers.flatMap(({ protos }) => protos ?? [])])
    const takes = (kind, name, material) => (soft(material) || (kind === 'proto' && loose.has(name)) ? null : tags.push({ region: id, name: kind === 'proto' ? name : 'static', material, surface: surfaceOf(material) }) - 1)
    triangles(id, instances, takes, (t, tag) => {
      const level = ground.water(t[0], t[2])
      if (!(level > -1e3)) return
      if (Math.max(t[1], t[4], t[7]) - level < LOW || Math.min(t[1], t[4], t[7]) - level > LID) return
      const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2]
      const vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2]
      const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
      const n = Math.min(600, Math.max(1, Math.ceil(long / 0.28)))
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          const over = t[1] + (uy * j + vy * k) / n - level
          if (over < LOW || over > LID) continue
          const x = t[0] + (ux * j + vx * k) / n
          const z = t[2] + (uz * j + vz * k) / n
          const key = keyOf(x, z)
          let cell = cells.get(key)
          if (!cell) {
            if (level - ground.height(x, z) < DEPTH) continue
            cells.set(key, (cell = { tag, level, low: Infinity, high: -Infinity }))
          }
          if (over < cell.low) (cell.low = over), (cell.tag = tag)
          cell.high = Math.max(cell.high, over)
        }
    })
  }
  const bare = [...cells].filter(([key, { low, level }]) => low <= HIGH && !known(...middle(key), level)).map(([key]) => key)
  const found = []
  for (const group of cluster(bare, SEAL)) {
    const form = silhouette(group)
    const { left, top, wide, tall, solid, gap } = form
    const slack = SLACK[Math.max(wide, tall) * CELL > GRAND ? 1 : 0]
    const rim = []
    const waters = []
    for (let at = 0; at < solid.length; at++)
      if (!solid[at]) gap[at] * CELL > slack && waters.push([(at % wide) + 0.5, Math.floor(at / wide) + 0.5, gap[at]])
      else {
        const i = at % wide
        const j = Math.floor(at / wide)
        if ((i % SPARSE === 0 && j % SPARSE === 0) || !(solid[at - 1] && solid[at + 1] && solid[at - wide] && solid[at + wide])) rim.push([i, j])
      }
    const deep = drowned(shell(rim), waters)
    const parts = []
    carve(rim, deep, 0, parts)
    for (const { ring } of mend(parts, deep)) {
      const here = group.filter((key) => covers(ring, columnOf(key) - left + 0.5, rowOf(key) - top + 0.5)).map((key) => cells.get(key))
      if (!here.length) continue
      const corners = fewer(ring).map(([i, j]) => [(i + left) * CELL, (j + top) * CELL])
      const [wideX, wideZ] = [0, 1].map((k) => Math.max(...corners.map((p) => p[k])) - Math.min(...corners.map((p) => p[k])))
      if (corners.length < 3 || Math.max(wideX, wideZ) < LEAST) continue
      const votes = new Map()
      for (const { tag } of here) votes.set(tag, (votes.get(tag) ?? 0) + 1)
      const { region, name, material, surface } = tags[[...votes].sort((a, b) => b[1] - a[1])[0][0]]
      const level = here[0].level
      const low = here.reduce((least, cell) => Math.min(least, cell.low), Infinity)
      const high = here.reduce((most, cell) => Math.max(most, cell.high), -Infinity)
      const unit = (v) => Math.round(v * 10)
      const [[x, z], ...rest] = corners
      const bottom = unit(level + (low > 0.3 ? low - 0.05 : FOOT))
      found.push({ region, name, material, surface, level, row: [surface + 3, bottom, Math.max(bottom + 2, unit(level + high)), unit(x), unit(z), ...rest.flatMap(([px, pz]) => [unit(px) - unit(x), unit(pz) - unit(z)])] })
    }
  }
  return { cells, bare, found }
}
