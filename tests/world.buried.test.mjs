import test from 'node:test'
import assert from 'node:assert/strict'
import { regionOf } from '../dev/fisica.glb.mjs'
import { REGIONS, readHeights } from '../dev/fisica.island.ts'

const DEEP = 0.9
const ROCK = /rocha|pedra|stone|rock/

test('nothing that people should see is under the ground', () => {
  const height = readHeights()
  for (const region of REGIONS) {
    const { instances = {}, loose = [], spots = [], texts = [], screens = [], movers = [] } = regionOf(region)
    const placed = [
      ...Object.entries(instances).flatMap(([name, stands]) => stands.map((at) => [name, at])),
      ...loose.map(({ proto, at }) => [proto, at]),
      ...spots.map(({ pose, at }) => [`someone who should ${pose}`, at]),
      ...texts.map(({ at }) => ['a text', at]),
      ...screens.map(({ at }) => ['a screen', at]),
      ...movers.map(({ protos = [], at }) => [protos.join(' '), at])
    ]
    assert.ok(placed.length > 20, `${region} has ${placed.length} things`)
    for (const [name, at] of placed) {
      if (!at || ROCK.test(name)) continue
      const depth = height(at[0], at[2]) - at[1]
      assert.ok(depth < DEEP, `${region}: ${name} is ${depth.toFixed(1)} m under the ground at ${at[0].toFixed(0)}, ${at[2].toFixed(0)}`)
    }
  }
})
