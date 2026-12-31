import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { CELL, LOW, MORE, SIDE, TALL, packVeil } from '../src/camera/veil.ts'
import { RAYS } from '../src/physics/groups.ts'
import { CELL as PATCH, GROUND, Ways, xOf, zOf } from '../src/ui/map/ways.ts'
import { read, regionOf, triangles } from './fisica.glb.mjs'
import { createIsland, layout, REGIONS } from './fisica.island.ts'

const args = process.argv.slice(2)
const write = args.includes('--write')
const out = args.find((word) => word.startsWith('--out='))?.slice(6) ?? 'src/camera/veils.json'
const only = args.find((word) => !word.startsWith('--'))?.split(',') ?? REGIONS
const SHEER = /rope|bulb|led_|glass|window|glow|light|water|foam|net|wire|decal|petal|floor|asphalt|gravel|sand|cobble|mud|moonbeam|^dirt|^ice$/
const THIN = /rope|bulb|led_|glass|glow|water|foam|net|wire|decal|petal|floor|asphalt|gravel|sand|cobble|mud|moonbeam|^dirt|^ice$/
const ROCKY = /cliff|rock|turf|stone_wall|snow/
const COVER = 0.05
const DEEP = -1.2
const REACH = 9
const HALF = (SIDE * CELL) / 2
const LEVELS = TALL + 2
const DROP = 1
const LOFTY = 18
const FLYING = ['path', 'drift']
const DRIVEN = new Set([GROUND.asphalt, GROUND.dirt, GROUND.open, GROUND.sand, GROUND.meadow, GROUND.light])

const { physics, ground } = await createIsland()
const { height } = ground
physics.world.colliders.forEach((collider) => collider.setEnabled(true))
physics.world.step()
const UNTURNED = { x: 0, y: 0, z: 0, w: 1 }
const dot = new physics.R.Ball(CELL * 0.3)
const wide = new physics.R.Ball(CELL * 2)
const known = (x, y, z, dot) => physics.world.intersectionWithShape({ x, y, z }, UNTURNED, dot, undefined, RAYS.camera) !== null

const AROUND = [0, 5, 11, 16].flatMap((far) => Array.from({ length: far ? 12 : 1 }, (_, k) => [Math.cos((k * Math.PI) / 6) * far, Math.sin((k * Math.PI) / 6) * far]))
const shores = new Map()
const ashore = (x, z) => {
  const key = Math.floor(x / 4) * 4096 + Math.floor(z / 4)
  let near = shores.get(key)
  if (near === undefined) shores.set(key, (near = AROUND.some(([dx, dz]) => height(x + dx, z + dz) > DEEP)))
  return near
}

const driven = new Uint8Array(SIDE * SIDE)
const mark = (x, z, reach) => {
  const at = (v) => Math.min(SIDE - 1, Math.max(0, Math.floor((v + HALF) / CELL)))
  for (let j = at(z - reach); j <= at(z + reach); j++)
    for (let i = at(x - reach); i <= at(x + reach); i++) if (((i + 0.5) * CELL - HALF - x) ** 2 + ((j + 0.5) * CELL - HALF - z) ** 2 < reach * reach) driven[j * SIDE + i] = 1
}
const ways = new Ways(read('public/assets/terrain/map_ways.bin'))
for (let cell = 0; cell < ways.cells.length; cell++) if (DRIVEN.has(ways.kind(cell)) && height(xOf(cell), zOf(cell)) > 0.3) mark(xOf(cell), zOf(cell), REACH + PATCH / 2)
for (const { points, width } of Object.values(layout.roads)) for (const [x, , z] of points) mark(x, z, REACH + width / 2)

const floors = new Map()
const floorOf = (column) => {
  let floor = floors.get(column)
  if (floor === undefined) floors.set(column, (floor = Math.floor(height(((column % SIDE) + 0.5) * CELL - HALF, (Math.floor(column / SIDE) + 0.5) * CELL - HALF) / CELL)))
  return floor
}

const sample = (region, stands, takes, lowest = LOW) => {
  const cover = new Map()
  const rock = new Map()
  let rocky = false
  const put = (x, y, z, area) => {
    const i = Math.floor((x + HALF) / CELL)
    const j = Math.floor((z + HALF) / CELL)
    if (i < 1 || j < 1 || i >= SIDE - 1 || j >= SIDE - 1) return
    const column = j * SIDE + i
    const level = Math.floor(y / CELL) - floorOf(column)
    if (level < lowest || level >= LEVELS) return
    const key = column * 64 + level
    cover.set(key, (cover.get(key) ?? 0) + area)
    if (rocky) rock.set(key, (rock.get(key) ?? 0) + area)
  }
  triangles(region, stands, takes, ([ax, ay, az, bx, by, bz, cx, cy, cz], stony) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    if (!(area > 1e-7)) return
    rocky = stony
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
    const n = Math.min(400, Math.max(1, Math.ceil(long / 0.2)))
    const share = area / (n * n)
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n - a; b++) {
        const p = (a + 1 / 3) / n
        const q = (b + 1 / 3) / n
        put(ax + ux * p + vx * q, ay + uy * p + vy * q, az + uz * p + vz * q, share)
        if (a + b >= n - 1) continue
        const r = (a + 2 / 3) / n
        const t = (b + 2 / 3) / n
        put(ax + ux * r + vx * t, ay + uy * r + vy * t, az + uz * r + vz * t, share)
      }
  })
  const filled = new Set()
  for (const [key, area] of cover) if (area > COVER) filled.add(key)
  return { cover, rock, filled }
}

const pack = (kept, drop = 0) => {
  const columns = new Map()
  for (const key of kept) {
    const column = Math.floor(key / 64)
    columns.set(column, (columns.get(column) ?? 0) + 2 ** ((key % 64) - LOW + drop))
  }
  return packVeil([...columns].sort((a, b) => a[0] - b[0]).map(([column, mask]) => [column, floorOf(column) - drop, mask]))
}

const roofs = ({ bodies = {}, movers = [], instances = {} }, region) => {
  const skip = new Set([...Object.keys(bodies), ...movers.flatMap(({ protos }) => protos ?? [])])
  const { cover, rock, filled } = sample(region, instances, (kind, name, material) => (SHEER.test(material) || (kind === 'proto' && skip.has(name)) ? null : ROCKY.test(material)))
  const step = (key, dx, dy, dz) => {
    const column = Math.floor(key / 64)
    const next = column + dx + dz * SIDE
    const level = (key % 64) + floorOf(column) + dy - floorOf(next)
    return level < LOW || level >= LEVELS ? -1 : next * 64 + level
  }
  const long = (key, dx, dz) => {
    let run = 1
    for (const way of [1, -1]) for (let at = step(key, dx * way, 0, dz * way), k = 0; k < 2 && filled.has(at); k++, at = step(at, dx * way, 0, dz * way)) run++
    return run
  }
  const kept = new Set()
  for (const key of filled) {
    let near = 0
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if ((dx || dy || dz) && filled.has(step(key, dx, dy, dz))) near++
    if (near < 5 || Math.max(long(key, 1, 0), long(key, 0, 1), long(key, 1, 1), long(key, 1, -1)) < 3) continue
    if (key % 64 >= LOW + TALL) continue
    const column = Math.floor(key / 64)
    const x = ((column % SIDE) + 0.5) * CELL - HALF
    const z = (Math.floor(column / SIDE) + 0.5) * CELL - HALF
    if (ashore(x, z) && !known(x, (floorOf(column) + (key % 64) + 0.5) * CELL, z, (rock.get(key) ?? 0) > cover.get(key) / 2 ? wide : dot)) kept.add(key)
  }
  return kept
}

const others = ({ loose = [], movers = [], instances = {} }, region, roofs) => {
  const stands = Object.fromEntries(Object.entries(instances).map(([name, rows]) => [name, [...rows]]))
  const stand = (name, row) => (stands[name] ??= []).push(row)
  for (const { proto, at, yaw = 0, scale = 1 } of loose) stand(proto, [...at, yaw, scale])
  for (const { kind, protos: [first] = [], at, yaw = 0 } of movers) if (at && first && !FLYING.includes(kind)) stand(first, [...at, yaw, 1])
  const { filled } = sample(region, stands, (kind, name, material) => (THIN.test(material) ? null : false), LOW - DROP)
  return [...filled].filter((key) => key % 64 < LOFTY && driven[Math.floor(key / 64)] && !roofs.has(key))
}

const file = new URL(`../${out}`, import.meta.url)
const packs = existsSync(file) ? JSON.parse(readFileSync(file).toString()) : {}
for (const region of only) {
  const data = regionOf(region)
  const over = roofs(data, region)
  const rest = others(data, region, over)
  packs[region] = pack(over)
  packs[region + MORE] = pack(rest, DROP)
  console.log(`${region}: ${over.size} cells of roofs and crowns ${(packs[region].length / 1024).toFixed(0)} KB, ${rest.length} of everything else near the ways ${(packs[region + MORE].length / 1024).toFixed(0)} KB`)
}
if (write) {
  writeFileSync(file, `{\n${Object.keys(packs).sort().map((id) => `"${id}":${JSON.stringify(packs[id])}`).join(',\n')}\n}\n`)
  console.log(`${out} ${(readFileSync(file).length / 1024).toFixed(0)} KB`)
}
