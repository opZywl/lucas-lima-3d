import { readFileSync, writeFileSync } from 'node:fs'

const [, , target, ...others] = process.argv
const SIZE = 420
const FLOOR = 84
const BED = [0, -5]

function open(file) {
  const bytes = readFileSync(file)
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const [points, tris] = new Uint32Array(data, 0, 2)
  const at = 8 + points * 56
  return { data, points, tris, p: new Float32Array(data, 8, points * 3), index: new Uint32Array(data, at, tris * 3), at }
}

function spots() {
  const out = []
  for (const radius of [11.4, 13.6, 15.6])
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const u = BED[0] + Math.sin(a) * radius
      const v = BED[1] + Math.cos(a) * radius
      if (v < -21.5 || Math.abs(u) > 17.2 - Math.max(0, -v - 8) * 0.35) continue
      for (const up of [1.4, 4.2, 8.5]) out.push([u, FLOOR + up, v])
    }
  for (const u of [-11, -5.5, 0, 5.5, 11]) for (const v of [8, 14, 21, 32, 48]) for (const up of [1.4, 4.4, 9]) out.push([u, FLOOR + up, v])
  for (const [u, v] of [[0, 1], [-5, -5], [5, -5], [0, -9]]) for (const up of [2.4, 6]) out.push([u, FLOOR + up, v])
  return out
}

const WAYS = [
  [[1, 0, 0], [0, 1, 0]],
  [[-1, 0, 0], [0, 1, 0]],
  [[0, 0, 1], [0, 1, 0]],
  [[0, 0, -1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1]],
  [[0, -1, 0], [0, 0, 1]]
]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

const pieces = [open(target), ...others.map(open)]
const hits = new Float64Array(pieces[0].tris)
const depth = new Float32Array(SIZE * SIZE)
const owner = new Int32Array(SIZE * SIZE)
const NEAR = 0.3

function fill(a, b, c, id) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  if (area >= -1e-9) return
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5))
  const x1 = Math.min(SIZE - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))
  const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5))
  const y1 = Math.min(SIZE - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const wa = ((b[0] - x - 0.5) * (c[1] - y - 0.5) - (c[0] - x - 0.5) * (b[1] - y - 0.5)) / area
      const wb = ((c[0] - x - 0.5) * (a[1] - y - 0.5) - (a[0] - x - 0.5) * (c[1] - y - 0.5)) / area
      const wc = 1 - wa - wb
      if (wa < 0 || wb < 0 || wc < 0) continue
      const near = wa * a[2] + wb * b[2] + wc * c[2]
      const spot = y * SIZE + x
      if (near <= depth[spot]) continue
      depth[spot] = near
      owner[spot] = id
    }
}

function look(eye, [f, u]) {
  const r = cross(f, u)
  depth.fill(0)
  owner.fill(-1)
  const half = SIZE / 2
  pieces.forEach(({ p, index, points }, which) => {
    const seen = new Float32Array(points * 3)
    for (let i = 0; i < points; i++) {
      const [a, b, c] = [p[i * 3] - eye[0], p[i * 3 + 1] - eye[1], p[i * 3 + 2] - eye[2]]
      seen[i * 3] = a * r[0] + b * r[1] + c * r[2]
      seen[i * 3 + 1] = a * u[0] + b * u[1] + c * u[2]
      seen[i * 3 + 2] = a * f[0] + b * f[1] + c * f[2]
    }
    for (let i = 0; i < index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => seen.subarray(index[i + k] * 3, index[i + k] * 3 + 3))
      if (corners.every((c) => c[2] < NEAR)) continue
      let ring = corners
      if (corners.some((c) => c[2] < NEAR)) {
        ring = []
        for (let k = 0; k < 3; k++) {
          const [a, b] = [corners[k], corners[(k + 1) % 3]]
          if (a[2] >= NEAR) ring.push(a)
          if (a[2] >= NEAR !== b[2] >= NEAR) {
            const t = (NEAR - a[2]) / (b[2] - a[2])
            ring.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR])
          }
        }
      }
      const flat = ring.map((c) => [half + (c[0] / c[2]) * half, half - (c[1] / c[2]) * half, 1 / c[2]])
      for (let k = 1; k + 1 < flat.length; k++) fill(flat[0], flat[k], flat[k + 1], which ? -1 : i / 3)
    }
  })
  for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) hits[owner[i]]++
}

const eyes = spots()
for (const eye of eyes) for (const way of WAYS) look(eye, way)
const { data, points, tris, index, at } = pieces[0]
const kept = []
for (let i = 0; i < tris; i++) if (hits[i] >= 3) kept.push(index[i * 3], index[i * 3 + 1], index[i * 3 + 2])
const out = new Uint8Array(at + kept.length * 4)
out.set(new Uint8Array(data, 0, at))
new Uint32Array(out.buffer, 0, 2).set([points, kept.length / 3])
new Uint32Array(out.buffer, at).set(kept)
writeFileSync(target, out)
console.log(`  vistos de ${eyes.length} lugares: ${tris} -> ${kept.length / 3}`)
