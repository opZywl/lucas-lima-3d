import { createIsland, REGIONS } from './fisica.island.ts'
import { regionOf, triangles } from './fisica.glb.mjs'
import { readTrees } from './balao.ceiling.mjs'
import { layout } from './dragoes.world.mjs'
const { ground } = await createIsland({ regions: [], solids: false })
const N = 2048
const low = new Uint8Array(N * N)
const names = new Map()
const mark = (x, y, z, tag) => {
  const a = Math.floor((x + 512) * 2)
  const b = Math.floor((z + 512) * 2)
  if (a < 0 || b < 0 || a >= N || b >= N) return
  const over = y - ground.height(x, z)
  if (over > 1.1 && over < 4.6) low[b * N + a] = tag
}
for (const region of REGIONS) {
  triangles(region, regionOf(region).instances ?? {}, (kind, name) => name, (c, name) => {
    const long = Math.max(Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), Math.hypot(c[6] - c[0], c[7] - c[1], c[8] - c[2]), Math.hypot(c[6] - c[3], c[7] - c[4], c[8] - c[5]))
    const n = Math.min(120, Math.max(1, Math.ceil(long / 0.4)))
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v
      mark(c[0] * w + c[3] * u + c[6] * v, c[1] * w + c[4] * u + c[7] * v, c[2] * w + c[5] * u + c[8] * v, 1)
    }
  })
}
for (const { x, z, tall, wide, trunk } of readTrees()) {
  const y = ground.height(x, z)
  for (let r = 0; r <= wide; r += 0.4) for (let q = 0; q < 16; q++) for (let h = 1.2; h < 4.6; h += 0.8) if (r <= trunk + 0.2 || h > tall * 0.35) mark(x + Math.cos(q * 0.4) * r, y + h, z + Math.sin(q * 0.4) * r, 2)
}
for (const [name, { points, width }] of Object.entries(layout.roads)) {
  const line = []
  for (let lat = 2.5; lat <= 9; lat += 0.5) {
    let hit = [0, 0]
    let n = 0
    for (let i = 1; i < points.length - 1; i++) {
      const yaw = Math.atan2(points[i - 1][0] - points[i + 1][0], points[i - 1][2] - points[i + 1][2])
      for (const k of [-1, 1]) {
        n++
        const v = low[Math.floor((points[i][2] - Math.sin(yaw) * lat * k + 512) * 2) * N + Math.floor((points[i][0] + Math.cos(yaw) * lat * k + 512) * 2)]
        if (v) hit[v - 1]++
      }
    }
    line.push(`${lat}:${Math.round((hit[0] / n) * 100)}+${Math.round((hit[1] / n) * 100)}`)
  }
  console.log(name.padEnd(10), width, line.join(' '))
}
process.exit(0)
