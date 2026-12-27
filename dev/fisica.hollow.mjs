import { writeFileSync } from 'node:fs'
import { regionOf, triangles } from './fisica.glb.mjs'
import { createIsland, REGIONS } from './fisica.island.ts'

const flag = (name, or) => {
  const at = process.argv.indexOf(`--${name}`)
  return at < 0 ? or : process.argv[at + 1]
}
const SOFT = new RegExp(flag('soft', 'glow|beam|shaft|shadow|water|foam|decal|leaf|leaves|cloth|flag|rope|grass|net'))
const LEAST = Number(flag('least', 0.8))
const ROWS = Number(flag('rows', 60))
const [LOW, HIGH] = [0.5, 1.3]
const STEP = 0.3
const REACH = 0.45
const LIFT = Number(flag('lift', 0.9))
const CELL = 1.5
const DOWN = { x: 0, y: -1, z: 0 }
const { physics, ground } = await createIsland()
const { world, R } = physics
world.colliders.forEach((collider) => collider.setEnabled(true))
world.step()
const isSolid = (collider) => collider.shapeType() !== R.ShapeType.HeightField && !collider.isSensor()
const born = performance.now()
const spots = new Map()
let [seen, open] = [0, 0]
const check = (x, y, z, area, tag) => {
  const land = ground.height(x, z)
  if (y < land + LOW || land < 0.4) return
  const floor = world.castRay(new R.Ray({ x, y, z }, DOWN), HIGH, false)
  if (!floor || floor.timeOfImpact < LOW) return
  if (y - floor.timeOfImpact > land + LIFT) return
  seen++
  const near = world.projectPoint({ x, y, z }, true, undefined, undefined, undefined, undefined, isSolid)
  if (near && (near.isInside || Math.hypot(near.point.x - x, near.point.y - y, near.point.z - z) < REACH)) return
  open++
  const key = `${tag}|${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`
  const spot = spots.get(key) ?? { tag, i: Math.floor(x / CELL), k: Math.floor(z / CELL), area: 0, x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] }
  spot.area += area
  for (const [axis, v] of [['x', x], ['y', y], ['z', z]]) spot[axis] = [Math.min(spot[axis][0], v), Math.max(spot[axis][1], v)]
  spots.set(key, spot)
}
for (const region of flag('regions', REGIONS.join()).split(',')) {
  const { movers = [], instances } = regionOf(region)
  const moving = new Set()
  const stands = { ...instances }
  for (const { protos, at, yaw = 0, scale = 1 } of movers) if (at) for (const name of protos ?? []) {
    stands[name] = [...(stands[name] ?? []), [at[0], at[1], at[2], yaw, scale]]
    moving.add(name)
  }
  triangles(region, stands, (kind, name, material) => (SOFT.test(material) ? null : `${region} ${kind === 'proto' ? name : 'static'}${moving.has(name) ? ' (moves)' : ''} / ${material}`), (a, tag) => {
    const ux = a[3] - a[0], uy = a[4] - a[1], uz = a[5] - a[2]
    const vx = a[6] - a[0], vy = a[7] - a[1], vz = a[8] - a[2]
    const top = Math.max(a[1], a[4], a[7])
    if (top < ground.height(a[0], a[2]) + LOW - 3) return
    const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
    const n = Math.min(120, Math.max(1, Math.ceil(longest / STEP)))
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 / (((n + 1) * (n + 2)) / 2)
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) check(a[0] + (ux * j + vx * k) / n, a[1] + (uy * j + vy * k) / n, a[2] + (uz * j + vz * k) / n, area, tag)
  })
}
const groups = []
for (const [key, spot] of spots) {
  if (spot.done) continue
  const group = { tag: spot.tag, area: 0, x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] }
  const line = [key]
  spot.done = true
  while (line.length) {
    const one = spots.get(line.pop())
    group.area += one.area
    for (const axis of ['x', 'y', 'z']) group[axis] = [Math.min(group[axis][0], one[axis][0]), Math.max(group[axis][1], one[axis][1])]
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      const next = `${one.tag}|${one.i + i}|${one.k + k}`
      const other = spots.get(next)
      if (other && !other.done) (other.done = true), line.push(next)
    }
  }
  groups.push(group)
}
groups.sort((a, b) => b.area - a.area)
const shown = groups.filter((group) => group.area >= LEAST)
const out = flag('out', '')
if (out) writeFileSync(out, JSON.stringify(shown.map(({ tag, area, x, y, z }) => ({ from: tag, area: +area.toFixed(1), span: [x, y, z].map((r) => r.map((v) => +v.toFixed(1))) }))))
for (const { tag, area, x, y, z } of shown.slice(0, ROWS)) console.log(`${area.toFixed(1)} m2 at ${((x[0] + x[1]) / 2).toFixed(1)} ${y[0].toFixed(1)} ${((z[0] + z[1]) / 2).toFixed(1)}, ${(x[1] - x[0]).toFixed(1)} x ${(z[1] - z[0]).toFixed(1)} m, ${tag}`)
console.log(`${seen} points of the drawing at bumper height, ${open} with nothing solid within ${REACH} m, ${shown.length} places over ${LEAST} m2, ${((performance.now() - born) / 1000).toFixed(0)} s`)
