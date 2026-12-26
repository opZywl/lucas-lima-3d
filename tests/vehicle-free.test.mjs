import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const wall = (x, z, hx, hz, height = 1.1) => ({ shape: 'box', half: [hx, height / 2, hz], at: [x, height / 2, z], surface: 'stone' })
const listen = (events, ...names) => {
  const heard = []
  for (const name of names) events.on(name, (value) => heard.push([name, value && { ...value }]))
  return heard
}
const driver = (state) => {
  let way = 1
  let idle = 0
  return () => {
    idle = state.speed > 2.5 ? 0 : idle + 1 / 60
    if (idle > 0.8) {
      way = -way
      idle = 0
    }
    return way > 0 ? { throttle: 1 } : { brake: 1 }
  }
}

test('boxed in between low walls it jumps out by itself', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 300, cell: 5 })
  physics.addStatics([wall(0, -2.9, 2, 0.3), wall(0, 2.9, 2, 0.3), wall(-1.7, 0, 0.3, 3.2), wall(1.7, 0, 0.3, 3.2)])
  const heard = listen(events, 'hop', 'respawn')
  vehicle.respawn({ x: 0, z: 0 })
  const drive = driver(state)
  const time = run(6, drive, () => Math.hypot(state.position.x, state.position.z) > 6 && upright(state) > 0.9 && state.speed > 4)
  within(time, 0, 5, 'seconds until it is out')
  assert.ok(heard.length > 0)
})

test('inside a solid block it goes back to the last place it was driving', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([{ shape: 'box', half: [9, 6, 9], at: [0, 6, -140], surface: 'stone' }])
  const heard = listen(events, 'respawn')
  vehicle.respawn({ x: 0, z: 0 })
  run(3.2, () => ({ throttle: 1 }))
  const last = state.position.z
  vehicle.body.setTranslation({ x: 0, y: 0.1, z: -140 }, true)
  vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  const time = run(5, () => ({ throttle: 1 }), () => Math.max(Math.abs(state.position.x), Math.abs(state.position.z + 140)) > 11 && state.position.y < 1)
  within(time, 0, 4, 'seconds inside')
  if (heard.length) within(Math.abs(state.position.z - last), 0, 45, 'metres from where it was driving')
  run(1, () => ({ throttle: 1 }))
  assert.ok(state.speed > 12)
})

test('pushing against a house makes it hop aside, waiting in front of it does not', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 300, cell: 5 })
  physics.addStatics([wall(0, -4, 14, 1, 8)])
  const heard = listen(events, 'hop', 'respawn')
  vehicle.respawn({ x: 0, z: 0 })
  run(4)
  run(4, () => ({ throttle: 1, handbrake: 1 }))
  assert.deepEqual(heard, [])
  const time = run(5, () => ({ throttle: 1 }), () => heard.length > 0)
  within(time, 1.2, 2.6, 'seconds of patience')
  run(0.7)
  within(upright(state), 0.95, 1, 'upright after the hop')
  assert.ok(state.position.z > -2.5)
})

test('hard driving over bumps, kerbs and jumps never calls for help', async () => {
  const bumps = (x, z) => 0.22 * Math.sin(x * 0.5) * Math.sin(z * 0.43) + 0.9 * Math.max(0, Math.sin(z * 0.045)) ** 3
  const { physics, vehicle, state, events, run } = await createRig({ size: 900, cell: 1.5, height: bumps })
  physics.addStatics(Array.from({ length: 30 }, (_, i) => ({ shape: 'box', half: [6, 0.09, 0.4], at: [(i % 3) * 4 - 4, bumps(0, 300 - i * 20) + 0.05, 300 - i * 20], surface: 'stone' })))
  const heard = listen(events, 'hop', 'respawn', 'turtle')
  for (const boost of [false, true]) {
    vehicle.respawn({ x: 0, z: 330 })
    run(boost ? 9 : 18, (_car, t) => ({ throttle: 1, boost, steer: Math.sin(t * 1.3) * 0.3, handbrake: t % 5 > 4.6 ? 1 : 0 }), () => Math.abs(state.position.x) > 400 || state.position.z < -400)
  }
  assert.deepEqual(heard, [])
})

test('with the handbrake held it lies on its roof as long as the driver likes', async () => {
  const { vehicle, state, events, run } = await createRig({ size: 200, cell: 5 })
  const heard = listen(events, 'turtle')
  vehicle.respawn({ x: 0, z: 0, y: 1.4 })
  vehicle.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
  run(11, () => ({ handbrake: 1 }))
  assert.equal(heard.length, 0)
  within(upright(state), -1, -0.9, 'still on its roof')
  run(1.6, () => ({}))
  assert.equal(heard.length, 1)
  within(heard[0][1].seconds, 10, 12, 'seconds it says it was lying there')
  within(upright(state), 0.98, 1, 'back on its wheels')
})

test('the way back leads to a free place that faces an open road', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([wall(0, -4.2, 9, 0.5, 6), wall(-4, 0, 0.5, 5, 6)])
  vehicle.respawn({ x: 0, z: 90 })
  run(2.2, () => ({ throttle: 1 }))
  vehicle.respawn({ x: 0, z: 0 })
  run(1)
  within(Math.hypot(vehicle.safe.x - state.position.x, vehicle.safe.z - state.position.z), 0, 0.2, 'metres from the last safe place')
  vehicle.respawn(vehicle.safe)
  run(0.2)
  const { x, z } = state.position
  assert.ok(Math.hypot(x, z) > 5, 'pressing R twice in the same corner must not lead back to it')
  run(1.5, () => ({ throttle: 1 }))
  assert.ok(state.speed > 15, `only ${state.speed.toFixed(1)} m/s`)
  vehicle.respawn(vehicle.safe)
  const first = state.position.clone()
  vehicle.respawn(vehicle.safe)
  assert.equal(first.distanceTo(state.position), 0)
})

test('the wrecked car is a ghost: its pieces and the crates around are left alone', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 300, cell: 5 })
  const crates = [
    [0, -2.6],
    [0, 2.9],
    [1.6, 0],
    [-1.6, 0]
  ].map(([x, z], i) => ({ id: `c${i}`, shape: 'box', half: [0.4, 0.4, 0.4], at: [x, 0.4, z], mass: 20, impact: 'wood' }))
  vehicle.respawn({ x: 0, z: 40 })
  run(0.5)
  while (!vehicle.wrecked) physics.blast({ x: 0.5, y: 0.3, z: state.position.z + 0.5 }, 7, 22), run(0.05)
  vehicle.body.setTranslation({ x: 0, y: 3, z: 0 }, true)
  vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  physics.addDynamics(crates)
  run(1.2)
  assert.ok(vehicle.wrecked)
  physics.dynamics.bodies.forEach((body, i) => within(Math.hypot(body.translation().x - crates[i].at[0], body.translation().z - crates[i].at[2]), 0, 0.02, `crate ${i} moved`))
  run(1.5)
  assert.ok(!vehicle.wrecked)
  physics.dynamics.restore?.(0)
  vehicle.respawn({ x: 0, z: 12, speed: 14 })
  run(1, () => ({ throttle: 1 }))
  assert.ok(Math.hypot(physics.dynamics.bodies[1].translation().x, physics.dynamics.bodies[1].translation().z - 2.9) > 1, 'solid again after the repair')
})

test('after a journey a wreck never sends it back to the region it came from', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 1400, cell: 10 })
  const heard = listen(events, 'wreck', 'repaired')
  vehicle.respawn({ x: -400, z: 300 })
  run(5, (_car, t) => ({ throttle: 1, steer: Math.sin(t) * 0.4 }))
  vehicle.respawn({ x: 400, z: -300 })
  run(0.3)
  for (let i = 0; i < 2; i++) physics.blast({ x: 400.6, y: 0.4, z: -300 }, 7, 22)
  run(4, () => ({}), () => heard.length > 1)
  assert.deepEqual(heard.map(([name]) => name), ['wreck', 'repaired'])
  within(Math.hypot(state.position.x - 400, state.position.z + 300), 0, 40, 'metres from the place of the wreck')
  within(upright(state), 0.98, 1, 'upright again')
})

test('a person in front holds the car for a moment, never for good', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 300, cell: 5 })
  physics.addWalkers(1)
  for (const [input, side, most] of [[{ throttle: 1 }, -1, 0.7], [{ throttle: 1, boost: true }, -1, 0.3], [{ brake: 1 }, 1, 0.7]]) {
    vehicle.respawn({ x: 0, z: 0 })
    physics.setWalker(0, 0, 0, 2.6 * side)
    run(1.2, () => ({}))
    within(Math.abs(state.position.z), 0, 0.02, 'metres while nobody touches the pedals')
    const time = run(4, () => input, () => state.position.z * side > 0.5)
    within(time, 0, most, 'seconds until it moves')
  }
  vehicle.respawn({ x: 0, z: 0, speed: 5 })
  physics.setWalker(0, 0, 0, -7)
  run(3, () => ({}))
  assert.ok(state.position.z > -5, 'rolling without pedals it stops before the person')
})
