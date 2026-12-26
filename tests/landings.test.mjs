import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPilot, lanes } from '../dev/margens.pilot.mjs'

const { points } = JSON.parse(readFileSync(new URL('../public/assets/biomes/costa.json', import.meta.url), 'utf8'))
const landings = points.filter(({ name }) => name === 'landing')
const { climb, descend } = await createPilot()
const say = (seen) => `${seen.time.toFixed(0)} s, stopped ${seen.longest.toFixed(1)} s ${seen.where}, ends at ${seen.end}, trail ${seen.trail.slice(-4).join(' ')}`

test('every way out of the water in the coast pack has a lane, and every lane a way out', () => {
  assert.deepEqual(landings.map(({ id }) => id).sort(), lanes.map(({ id }) => id).sort())
  for (const { id, mouth } of lanes) {
    const { at } = landings.find((landing) => landing.id === id)
    assert.ok(Math.hypot(at[0] - mouth[0], at[2] - mouth[2]) < 3, id)
  }
})

for (const lane of lanes)
  test(`${lane.id}: the boat drives up to the road and back into the water`, () => {
    const tries = [['straight', {}], ['boost', { boost: true }], ...(lane.big ? [['from the left', { side: -30 }], ['from the right', { side: 30 }]] : [])]
    for (const [name, options] of tries) {
      const seen = climb(lane, options)
      assert.ok(seen.good, `${name}: ${say(seen)}`)
    }
    const back = descend(lane)
    assert.ok(back.good, `down: ${say(back)}`)
  })
