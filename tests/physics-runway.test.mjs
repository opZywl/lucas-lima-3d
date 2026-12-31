import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { clearLanes, runways } from '../src/physics/runway.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const { species } = JSON.parse(read('shared/vegetation.json').toString())
const regions = JSON.parse(read('public/assets/biomes/index.json').toString()).map((name) => JSON.parse(read(`public/assets/biomes/${name}.json`).toString()))
const ramps = regions.flatMap(({ points = [] }) => points.filter(({ name }) => name === 'ramp'))
const zones = regions.flatMap(({ clear = [] }) => clear)

test('a lane runs through the ramp: short behind it, long and wider in front of it', () => {
  const inside = runways([{ at: [100, 5, 50], yaw: 0 }])
  assert.ok(inside(100, 50) && inside(100, 75) && inside(102, 40) && inside(104, 5))
  assert.ok(!inside(104, 60) && !inside(100, 85) && !inside(100, 0) && !inside(107, 10))
  assert.ok(!inside(103.2, 50) && inside(103.2, 50, 1))
  const east = runways([{ at: [0, 0, 0], yaw: -Math.PI / 2 }])
  assert.ok(east(40, 0) && !east(-40, 0) && !east(0, 40))
})

test('a clearing is a circle around its middle', () => {
  const inside = runways([], [[10, -20, 4]])
  assert.ok(inside(10, -20) && inside(13.9, -20) && !inside(14.1, -20) && inside(14.1, -20, 0.5) && !inside(-20, 10))
})

test('no tree planted on purpose stands in the lane of a ramp', () => {
  const inside = runways(ramps)
  assert.ok(ramps.length > 8, `${ramps.length} ramps`)
  const blocked = regions.flatMap(({ id, plants = {} }) =>
    Object.entries(plants)
      .filter(([name]) => species[name]?.kind === 'tree')
      .flatMap(([name, rows]) => rows.filter(([x, , z]) => inside(x, z, -1)).map(([x, , z]) => `${id} ${name} at ${x.toFixed(0)}, ${z.toFixed(0)}`))
  )
  assert.deepEqual(blocked, [])
})

test('keeping the lanes and clearings free costs few trees', () => {
  const inside = runways(ramps, zones)
  const info = JSON.parse(read('public/assets/terrain/plants.json').toString())
  let bytes = read('public/assets/terrain/plants.bin')
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes)
  const spots = []
  let at = 0
  for (const [name, count] of info.species)
    for (let i = 0; i < count; i++, at += 8) if (species[name]?.kind === 'tree') spots.push([(bytes.readUInt16LE(at) / 65535 - 0.5) * info.size, (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * info.size])
  const felled = spots.filter(([x, z]) => inside(x, z, 0.5)).length
  assert.ok(felled < spots.length * 0.03, `${felled} of ${spots.length} trees`)
})

test('trees in a lane are taken out, everything else keeps its place', () => {
  const row = (x, z) => [x, 1, z, 0.5, 1, 1]
  const placements = {
    fir_a: new Float32Array([...row(0, -10), ...row(20, -10), ...row(1, 5), ...row(-30, 3)]),
    leafy_a: new Float32Array(row(50, 50)),
    heather: new Float32Array(row(0, -10))
  }
  const kinds = { fir_a: { kind: 'tree' }, leafy_a: { kind: 'tree' }, heather: { kind: 'plant' } }
  assert.equal(clearLanes(placements, kinds, runways([{ at: [0, 0, 0], yaw: 0 }])), 2)
  assert.deepEqual([...placements.fir_a], [...row(20, -10), ...row(-30, 3)])
  assert.equal(placements.leafy_a.length, 6)
  assert.equal(placements.heather.length, 6)
})
