import fs from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { filesOf } from '../src/biomes/near.ts'
import { decodeHeights } from '../src/terrain/heights.ts'

const layout = JSON.parse(fs.readFileSync('shared/layout.json', 'utf8'))
const side = layout.samples
const half = layout.size / 2
const FINE = 4
const wide = (side - 1) * FINE + 1
const report = process.argv.includes('--ver')

const bytes = gunzipSync(fs.readFileSync('public/assets/terrain/relief.bin'))
const heights = decodeHeights(bytes, side, layout.height.min, layout.height.max)
const ground = (x, z) => {
  const px = Math.min(side - 1.001, Math.max(0, x + half))
  const pz = Math.min(side - 1.001, Math.max(0, z + half))
  const ix = Math.floor(px)
  const iz = Math.floor(pz)
  const fx = px - ix
  const fz = pz - iz
  const at = iz * side + ix
  return (heights[at] * (1 - fx) + heights[at + 1] * fx) * (1 - fz) + (heights[at + side] * (1 - fx) + heights[at + side + 1] * fx) * fz
}

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const cover = new Float32Array(wide * wide).fill(-1e9)
const packs = JSON.parse(fs.readFileSync('public/assets/biomes/index.json', 'utf8'))
const names = (Array.isArray(packs) ? packs : (packs.biomes ?? packs.regions ?? Object.keys(packs))).map((one) => one.id ?? one)
const REACH = 0.45
const ROADS = /^asphalt/

const files = names.flatMap((id) => filesOf(id, JSON.parse(fs.readFileSync(`public/assets/biomes/${id}.json`, 'utf8')).near))

for (const id of files) {
  const doc = await io.read(`public/assets/biomes/${id}.glb`)
  let area = 0
  let above = 0
  const by = new Map()
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    let extras = null
    let name = ''
    for (let up = node; up; up = up.getParentNode()) {
      const own = up.getExtras()
      if (!extras && own.shadow !== undefined) extras = own
      const title = own.name ?? up.getName()
      if (!name && /^(static|proto)\//.test(title)) name = title
    }
    if (!name.startsWith('static/')) continue
    const m = node.getWorldMatrix()
    const what = name.split('/')[2]
    if (!extras?.floor && !ROADS.test(what)) continue
    for (const prim of mesh.listPrimitives()) {
      const position = prim.getAttribute('POSITION')
      const ids = prim.getIndices().getArray()
      const spot = [0, 0, 0]
      const points = new Float32Array(position.getCount() * 3)
      for (let i = 0; i < position.getCount(); i++) {
        position.getElement(i, spot)
        for (let k = 0; k < 3; k++) points[i * 3 + k] = m[k] * spot[0] + m[k + 4] * spot[1] + m[k + 8] * spot[2] + m[k + 12]
      }
      for (let t = 0; t < ids.length; t += 3) {
        const [a, b, c] = [ids[t] * 3, ids[t + 1] * 3, ids[t + 2] * 3]
        const [ax, ay, az, bx, by_, bz, cx, cy, cz] = [points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2], points[c], points[c + 1], points[c + 2]]
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if (Math.abs(det) < 1e-6) continue
        const x0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + half) * FINE))
        const x1 = Math.min(wide - 1, Math.floor((Math.max(ax, bx, cx) + half) * FINE))
        const z0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) + half) * FINE))
        const z1 = Math.min(wide - 1, Math.floor((Math.max(az, bz, cz) + half) * FINE))
        for (let j = z0; j <= z1; j++) {
          for (let i = x0; i <= x1; i++) {
            const x = i / FINE - half
            const z = j / FINE - half
            const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det
            const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det
            if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue
            const y = u * ay + v * by_ + (1 - u - v) * cy
            const land = ground(x, z)
            const row = by.get(what) ?? [0, 0]
            if (Math.abs(y - land) < REACH) {
              cover[j * wide + i] = Math.max(cover[j * wide + i], y - land)
              row[0]++
              area++
              if (y < land + 0.004) {
                row[1]++
                above++
              }
            }
            by.set(what, row)
          }
        }
      }
    }
  }
  if (report) {
    const cell = 1 / FINE ** 2
    console.log(id.padEnd(10), `piso ${(area * cell).toFixed(0)} m2`, `furado ${(above * cell).toFixed(1)} m2`)
    for (const [what, [all, bad]] of [...by].sort((p, q) => q[1][1] - p[1][1]).slice(0, 7)) if (all) console.log('    ', what.padEnd(18), `${(all * cell).toFixed(0)} m2`.padEnd(10), `furado ${(bad * cell).toFixed(1)} m2`)
  }
}

const marks = new Uint8Array(Math.ceil((side * side) / 8))
let count = 0
for (let z = 1; z < side - 1; z++) {
  for (let x = 1; x < side - 1; x++) {
    let inside = true
    for (let j = -FINE + 1; j < FINE && inside; j++) for (let i = -FINE + 1; i < FINE; i++) if (cover[(z * FINE + j) * wide + x * FINE + i] < -1e8) {
      inside = false
      break
    }
    if (!inside) continue
    const at = z * side + x
    marks[at >> 3] |= 1 << (at & 7)
    count++
  }
}
const packed = gzipSync(marks, { level: 9 })
if (!report) fs.writeFileSync('public/assets/terrain/floors.bin', packed)
console.log(`${count} pontos do terreno rebaixados, ${packed.length} bytes${report ? ' (so conferencia)' : ''}`)
