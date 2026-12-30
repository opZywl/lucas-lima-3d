import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'

await MeshoptEncoder.ready
const root = new URL('../', import.meta.url)
const from = (name) => new URL(`blender/out/lair/${name}`, root)
const SPAN = 164
const MIDDLE = 120
const STRIDE = 20
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const snorm16 = (v) => Math.round(clamp(v, -1, 1) * 32767)
const snorm8 = (v) => Math.round(clamp(v, -1, 1) * 127)
const unorm8 = (v) => Math.round(clamp(v, 0, 1) * 255)

function open(name) {
  const bytes = readFileSync(from(`${name}.mesh`))
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const [points, tris] = new Uint32Array(data, 0, 2)
  let at = 8
  const next = (wide) => {
    const list = new Float32Array(data, at, points * wide)
    at += points * wide * 4
    return list
  }
  const [p, n, tone, shade, extra] = [next(3), next(3), next(3), next(1), next(4)]
  return { points, p, n, tone, shade, extra, index: new Uint32Array(data, at, tris * 3) }
}

function press(mesh, gate = null) {
  const { points, p, n, tone, shade, extra, index } = mesh
  const raw = new Uint8Array(points * STRIDE)
  const view = new DataView(raw.buffer)
  for (let i = 0; i < points; i++) {
    const at = i * STRIDE
    for (let k = 0; k < 3; k++) {
      view.setInt16(at + k * 2, snorm16((p[i * 3 + k] - (k === 1 ? MIDDLE : 0)) / SPAN), true)
      view.setInt8(at + 8 + k, snorm8(n[i * 3 + k]))
      view.setUint8(at + 12 + k, unorm8(Math.sqrt(Math.max(0, tone[i * 3 + k]))))
    }
    view.setUint8(at + 15, unorm8(shade[i]))
    for (let k = 0; k < 4; k++) view.setUint8(at + 16 + k, unorm8(extra[i * 4 + k]))
  }
  const own = gate === null ? index.length : index.length - gate * 3
  const list = Uint32Array.from(index)
  const main = list.slice(0, own)
  const [known, used] = MeshoptEncoder.reorderMesh(main, true, true)
  const order = new Uint32Array(points).fill(0xffffffff)
  order.set(known)
  let unique = used
  for (let i = own; i < list.length; i++) if (order[list[i]] === 0xffffffff) order[list[i]] = unique++
  for (let i = own; i < list.length; i++) list[i] = order[list[i]]
  list.set(main)
  const sorted = new Uint8Array(unique * STRIDE)
  for (let i = 0; i < points; i++) if (order[i] !== 0xffffffff) sorted.set(raw.subarray(i * STRIDE, (i + 1) * STRIDE), order[i] * STRIDE)
  const vertices = MeshoptEncoder.encodeVertexBuffer(sorted, unique, STRIDE)
  const indices = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(list.buffer), list.length, 4)
  return { head: { kind: 'hall', stride: STRIDE, vertices: unique, indices: list.length, ranges: { all: [0, list.length], ...(gate === null ? {} : { open: [0, own] }) }, bytes: [vertices.length, indices.length] }, blobs: [vertices, indices] }
}

function write(name, head, blobs) {
  const text = new TextEncoder().encode(JSON.stringify(head))
  const pad = (size) => (4 - (size % 4)) % 4
  const out = new Uint8Array(4 + text.length + pad(text.length) + blobs.reduce((sum, b) => sum + b.byteLength + pad(b.byteLength), 0))
  new DataView(out.buffer).setUint32(0, text.length, true)
  out.set(text, 4)
  let at = 4 + text.length + pad(text.length)
  for (const blob of blobs) {
    out.set(new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength), at)
    at += blob.byteLength + pad(blob.byteLength)
  }
  const folded = gzipSync(out, { level: 9 })
  writeFileSync(new URL(`public/assets/lair/${name}.bin`, root), folded)
  return folded.length
}

function harden(groups) {
  const solids = {}
  const blobs = []
  for (const [name, list] of Object.entries(groups)) {
    const points = Int16Array.from(list.flatMap((one) => one.points))
    const indices = Uint16Array.from(list.flatMap((one) => one.indices))
    solids[name] = { table: list.map((one) => [one.mesh, one.surface, one.slender, one.points.length, one.indices.length]), sizes: [points.length, indices.length] }
    blobs.push(points, indices)
  }
  return { solids, blobs }
}

mkdirSync(new URL('public/assets/lair/', root), { recursive: true })
const { solids, heights, air } = JSON.parse(readFileSync(from('solid.json')))
const steps = heights.list.map((value, i) => value - (i % heights.count ? heights.list[i - 1] : 0))
const { solids: hard, blobs: walls } = harden(solids)
const report = {}
for (const [file, names, more, tail] of [
  ['far', ['far'], { meta: { heights: { ...heights, list: steps }, air } }, []],
  ['near', ['near', 'den'], { solids: hard }, walls]
]) {
  const meshes = Object.fromEntries(names.map((name) => [name, press(open(name), name === 'near' ? 36 : null)]))
  const size = write(file, { span: SPAN, meshes: Object.fromEntries(names.map((name) => [name, meshes[name].head])), ...more }, [...names.flatMap((name) => meshes[name].blobs), ...tail])
  report[file] = [Math.round(size / 1024) + ' kB', ...names.map((name) => `${name} ${meshes[name].head.indices / 3}`)]
}
console.log(JSON.stringify(report))
