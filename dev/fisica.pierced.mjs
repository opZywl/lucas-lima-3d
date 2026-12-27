import { gunzipSync } from 'node:zlib'
import { Ground } from '../src/terrain/ground.ts'
import { decodeHeights } from '../src/terrain/heights.ts'
import { read, triangles } from './fisica.glb.mjs'

const STEP = 0.2
const CELL = 6
const layout = JSON.parse(read('shared/layout.json').toString())
const HALF = layout.size / 2
const WIDE = Math.round(layout.size / STEP)

const drawnGround = () => {
  const n = layout.samples
  const heights = decodeHeights(gunzipSync(read('public/assets/terrain/relief.bin')), n, layout.height.min, layout.height.max)
  const ground = new Ground(layout, heights, [], new Uint8Array(gunzipSync(read('public/assets/terrain/floors.bin'))))
  const land = ground.visual
  return {
    solid: (x, z) => ground.height(x, z),
    drawn: (x, z) => {
      const [i, j] = [Math.floor(x + HALF), Math.floor(z + HALF)]
      const [u, v] = [x + HALF - i, z + HALF - j]
      const at = (a, b) => land[Math.min(n - 1, b) * n + Math.min(n - 1, a)]
      const [side, below] = [at(i + 1, j), at(i, j + 1)]
      return u + v <= 1 ? at(i, j) * (1 - u - v) + side * u + below * v : at(i + 1, j + 1) * (u + v - 1) + side * (1 - v) + below * (1 - u)
    }
  }
}

export const pierced = ({ region = 'caminhos', road = /^asphalt/ } = {}) => {
  const { solid, drawn } = drawnGround()
  const top = new Float32Array(WIDE * WIDE).fill(-Infinity)
  const paved = new Uint8Array(WIDE * WIDE)
  const line = (value) => Math.min(WIDE - 1, Math.max(0, Math.round((value + HALF) / STEP)))
  triangles(region, {}, (kind, _, material) => (kind === 'static' ? material : null), ([ax, ay, az, bx, by, bz, cx, cy, cz], material) => {
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    if (Math.abs(det) < 1e-9) return
    const mark = road.test(material)
    for (let j = line(Math.min(az, bz, cz)); j <= line(Math.max(az, bz, cz)); j++) {
      for (let i = line(Math.min(ax, bx, cx)); i <= line(Math.max(ax, bx, cx)); i++) {
        const [x, z] = [i * STEP - HALF, j * STEP - HALF]
        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det
        const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det
        if (u < 0 || v < 0 || u + v > 1) continue
        const y = ay + (by - ay) * u + (cy - ay) * v
        if (Math.abs(y - solid(x, z)) > 3) continue
        const at = j * WIDE + i
        if (mark) paved[at] = 1
        top[at] = Math.max(top[at], y)
      }
    }
  })
  const cells = new Map()
  let total = 0
  let bad = 0
  for (let at = 0; at < paved.length; at++) {
    if (!paved[at]) continue
    total++
    const [x, z] = [(at % WIDE) * STEP - HALF, Math.floor(at / WIDE) * STEP - HALF]
    const over = drawn(x, z) - top[at]
    if (over < 0) continue
    bad++
    const key = `${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`
    const cell = cells.get(key) ?? { x: 0, z: 0, count: 0, over: 0 }
    cells.set(key, cell)
    cell.x += x
    cell.z += z
    cell.count++
    cell.over = Math.max(cell.over, over)
  }
  const area = STEP * STEP
  const places = [...cells.values()].map(({ x, z, count, over }) => ({ x: x / count, z: z / count, area: count * area, over })).sort((a, b) => b.area - a.area)
  return { total: total * area, bad: bad * area, places }
}

if (process.argv[1]?.endsWith('fisica.pierced.mjs')) {
  const { total, bad, places } = pierced()
  for (const { x, z, area, over } of places.slice(0, 20)) console.log(`${area.toFixed(2)} m2 de terreno por cima da pista em (${x.toFixed(1)}, ${z.toFixed(1)}), ate ${(over * 100).toFixed(1)} cm`)
  console.log(`${bad.toFixed(1)} de ${total.toFixed(0)} m2 de pista, em ${places.length} lugares`)
}
