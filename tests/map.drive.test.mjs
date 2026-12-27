import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createFeeler } from '../dev/mapa.cercas.mjs'
import { createDriver } from '../dev/mapa.piloto.mjs'
import { cellOf, isRoad, isSea } from '../src/ui/map/ways.ts'

const arrivals = JSON.parse(readFileSync(new URL('../shared/arrivals.json', import.meta.url), 'utf8'))
const spot = (id) => arrivals.find((one) => one.id === id)
const plaza = { x: 0, z: 62 }
const driver = await createDriver()

test('no way that the map plans runs into anything solid', async () => {
  const { floorOf, blocked } = await createFeeler()
  let seed = 11
  const dice = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
  const pick = () => arrivals[Math.floor(dice() * arrivals.length)]
  const hits = new Set()
  let meters = 0
  for (let i = 0; i < Number(process.env.WAYS ?? 160); i++) {
    const route = driver.plan(pick(), pick())
    const spots = route.path.map(([x, z]) => {
      const kind = driver.ways.kind(cellOf(x, z))
      return [x, floorOf(x, z, isRoad(kind), isSea(kind)), z]
    })
    for (let k = 3; k < spots.length - 2; k++) if (blocked(spots[k - 1], spots[k], 0.85, 0.75)) hits.add(`${spots[k][0].toFixed(0)}, ${spots[k][2].toFixed(0)}`)
    meters += route.length
  }
  assert.ok(meters > 60000)
  assert.deepEqual([...hits], [])
})

for (const [from, to] of [[plaza, 'sanctuary'], ['fleet', 'place tree'], ['place cave', 'place pier'], ['place pier', 'place whale'], ['place lighthouse', 'place summit'], ['ilheu', 'place letters']]) {
  test(`a driver who only follows the line gets from ${typeof from === 'string' ? from : 'the plaza'} to ${to}`, () => {
    const seen = driver.drive(typeof from === 'string' ? spot(from) : from, spot(to))
    assert.equal(seen.respawns, 0, seen.where)
    assert.ok(seen.left < 8, `${seen.left.toFixed(0)} m left at ${seen.end}`)
    assert.ok(seen.still < 2, `stood still at ${seen.where}`)
  })
}
