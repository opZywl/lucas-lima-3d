import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'

await MeshoptEncoder.ready
const root = new URL('../', import.meta.url)
const from = (name) => new URL(`blender/out/santuario/${name}`, root)
const SPAN = 164
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const snorm16 = (v) => Math.round(clamp(v, -1, 1) * 32767)
const snorm8 = (v) => Math.round(clamp(v, -1, 1) * 127)
const unorm8 = (v) => Math.round(clamp(v, 0, 1) * 255)

function open(name) {
  const table = JSON.parse(readFileSync(from(`${name}.json`)))
  const bytes = readFileSync(from(`${name}.bin`))
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  return table.groups.map((group) => {
    const fields = Object.fromEntries(group.fields.map(([key, wide, at]) => [key, { wide, list: new Float32Array(data, at, group.points * wide) }]))
    return { ...group, fields, index: new Uint32Array(data, group.index, group.tris * 3) }
  })
}

const WRITERS = {
  giant(field, i, view, at) {
    const bone = field('bone', i)
    for (let k = 0; k < 3; k++) view.setInt16(at + k * 2, snorm16(field('position', i, k) / SPAN), true)
    view.setInt16(at + 6, snorm16((bone * 256) / 32767), true)
    for (let k = 0; k < 3; k++) view.setInt8(at + 8 + k, snorm8(field('normal', i, k)))
    view.setInt8(at + 11, snorm8(field('hang', i) > 0 ? -field('hang', i) : field('swell', i)))
    for (let k = 0; k < 3; k++) view.setUint8(at + 12 + k, unorm8(Math.sqrt(field('tone', i, k))))
    view.setUint8(at + 15, unorm8(field('shade', i)))
    for (const [k, key] of ['vein', 'voice', 'amber', 'call'].entries()) view.setUint8(at + 16 + k, unorm8(field(key, i)))
  },
  hall(field, i, view, at) {
    for (let k = 0; k < 3; k++) view.setInt16(at + k * 2, snorm16(field('position', i, k) / SPAN), true)
    view.setInt16(at + 6, snorm16((field('strata', i) * 256) / 32767), true)
    for (let k = 0; k < 3; k++) view.setInt8(at + 8 + k, snorm8(field('normal', i, k)))
    view.setInt8(at + 11, snorm8(field('leaf', i) > 0 ? -Math.max(field('sway', i), 0.01) : field('strata', i) > 0 ? field('moss', i) : field('sway', i)))
    for (let k = 0; k < 3; k++) view.setUint8(at + 12 + k, unorm8(Math.sqrt(field('tone', i, k))))
    view.setUint8(at + 15, unorm8(field('shade', i)))
    for (let k = 0; k < 3; k++) view.setUint8(at + 16 + k, unorm8(Math.sqrt(field('glow', i, k) / 2)))
    view.setUint8(at + 19, unorm8(field('sun', i)))
  },
  water(field, i, view, at) {
    for (let k = 0; k < 3; k++) view.setInt16(at + k * 2, snorm16(field('position', i, k) / SPAN), true)
    view.setInt16(at + 6, snorm16((field('kind', i) * 256) / 32767), true)
    view.setInt16(at + 8, snorm16(field('flow', i, 0) / 8), true)
    view.setInt16(at + 10, snorm16(field('flow', i, 1) / 8), true)
    view.setInt16(at + 12, snorm16(field('flow', i, 2) / 32), true)
    view.setInt16(at + 14, snorm16(field('flow', i, 3)), true)
  }
}
const STRIDE = { giant: 20, hall: 20, water: 16 }

function press(groups, kind) {
  const stride = STRIDE[kind]
  const points = groups.reduce((n, g) => n + g.points, 0)
  const raw = new Uint8Array(points * stride)
  const view = new DataView(raw.buffer)
  const ranges = {}
  const lists = []
  let first = 0
  let start = 0
  for (const group of groups) {
    const field = (key, i, k = 0) => {
      const own = group.fields[key]
      return own ? own.list[i * own.wide + (own.wide > k ? k : 0)] : 0
    }
    for (let i = 0; i < group.points; i++) WRITERS[kind](field, i, view, (first + i) * stride)
    lists.push(group.index.map((v) => v + first))
    ranges[group.name] = [start, group.index.length, first, group.points]
    first += group.points
    start += group.index.length
  }
  const keys = new Map()
  const back = new Uint32Array(points)
  const kept = []
  for (let i = 0; i < points; i++) {
    const key = Buffer.from(raw.buffer, i * stride, stride).toString('latin1')
    let at = keys.get(key)
    if (at === undefined) {
      keys.set(key, (at = kept.length))
      kept.push(i)
    }
    back[i] = at
  }
  const slim = new Uint8Array(kept.length * stride)
  kept.forEach((i, at) => slim.set(raw.subarray(i * stride, (i + 1) * stride), at * stride))
  const index = new Uint32Array(start)
  let at = 0
  for (const list of lists) {
    const part = Uint32Array.from(list, (v) => back[v])
    index.set(part, at)
    at += part.length
  }
  const [remap, unique] = MeshoptEncoder.reorderMesh(index.slice(), true, false)
  let cursor = 0
  const order = new Uint32Array(kept.length).fill(0xffffffff)
  const parts = lists.map((list) => {
    const part = index.slice(cursor, cursor + list.length)
    cursor += list.length
    return part
  })
  let next = 0
  const sorted = []
  for (const part of parts) {
    const local = part.slice()
    const [move] = MeshoptEncoder.reorderMesh(local, true, true)
    const inverse = new Uint32Array(kept.length).fill(0xffffffff)
    for (let i = 0; i < move.length; i++) if (move[i] !== 0xffffffff) inverse[move[i]] = i
    const restored = Uint32Array.from(local, (v) => inverse[v])
    sorted.push(restored)
    for (const v of restored) if (order[v] === 0xffffffff) order[v] = next++
  }
  const final = new Uint8Array(next * stride)
  for (let i = 0; i < kept.length; i++) if (order[i] !== 0xffffffff) final.set(slim.subarray(i * stride, (i + 1) * stride), order[i] * stride)
  const joined = new Uint32Array(start)
  at = 0
  for (const part of sorted) {
    joined.set(Uint32Array.from(part, (v) => order[v]), at)
    at += part.length
  }
  const vertices = MeshoptEncoder.encodeVertexBuffer(final, next, stride)
  const indices = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(joined.buffer), joined.length, 4)
  return { head: { kind, stride, vertices: next, indices: joined.length, ranges: Object.fromEntries(Object.entries(ranges).map(([k, [s, n]]) => [k, [s, n]])), bytes: [vertices.length, indices.length] }, blobs: [vertices, indices] }
}

function solidsBlob(list) {
  const points = []
  const indices = []
  const table = list.map(({ shape, surface, slender, points: p, indices: q }) => {
    const row = [shape === 'mesh' ? 1 : 0, ['stone', 'wood', 'metal'].indexOf(surface), slender ? 1 : 0, p.length, q ? q.length : 0]
    for (const v of p) points.push(Math.round(v * 100))
    if (q) for (const v of q) indices.push(v)
    return row
  })
  return { table, points: Int16Array.from(points), indices: Uint16Array.from(indices) }
}

function write(name, head, blobs) {
  const text = new TextEncoder().encode(JSON.stringify(head))
  const pad = (n) => (4 - (n % 4)) % 4
  const total = 4 + text.length + pad(text.length) + blobs.reduce((n, b) => n + b.byteLength + pad(b.byteLength), 0)
  const out = new Uint8Array(total)
  new DataView(out.buffer).setUint32(0, text.length, true)
  out.set(text, 4)
  let at = 4 + text.length + pad(text.length)
  for (const blob of blobs) {
    out.set(new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength), at)
    at += blob.byteLength + pad(blob.byteLength)
  }
  const folded = gzipSync(out, { level: 9 })
  writeFileSync(new URL(`public/assets/sanctuary/${name}.bin`, root), folded)
  return folded.length
}

mkdirSync(new URL('public/assets/sanctuary/', root), { recursive: true })
const plan = JSON.parse(readFileSync(from('plan.json')))
const giant = press(open('giant'), 'giant')
const sizes = {}
sizes.giant = write('giant', { meshes: { giant: giant.head }, span: SPAN, meta: plan.meta }, giant.blobs)
const hall = press(open('hall'), 'hall')
const water = press(open('water'), 'water')
const sections = ['inside', 'outside', 'head', 'jaw'].map((key) => [key, solidsBlob(plan.solids[key])])
const solids = Object.fromEntries(sections.map(([key, s]) => [key, { table: s.table, sizes: [s.points.length, s.indices.length] }]))
sizes.hall = write('hall', { meshes: { hall: hall.head, water: water.head }, span: SPAN, solids }, [...hall.blobs, ...water.blobs, ...sections.flatMap(([, s]) => [s.points, s.indices])])
console.log(JSON.stringify({ sizes, giant: [giant.head.vertices, giant.head.ranges], hall: [hall.head.vertices, hall.head.ranges], water: [water.head.vertices, water.head.ranges], solids: Object.fromEntries(sections.map(([k, s]) => [k, [s.table.length, s.points.length / 3, s.indices.length / 3]])) }))
