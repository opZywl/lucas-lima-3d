import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { createCarState } from '../dev/fisica.rig.ts'
import { ringOf } from '../src/biomes/near.ts'
import { sidesOf } from '../src/physics/sides.ts'
import { bodiesOf } from '../src/physics/solids.ts'
import { Vehicle } from '../src/physics/vehicle.ts'
import { deckOver } from '../src/world/deck.ts'

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)).toString())
const roads = read('public/assets/biomes/caminhos.json')
const solids = read('src/physics/solids.json')
const FRAME = 1 / 60

const isle = async () => {
  const { physics, ground } = await createIsland({ regions: ['lucas'] })
  const pieces = sidesOf(bodiesOf(roads, solids), roads.near).map((list) => physics.addStatics(list))
  for (const handles of pieces) physics.veil(handles)
  const car = createCarState()
  return { physics, ground, pieces, car, vehicle: new Vehicle(physics, car) }
}

const middle = ({ points }) => points[points.length >> 1]

const OURS = ['west', 'ring_nw', 'ring_sw']

for (const bridge of layout.bridges.filter(({ road }) => OURS.includes(road)))
  test(`a car that got to the ${bridge.road} bridge before the bridge ends up on it and drives on`, async () => {
    const { physics, ground, pieces, car, vehicle } = await isle()
    const { points } = bridge
    const [ax, ay, az] = points[1]
    const [bx, , bz] = points[2]
    const [x, y, z] = middle(bridge)
    const yaw = Math.atan2(ax - bx, az - bz)
    assert.ok(y - ground.height(x, z) > 1, `the ${bridge.road} bridge has a gap under it`)
    vehicle.respawn({ x: ax, y: ay, z: az, yaw, speed: 14 })
    vehicle.setInput({ throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: false })
    let fell = false
    for (let i = 0; i < 240 && !fell; i++) {
      physics.update(FRAME)
      const deck = deckOver([bridge], car)
      fell = !!deck && deck.y - car.position.y > 1.2
    }
    assert.ok(fell, 'without the bridge the car falls')
    const deck = deckOver(layout.bridges, car)
    const under = { x: deck.x, y: deck.y - 0.15, z: deck.z }
    const ring = ringOf(roads.near, deck.x, deck.z)
    assert.deepEqual(pieces.map((handles) => physics.fills(handles, under)), pieces.map((_, i) => i === ring), 'only the piece with the bridge lifts the car')
    vehicle.respawn(deck)
    physics.reveal(pieces[ring], false)
    let lowest = Infinity
    const end = points.at(-1)
    let left = false
    for (let i = 0; i < 90; i++) {
      physics.update(FRAME)
      left ||= Math.hypot(car.position.x - end[0], car.position.z - end[2]) < 4
      if (!left) lowest = Math.min(lowest, car.position.y - y)
    }
    assert.ok(lowest > -1.2, `it sank ${(-lowest).toFixed(1)} m from the deck`)
    assert.ok(deckOver(layout.bridges, car) === null, 'nothing is left above the car')
    assert.ok(Math.hypot(car.position.x - deck.x, car.position.z - deck.z) > 6, 'and it goes on')
  })

test('who is on the bridge, beside it or far away stays where he is', async () => {
  const bridge = layout.bridges.find(({ road }) => road === 'west')
  const [x, y, z] = middle(bridge)
  const at = (dx, dy, dz) => ({ position: { x: x + dx, y: y + dy, z: z + dz }, forward: { x: -1, y: 0, z: 0 }, speed: 10 })
  assert.equal(deckOver([bridge], at(0, 0, 0)), null)
  assert.equal(deckOver([bridge], at(0, 4, 0)), null)
  assert.equal(deckOver([bridge], at(0, -6, bridge.width)), null)
  assert.equal(deckOver([bridge], at(90, -6, 0)), null)
  const deck = deckOver([bridge], at(0, -6, 2))
  assert.ok(Math.abs(deck.y - y) < 0.4 && Math.abs(deck.z - z) < 0.6 && deck.speed === 10)
  assert.ok(Math.abs(Math.sin(deck.yaw) - 1) < 0.1, 'still heading west')
  assert.ok(deckOver([bridge], { ...at(0, -6, 0), forward: { x: 1, y: 0, z: 0 }, speed: -3 }).speed === 0)
})
