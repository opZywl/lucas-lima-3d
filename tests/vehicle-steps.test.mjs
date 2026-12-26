import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createRig, upright } from '../dev/fisica.rig.ts'
import { PACE } from '../src/physics/pace.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const UNDER = [
  [-0.9, 0.52, -2.05],
  [0, 0.55, -2.05],
  [0.9, 0.52, -2.05],
  [0, 0.48, -1.5],
  [0.6, 0.45, -0.7],
  [-0.6, 0.45, -0.7],
  [0, 0.45, 0],
  [0, 0.45, 0.8],
  [0, 0.45, 1.4],
  [0.9, 0.5, 2],
  [-0.9, 0.5, 2]
].map((point) => new Vector3(...point))

const EDGE = -10
const PULL = 2 * 9.81 * PACE * PACE
const climbed = (speed, height) => Math.sqrt(1 - (PULL * height) / (speed * speed))
const meet = async ({ height, speed, rate = 60, aside = 0, half = 4, deep = 6, seconds = 1.6 }) => {
  const rig = await createRig({ size: 200, cell: 5 })
  const { physics, vehicle, state, events } = rig
  physics.addStatics([{ shape: 'box', at: [aside, 0, EDGE - deep], half: [half, height, deep], surface: 'stone' }])
  vehicle.respawn({ x: 0, y: 0, z: EDGE + 6 + speed * 0.35, yaw: 0, speed })
  const told = { crash: 0, high: 0, depth: 0, slowest: speed, least: 1, legs: 0, past: false }
  events.on('crash', () => told.crash++)
  const spot = new Vector3()
  rig.run(
    seconds,
    () => ({ throttle: state.speed < speed ? 1 : 0, boost: speed > 34 }),
    () => {
      for (const point of UNDER) {
        spot.copy(point).applyQuaternion(state.quaternion).add(state.position)
        if (Math.abs(spot.x - aside) < half && Math.abs(spot.z - EDGE + deep) < deep) told.depth = Math.max(told.depth, height - spot.y)
      }
      told.high = Math.max(told.high, state.position.y)
      told.least = Math.min(told.least, upright(state))
      told.legs = Math.max(told.legs, vehicle.wheels[0].stretch)
      if (state.position.z > EDGE - 5) told.slowest = Math.min(told.slowest, state.speed)
      told.past ||= state.position.z < EDGE - 4
    },
    1 / rate
  )
  return told
}

test('everything below the belly of the old car is rolled over and costs no more speed than the climb', async () => {
  for (const rate of [30, 60, 144])
    for (const speed of [14, 29, 46])
      for (const height of [0.3, 0.5, 0.65, 0.8]) {
        const name = `${height} m at ${speed} m/s and ${rate} fps`
        const { past, crash, slowest, high, least } = await meet({ height, speed, rate })
        assert.ok(past, `${name}: never got over it`)
        assert.equal(crash, 0, `${name}: crashed`)
        within(slowest / speed, climbed(speed, height) - 0.08, 1.05, `${name}: share of the speed`)
        within(high, height - 0.12, height + 0.5, `${name}: highest`)
        within(least, 0.8, 1, `${name}: upright`)
      }
})

test('an edge under one side only tips the car a little', async () => {
  for (const speed of [14, 29, 46]) {
    const { past, crash, slowest, least } = await meet({ height: 0.7, speed, aside: 2.6, half: 2.4 })
    assert.ok(past, `${speed} m/s: never got past`)
    assert.equal(crash, 0)
    within(slowest / speed, 0.85, 1.05, `${speed} m/s: share of the speed`)
    within(least, 0.85, 1, `${speed} m/s: upright`)
  }
})

test('the car lifts its body before an edge, a post or a log can cut into it', async () => {
  const things = { ledge: {}, log: { deep: 0.25 }, post: { half: 0.4, deep: 0.4 } }
  for (const [thing, size] of Object.entries(things))
    for (const speed of [7, 14, 29])
      for (const height of [0.45, 0.6, 0.75]) {
        const { depth, past } = await meet({ height, speed, ...size, seconds: 14 / speed + 0.6 })
        assert.ok(past, `${thing} of ${height} m at ${speed} m/s: never got past`)
        within(depth, 0, 0.03, `${thing} of ${height} m at ${speed} m/s: metres inside the body`)
      }
})

test('a wall is still a wall: no lift, a crash and a dead stop', async () => {
  for (const speed of [14, 22])
    for (const height of [1.1, 1.4, 4]) {
      const { past, crash, slowest, legs } = await meet({ height, speed })
      const name = `${height} m at ${speed} m/s`
      assert.ok(!past, `${name}: got over it`)
      assert.ok(crash > 0, `${name}: no crash`)
      within(slowest, 0, speed * 0.3, `${name}: slowest`)
      if (height > 1.2) assert.equal(legs, 0, `${name}: the legs moved`)
    }
})

test('the legs stay still on open ground, on a ramp and over a kerb', async () => {
  const slope = (x, z) => (z < -20 ? Math.min(6, (-20 - z) * 0.3) : 0)
  const rig = await createRig({ size: 400, cell: 2, height: slope })
  rig.physics.addStatics([{ shape: 'box', at: [0, 0, -4], half: [6, 0.15, 2], surface: 'stone' }])
  rig.vehicle.respawn({ x: 0, z: 40, yaw: 0 })
  let legs = 0
  rig.run(4, () => ({ throttle: 1 }), () => (legs = Math.max(legs, rig.vehicle.wheels[0].stretch)))
  assert.ok(rig.state.position.z < -40)
  assert.equal(legs, 0)
})

test('on its side the car rests on a deck and does not sink into it', async () => {
  const rig = await createRig({ size: 200, cell: 5 })
  const { physics, vehicle, state } = rig
  physics.addStatics([{ shape: 'box', at: [0, 1.5, 0], half: [14, 1.5, 14], surface: 'wood' }])
  vehicle.respawn({ x: 0, y: 3, z: 0 })
  const half = Math.PI / 4
  vehicle.body.setTranslation({ x: 0, y: 5, z: 0 }, true)
  vehicle.body.setRotation({ x: 0, y: 0, z: Math.sin(half), w: Math.cos(half) }, true)
  vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  const spot = new Vector3()
  let deepest = 9
  rig.run(1.2, () => ({ handbrake: 1 }), () => {
    for (const [x, y, z] of [[-0.9, 0.6, -1.9], [-0.9, 0.6, 1.9], [-0.9, 1.05, 0], [-0.9, 1.05, -1.9]]) {
      spot.set(x, y, z).applyQuaternion(state.quaternion).add(state.position)
      deepest = Math.min(deepest, spot.y - 3)
    }
  })
  within(deepest, -0.12, 1, 'metres above the deck')
})

test('a long fall onto a deck neither goes through it nor bounces back like a ball', async () => {
  for (const fall of [6, 12, 20, 40]) {
    const rig = await createRig({ size: 200, cell: 5 })
    rig.physics.addStatics([{ shape: 'box', at: [0, 1, 0], half: [30, 1, 30], surface: 'wood' }])
    rig.vehicle.respawn({ x: 0, y: 2 + fall, z: 0 })
    let low = 9
    let back = 0
    rig.run(4, undefined, () => {
      const y = rig.state.position.y - 2
      if (low < 0.05) back = Math.max(back, y)
      low = Math.min(low, y)
    })
    within(low, -0.47, 0, `${fall} m: lowest`)
    within(back, 0, 0.5, `${fall} m: bounces back`)
    within(upright(rig.state), 0.95, 1, `${fall} m: ends on its wheels`)
  }
})
