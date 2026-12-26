import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { createRig } from '../dev/fisica.rig.ts'
import { runways } from '../src/physics/runway.ts'
import { rotationOf } from '../src/physics/shapes.ts'
import { solidsFor, stampOf, unpackSolid } from '../src/physics/solids.ts'

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const REGIONS = ['lucas', 'praia', 'natal', 'serra', 'caminhos', 'costa']
const packs = REGIONS.map((name) => JSON.parse(file(`public/assets/biomes/${name}.json`).toString()))
const made = JSON.parse(file('src/physics/solids.json').toString())
const solids = Object.values(made).flatMap(({ rows }) => rows.map(unpackSolid))

const cornersOf = (spec) => {
  const out = []
  if (spec.points) for (let i = 0; i < spec.points.length; i += 3) out.push(new Vector3(spec.points[i], spec.points[i + 1], spec.points[i + 2]))
  else {
    const turn = rotationOf(spec, new Quaternion())
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) out.push(new Vector3(x * spec.half[0], spec.half[1], z * spec.half[2]).applyQuaternion(turn).add(new Vector3(...spec.at)))
  }
  return out
}

test('every solid is a real body with some thickness, inside the island', async () => {
  assert.ok(solids.length > 300 && solids.length < 1500, `${solids.length} solids`)
  for (const [i, spec] of solids.entries()) {
    const points = cornersOf(spec)
    for (const { x, y, z } of points) assert.ok(Math.abs(x) < 520 && Math.abs(z) < 520 && y > -10 && y < 200, `solid ${i} at ${x},${y},${z}`)
    if (spec.half) assert.ok(Math.min(...spec.half) > 0.02 && Math.max(...spec.half) < 20, `box ${i} ${spec.half}`)
    else assert.ok(points.length >= 4, `hull ${i} has ${points.length} points`)
  }
  const { physics } = await createRig({ size: 100, cell: 10 })
  const before = physics.world.colliders.len()
  physics.addStatics(solids)
  assert.equal(physics.world.colliders.len() - before, solids.length, 'one collider each')
})

test('a region that changed after its solids were made goes without them, never with invisible walls', (t) => {
  const quiet = t.mock.method(console, 'warn', () => {})
  const [pack] = packs
  const region = structuredClone(pack)
  const one = { [region.id]: { stamp: stampOf(region), rows: made[region.id].rows } }
  assert.equal(solidsFor([region], one).length, one[region.id].rows.length, 'the same region keeps all of them')
  assert.equal(quiet.mock.callCount(), 0)
  assert.equal(solidsFor([{ ...region, id: 'elsewhere' }], one).length, 0, 'an unknown region has none')
  region.colliders.find(({ at }) => at).at[0] += 0.5
  assert.equal(solidsFor([region], one).length, 0, 'half a metre is enough')
  assert.equal(quiet.mock.callCount(), 1, 'and it is told')
  const old = REGIONS.filter((id, i) => made[id]?.stamp !== stampOf(packs[i]))
  if (old.length) t.diagnostic(`solids to make again: node --experimental-strip-types dev/fisica.solids.mjs ${old.join(',')} --write`)
})

test('no solid stands in the lane of a ramp', (t) => {
  t.mock.method(console, 'warn', () => {})
  const ramps = packs.flatMap(({ points }) => points.filter(({ name }) => name === 'ramp'))
  const lane = runways(ramps)
  const inside = solidsFor(packs, made).flatMap((spec, i) => {
    const corners = cornersOf(spec)
    const middle = corners.reduce((sum, corner) => sum.add(corner), new Vector3()).divideScalar(corners.length)
    return lane(middle.x, middle.z) ? [i] : []
  })
  assert.deepEqual(inside, [], 'solids in ramp lanes')
})
