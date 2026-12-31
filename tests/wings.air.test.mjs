import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/dragoes.hook.mjs'

const { createIsland, layout, REGIONS } = await import('../dev/fisica.island.ts')
const { regionOf } = await import('../dev/fisica.glb.mjs')
const { assets } = await import('../dev/dragoes.raster.mjs')
const { readTrees } = await import('../dev/balao.ceiling.mjs')
const { clearPeak } = await import('../src/lair/woods.ts')
const { Field } = await import('../src/wings/beasts/field.ts')
const { BINS, Lanes, SHUT, pack } = await import('../src/wings/beasts/lanes.ts')
const { closed, MARGIN } = await import('../src/wings/closed.ts')
const { ground } = await createIsland({ regions: [], solids: false })
const field = await Field.open(assets, ground)
const BAKE = 'run: node --experimental-strip-types --no-warnings dev/dragoes.field.mjs'

const seats = (lanes) => {
  let at = 0
  return new Map(lanes.roads.map(([name, long]) => [name, [at, (at += long)]]))
}
const rows = (lanes, name) => {
  const [from, to] = seats(lanes).get(name)
  return [lanes.low, lanes.high, lanes.base].map((all) => all.slice(from * BINS, to * BINS).join())
}

test('the flight map knows the roads, the trees and the lamps of today', () => {
  assert.deepEqual([...new Lanes(layout.roads, field.rest).strange], [], `roads that changed after the map was made, ${BAKE}`)
  const missed = (spots) => spots.filter(([x, y, z]) => !field.hits(x, y, z, 1.2)).length / spots.length
  const planted = ({ x, z, tall }) => !clearPeak({ tree: Float32Array.of(x, ground.height(x, z), z, 0, 1, 0) }, { tree: { kind: 'tree', height: tall } })
  const reached = (x, z) => !closed(x, z, -MARGIN)
  const trees = readTrees().filter(({ x, z }) => reached(x, z)).filter(planted).map(({ x, z, tall }) => [x, ground.height(x, z) + tall * 0.66, z])
  assert.ok(missed(trees) < 0.005, `${(100 * missed(trees)).toFixed(1)}% of the trees are not in the map, ${BAKE}`)
  for (const region of REGIONS) {
    const lamps = Object.entries(regionOf(region).instances ?? {}).flatMap(([name, all]) => (/^(lamp|lantern)/.test(name) ? all : [])).filter(([x, y, z]) => reached(x, z) && y - Math.max(0, ground.height(x, z)) > -0.5).map(([x, y, z]) => [x, y + 1.6, z])
    if (lamps.length > 8) assert.ok(missed(lamps) < 0.1, `${region}: ${(100 * missed(lamps)).toFixed(0)}% of the lamps are not in the map, ${BAKE}`)
  }
})

test('the safe heights over a road follow its name: a new road, a moved bend and an old file are closed, never wrong', () => {
  const now = new Lanes(layout.roads, field.rest)
  const table = pack(now)
  const turned = Object.fromEntries(Object.entries(layout.roads).reverse())
  const fresh = { width: 6, points: layout.roads.beach.points.map(([x, y, z]) => [x + 30, y, z + 9]) }
  const mixed = new Lanes({ fresh, ...turned }, table)
  assert.deepEqual([...mixed.strange], ['fresh'])
  assert.ok(mixed.low.subarray(0, seats(mixed).get('fresh')[1] * BINS).every((low) => low === SHUT))
  for (const [name] of now.roads) assert.deepEqual(rows(mixed, name), rows(now, name), name)
  const bent = structuredClone(layout.roads)
  for (const point of bent.south.points.slice(20, 30)) point[0] += 3
  const moved = new Lanes(bent, table)
  const [from, to] = seats(moved).get('south')
  assert.deepEqual([...moved.strange], ['south'])
  for (let at = from; at < to; at++) {
    const near = now.locate(moved.x[at], moved.z[at], moved.y[at])
    const same = near >= 0 && Math.hypot(now.x[near] - moved.x[at], now.z[near] - moved.z[at]) < 1
    if (!same) assert.equal(moved.need(at, 0, 2), Infinity)
  }
  assert.ok(new Lanes(layout.roads, new Uint8Array(now.count * BINS * 3).fill(10)).low.every((low) => low === SHUT))
})
