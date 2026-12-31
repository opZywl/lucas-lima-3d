import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { GROUND, OWN, PAINTS, leafTone, linear } from '../src/core/palette.ts'
import { MARGIN, swell, within } from '../src/water/meres.ts'
import { REGIONS, layout, readHeights } from './fisica.island.ts'
import { open, piecesOf, read, regionOf } from './fisica.glb.mjs'

const [mere] = layout.meres
const { level, shore } = mere
const BANK = { vesper: 90, trilhos: 70, arcano: 46, mistico: 46, caminhos: 60, costa: 40 }
const ROUGH = { vesper: 0.28, trilhos: 0.3, arcano: 0.4, mistico: 0.3, caminhos: 0.4, costa: 0.5 }
const LEAST = 1.7
const BUDGET = 17000
const TREES = 34
const STEP = 3
const LAMPS = 8
const MOON = [0.604, 0.342, 0.72]
const SPECS = JSON.parse(read('shared/materials.json'))
const SPECIES = JSON.parse(read('shared/vegetation.json')).species
const output = process.argv[2] ?? 'public/assets/water/mirror.glb'

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready])

const wet = swell(shore, MARGIN)
const edge = shore.map((spot, i) => [spot, shore[(i + 1) % shore.length]])
const away = (x, z) => {
  if (within(wet, x, z)) return 0
  let best = Infinity
  for (const [[ax, az], [bx, bz]] of edge) {
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)))
    best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z))
  }
  return best
}

const faces = []
const shade = (corners, [r, g, b], glow = 0, lamp = [0, 0, 0], open = 1) => {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = corners
  const n = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)]
  const size = Math.hypot(...n)
  if (size < 1e-6) return
  const key = Math.max(0, (n[0] * MOON[0] + n[1] * MOON[1] + n[2] * MOON[2]) / size)
  const lit = glow ? [1, 1, 1] : [[0.24, 0.85], [0.27, 0.78], [0.5, 0.55]].map(([sky, moon], k) => (sky + key * moon) * (0.35 + open * 0.65) + lamp[k])
  faces.push({ corners: Float32Array.from(corners), n: n.map((value) => value / size), dye: [r * lit[0], g * lit[1], b * lit[2]].map((value) => Math.min(1, value)), glow })
}

const dyeOf = (region, name) => {
  const { emissive, power = 0, color } = SPECS[name] ?? {}
  if (emissive && power > 0.6) return { dye: linear(emissive), glow: Math.min(1, power / 2.6) }
  return { dye: linear(OWN[region]?.[name] ?? PAINTS[name]?.[0] ?? color ?? '#a79bd0'), glow: 0 }
}

const gather = (region) => {
  const heaps = new Map()
  const { instances } = regionOf(region)
  const met = new Set()
  for (const { gltf, accessor } of piecesOf(region).map(open)) {
    for (const node of gltf.nodes) {
      const [kind, name, material = ''] = node.name?.split('/') ?? []
      if (met.has(node.name) || node.mesh === undefined || (kind !== 'static' && kind !== 'proto')) continue
      met.add(node.name)
      const stands = kind === 'proto' ? (instances[name] ?? []) : [[0, 0, 0, 0, 1]]
      const { dye, glow } = dyeOf(region, material)
      const id = `${material}|${glow}`
      const heap = heaps.get(id) ?? { dye, glow, points: [], tints: [], index: [] }
      heaps.set(id, heap)
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const position = accessor(primitive.attributes.POSITION)
        const paint = primitive.attributes.COLOR_0 !== undefined && accessor(primitive.attributes.COLOR_0)
        const index = accessor(primitive.indices)
        for (const [x, y, z, yaw = 0, size = 1] of stands) {
          if (kind === 'proto' && (away(x, z) > BANK[region] || y < level - 3)) continue
          const c = Math.cos(yaw) * size
          const s = Math.sin(yaw) * size
          const spots = new Float32Array(position.count * 3)
          for (let i = 0; i < position.count; i++) {
            const [px, py, pz] = [0, 1, 2].map((k) => position.get(i, k) * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0))
            spots.set([x + px * c + pz * s, y + py * size, z - px * s + pz * c], i * 3)
          }
          for (let i = 0; i < index.count; i += 3) {
            const three = [0, 1, 2].map((k) => index.get(i + k, 0))
            const [mx, my, mz] = [0, 1, 2].map((k) => (spots[three[0] * 3 + k] + spots[three[1] * 3 + k] + spots[three[2] * 3 + k]) / 3)
            if (my < level - 0.5 || (kind === 'static' && away(mx, mz) > BANK[region])) continue
            for (const v of three) {
              heap.index.push(heap.points.length / 3)
              heap.points.push(spots[v * 3], spots[v * 3 + 1], spots[v * 3 + 2])
              heap.tints.push(...[0, 1, 2, 3].map((k) => (paint ? paint.get(v, k) : k === 3 ? 1 : 0)))
            }
          }
        }
      }
    }
  }
  return heaps
}

const weld = ({ points, tints, index }) => {
  const ids = new Map()
  const kept = []
  const dyes = []
  const next = index.map((i) => {
    const key = [0, 1, 2].map((k) => Math.round(points[i * 3 + k] * 40)).join()
    if (!ids.has(key)) {
      ids.set(key, kept.length / 3)
      kept.push(points[i * 3], points[i * 3 + 1], points[i * 3 + 2])
      dyes.push(tints[i * 4], tints[i * 4 + 1], tints[i * 4 + 2], tints[i * 4 + 3])
    }
    return ids.get(key)
  })
  return { points: Float32Array.from(kept), tints: dyes, index: Uint32Array.from(next.filter((_, i) => { const a = i - (i % 3); return next[a] !== next[a + 1] && next[a + 1] !== next[a + 2] && next[a] !== next[a + 2] })) }
}

const family = ({ points, index }) => {
  const parent = Int32Array.from({ length: points.length / 3 }, (_, i) => i)
  const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent[root(index[i])] = root(index[i + k])
  return root
}

const big = (mesh) => {
  const root = family(mesh)
  const boxes = new Map()
  for (const v of mesh.index) {
    const box = boxes.get(root(v)) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    boxes.set(root(v), box)
    for (const k of [0, 1, 2]) {
      box[k] = Math.min(box[k], mesh.points[v * 3 + k])
      box[k + 3] = Math.max(box[k + 3], mesh.points[v * 3 + k])
    }
  }
  const size = (v) => { const box = boxes.get(root(v)); return Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]) }
  return { ...mesh, index: mesh.index.filter((_, i) => size(mesh.index[i - (i % 3)]) >= LEAST) }
}

const panes = (mesh, dye, glow, star) => {
  const { points, index } = mesh
  const root = family(mesh)
  const groups = new Map()
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v) => points.subarray(v * 3, v * 3 + 3))
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), 0, (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]
    const id = `${root(index[i])}|${Math.round(Math.atan2(n[0], n[2]) / 0.5)}`
    const group = groups.get(id) ?? { n: [0, 0], spots: [] }
    groups.set(id, group)
    group.n[0] += n[0]
    group.n[1] += n[2]
    group.spots.push(a, b, c)
  }
  for (const { n, spots } of groups.values()) {
    const size = Math.hypot(...n)
    if (size < 0.12) continue
    const [fx, fz] = [n[0] / size, n[1] / size]
    const [rx, rz] = [fz, -fx]
    const across = spots.map(([x, , z]) => x * rx + z * rz)
    const along = spots.map(([x, , z]) => x * fx + z * fz)
    const ys = spots.map(([, y]) => y)
    const [u0, u1, y0, y1, d] = [Math.min(...across), Math.max(...across), Math.min(...ys), Math.max(...ys), Math.max(...along) + 0.12]
    const at = (u, y) => [u * rx + d * fx, y, u * rz + d * fz]
    const [um, ym] = [(u0 + u1) / 2, (y0 + y1) / 2]
    const [a, b, c, e] = star ? [at(um, y0), at(u1, ym), at(um, y1), at(u0, ym)] : [at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)]
    shade([...a, ...b, ...c], dye, glow)
    shade([...a, ...c, ...e], dye, glow)
  }
}

for (const region of Object.keys(BANK).filter((id) => REGIONS.includes(id))) {
  const before = faces.length
  let total = 0
  for (const [id, heap] of gather(region)) {
    if (!heap.index.length) continue
    const whole = weld(heap)
    if (heap.glow) {
      panes(whole, heap.dye, heap.glow, id.startsWith('glow_star'))
      continue
    }
    const mesh = big(whole)
    total += mesh.index.length / 3
    if (!mesh.index.length) continue
    const [index] = MeshoptSimplifier.simplify(mesh.index, mesh.points, 3, 0, ROUGH[region], ['ErrorAbsolute', 'Sparse'])
    for (let i = 0; i < index.length; i += 3) {
      const three = [index[i], index[i + 1], index[i + 2]]
      const [lr, lg, lb, open] = [0, 1, 2, 3].map((k) => three.reduce((sum, v) => sum + mesh.tints[v * 4 + k] ** (k < 3 ? 2 : 1), 0) / 3)
      shade(three.flatMap((v) => [...mesh.points.subarray(v * 3, v * 3 + 3)]), heap.dye, 0, [lr * LAMPS, lg * LAMPS, lb * LAMPS], open)
    }
  }
  console.log(region, 'de', Math.round(total), 'para', faces.length - before)
}

const height = readHeights()
const green = GROUND.mistico.map(linear)
const rock = linear(OWN.mistico?.rock_cliff ?? PAINTS.rock_cliff[0])
const xs = shore.map(([x]) => x)
const zs = shore.map(([, z]) => z)
const land = faces.length
for (let z = Math.min(...zs) - 24; z < Math.max(...zs) + 24; z += STEP)
  for (let x = Math.min(...xs) - 24; x < Math.max(...xs) + 24; x += STEP) {
    if (away(x + STEP / 2, z + STEP / 2) > 22) continue
    const [a, b, c, d] = [[x, z], [x, z + STEP], [x + STEP, z + STEP], [x + STEP, z]].map(([px, pz]) => [px, height(px, pz), pz])
    const top = Math.max(a[1], b[1], c[1], d[1])
    if (top < level + 0.35) continue
    const steep = top - Math.min(a[1], b[1], c[1], d[1]) > STEP * 0.75
    const dye = steep ? rock : green[1]
    shade([...a, ...b, ...c], dye)
    shade([...a, ...c, ...d], dye)
  }
console.log('margem', faces.length - land)

const wood = linear('#6b4a7c')
const cone = (x, y, z, wide, tall, sides, dye) => {
  for (let i = 0; i < sides; i++) {
    const [p, q] = [i, i + 1].map((k) => (k / sides) * Math.PI * 2)
    shade([x + Math.sin(p) * wide, y, z + Math.cos(p) * wide, x + Math.sin(q) * wide, y, z + Math.cos(q) * wide, x, y + tall, z], dye)
  }
}
const ball = (x, y, z, wide, tall, dye) => {
  const rings = [[0.72, 0.16], [1, 0.5], [0.62, 0.86]]
  const sides = 6
  const spot = ([r, h], i) => [x + Math.sin((i / sides) * Math.PI * 2) * wide * r, y + tall * h, z + Math.cos((i / sides) * Math.PI * 2) * wide * r]
  for (let i = 0; i < sides; i++) {
    for (let k = 0; k < 2; k++) {
      shade([...spot(rings[k], i), ...spot(rings[k], i + 1), ...spot(rings[k + 1], i + 1)], dye)
      shade([...spot(rings[k], i), ...spot(rings[k + 1], i + 1), ...spot(rings[k + 1], i)], dye)
    }
    shade([...spot(rings[2], i), ...spot(rings[2], i + 1), x, y + tall, z], dye)
  }
}
const plant = (name, x, z, scale, dice) => {
  const { kind, height: tall, crownRadius } = SPECIES[name] ?? {}
  if (kind !== 'tree' || away(x, z) > TREES || away(x, z) === 0) return 0
  const y = height(x, z)
  if (y < level) return 0
  const tone = leafTone('mistico', name, dice, 1)
  const dye = linear(`#${tone.toString(16).padStart(6, '0')}`)
  const [high, wide] = [tall * scale, crownRadius * scale]
  if (/fir|araucaria|pine/.test(name)) for (const [from, share] of [[0.12, 1.35], [0.4, 1], [0.66, 0.66]]) cone(x, y + high * from, z, wide * share, high * (from > 0.6 ? 0.34 : 0.42), 6, dye)
  else {
    cone(x, y - 0.3, z, wide * 0.16, high * 0.6, 4, wood)
    ball(x, y + high * 0.36, z, wide * 1.05, high * 0.64, dye)
  }
  return 1
}
const grown = faces.length
const { size, species: kinds } = JSON.parse(read('public/assets/terrain/plants.json'))
const bytes = readFileSync(new URL('../public/assets/terrain/plants.bin', import.meta.url))
const record = bytes.length / kinds.reduce((sum, [, count]) => sum + count, 0)
let at = 0
let trees = 0
for (const [name, count] of kinds)
  for (let i = 0; i < count; i++, at += record) trees += plant(name, (bytes.readUInt16LE(at) / 65535 - 0.5) * size, (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * size, bytes[at + 5] / 128, ((i * 0.618034) % 1))
for (const region of Object.keys(BANK).filter((id) => REGIONS.includes(id)))
  for (const [name, rows] of Object.entries(regionOf(region).plants ?? {})) rows.forEach(([x, , z, , scale = 1], i) => (trees += plant(name, x, z, scale, (i * 0.618034) % 1)))
console.log('arvores', trees, 'triangulos', faces.length - grown)

const CELL = 0.7
const [x0, z0] = [Math.min(...wet.map(([x]) => x)), Math.min(...wet.map(([, z]) => z))]
const [nx, nz] = [Math.ceil((Math.max(...wet.map(([x]) => x)) - x0) / CELL), Math.ceil((Math.max(...wet.map(([, z]) => z)) - z0) / CELL)]
const pond = Uint8Array.from({ length: nx * nz }, (_, i) => (within(wet, x0 + ((i % nx) + 0.5) * CELL, z0 + (Math.floor(i / nx) + 0.5) * CELL) ? 1 : 0))
const middle = [x0 + (nx * CELL) / 2, z0 + (nz * CELL) / 2]
const eyes = []
for (let a = 0; a < 20; a++) {
  const angle = (a / 20) * Math.PI * 2
  const [sx, sz] = [Math.sin(angle), Math.cos(angle)]
  let rim = 0
  for (let r = 0; r < 260; r += 2) if (within(wet, middle[0] + sx * r, middle[1] + sz * r)) rim = r
  for (const [out, up] of [[-14, 3], [3, 3.4], [3, 11], [28, 7], [60, 9], [60, 28], [120, 16]]) {
    const [x, z] = [middle[0] + sx * (rim + out), middle[1] + sz * (rim + out)]
    eyes.push([x, Math.max(level + up, height(x, z) + 2.4), z])
  }
}
const many = faces.length
const seen = new Uint32Array(many)
const nearest = new Float32Array(nx * nz)
const owner = new Int32Array(nx * nz)
const soup = new Float32Array(many * 9)
const ways = new Float32Array(many * 3)
faces.forEach(({ corners, n }, f) => {
  soup.set(corners, f * 9)
  ways.set(n, f * 3)
})
const flat = new Float64Array(9)
const look = (ex, ey, ez) => {
  const h = ey - level
  nearest.fill(0)
  owner.fill(-1)
  for (let f = 0; f < many; f++) {
    const c = f * 9
    const n = f * 3
    if (ways[n] * (ex - soup[c]) + ways[n + 1] * (level - h - soup[c + 1]) + ways[n + 2] * (ez - soup[c + 2]) <= 0) continue
    for (let k = 0; k < 3; k++) {
      const t = h / (h + Math.max(0, soup[c + k * 3 + 1] - level))
      flat[k * 3] = (ex + (soup[c + k * 3] - ex) * t - x0) / CELL
      flat[k * 3 + 1] = (ez + (soup[c + k * 3 + 2] - ez) * t - z0) / CELL
      flat[k * 3 + 2] = t
    }
    const ax = flat[0], az = flat[1], bx = flat[3], bz = flat[4], cx = flat[6], cz = flat[7]
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    if (Math.abs(area) < 1e-4) continue
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
    const j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)), j1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) - 0.5))
    if (i0 > i1 || j0 > j1) continue
    const ux = (bz - cz) / area
    const vx = (cz - az) / area
    for (let j = j0; j <= j1; j++) {
      let u = ((bx - i0 - 0.5) * (cz - j - 0.5) - (bz - j - 0.5) * (cx - i0 - 0.5)) / area
      let v = ((cx - i0 - 0.5) * (az - j - 0.5) - (cz - j - 0.5) * (ax - i0 - 0.5)) / area
      for (let i = i0, at = j * nx + i0; i <= i1; i++, at++, u += ux, v += vx) {
        if (u < 0 || v < 0 || u + v > 1 || !pond[at]) continue
        const t = u * flat[2] + v * flat[5] + (1 - u - v) * flat[8]
        if (t > nearest[at]) {
          nearest[at] = t
          owner[at] = f
        }
      }
    }
  }
  for (let at = 0; at < owner.length; at++) if (owner[at] >= 0) seen[owner[at]]++
}
const began = performance.now()
for (const eye of eyes) look(...eye)
console.log('olhei de', eyes.length, 'lugares em', Math.round(performance.now() - began), 'ms;', nx, 'x', nz)
const order = faces.map((_, f) => f).filter((f) => seen[f] > 1 || (faces[f].glow && seen[f])).sort((a, b) => seen[b] - seen[a])
console.log('de', faces.length, 'faces,', order.length, 'aparecem na agua, vistas de', eyes.length, 'lugares; perde', ((order.slice(BUDGET).reduce((sum, f) => sum + seen[f], 0) / order.reduce((sum, f) => sum + seen[f], 0)) * 100).toFixed(2), '% da imagem no teto de', BUDGET)
faces.splice(0, faces.length, ...order.slice(0, BUDGET).map((f) => faces[f]))

const position = new Float32Array(faces.length * 9)
const color = new Uint8Array(faces.length * 12)
const toByte = (value) => Math.round(Math.sqrt(Math.max(0, value)) * 255)
faces.forEach(({ corners, dye, glow }, i) => {
  position.set(corners, i * 9)
  for (let k = 0; k < 3; k++) color.set([...dye.map(toByte), Math.round((1 - glow) * 255)], i * 12 + k * 4)
})
const doc = new Document()
const buffer = doc.createBuffer()
const primitive = doc.createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(position).setBuffer(buffer))
  .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(color).setNormalized(true).setBuffer(buffer))
  .setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from({ length: faces.length * 3 }, (_, i) => i)).setBuffer(buffer))
doc.createScene().addChild(doc.createNode('mirror').setMesh(doc.createMesh('mirror').addPrimitive(primitive)))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
doc.createExtension(KHRMeshQuantization).setRequired(true)
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14 }))
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
mkdirSync(output.replace(/[^/\\]*$/, ''), { recursive: true })
writeFileSync(output, await io.writeBinary(doc))
console.log(output, faces.length, 'triangulos', (statSync(output).size / 1024).toFixed(0), 'KB')
