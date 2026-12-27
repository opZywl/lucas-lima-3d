import { REGIONS } from './fisica.island.ts'
import { regionOf, triangles } from './fisica.glb.mjs'
import { readTrees } from './balao.ceiling.mjs'
import { hex } from './dragoes.raster.mjs'

const PLASTER = ['#d8a48c', '#b98fd0', '#e8d3b0', '#8f9fd8', '#c97f6a', '#7fb0a8', '#e6b45c', '#a07a62'].map((v) => hex(v))
const SURFACE = { snow: hex('#e6ecff'), ice: hex('#a8d4f4'), grass: hex('#5fb53a'), sand: hex('#f0d08a'), wetsand: hex('#c9a06a'), asphalt: hex('#4a4462'), dirt: hex('#a8734a'), mud: hex('#7a5a44'), stone: hex('#8f86a8'), wood: hex('#a8734a'), metal: hex('#888899'), water: hex('#3f9fd0') }
const LEAF = { warm: ['#e86a8f', '#f0a04a', '#8a5fd0', '#5fb53a'].map((v) => hex(v)), cold: ['#dfe8ff', '#5f8fa8', '#4a7a92'].map((v) => hex(v)) }
let trees = null

export function scenery(ground, cx, cz, radius) {
  const rows = []
  const push = (p, tone) => {
    const ux = p[3] - p[0]
    const uy = p[4] - p[1]
    const uz = p[5] - p[2]
    const vx = p[6] - p[0]
    const vy = p[7] - p[1]
    const vz = p[8] - p[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const size = Math.hypot(nx, ny, nz) || 1
    nx /= size
    ny /= size
    nz /= size
    rows.push([Float32Array.from(p), Float32Array.of(nx, ny, nz, nx, ny, nz, nx, ny, nz), tone])
  }
  for (const region of REGIONS) {
    triangles(region, regionOf(region).instances ?? {}, (kind, name) => PLASTER[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % PLASTER.length], (c, tone) => {
      if (Math.hypot(c[0] - cx, c[2] - cz) < radius) push(c, tone)
    })
  }
  const cell = Math.max(3, radius / 40)
  const h = (x, z) => ground.height(x, z)
  for (let x = cx - radius; x < cx + radius; x += cell)
    for (let z = cz - radius; z < cz + radius; z += cell) {
      if (Math.hypot(x - cx, z - cz) > radius) continue
      const y = h(x, z)
      if (y < -1) continue
      const tone = ground.snow?.(x, z) > 0.5 ? SURFACE.snow : (SURFACE[ground.surface(x, z)] ?? SURFACE.grass)
      push([x, y, z, x, h(x, z + cell), z + cell, x + cell, h(x + cell, z + cell), z + cell], tone)
      push([x, y, z, x + cell, h(x + cell, z + cell), z + cell, x + cell, h(x + cell, z), z], tone)
    }
  trees ??= readTrees()
  for (const { x, z, tall, wide, trunk } of trees) {
    if (Math.hypot(x - cx, z - cz) > radius) continue
    const y = h(x, z)
    const cold = ground.snow?.(x, z) > 0.3
    const set = cold ? LEAF.cold : LEAF.warm
    const tone = set[Math.abs(Math.round(x * 7 + z * 13)) % set.length]
    const n = 7
    const ring = (r, up) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283) * r, y + up, z + Math.sin((i / n) * 6.283) * r])
    const a = ring(cold ? wide : wide * 0.75, tall * 0.35)
    const b = ring(cold ? wide * 0.5 : wide, tall * 0.62)
    const low = ring(trunk, 0)
    const high = ring(trunk, tall * 0.4)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      push([...low[i], ...high[j], ...low[j]], hex('#5a3a4a'))
      push([...low[i], ...high[i], ...high[j]], hex('#5a3a4a'))
      push([...a[i], ...b[j], ...a[j]], tone)
      push([...a[i], ...b[i], ...b[j]], tone)
      push([...b[i], x, y + tall, z, ...b[j]], tone)
      push([...a[j], x, y + tall * 0.33, z, ...a[i]], tone)
    }
  }
  return rows
}

const ONE = new Float32Array([1, 1, 1])
export const paintScenery = (canvas, rows) => {
  for (const [p, n, tone] of rows) canvas.triangle(p, n, tone, ONE, 0)
}
