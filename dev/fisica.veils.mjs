import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { CELL, LOW, SIDE, TALL, packVeil } from '../src/camera/veil.ts'
import { RAYS } from '../src/physics/groups.ts'
import { createIsland, REGIONS } from './fisica.island.ts'

const write = process.argv.includes('--write')
const only = process.argv.slice(2).find((word) => !word.startsWith('--'))?.split(',') ?? REGIONS
const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root))
const SHEER = /rope|bulb|led_|glass|window|glow|light|water|foam|net|wire|decal|petal|floor|asphalt|gravel|sand|cobble|mud|^dirt|^ice$/
const ROCKY = /cliff|rock|turf|stone_wall|snow/
const COVER = 0.05
const DEEP = -1.2
const HALF = (SIDE * CELL) / 2
const LEVELS = TALL + 2
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const LIMIT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5126: 1 }

await MeshoptDecoder.ready
const { physics, ground } = await createIsland()
const { height } = ground
physics.world.colliders.forEach((collider) => collider.setEnabled(true))
physics.world.step()
const UNTURNED = { x: 0, y: 0, z: 0, w: 1 }
const dot = new physics.R.Ball(CELL * 0.3)
const wide = new physics.R.Ball(CELL * 2)
const known = (x, y, z, dot) => physics.world.intersectionWithShape({ x, y, z }, UNTURNED, dot, undefined, RAYS.camera) !== null

const glb = (region) => {
  const file = read(`public/assets/biomes/${region}.glb`)
  const size = file.readUInt32LE(12)
  const gltf = JSON.parse(file.subarray(20, 20 + size).toString())
  const bin = file.subarray(28 + size)
  const views = new Map()
  const view = (index) => {
    if (views.has(index)) return views.get(index)
    const { byteOffset = 0, byteLength, byteStride, extensions } = gltf.bufferViews[index]
    const packed = extensions?.EXT_meshopt_compression
    const out = packed ? { bytes: new Uint8Array(packed.count * packed.byteStride), stride: packed.byteStride } : { bytes: new Uint8Array(bin.subarray(byteOffset, byteOffset + byteLength)), stride: byteStride }
    if (packed) MeshoptDecoder.decodeGltfBuffer(out.bytes, packed.count, packed.byteStride, new Uint8Array(bin.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength)), packed.mode, packed.filter)
    views.set(index, out)
    return out
  }
  const accessor = (index) => {
    const { bufferView, componentType, type, count, normalized, byteOffset = 0 } = gltf.accessors[index]
    const { bytes, stride } = view(bufferView)
    const Type = TYPES[componentType]
    const each = Type.BYTES_PER_ELEMENT
    const step = (stride ?? (type === 'SCALAR' ? 1 : 3) * each) / each
    const values = new Type(bytes.buffer, bytes.byteOffset + byteOffset, Math.floor((bytes.byteLength - byteOffset) / each))
    const unit = normalized ? LIMIT[componentType] : 1
    return { count, get: (i, k) => values[i * step + k] / unit }
  }
  return { gltf, accessor }
}

const AROUND = [0, 5, 11, 16].flatMap((far) => Array.from({ length: far ? 12 : 1 }, (_, k) => [Math.cos((k * Math.PI) / 6) * far, Math.sin((k * Math.PI) / 6) * far]))
const shores = new Map()
const ashore = (x, z) => {
  const key = Math.floor(x / 4) * 4096 + Math.floor(z / 4)
  let near = shores.get(key)
  if (near === undefined) shores.set(key, (near = AROUND.some(([dx, dz]) => height(x + dx, z + dz) > DEEP)))
  return near
}

const floors = new Map()
const floorOf = (column) => {
  let floor = floors.get(column)
  if (floor === undefined) floors.set(column, (floor = Math.floor(height(((column % SIDE) + 0.5) * CELL - HALF, (Math.floor(column / SIDE) + 0.5) * CELL - HALF) / CELL)))
  return floor
}

const veil = (region) => {
  const data = JSON.parse(read(`public/assets/biomes/${region}.json`).toString())
  const { gltf, accessor } = glb(region)
  const { bodies = {}, movers = [], instances = {} } = data
  const skip = new Set([...Object.keys(bodies), ...movers.flatMap(({ protos }) => protos ?? [])])
  const cover = new Map()
  const rock = new Map()
  let rocky = false
  const put = (x, y, z, area) => {
    const i = Math.floor((x + HALF) / CELL)
    const j = Math.floor((z + HALF) / CELL)
    if (i < 1 || j < 1 || i >= SIDE - 1 || j >= SIDE - 1) return
    const column = j * SIDE + i
    const level = Math.floor(y / CELL) - floorOf(column)
    if (level < LOW || level >= LEVELS) return
    const key = column * 64 + level
    cover.set(key, (cover.get(key) ?? 0) + area)
    if (rocky) rock.set(key, (rock.get(key) ?? 0) + area)
  }
  let triangles = 0
  for (const node of gltf.nodes) {
    const [kind, name, own = ''] = node.name?.split('/') ?? []
    if (node.mesh === undefined || (kind !== 'static' && kind !== 'proto') || SHEER.test(own) || (kind === 'proto' && skip.has(name))) continue
    rocky = ROCKY.test(own)
    const stands = kind === 'proto' ? (instances[name] ?? []) : [[0, 0, 0, 0, 1]]
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const position = accessor(primitive.attributes.POSITION)
      const index = accessor(primitive.indices)
      const points = new Float32Array(position.count * 3)
      for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) points[i * 3 + k] = position.get(i, k) * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0)
      for (const [x0, y0, z0, yaw = 0, size = 1] of stands) {
        const c = Math.cos(yaw) * size
        const s = Math.sin(yaw) * size
        const corner = (i) => {
          const at = index.get(i, 0) * 3
          return [x0 + points[at] * c + points[at + 2] * s, y0 + points[at + 1] * size, z0 - points[at] * s + points[at + 2] * c]
        }
        for (let i = 0; i < index.count; i += 3) {
          const [ax, ay, az] = corner(i)
          const [bx, by, bz] = corner(i + 1)
          const [cx, cy, cz] = corner(i + 2)
          const ux = bx - ax, uy = by - ay, uz = bz - az
          const vx = cx - ax, vy = cy - ay, vz = cz - az
          const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
          if (!(area > 1e-7)) continue
          triangles++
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
        }
      }
    }
  }
  const filled = new Set()
  for (const [key, area] of cover) if (area > COVER) filled.add(key)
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
  const kept = []
  for (const key of filled) {
    let near = 0
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if ((dx || dy || dz) && filled.has(step(key, dx, dy, dz))) near++
    if (near < 5 || Math.max(long(key, 1, 0), long(key, 0, 1), long(key, 1, 1), long(key, 1, -1)) < 3) continue
    if (key % 64 >= LOW + TALL) continue
    const column = Math.floor(key / 64)
    const x = ((column % SIDE) + 0.5) * CELL - HALF
    const z = (Math.floor(column / SIDE) + 0.5) * CELL - HALF
    if (ashore(x, z) && !known(x, (floorOf(column) + (key % 64) + 0.5) * CELL, z, (rock.get(key) ?? 0) > cover.get(key) / 2 ? wide : dot)) kept.push(key)
  }
  const columns = new Map()
  for (const key of kept) {
    const column = Math.floor(key / 64)
    columns.set(column, (columns.get(column) ?? 0) + 2 ** ((key % 64) - LOW))
  }
  const list = [...columns].sort((a, b) => a[0] - b[0]).map(([column, mask]) => [column, floorOf(column), mask])
  const text = packVeil(list)
  console.log(`${region}: ${triangles} triangles, ${filled.size} cells filled, ${kept.length} kept in ${list.length} columns, ${(text.length / 1024).toFixed(0)} KB`)
  return text
}

const file = new URL('src/camera/veils.json', root)
const packs = existsSync(file) ? JSON.parse(readFileSync(file).toString()) : {}
for (const region of only) packs[region] = veil(region)
if (write) {
  writeFileSync(file, `{\n${Object.keys(packs).sort().map((id) => `"${id}":${JSON.stringify(packs[id])}`).join(',\n')}\n}\n`)
  console.log(`src/camera/veils.json ${(readFileSync(file).length / 1024).toFixed(0)} KB`)
}
