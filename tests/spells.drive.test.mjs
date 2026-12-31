import assert from 'node:assert/strict'
import test from 'node:test'
import { dice, idle, openPilot, STEP } from '../dev/magia.pilot.mjs'
import { Charm } from '../src/spells/rules/charm.ts'

const RUNS = 50
const { vehicle, state, drive, run, touching } = await openPilot()

for (const [n, id] of ['float', 'jump', 'feather', 'turbo'].entries()) {
  test(`spells: ${id} leaves the car whole and in a safe place, ${RUNS} starts`, () => {
    const random = dice(7919 * (n + 3))
    const bad = Array.from({ length: RUNS }, () => run(id, random).bad).filter(Boolean)
    assert.deepEqual(bad, [])
  })
}

test('spells: sudo jump is three hops, about three times as high', () => {
  const flat = { x: 193, z: 5.4, yaw: -2.443 }
  const height = (charm) => {
    const floor = state.position.y
    let top = 0
    for (let t = 0; t < 2.6; t += STEP) {
      drive({ ...idle, hop: t < 0.12 ? 1 : 0 }, STEP, charm)
      top = Math.max(top, state.position.y - floor)
    }
    return top
  }
  vehicle.respawn(flat)
  drive(idle, 1)
  const plain = height(null)
  let landings = 0
  const charm = new Charm(vehicle, { landed: () => landings++ })
  charm.cast('jump')
  const high = [0, 1, 2].map(() => height(charm))
  for (const top of high) assert.ok(top > plain * 2.6 && top < plain * 3.5, `${top.toFixed(2)} m against ${plain.toFixed(2)} m`)
  assert.equal(landings, 3)
  assert.equal(charm.id, null, 'the third landing ends it')
  assert.ok(Math.abs(height(charm) - plain) < 0.4)
  charm.dispose()
})

test('spells: a new spell takes the place of the old one, a ride or a wreck ends it', () => {
  vehicle.respawn({ x: 193, z: 5.4, yaw: -2.443 })
  drive(idle, 0.5)
  const ended = []
  const charm = new Charm(vehicle, { ended: (id) => ended.push(id) })
  assert.ok(charm.cast('float'))
  drive(idle, 1.2, charm)
  assert.ok(state.position.y > 17)
  assert.ok(charm.cast('clone'))
  assert.equal(charm.id, 'clone')
  assert.equal(charm.rule, null)
  drive(idle, 1.5, charm)
  assert.ok(touching() > 2, 'the float spell let go')
  vehicle.carry({ hang: false, leave: { x: 0, y: 0, z: 0 }, carry: () => true })
  drive(idle, 0.2, charm)
  assert.equal(charm.id, null)
  assert.equal(charm.cast('turbo'), false)
  assert.ok(ended.includes('clone'))
  vehicle.carry(null)
  charm.dispose()
})
