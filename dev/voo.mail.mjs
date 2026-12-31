import { readFileSync } from 'node:fs'
import { packs, pointsOf } from './voo.air.mjs'

const { regionOf, triangles } = await import('./fisica.glb.mjs')
const { Route } = await import('../src/wings/sky/route.ts')
const { RAYS, rayOf } = await import('../src/skies/post/rays.ts')

const LAND = { west: 178, east: 322, north: -100, south: 124 }
const LANES = [['row', 1], ['castle', 0.9], ['east', 1.5], ['shore', 0.6]]
const EVERY = 9
const APART = 10.5
const BODY = { room: 1.15, low: 0.35, high: 4.4 }
const STAND = [2.3, 2.8, 3.3]
const STEP = 0.32
const DOOR = [193, 5.4]
const bells = JSON.parse(readFileSync(new URL('../shared/happenings.json', import.meta.url), 'utf8')).bells
const KEEP = { carpet: 11, mirror: 6.5, wand: 6.5, circle: 8, books: 5, bed: 6, keeper: 7, dome: 9, panel: 8.5, stop: 15, ramp: 7, gate: 9, broomrack: 4, fire: 4.5 }

const surface = (queries) => {
  const CELL = 2
  const cells = new Map()
  queries.forEach((q, i) => {
    q.under = -Infinity
    const key = Math.floor(q.x / CELL) * 8192 + Math.floor(q.z / CELL)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(i)
  })
  for (const id of ['caminhos', ...packs]) {
    triangles(id, regionOf(id).instances ?? {}, (_, name) => name, (c) => {
      const west = Math.min(c[0], c[3], c[6])
      const east = Math.max(c[0], c[3], c[6])
      const north = Math.min(c[2], c[5], c[8])
      const south = Math.max(c[2], c[5], c[8])
      if (east < LAND.west || west > LAND.east || south < LAND.north || north > LAND.south) return
      const area = (c[3] - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (c[5] - c[2])
      if (Math.abs(area) < 1e-5) return
      for (let i = Math.floor(west / CELL); i <= Math.floor(east / CELL); i++) for (let k = Math.floor(north / CELL); k <= Math.floor(south / CELL); k++) for (const n of cells.get(i * 8192 + k) ?? []) {
        const q = queries[n]
        const u = ((q.x - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (q.z - c[2])) / area
        const v = ((c[3] - c[0]) * (q.z - c[2]) - (q.x - c[0]) * (c[5] - c[2])) / area
        if (u < 0 || v < 0 || u + v > 1) continue
        const y = c[1] + (c[4] - c[1]) * u + (c[7] - c[1]) * v
        if (y <= q.near + 0.55 && y > q.under) q.under = y
      }
    })
  }
}

const around = (x, z, radius, n = 8) => Array.from({ length: n }, (_, i) => [x + Math.cos((i * 2 * Math.PI) / n) * radius, z + Math.sin((i * 2 * Math.PI) / n) * radius])

export function mail(air, say = () => {}) {
  const { ground, layout, free, cells, at, holds } = air
  const avoid = [...Object.entries(KEEP).flatMap(([name, gap]) => pointsOf(name).map(({ at: [x, , z] }) => [x, z, gap])), ...Object.values(bells).map(({ at: [x, , z] }) => [x, z, 9]), [...DOOR, 14]]
  const rail = layout.rails[0].points
  const wet = (x, z) => ground.water(x, z) > ground.height(x, z) - 0.05
  const empty = (x, y, z, room, low, high) => {
    for (let j = Math.floor(y + low) + 1; j <= Math.floor(y + high); j++) for (let k = Math.floor(z - room); k <= Math.floor(z + room); k++) for (let i = Math.floor(x - room); i <= Math.floor(x + room); i++) if (holds(i, j, k) && cells[at(i, j, k)] && Math.hypot(Math.max(0, i - x, x - i - 1), Math.max(0, k - z, z - k - 1)) < room) return false
    return true
  }
  const draft = []
  for (const [name, inward] of LANES) {
    const { points, width } = layout.roads[name]
    let run = 0
    for (let i = 1; i < points.length - 1; i++) {
      const [a, p, b] = [points[i - 1], points[i], points[i + 1]]
      run += Math.hypot(p[0] - a[0], p[2] - a[2])
      if (run < EVERY || p[0] < LAND.west || p[0] > LAND.east || p[2] < LAND.north || p[2] > LAND.south) continue
      run = 0
      const long = Math.hypot(b[0] - a[0], b[2] - a[2])
      for (const side of [1, -1]) {
        const off = (width / 2 - inward) * side
        const out = [(-(b[2] - a[2]) / long) * side, ((b[0] - a[0]) / long) * side]
        draft.push({ road: name, x: p[0] + (-(b[2] - a[2]) / long) * off, z: p[2] + ((b[0] - a[0]) / long) * off, near: p[1], out })
      }
    }
  }
  for (const { at: [x, y, z], pack } of pointsOf('letterbox')) for (const [i, [ax, az]] of around(x, z, 2.9, 12).entries()) draft.push({ road: `caixa ${pack}`, x: ax, z: az, near: y, out: [(ax - x) / 2.9, (az - z) / 2.9], box: i })
  const kept = draft.filter(({ x, z }) => avoid.every(([ax, az, gap]) => Math.hypot(ax - x, az - z) > gap) && rail.every(([ax, , az]) => Math.hypot(ax - x, az - z) > 7))
  const queries = kept.flatMap((spot) => {
    spot.feet = STAND.flatMap((far) => around(spot.x, spot.z, far, 10).map(([x, z]) => ({ x, z, near: spot.near })))
    spot.rim = around(spot.x, spot.z, 0.8, 6).map(([x, z]) => ({ x, z, near: spot.near }))
    return [spot, ...spot.feet, ...spot.rim]
  })
  surface(queries)
  const tall = (q) => Math.max(q.under, ground.height(q.x, q.z))
  const out = []
  const lost = {}
  const fail = (why) => ((lost[why] = (lost[why] ?? 0) + 1), false)
  const good = kept.filter((spot) => {
    spot.y = tall(spot)
    if (Math.abs(spot.y - spot.near) > 0.5) return fail('fora do chao')
    if (wet(spot.x, spot.z)) return fail('agua')
    if (spot.rim.some((q) => Math.abs(tall(q) - spot.y) > STEP)) return fail('degrau')
    if (!empty(spot.x, spot.y, spot.z, BODY.room, BODY.low, BODY.high)) return fail('coluna')
    const feet = spot.feet.map((q) => ({ ...q, y: tall(q) })).filter((q) => Math.abs(q.y - spot.y) < STEP && !wet(q.x, q.z) && empty(q.x, q.y, q.z, 0.8, 0.4, 2.4))
    if (!feet.length) return fail('sem lugar para a coruja')
    const side = (q) => ((q.x - spot.x) * spot.out[0] + (q.z - spot.z) * spot.out[1]) / Math.hypot(q.x - spot.x, q.z - spot.z)
    spot.stand = feet.sort((a, b) => side(b) - side(a))[0]
    spot.mask = 0
    spot.ways = 0
    const p = [0, 0, 0]
    for (let k = 0; k < RAYS; k++) {
      const ok = [[spot.x, spot.y, spot.z], [spot.stand.x, spot.stand.y, spot.stand.z]].every((from) => {
        const route = new Route(rayOf(from, k), false, 1)
        for (let s = 1; s < route.length; s += 0.9) {
          route.at(s, p)
          if (!free(p[0], p[1], p[2], s < 14 ? 0.55 : 0.9)) return false
        }
        return true
      })
      if (!ok) continue
      spot.mask = (spot.mask | (1 << k)) >>> 0
      spot.ways++
    }
    if (spot.road === 'row' && spot.ways < 2) say('sem ceu', Math.round(spot.x), Math.round(spot.z))
    return spot.ways >= 2 || fail('sem ceu')
  })
  good.sort((a, b) => b.ways - a.ways)
  for (const spot of good) if (out.every((other) => Math.hypot(other.x - spot.x, other.z - spot.z) > APART)) out.push(spot)
  const count = {}
  for (const { road } of out) count[road] = (count[road] ?? 0) + 1
  say('cartas', out.length, 'lugares', JSON.stringify(count), 'recusados', JSON.stringify(lost), 'ceu livre', (out.reduce((n, { ways }) => n + ways, 0) / Math.max(1, out.length)).toFixed(1), 'de', RAYS)
  const round = (v) => Math.round(v * 100) / 100
  return out.map(({ x, y, z, stand, mask }) => [x, y, z, stand.x, stand.y, stand.z].map(round).concat(mask))
}
