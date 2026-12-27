import { writeFileSync } from 'node:fs'
import { unpackSolid } from '../src/physics/solids.ts'
import { read, regionOf } from './fisica.glb.mjs'
import { GAP, haunt, roofOf, spanOf } from './fisica.haunted.mjs'
import { createIsland, REGIONS } from './fisica.island.ts'
import { createWitness } from './fisica.witness.mjs'

const flag = (name, or) => {
  const at = process.argv.indexOf(`--${name}`)
  return at < 0 ? or : process.argv[at + 1]
}
const REACH = 660
const out = flag('out', '')
const { physics } = await createIsland()
const { ground, world, R } = physics
world.colliders.forEach((collider) => collider.setEnabled(true))
world.step()
const witness = createWitness(REGIONS, ground)

const packs = JSON.parse(read('src/physics/solids.json').toString())
const spread = (points) => [0, 1, 2].map((k) => [Infinity, -Infinity].map((start, side) => points.reduce((sum, v, i) => (i % 3 === k ? (side ? Math.max(sum, v) : Math.min(sum, v)) : sum), start)))
const places = REGIONS.flatMap((region) => {
  const place = (list) => ({ at, points }, i) => ({ from: `${region} ${list}[${i}]`, at, span: points && spread(points) })
  const { rows = [] } = packs[region] ?? {}
  return [...regionOf(region).colliders.map(place('colliders')), ...rows.map((row, i) => ({ ...place(row[0] > 2 ? 'water' : 'solids')(unpackSolid(row), i) }))]
})
const sourceOf = (at, span) => {
  let best = '?'
  let least = 0.12
  for (const place of places) {
    const d = place.span ? Math.max(...place.span.flatMap((range, k) => range.map((v, side) => Math.abs(v - span[k][side])))) : Math.hypot(place.at[0] - at.x, place.at[1] - at.y, place.at[2] - at.z)
    if (d >= least) continue
    least = d
    best = place.from
  }
  return best
}

const { Cuboid, Cylinder, ConvexPolyhedron, Ball, Capsule } = R.ShapeType
const KINDS = new Set([Cuboid, Cylinder, ConvexPolyhedron, Ball, Capsule])
const found = []
let looked = 0
world.colliders.forEach((collider) => {
  if (!KINDS.has(collider.shapeType()) || collider.isSensor() || (collider.parent() && !collider.parent().isFixed())) return
  const span = spanOf(R, collider)
  if (Math.hypot(span[0][0] + span[0][1], span[2][0] + span[2][1]) / 2 > REACH) return
  looked++
  const from = sourceOf(collider.translation(), span)
  const { all, ghosts, worst, where } = haunt({ physics, witness, collider, span, adrift: from.includes('water') })
  if (ghosts) found.push({ from, span: span.map((r) => r.map((v) => +v.toFixed(1))), all, ghosts, roof: Math.round(roofOf(witness, span) * 100), worst: +worst.toFixed(2), where: where.map((v) => +v.toFixed(1)) })
})
found.sort((a, b) => b.ghosts * b.worst - a.ghosts * a.worst)
if (out) writeFileSync(out, JSON.stringify(found))
const land = found.filter(({ from }) => !from.includes('water'))
const strong = land.filter(({ all, ghosts, worst }) => ghosts > 1 && ghosts / all >= 0.12 && worst >= 0.75)
console.log(`${witness.count()} visible triangles, ${looked} still solids; more than ${GAP} m away from anything drawn: ${land.length} on land, ${strong.length} of them badly, ${found.length - land.length} at sea`)
for (const { from, span, all, ghosts, roof, worst, where } of strong.slice(0, Number(flag('top', 40)))) console.log(from.padEnd(24), `${ghosts}/${all}`.padEnd(7), `${worst} m`.padEnd(7), `roof ${roof}%`.padEnd(10), `at ${where.join(' ')}`.padEnd(26), span.map(([a, b]) => (b - a).toFixed(1)).join(' x '))
