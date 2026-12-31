import { readdirSync } from 'node:fs'
import { regionOf, triangles } from './fisica.glb.mjs'

const CELL = 1.5
const key = (i, j, k) => (i + 512) * 1048576 + (j + 64) * 2048 + (k + 512)
const root = new URL('../public/assets/biomes/', import.meta.url)
export const PACKS = readdirSync(root).filter((n) => n.endsWith('.json') && n !== 'index.json').map((n) => n.replace('.json', ''))

export function mesh(keep, only = PACKS) {
  const tris = []
  const names = []
  const known = new Map()
  for (const region of only) {
    triangles(region, regionOf(region).instances ?? {}, (kind, name, material) => `${region}/${kind === 'proto' ? name : 'fixo'}/${material}`, (c, tag) => {
      const x = (c[0] + c[3] + c[6]) / 3
      const y = (c[1] + c[4] + c[7]) / 3
      const z = (c[2] + c[5] + c[8]) / 3
      if (!keep(x, y, z)) return
      if (!known.has(tag)) known.set(tag, names.push(tag) - 1)
      tris.push([...c, known.get(tag)])
    })
  }
  const grid = new Map()
  tris.forEach((t, n) => {
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(t[k], t[k + 3], t[k + 6]) / CELL))
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(t[k], t[k + 3], t[k + 6]) / CELL))
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      const at = key(i, j, k)
      const list = grid.get(at)
      if (list) list.push(n)
      else grid.set(at, [n])
    }
  })
  const seen = new Int32Array(tris.length)
  let turn = 0
  const ray = (o, d, far) => {
    turn++
    let best = far
    let who = -1
    const steps = Math.ceil(far / (CELL * 0.5))
    let last = null
    for (let n = 0; n <= steps; n++) {
      const t = (n / steps) * far
      if (t > best + CELL) break
      const at = key(Math.floor((o[0] + d[0] * t) / CELL), Math.floor((o[1] + d[1] * t) / CELL), Math.floor((o[2] + d[2] * t) / CELL))
      if (at === last) continue
      last = at
      const list = grid.get(at)
      if (!list) continue
      for (const i of list) {
        if (seen[i] === turn) continue
        seen[i] = turn
        const hit = strike(tris[i], o, d)
        if (hit > 0 && hit < best) {
          best = hit
          who = i
        }
      }
    }
    return who < 0 ? null : { far: best, name: names[tris[who][9]] }
  }
  const close = (p, reach) => {
    let best = reach
    let who = -1
    const r = Math.ceil(reach / CELL)
    const [i0, j0, k0] = p.map((v) => Math.floor(v / CELL))
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (let k = k0 - r; k <= k0 + r; k++) {
      for (const n of grid.get(key(i, j, k)) ?? []) {
        const d = apart(tris[n], p)
        if (d < best) {
          best = d
          who = n
        }
      }
    }
    return who < 0 ? null : { far: best, name: names[tris[who][9]] }
  }
  return { tris, names, ray, close }
}

const strike = (t, o, d) => {
  const e1x = t[3] - t[0], e1y = t[4] - t[1], e1z = t[5] - t[2]
  const e2x = t[6] - t[0], e2y = t[7] - t[1], e2z = t[8] - t[2]
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
  const det = e1x * px + e1y * py + e1z * pz
  if (Math.abs(det) < 1e-9) return -1
  const inv = 1 / det
  const sx = o[0] - t[0], sy = o[1] - t[1], sz = o[2] - t[2]
  const u = (sx * px + sy * py + sz * pz) * inv
  if (u < 0 || u > 1) return -1
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv
  if (v < 0 || u + v > 1) return -1
  return (e2x * qx + e2y * qy + e2z * qz) * inv
}

const apart = (t, p) => {
  const a = [t[0], t[1], t[2]], b = [t[3], t[4], t[5]], c = [t[6], t[7], t[8]]
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const mix = (u, v, k) => [u[0] + v[0] * k, u[1] + v[1] * k, u[2] + v[2] * k]
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a)
  const d1 = dot(ab, ap), d2 = dot(ac, ap)
  let q
  if (d1 <= 0 && d2 <= 0) q = a
  else {
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp)
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp)
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4
    if (d3 >= 0 && d4 <= d3) q = b
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) q = mix(a, ab, d1 / (d1 - d3))
    else if (d6 >= 0 && d5 <= d6) q = c
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) q = mix(a, ac, d2 / (d2 - d6))
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = mix(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)))
    else {
      const k = 1 / (va + vb + vc)
      q = [a[0] + ab[0] * vb * k + ac[0] * vc * k, a[1] + ab[1] * vb * k + ac[1] * vc * k, a[2] + ab[2] * vb * k + ac[2] * vc * k]
    }
  }
  return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
}
