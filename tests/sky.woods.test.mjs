import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { depthOf, Woods } from '../src/sky/woods.ts'

const { woods, roads, biomes } = JSON.parse(readFileSync(new URL('../shared/layout.json', import.meta.url)))

test('the dark forest is dark along its road and nowhere else', () => {
  const place = new Woods(woods)
  const at = (x, z) => (place.update(x, z), place.weight)
  const dark = roads.grove.points.filter(([x, , z]) => depthOf(woods, x, z) > 24)
  assert.ok(dark.length > 30, `${dark.length} points of the road lie deep in the forest`)
  for (const [x, , z] of dark) assert.equal(at(x, z), 1)
  for (const { center } of Object.values(biomes)) assert.equal(at(center[0], center[2]), 0)
  for (const name of ['east', 'row', 'castle', 'shore', 'haven']) for (const [x, , z] of roads[name].points) assert.equal(at(x, z), 0, `${name} ${x} ${z}`)
})

test('the darkness comes slowly, without a step', () => {
  const place = new Woods(woods)
  let last = null
  for (const [x, , z] of roads.grove.points) {
    place.update(x, z)
    if (last !== null) assert.ok(Math.abs(place.weight - last) < 0.14, `${x} ${z}: ${last} to ${place.weight}`)
    last = place.weight
  }
})
