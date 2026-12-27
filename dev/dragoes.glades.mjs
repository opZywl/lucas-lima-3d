import { readFileSync, writeFileSync } from 'node:fs'
import './dragoes.hook.mjs'
const { openWorld, layout } = await import('./dragoes.world.mjs')
const { field, realm } = await openWorld()
const { lanes } = realm
const started = performance.now()
const paths = ['natal', 'serra', 'lucas', 'praia', 'costa', 'caminhos'].flatMap((region) => (JSON.parse(readFileSync(new URL(`../public/assets/biomes/${region}.json`, import.meta.url))).movers ?? []).filter(({ points }) => points).map(({ points }) => points))
const track = []
for (const points of paths) points.forEach(([ax, , az], i) => {
  const [bx, , bz] = points[(i + 1) % points.length]
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3))
  if (i === points.length - 1 && Math.hypot(bx - ax, bz - az) > 30) return
  for (let k = 0; k < n; k++) track.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
})
const busy = (x, z) => track.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 49)
const verge = (x, z) => {
  const at = lanes.locate(x, z)
  return at < 0 ? 99 : Math.abs(lanes.side(at, x, z))
}
const roads = []
const SQUARE = [[-60, -326], [-44, -326], [-27, -321], [-22, -310], [-12, -302], [0, -298], [12, -302], [22, -310], [29, -321], [44, -326], [60, -326]].map(([x, z]) => [x, field.floor(x, z), z])
for (const { points } of [...Object.values(layout.roads), { points: SQUARE }]) {
  let left = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, az] = points[i - 1]
    const [bx, by, bz] = points[i]
    const long = Math.hypot(bx - ax, bz - az)
    if (long < 1e-6) continue
    for (; left < long; left += 7) {
      const k = left / long
      roads.push([ax + (bx - ax) * k, ay + (by - ay) * k + 2.6, az + (bz - az) * k, Math.atan2(ax - bx, az - bz)])
    }
    left -= long
  }
}
const wrap = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
const sight = (a, x, y, z) => {
  const n = Math.floor(Math.hypot(x - a[0], y - a[1], z - a[2]) / 3)
  for (let i = 2; i < n - 1; i++) {
    const t = i / n
    if (field.hits(a[0] + (x - a[0]) * t, a[1] + (y - a[1]) * t, a[2] + (z - a[2]) * t, 0.3, 0.3)) return false
  }
  return true
}
const BUSH = 0.9
const found = []
for (let x = -500; x <= 500; x += 1.5) for (let z = -500; z <= 500; z += 1.5) {
  const y = field.floor(x, z)
  const tight = z < -205 || x < -190
  if (y < 0.4 || field.cover(x, z, tight ? 1.8 : 2.5) > (tight ? BUSH : 0)) continue
  let slope = 0
  for (let k = 0; k < 8; k++) slope = Math.max(slope, Math.abs(field.floor(x + Math.cos(k * 0.785) * 2.6, z + Math.sin(k * 0.785) * 2.6) - y))
  if (slope > (tight ? 1.4 : 1.1) || verge(x, z) < (tight ? 6 : 6.6) || field.hits(x, y + 4.8, z, tight ? 0.9 : 2.8, 2.2) || busy(x, z)) continue
  let views = 0
  let near = 99
  for (const road of roads) {
    const far = Math.hypot(road[0] - x, road[2] - z)
    near = Math.min(near, far)
    if (far < 17 || far > 68 || Math.abs(road[1] - y) > 16) continue
    const bearing = Math.atan2(road[0] - x, road[2] - z)
    const lean = Math.min(Math.abs(wrap(bearing - road[3])), Math.abs(wrap(bearing - road[3] - Math.PI)))
    if (lean > 0.56 || !sight(road, x, y + 1.8, z)) continue
    views++
  }
  if (views < (tight ? 1 : 2)) continue
  let room = tight ? 1.9 : 2.5
  while (room < 7 && field.cover(x, z, room + 0.5) <= (tight ? BUSH : 0)) room += 0.5
  found.push({ x, y, z, room, views, near, score: Math.min(views, 14) + room * 1.6 - slope * 2 - Math.max(0, near - 26) * 0.25 })
}
found.sort((a, b) => b.score - a.score)
const kept = []
for (const one of found) {
  const gap = one.near < 34 ? 7 : 11
  if (kept.some(({ x, z }) => (x - one.x) ** 2 + (z - one.z) ** 2 < gap * gap)) continue
  kept.push(one)
}
const regionOf = (x, z) => (z < -205 ? 'natal' : z > 205 ? 'praia' : x < -190 ? 'serra' : 'lucas')
const count = {}
for (const { x, z } of kept) count[regionOf(x, z)] = (count[regionOf(x, z)] ?? 0) + 1
const reach = {}
for (const road of roads) {
  const region = regionOf(road[0], road[2])
  const own = (reach[region] ??= [0, 0])
  own[0]++
  if (kept.some(({ x, z }) => { const far = Math.hypot(road[0] - x, road[2] - z); return far > 17 && far < 62 && Math.min(Math.abs(wrap(Math.atan2(road[0] - x, road[2] - z) - road[3])), Math.abs(wrap(Math.atan2(road[0] - x, road[2] - z) - road[3] - Math.PI))) < 0.56 })) own[1]++
}
writeFileSync(new URL('../src/wings/data/glades.json', import.meta.url), `[${kept.map(({ x, z, room }) => `[${x},${z},${+room.toFixed(1)}]`).join(',')}]\n`)
console.log('achados', found.length, 'guardados', kept.length, count, 'trechos de estrada com lugar', Object.entries(reach).map(([k, [a, b]]) => `${k} ${b}/${a}`).join(' '), ((performance.now() - started) / 1000).toFixed(1), 's')
process.exit(0)
