import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { ride } from '../dev/fisica.ride.mjs'

const island = await createIsland()
const paved = Object.entries(layout.roads).filter(([, { surface }]) => surface === 'asphalt')

test('the car runs over every paved road, both ways and in three lanes, without a knock', () => {
  let metres = 0
  const met = []
  for (const [name, road] of paved)
    for (const lane of [-1, 0, 1])
      for (const back of [false, true]) {
        const run = ride(island, road, { lane, back })
        metres += run.metres
        for (const { x, y, z, lost, stuck } of run.knocks) met.push(`${name} at ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)} ${stuck ? 'stuck' : `lost ${lost.toFixed(1)} m/s`}`)
      }
  assert.ok(metres > 15000, `only ${metres.toFixed(0)} m driven`)
  assert.deepEqual(met, [])
})
