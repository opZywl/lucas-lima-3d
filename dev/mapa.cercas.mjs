import { Euler, Quaternion } from 'three'
import { createIsland, layout } from './fisica.island.ts'
import { whole } from './mapa.ways.ts'
import { Search } from '../src/ui/map/search.ts'
import { SIDE, STEPS, Ways, isRoad, isSea, pack } from '../src/ui/map/ways.ts'

const CAR = 1.1
const BOAT = 1.8
const STEM = 1.4
const LOW = { lane: 0.5, open: 0.32, sea: 0.4 }
const HIGH = 1.75
const CURB = 0.35
const FLUSH = 0.4
const LANE = 0.9
const RISE = 0.66
const STEEP = 0.7
const FOOT = 1.5
const NOSE = 0.4
const SKY = 90
const BIN = 8

const shelf = (list) => {
  const bins = new Map()
  const key = (x, z) => (Math.floor(x / BIN) + 200) * 512 + Math.floor(z / BIN) + 200
  for (let i = 0; i < list.length; i += 2) {
    const at = key(list[i], list[i + 1])
    if (!bins.has(at)) bins.set(at, [])
    bins.get(at).push([list[i], list[i + 1]])
  }
  return (ax, az, bx, bz) => {
    const run = (bx - ax) ** 2 + (bz - az) ** 2 || 1
    for (let i = Math.floor((Math.min(ax, bx) - STEM) / BIN); i <= Math.floor((Math.max(ax, bx) + STEM) / BIN); i++) {
      for (let j = Math.floor((Math.min(az, bz) - STEM) / BIN); j <= Math.floor((Math.max(az, bz) + STEM) / BIN); j++) {
        for (const [x, z] of bins.get((i + 200) * 512 + j + 200) ?? []) {
          const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / run))
          if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < STEM) return true
        }
      }
    }
    return false
  }
}

const heightOf = (roads) => (x, z) => {
  let gap = 4
  let height
  for (const { points } of roads) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      if (Math.min(a[0], b[0]) > x + 2 || Math.max(a[0], b[0]) < x - 2 || Math.min(a[2], b[2]) > z + 2 || Math.max(a[2], b[2]) < z - 2) continue
      const t = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2 || 1)))
      const away = (a[0] + (b[0] - a[0]) * t - x) ** 2 + (a[2] + (b[2] - a[2]) * t - z) ** 2
      if (away >= gap) continue
      gap = away
      height = a[1] + (b[1] - a[1]) * t
    }
  }
  return height
}

export const createFeeler = async () => {
  const { physics, ground } = await createIsland()
  physics.focus.x = Infinity
  physics.attend(1)
  const roads = Object.values(layout.roads)
  const paved = heightOf(roads)
  const down = { x: 0, y: -1, z: 0 }
  const turn = new Quaternion()
  const lean = new Euler(0, 0, 0, 'YXZ')
  const floorOf = (x, z, road, sea) => {
    if (sea) return 0
    const own = road ? paved(x, z) : undefined
    if (own !== undefined) return own
    const hit = physics.cast({ x, y: SKY, z }, down, SKY + 20, 'solid')
    return Math.max(0, hit ? hit.point.y : ground.height(x, z))
  }
  const blocked = (a, b, width, low) => {
    const run = Math.hypot(b[0] - a[0], b[2] - a[2])
    lean.set(run > 0.05 ? Math.atan2(b[1] - a[1], run) : 0, run > 0.05 ? Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) : 0, 0)
    turn.setFromEuler(lean)
    return physics.occupied({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1] + low + HIGH) / 2, z: (a[2] + b[2]) / 2 }, turn, { x: width, y: (HIGH - low) / 2, z: run / 2 + NOSE })
  }
  return { physics, ground, roads, floorOf, blocked }
}

export const fence = async (raw, trunks) => {
  const { ground, roads, floorOf, blocked } = await createFeeler()
  const ways = new Ways(raw)
  const search = new Search(ways, roads)
  const wooded = shelf(trunks)
  const cells = Uint8Array.from(ways.cells)
  const spots = new Array(cells.length)
  const spotOf = (cell) => {
    if (spots[cell]) return spots[cell]
    const [x, z] = search.at(cell)
    return (spots[cell] = [x, floorOf(x, z, isRoad(ways.kind(cell)), isSea(ways.kind(cell))), z])
  }
  const lies = (cell) => {
    if (isSea(ways.kind(cell))) return null
    const [x, y, z] = spotOf(cell)
    const soil = ground.height(x, z)
    return soil > 0.3 && (!isRoad(ways.kind(cell)) || Math.abs(y - soil) < FLUSH) ? [x, soil, z] : null
  }
  const leaning = (a, b) => {
    const parts = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / FOOT) || 1
    for (let i = 0; i <= parts; i++) {
      const [x, y, z] = a.map((from, k) => from + ((b[k] - from) * i) / parts)
      if (y - ground.height(x, z) > 1) continue
      const east = ground.height(x + FOOT, z) - ground.height(x - FOOT, z)
      const south = ground.height(x, z + FOOT) - ground.height(x, z - FOOT)
      if (Math.hypot(east, south) > STEEP * FOOT * 2) return true
    }
    return false
  }
  const gentle = (a, b) => {
    const run = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (leaning(a, b)) return false
    if (run < 0.05) return true
    const [sx, sz] = [-(b[2] - a[2]) / run, (b[0] - a[0]) / run]
    const parts = Math.ceil(run)
    for (const side of [-LANE, 0, LANE]) {
      let last = NaN
      for (let i = 0; i <= parts; i++) {
        const x = a[0] + ((b[0] - a[0]) * i) / parts + sx * side
        const z = a[2] + ((b[2] - a[2]) * i) / parts + sz * side
        const y = ground.height(x, z)
        if (Math.abs(y - last) > RISE || ground.water(x, z) > y + 0.05) return false
        last = y
      }
    }
    return true
  }
  let shut = 0
  let found = 0
  for (let cell = 0; cell < cells.length; cell++) {
    for (let side = 0; side < 4; side++) {
      const next = cell + STEPS[side][1] * SIDE + STEPS[side][0]
      const [one, two] = [ways.kind(cell), ways.kind(next)]
      const lane = isRoad(one) && isRoad(two)
      if (!ways.open(cell, side)) {
        const i = (cell % SIDE) + STEPS[side][0]
        if (i < 0 || i >= SIDE || next >= cells.length) continue
        const [a, b] = [lies(cell), lies(next)]
        if (!a || !b || !gentle(a, b) || blocked(a, b, CAR, LOW.open) || wooded(a[0], a[2], b[0], b[2])) continue
        cells[cell] |= 1 << (4 + side)
        found++
        continue
      }
      const [a, b] = [spotOf(cell), spotOf(next)]
      const sea = isSea(one) && isSea(two)
      const step = !lane && !sea && (leaning(a, b) || Math.abs(a[1] - b[1]) - Math.abs(ground.height(a[0], a[2]) - ground.height(b[0], b[2])) > CURB)
      if (!step && !blocked(a, b, sea ? BOAT : CAR, lane ? LOW.lane : sea ? LOW.sea : LOW.open) && (lane || !wooded(a[0], a[2], b[0], b[2]))) continue
      const [c, d] = [lies(cell), lies(next)]
      if (c && d && gentle(c, d) && !blocked(c, d, CAR, LOW.open) && (lane || !wooded(c[0], c[2], d[0], d[2]))) continue
      cells[cell] &= ~(1 << (4 + side))
      shut++
    }
  }
  whole(cells)
  return { bytes: pack(cells, ways.lanes), shut, found }
}
