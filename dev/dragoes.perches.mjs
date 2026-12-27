import { writeFileSync } from 'node:fs'
import { createIsland, REGIONS } from './fisica.island.ts'
import { regionOf, triangles } from './fisica.glb.mjs'
import { readTrees } from './balao.ceiling.mjs'
import { assets } from './dragoes.raster.mjs'
import { Field } from '../src/wings/beasts/field.ts'

const HALF = 820
const WIDE = HALF * 2
const { ground } = await createIsland({ regions: [], solids: false })
const field = await Field.open(assets, ground)
const top = new Float32Array(WIDE * WIDE).fill(-1e3)
const flat = new Uint8Array(WIDE * WIDE)
const owner = new Uint8Array(WIDE * WIDE)
const moving = new Set()
REGIONS.forEach((region, index) => {
  const data = regionOf(region)
  triangles(region, data.instances ?? {}, (kind, name) => name, (c) => {
    const ux = c[3] - c[0]
    const uy = c[4] - c[1]
    const uz = c[5] - c[2]
    const vx = c[6] - c[0]
    const vy = c[7] - c[1]
    const vz = c[8] - c[2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const size = Math.hypot(nx, ny, nz)
    if (!size) return
    const level = Math.abs(ny) / size > 0.8
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz))
    const n = Math.min(80, Math.max(1, Math.ceil(long / 0.7)))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n
        const v = j / n
        const x = c[0] + ux * u + vx * v
        const y = c[1] + uy * u + vy * v
        const z = c[2] + uz * u + vz * v
        const a = Math.floor(x + HALF)
        const b = Math.floor(z + HALF)
        if (a < 0 || b < 0 || a >= WIDE || b >= WIDE) continue
        const at = b * WIDE + a
        if (y > top[at] + 0.02) {
          top[at] = y
          flat[at] = level ? 1 : 0
          owner[at] = index
        }
      }
  })
  for (const { at, points } of data.movers ?? []) for (const p of (points ?? [at]).map((q) => (Array.isArray(q) ? q : q?.at))) if (Array.isArray(p)) moving.add(p.map(Math.round).join())
})
for (const { x, z, tall, wide } of readTrees()) {
  const y = ground.height(x, z) + tall
  const r = Math.ceil(wide)
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) {
      const a = Math.floor(x + i + HALF)
      const b = Math.floor(z + j + HALF)
      if (a < 0 || b < 0 || a >= WIDE || b >= WIDE) continue
      const at = b * WIDE + a
      if (y > top[at]) {
        top[at] = y
        flat[at] = 0
      }
    }
}
const movers = [...moving].map((text) => text.split(',').map(Number))
const found = []
for (let b = 6; b < WIDE - 6; b++) {
  for (let a = 6; a < WIDE - 6; a++) {
    const at = b * WIDE + a
    const y = top[at]
    if (!flat[at] || y < 5) continue
    const x = a + 0.5 - HALF
    const z = b + 0.5 - HALF
    const land = Math.max(0, ground.height(x, z))
    const over = y - land
    if (over < 3.2) continue
    let fine = true
    let drop = 0
    for (let i = -4; i <= 4 && fine; i++)
      for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j)
        const other = top[at + j * WIDE + i]
        if (d <= 1.1 && Math.abs(other - y) > 0.55) fine = false
        else if (d <= 1.5 && other > y + 0.5) fine = false
        else if (d <= 3.8 && other > y + 1.1) fine = false
        if (!fine) break
        if (d > 2.5) drop += Math.min(12, Math.max(0, y - Math.max(other, land)))
      }
    if (!fine || movers.some(([mx, , mz]) => Math.hypot(mx - x, mz - z) < 9)) continue
    let best = null
    for (let q = 0; q < 16; q++) {
      const yaw = (q / 16) * Math.PI * 2
      const s = Math.sin(yaw)
      const c = Math.cos(yaw)
      let free = 0
      for (let d = 6; d <= 34; d += 4) {
        const up = 1.8 + (d - 4) * 0.34
        if (!field.hits(x + s * d, y + up, z + c * d, 3.4, 1.5)) free++
        if (!field.hits(x - s * d, y + up + 1, z - c * d, 3.4, 1.5)) free++
      }
      if (free < 13) continue
      const view = Math.max(0, ground.height(x - s * 40, z - c * 40))
      const score = free + (y - view) * 0.03
      if (!best || score > best.score) best = { yaw, score }
    }
    if (!best) continue
    const shore = Math.hypot(x, z)
    found.push({ x, y, z, yaw: best.yaw, region: REGIONS[owner[at]], score: Math.min(over, 60) * 0.5 + drop * 0.03 + (shore > 400 ? 6 : 0) })
  }
}
found.sort((p, q) => q.score - p.score)
const list = []
for (const item of found) {
  const gap = Math.hypot(item.x, item.z) > 420 ? 22 : 34
  if (list.some((other) => Math.hypot(other.x - item.x, other.z - item.z) < gap && Math.abs(other.y - item.y) < 40)) continue
  list.push(item)
  if (list.length >= 170) break
}
const count = {}
for (const { region } of list) count[region] = (count[region] ?? 0) + 1
const rows = list.map(({ x, y, z, yaw }) => [x, +y.toFixed(2), z, +yaw.toFixed(3)])
writeFileSync(new URL('../src/wings/data/perches.json', import.meta.url), `[\n${rows.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`)
console.log('candidatos', found.length, 'poleiros', list.length, count, Math.round(process.memoryUsage().rss / 1e6), 'MB')
console.log(list.slice(0, 12).map(({ x, y, z, region }) => `${region} ${x},${y.toFixed(0)},${z}`).join(' | '))
process.exit(0)
