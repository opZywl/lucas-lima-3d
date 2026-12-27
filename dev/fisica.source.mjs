import { unpackSolid } from '../src/physics/solids.ts'
import { read, regionOf } from './fisica.glb.mjs'
import { REGIONS } from './fisica.island.ts'

const packs = JSON.parse(read('src/physics/solids.json').toString())
const spread = (points) => [0, 1, 2].map((k) => [Infinity, -Infinity].map((start, side) => points.reduce((sum, v, i) => (i % 3 === k ? (side ? Math.max(sum, v) : Math.min(sum, v)) : sum), start)))
const places = REGIONS.flatMap((region) => {
  const place = (list) => ({ at, points }, i) => ({ from: `${region} ${list}[${i}]`, at, span: points && spread(points) })
  const { rows = [] } = packs[region] ?? {}
  return [...regionOf(region).colliders.map(place('colliders')), ...rows.map((row, i) => ({ ...place(row[0] > 2 ? 'water' : 'solids')(unpackSolid(row), i) }))]
})
export const sourceOf = (at, span) => {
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
