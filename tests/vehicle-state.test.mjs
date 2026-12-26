import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(5)} is outside ${low}..${high}`)
const hold = (car, kmh) => ({ throttle: Math.min(1, Math.max(0, (kmh - car.speed * 3.6) * 0.15)) })

test('stands still for ten seconds without creep or jitter', async () => {
  const { vehicle, state, run } = await createRig({ size: 200, cell: 2 })
  run(1.5)
  const from = state.position.clone()
  const travel = state.wheels.map((wheel) => wheel.compression)
  let moved = 0
  let shaken = 0
  run(10, undefined, () => {
    moved = Math.max(moved, from.distanceTo(state.position))
    state.wheels.forEach((wheel, i) => void (shaken = Math.max(shaken, Math.abs(wheel.compression - travel[i]))))
  })
  within(moved, 0, 0.0002, 'metres moved')
  within(shaken, 0, 0.0005, 'suspension jitter')
  assert.ok(vehicle.body.isSleeping(), 'a parked car should cost nothing')
  assert.equal(state.speed, 0)
  assert.ok(upright(state) > 0.99999)
})

test('stays parked on a 15 degree slope with the handbrake, whichever way it points', async () => {
  const rise = Math.tan((15 * Math.PI) / 180)
  const { vehicle, state, run } = await createRig({ size: 200, cell: 2, height: (_x, z) => -z * rise })
  for (const yaw of [0, 0.8, Math.PI / 2, Math.PI]) {
    vehicle.respawn({ x: 0, z: 0, yaw })
    run(1, () => ({ handbrake: 1 }))
    const from = state.position.clone()
    run(10, () => ({ handbrake: 1 }))
    within(from.distanceTo(state.position), 0, 0.002, `yaw ${yaw}: metres moved`)
  }
})

test('holds on a hill by itself and rolls away only when asked', async () => {
  const { vehicle, state, run } = await createRig({ size: 200, cell: 2, height: (_x, z) => -z * 0.2 })
  vehicle.respawn({ x: 0, z: 0 })
  run(5)
  within(Math.abs(state.position.z), 0, 0.02, 'metres moved')
  run(3, () => ({ throttle: 0.6 }))
  assert.ok(state.position.z < -5)
})

test('kinetic energy never grows while coasting', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 20 })
  const energy = () => {
    const spin = vehicle.body.angvel()
    return 0.5 * 1650 * state.speed ** 2 + 0.5 * 2500 * spin.y ** 2
  }
  for (const pattern of [() => 0, () => 1, (time) => Math.sin(time * 4)]) {
    vehicle.respawn({ x: 0, z: 0, speed: 30 })
    run(0.2)
    let last = energy()
    run(8, (_car, time) => ({ steer: pattern(time) }), () => {
      const now = energy()
      assert.ok(now <= last + 60, `gained ${now - last} J`)
      last = now
    })
  }
})

test('the shared state follows the documented conventions', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 20 })
  vehicle.respawn({ x: 5, z: -3 })
  run(1)
  const seats = [[-0.82, -1.3], [0.82, -1.3], [-0.82, 1.3], [0.82, 1.3]]
  state.wheels.forEach((wheel, i) => {
    within(wheel.center.x - 5 - seats[i][0], -0.01, 0.01, `wheel ${i} x`)
    within(wheel.center.z + 3 - seats[i][1], -0.01, 0.01, `wheel ${i} z`)
    within(wheel.center.y, 0.41, 0.43, `wheel ${i} height`)
    within(wheel.contactPoint.y, -0.01, 0.01, `wheel ${i} contact`)
    within(wheel.compression, 0.35, 0.6, `wheel ${i} compression`)
    assert.ok(wheel.contact && wheel.slip === 0 && wheel.surface === 'asphalt')
  })
  within(state.position.y, -0.01, 0.01, 'origin height')
  const spun = state.wheels[2].spin
  const from = state.position.z
  run(4, (car) => hold(car, 40))
  within((state.wheels[2].spin - spun) * 0.42, (from - state.position.z) * 0.97, (from - state.position.z) * 1.06, 'metres rolled')
  within(state.speed, 10, 12, 'metres per second')
  within(state.velocity.length() - state.speed, -1e-4, 1e-4, 'speed is the length of velocity')
  within(state.forward.z, -1, -0.999, 'forward z')
  within(state.throttle, 0, 1, 'throttle')
  within(Math.max(...state.wheels.map((wheel) => wheel.slip)), 0, 0.05, 'slip while cruising')
  run(0.5, () => ({ throttle: 1, boost: true }))
  assert.ok(state.boost && state.load > 0.5 && state.rpm > 0.2 && state.rpm <= 1)
  run(5, () => ({ brake: 1 }))
  assert.ok(state.reverse && state.speed > 1 && vehicle.speed < -1, 'speed stays positive in reverse')
})

test('the brake lights and the throttle are smoothed, not switched', async () => {
  const { state, run } = await createRig({ size: 1600, cell: 20 })
  const seen = []
  run(0.3, () => ({ throttle: 1 }), () => void seen.push(state.throttle))
  assert.ok(seen[0] > 0 && seen[0] < 0.5 && seen.at(-1) === 1)
  seen.length = 0
  run(1, () => ({ throttle: 1 }))
  run(0.3, () => ({ brake: 1 }), () => void seen.push(state.brake))
  assert.ok(seen[0] > 0 && seen[0] < 0.5 && seen.at(-1) === 1)
})

test('motion is smooth at frame rates that do not match the physics rate', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 20 })
  for (const rate of [50, 75, 144, 165]) {
    vehicle.respawn({ x: 0, z: 0, speed: 25 })
    run(0.5, (car) => hold(car, 90), undefined, 1 / rate)
    const steps = []
    let last = state.position.z
    run(0.5, (car) => hold(car, 90), () => {
      steps.push(last - state.position.z)
      last = state.position.z
    }, 1 / rate)
    const mean = steps.reduce((sum, step) => sum + step, 0) / steps.length
    within(Math.max(...steps) / mean, 1, 1.02, `${rate} fps: longest frame`)
    within(Math.min(...steps) / mean, 0.98, 1, `${rate} fps: shortest frame`)
  }
})

test('drives the same at 30, 60 and 144 frames per second', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 20 })
  const drive = (rate) => {
    vehicle.respawn({ x: 0, z: 0, speed: 10 })
    run(4, (_car, time) => ({ throttle: 1, steer: time < 2 ? 0 : 0.6 }), undefined, 1 / rate)
    return state.position.clone()
  }
  const base = drive(60)
  for (const rate of [30, 144]) within(base.distanceTo(drive(rate)), 0, 1.5, `${rate} fps ended metres away`)
})

test('respawn follows the slope, can start at speed and remembers the last safe spot', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 4, height: (x) => x * 0.2 })
  vehicle.respawn({ x: 10, z: 20, yaw: Math.PI / 2, speed: 15 })
  within(state.position.y, 1.9, 2.2, 'height')
  within(state.forward.x, -1, -0.97, 'forward x')
  within(state.forward.y, -0.21, -0.18, 'forward follows the slope')
  within(vehicle.speed, -0.001, 20, 'speed')
  within(state.speed, 14.9, 15.1, 'starting speed')
  run(2, (car) => hold(car, 54))
  within(state.speed, 12, 18, 'speed kept')
  const { x, z } = vehicle.safe
  within(Math.hypot(x - state.position.x, z - state.position.z), 0, 14, 'metres from the safe spot')
  vehicle.respawn(vehicle.safe)
  run(1, () => ({}))
  within(Math.hypot(state.position.x - x, state.position.z - z), 0, 0.05, 'metres from the safe spot after respawning')
})

test('a fresh car state starts on the ground, never under it', async () => {
  const { vehicle, state, run } = await createRig({ size: 60, cell: 2, height: () => 14 })
  within(state.position.y, 14, 14.05, 'height')
  run(1)
  within(state.position.y, 13.99, 14.01, 'height after a second')
  vehicle.respawn({ x: 2, z: 2, y: 20 })
  within(state.position.y, 20, 20.05, 'a higher deck is respected')
})

test('falling out of the world or a broken frame time brings it back, never a freeze', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 60, cell: 2 })
  vehicle.respawn({ x: 3, z: 4, yaw: 1 })
  run(2)
  vehicle.body.setTranslation({ x: 500, y: 0, z: 0 }, true)
  let lowest = 0
  run(12, () => ({}), () => void (lowest = Math.min(lowest, state.position.y)))
  assert.ok(lowest > -30, `fell to ${lowest.toFixed(0)}`)
  within(Math.hypot(state.position.x - 3, state.position.y, state.position.z - 4), 0, 0.05, 'metres from the safe spot')
  vehicle.body.setLinvel({ x: NaN, y: 0, z: 0 }, true)
  physics.update(NaN)
  physics.update(-1)
  run(1, () => ({ throttle: 1 }))
  assert.ok(state.speed > 2 && Number.isFinite(state.position.x + state.quaternion.w))
})

test('dispose leaves nothing behind', async () => {
  const { physics, vehicle, run } = await createRig({ size: 200, cell: 4 })
  run(0.2)
  const { len } = { len: physics.world.colliders.len() }
  vehicle.dispose()
  assert.ok(physics.world.colliders.len() < len)
  assert.equal(physics.world.bodies.len(), 0)
  physics.update(1 / 60)
  assert.equal(physics.world.colliders.len(), 1)
})
