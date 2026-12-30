import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createIsland, REGIONS } from './fisica.island.ts'
import { regionOf, triangles } from './fisica.glb.mjs'
import { clearPeak } from '../src/lair/woods.ts'
import { CELL, HALF, LAYERS, LOW_CELL, LOW_HALF, LOW_STEP, LOW_WIDE, WIDE } from '../src/wings/beasts/field.ts'
import { HOME } from '../src/wings/beasts/ilheu.ts'
import { BINS, Lanes, LOWEST, RISE, SHUT } from '../src/wings/beasts/lanes.ts'

const root = new URL('../', import.meta.url)
const start = performance.now()
const { readTrees } = await import('./balao.ceiling.mjs')
const { ground } = await createIsland({ regions: [], solids: false })
const cells = WIDE * WIDE
const planes = Array.from({ length: 5 }, () => new Uint8Array(cells))
const roof = new Uint8Array(LOW_WIDE * LOW_WIDE)
const PAD = 0.35
const { layout } = await import('./fisica.island.ts')
const lanes = new Lanes(layout.roads)
const TALL = 64
const shelf = new Uint8Array(lanes.count * BINS * TALL)
const beside = (x, y, z) => {
  const at = lanes.locate(x, z)
  if (at < 0) return
  const s = Math.sin(lanes.yaw[at])
  const c = Math.cos(lanes.yaw[at])
  if (Math.abs((x - lanes.x[at]) * s + (z - lanes.z[at]) * c) > 2.4) return
  const k = Math.floor(lanes.side(at, x, z) + BINS / 2)
  const h = Math.floor((y - lanes.y[at]) / RISE)
  if (k >= 0 && k < BINS && h >= 0 && h < TALL) shelf[(at * BINS + k) * TALL + h] = 1
}

const mark = (x, y, z) => {
  const over = y - Math.max(0, ground.height(x, z))
  if (over < 0.9) return
  const k = Math.floor(y / CELL)
  if (k >= 0 && k < LAYERS) {
    const i = Math.floor((x + HALF) / CELL)
    const j = Math.floor((z + HALF) / CELL)
    if (i >= 0 && j >= 0 && i < WIDE && j < WIDE) planes[k >> 3][j * WIDE + i] |= 1 << (k & 7)
  }
  const a = Math.floor((x + LOW_HALF) / LOW_CELL)
  const b = Math.floor((z + LOW_HALF) / LOW_CELL)
  if (a < 0 || b < 0 || a >= LOW_WIDE || b >= LOW_WIDE) return
  const at = b * LOW_WIDE + a
  roof[at] = Math.max(roof[at], Math.min(254, Math.ceil(over / LOW_STEP)))
}
const column = (x, z, radius, low, high) => {
  for (let dx = -radius; dx <= radius + 0.01; dx += 1.6) for (let dz = -radius; dz <= radius + 0.01; dz += 1.6) if (dx * dx + dz * dz <= (radius + 0.4) ** 2) for (let y = low; y < high + 1.9; y += 1.9) mark(x + dx, Math.min(y, high), z + dz)
}

const stats = {}
for (const region of REGIONS) {
  const data = regionOf(region)
  let count = 0
  triangles(region, data.instances ?? {}, (kind, name) => name, (c) => {
    count++
    const long = Math.max(Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), Math.hypot(c[6] - c[0], c[7] - c[1], c[8] - c[2]), Math.hypot(c[6] - c[3], c[7] - c[4], c[8] - c[5]))
    const near = lanes.locate((c[0] + c[3] + c[6]) / 3, (c[2] + c[5] + c[8]) / 3) >= 0 || long > 8
    const n = Math.min(near ? 160 : 80, Math.max(1, Math.ceil(long / (near ? 0.4 : 1.3))))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n
        const v = j / n
        const w = 1 - u - v
        const x = c[0] * w + c[3] * u + c[6] * v
        const y = c[1] * w + c[4] * u + c[7] * v
        const z = c[2] * w + c[5] * u + c[8] * v
        mark(x, y, z)
        if (near) beside(x, y, z)
      }
  })
  let moving = 0
  const boxes = {}
  const { gltf } = await boxesOf(region)
  for (const node of gltf.nodes) {
    const [kind, name] = node.name?.split('/') ?? []
    if (kind !== 'proto' || node.mesh === undefined) continue
    for (const { attributes } of gltf.meshes[node.mesh].primitives) {
      const { min, max } = gltf.accessors[attributes.POSITION]
      const scale = node.scale ?? [1, 1, 1]
      const shift = node.translation ?? [0, 0, 0]
      const unit = gltf.accessors[attributes.POSITION].normalized ? 32767 : 1
      const box = (boxes[name] ??= [0, Infinity, -Infinity])
      const ends = [0, 1, 2].map((k) => [min[k], max[k]].map((v) => (v / unit) * scale[k] + shift[k]))
      box[0] = Math.max(box[0], ...ends[0].map(Math.abs), ...ends[2].map(Math.abs))
      box[1] = Math.min(box[1], ...ends[1])
      box[2] = Math.max(box[2], ...ends[1])
    }
  }
  for (const { protos = [], at, points, radius = 0, height = 0, scale = 1, follow } of data.movers ?? []) {
    if (follow === 'water') continue
    const spots = points?.length ? points.map((p) => (Array.isArray(p) ? p : p.at)) : at && Math.hypot(...at) > 0.5 ? [at] : []
    for (const spot of spots) {
      if (!Array.isArray(spot) || spot.length < 3) continue
      const [x, y, z] = spot
      for (const name of protos) {
        const box = boxes[name]
        if (!box) continue
        moving++
        column(x, z, Math.min(40, radius + box[0] * scale + 1), Math.max(0, y + box[1] * scale - height), y + box[2] * scale + height)
      }
    }
  }
  stats[region] = [count, moving]
}
let trees = 0
const felled = (x, y, z, height) => clearPeak({ tree: Float32Array.of(x, y, z, 0, 1, 0) }, { tree: { kind: 'tree', height } }) > 0
for (const { x, z, tall, wide, trunk } of readTrees()) {
  const y = ground.height(x, z)
  if (felled(x, y, z, tall)) continue
  trees++
  if (lanes.locate(x, z) >= 0 || lanes.locate(x + wide, z) >= 0 || lanes.locate(x - wide, z) >= 0 || lanes.locate(x, z + wide) >= 0 || lanes.locate(x, z - wide) >= 0) {
    for (let h = 0.3; h < tall; h += 0.25) {
      const r = h < tall * 0.38 ? trunk + 0.1 : wide * 0.9
      for (let ring = 0; ring <= r + 0.01; ring += Math.max(0.2, r / 3)) for (let q = 0; q < 14; q++) beside(x + Math.cos(q * 0.449) * ring, y + h, z + Math.sin(q * 0.449) * ring)
    }
  }
  column(x, z, trunk + PAD, y + 1, y + tall * 0.5)
  column(x, z, Math.max(1, wide * 0.92), y + tall * 0.35, y + tall)
}

const KEEP_OUT = [{ x: -606, z: -40, radius: 75, high: 110 }]
for (const { x, z, radius, high } of KEEP_OUT) {
  for (let px = x - radius; px <= x + radius; px += 2) for (let pz = z - radius; pz <= z + radius; pz += 2) if (Math.hypot(px - x, pz - z) <= radius) for (let y = 1; y < high; y += 2) mark(px, y, pz)
}
const bare = process.argv.indexOf('--bare')
const isle = JSON.parse(readFileSync(new URL('public/assets/sky/ilheu.json', root), 'utf8'))
const turned = { c: Math.cos(HOME.yaw), s: Math.sin(HOME.yaw) }
const settle = (x, y, z) => bare < 0 && mark(HOME.x + HOME.shift * turned.s + x * turned.c + z * turned.s, y, HOME.z + HOME.shift * turned.c - x * turned.s + z * turned.c)
for (const { points, indices } of isle.meshes) {
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points.slice(indices[i + k] * 3, indices[i + k] * 3 + 3))
    const long = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]))
    const n = Math.max(1, Math.ceil(long / 1.6))
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) settle(...[0, 1, 2].map((k) => (a[k] * (n - u - v) + b[k] * u + c[k] * v) / n))
  }
}
for (const [x, y, z, hx, hy, hz] of isle.posts) for (let h = -hy; h <= hy; h += 1.5) for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) settle(x + sx * hx, y + h, z + sz * hz)
for (let z = -34; z >= -104; z -= 2) for (let x = -14; x <= 14; x += 2) for (let y = 1; y < 34; y += 2) settle(x, y, z)

async function boxesOf(region) {
  const file = readFileSync(new URL(`public/assets/biomes/${region}.glb`, root))
  return { gltf: JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) }
}

const lowRow = new Uint8Array(lanes.count * BINS)
const highRow = new Uint8Array(lanes.count * BINS)
const UNDER = 0.95
const OVER = 1.7
for (let i = 0; i < lanes.count * BINS; i++) {
  const at = Math.floor(i / BINS)
  const bin = i % BINS
  const own = shelf.subarray(i * TALL, (i + 1) * TALL)
  const s = Math.sin(lanes.yaw[at])
  const c = Math.cos(lanes.yaw[at])
  const lat = bin + 0.5 - BINS / 2
  const land = Math.max(0, ground.height(lanes.x[at] + c * lat, lanes.z[at] - s * lat)) - lanes.y[at]
  const rises = Math.abs(lat) > 4
  let low = SHUT
  for (let h = Math.ceil(LOWEST / RISE); h < TALL; h++) {
    let free = !rises || h * RISE - UNDER > land
    for (let k = Math.floor((h * RISE - UNDER) / RISE); k <= Math.floor((h * RISE + OVER) / RISE) && free; k++) if (k >= 0 && k < TALL && own[k]) free = false
    if (free) {
      low = h
      break
    }
  }
  lowRow[i] = low
  let high = SHUT
  if (low < SHUT) {
    for (let k = Math.floor((low * RISE + OVER) / RISE) + 1; k < TALL; k++) {
      if (!own[k]) continue
      high = Math.floor(k - OVER / RISE)
      break
    }
  }
  highRow[i] = Math.max(low, high)
}
const baseRow = new Uint8Array(lanes.count * BINS)
for (let i = 0; i < lanes.count * BINS; i++) {
  const at = Math.floor(i / BINS)
  const s = Math.sin(lanes.yaw[at])
  const c = Math.cos(lanes.yaw[at])
  const lat = (i % BINS) + 0.5 - BINS / 2
  const land = Math.max(0, ground.height(lanes.x[at] + c * lat, lanes.z[at] - s * lat)) - lanes.y[at]
  for (let h = 1; h < 14; h++) {
    if (!shelf[i * TALL + h]) continue
    const over = Math.round(((h + 1) * RISE - Math.max(0, land)) / RISE)
    if (over > 1) baseRow[i] = Math.max(baseRow[i], over)
  }
}
const raw = Buffer.concat([...planes, roof, lowRow, highRow, baseRow].map((plane) => Buffer.from(plane.buffer)))
const packed = gzipSync(raw, { level: 9 })
const aside = process.argv.indexOf('--out')
writeFileSync(aside > 0 ? process.argv[aside + 1] : bare < 0 ? new URL('public/assets/sky/zoo.air.bin', root) : process.argv[bare + 1], packed)
let full = 0
for (const plane of planes) for (const byte of plane) for (let b = byte; b; b &= b - 1) full++
lanes.low = lowRow
lanes.high = highRow
const names = Object.keys(layout.roads)
let from = 0
for (const name of names) {
  const to = lanes.last[from]
  const line = [4.7, -4.7, 0].map((lat) => {
    let free = 0
    let shut = 0
    for (let at = from; at <= to; at++) {
      const need = lanes.need(at, lat, lat ? 2.2 : 2.8)
      if (need === Infinity) shut++
      else if (need < 4) free++
    }
    return `${Math.round((free / (to - from + 1)) * 100)}% livre ${Math.round((shut / (to - from + 1)) * 100)}% fechado`
  })
  console.log(name.padEnd(11), to - from + 1, line.join(' | '))
  from = to + 1
}
console.log(stats, 'arvores', trees, 'celulas', full, 'tetos', roof.reduce((sum, v) => sum + (v > 0), 0), 'KB', Math.round(packed.length / 1024), ((performance.now() - start) / 1000).toFixed(1), 's', Math.round(process.memoryUsage().rss / 1e6), 'MB')
process.exit(0)
