import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const degrees = (radians) => (radians * 180) / Math.PI
const heading = (state) => Math.atan2(-state.forward.x, -state.forward.z)
const road = (options) => createRig({ size: 3600, cell: 40, ...options })
const hold = (car, kmh) => ({ throttle: Math.min(1, Math.max(0, (kmh - car.speed * 3.6) * 0.15)) })

test('0 to 100 km/h takes about seven seconds, a lot less with boost', async () => {
  const { vehicle, state, run } = await road()
  const sprint = (boost) => {
    vehicle.respawn({ x: 0, z: 1600 })
    return run(15, () => ({ throttle: 1, boost }), () => state.speed * 3.6 >= 100)
  }
  within(sprint(false), 6.4, 7.6, 'seconds')
  within(sprint(true), 3.9, 5, 'boosted seconds')
})

test('top speed is about 145 km/h, 175 with boost', async () => {
  const { vehicle, state, run } = await road()
  const after = (kmh, boost) => {
    vehicle.respawn({ x: 0, z: 1700, speed: kmh / 3.6 })
    run(9, () => ({ throttle: 1, boost }))
    return state.speed * 3.6
  }
  within(after(140, false), 141, 148, 'still gaining at 140, now')
  within(after(152, false), 143, 151, 'already losing at 152, now')
  within(after(169, true), 170.5, 178, 'boost still gaining at 169, now')
  within(after(183, true), 174, 182, 'boost already losing at 183, now')
})

test('100 to 0 km/h takes about 42 metres in a straight line', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 100 / 3.6 })
  run(0.5, (car) => hold(car, 100))
  const from = state.position.z
  let grip = 0
  run(6, () => ({ brake: 1 }), () => {
    for (const wheel of state.wheels) grip = Math.max(grip, wheel.slip)
    return state.speed < 0.1
  })
  within(from - state.position.z, 38.5, 45.5, 'metres')
  within(Math.abs(state.position.x), 0, 0.3, 'sideways metres')
  within(Math.abs(degrees(heading(state))), 0, 1, 'degrees turned')
  assert.ok(grip < 0.95, `wheels locked up, slip ${grip}`)
})

test('gears go up one by one and come back down', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 1600 })
  const climbed = [state.gear]
  let highest = 0
  run(30, () => ({ throttle: 1 }), () => {
    if (state.gear !== climbed.at(-1)) climbed.push(state.gear)
    highest = Math.max(highest, state.rpm)
    return state.gear === 6
  })
  assert.deepEqual(climbed, [1, 2, 3, 4, 5, 6])
  within(highest, 0.8, 1, 'highest rpm')
  run(12, () => ({ brake: 0.6 }), () => state.speed < 1)
  assert.equal(state.gear, 1)
  run(2, () => ({}))
  within(state.rpm, 0.08, 0.16, 'idle rpm')
})

test('letting go of the throttle slows the car down gently', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 100 / 3.6 })
  run(5)
  within(state.speed * 3.6, 55, 88, 'km/h after five seconds')
})

test('holding the brake stops and then reverses, the throttle takes over again', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 50 / 3.6 })
  let turned = 0
  let stopped = 0
  run(8, () => ({ brake: 1 }), (time) => {
    if (!stopped && state.speed < 0.3) stopped = time
    if (!turned && state.reverse) turned = time
  })
  within(stopped, 0.8, 2, 'seconds to stop')
  within(turned - stopped, 0, 0.6, 'seconds before reversing')
  assert.ok(state.reverse && vehicle.speed < -5)
  within(state.speed * 3.6, 34, 48, 'reverse km/h')
  run(4, () => ({ throttle: 1 }))
  assert.ok(!state.reverse && vehicle.speed > 5)
})

test('positive steer turns right, negative turns left, in both directions', async () => {
  const { vehicle, state, run } = await road()
  for (const steer of [1, -1]) {
    vehicle.respawn({ x: 0, z: 0, speed: 10 })
    run(1.5, (car) => ({ ...hold(car, 36), steer }))
    assert.ok(state.position.x * steer > 2, `steer ${steer} went to x ${state.position.x}`)
    assert.ok(heading(state) * steer < -0.4)
    assert.ok(state.steer * steer < 0 && state.wheels[0].steer * steer < 0 && state.wheels[2].steer === 0)
    vehicle.respawn({ x: 0, z: 0 })
    run(3, () => ({ brake: 1, steer }))
    assert.ok(state.position.x * steer > 1 && state.position.z > 2, 'backs towards the side it steers to')
  }
})

test('steering bites harder at low speed and never snaps', async () => {
  const { vehicle, state, run } = await road()
  const lock = (kmh) => {
    vehicle.respawn({ x: 0, z: 0, speed: kmh / 3.6 })
    let last = 0
    let jump = 0
    let yaw = 0
    run(1.6, (car) => ({ ...hold(car, kmh), steer: 1 }), (time) => {
      jump = Math.max(jump, Math.abs(state.steer - last))
      last = state.steer
      if (time > 1.2) yaw = Math.max(yaw, Math.abs(vehicle.yawRate))
    })
    return { angle: Math.abs(degrees(state.steer)), jump: degrees(jump), yaw }
  }
  const [slow, mid, fast] = [20, 70, 140].map(lock)
  within(slow.angle, 30, 36, 'lock at 20 km/h')
  within(mid.angle, 5, 14, 'lock at 70 km/h')
  within(fast.angle, 2, 7, 'lock at 140 km/h')
  for (const { jump } of [slow, mid, fast]) within(jump, 0, 4.5, 'degrees per frame')
  within(slow.yaw, 0.7, 1.6, 'yaw rate at 20 km/h')
  within(fast.yaw, 0.12, 0.45, 'yaw rate at 140 km/h')
})

test('no steering, brake, throttle or handbrake habit flips it on flat ground', async () => {
  let surface = 'asphalt'
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 40, surface: () => surface })
  const habits = {
    lock: () => ({ throttle: 1, steer: 1 }),
    slalom: (time) => ({ throttle: 1, steer: Math.sin(time * 5) }),
    whip: (time) => ({ throttle: 1, steer: Math.sign(Math.sin(time * 9)) }),
    brakeTurn: (time) => ({ throttle: time < 1 ? 1 : 0, brake: time < 1 ? 0 : 1, steer: -1 }),
    handbrakeWhip: (time) => ({ throttle: 0.6, steer: Math.sign(Math.sin(time * 3)), handbrake: Math.sin(time * 6) > 0 }),
    boosted: (time) => ({ throttle: 1, boost: true, steer: Math.sign(Math.sin(time * 2)) })
  }
  for (surface of ['asphalt', 'grass']) {
    for (const [name, habit] of Object.entries(habits)) {
      for (const kmh of surface === 'asphalt' ? [60, 150] : [100]) {
        vehicle.respawn({ x: 0, z: 0, speed: kmh / 3.6 })
        let lowest = 1
        let lifted = 0
        run(3, (_car, time) => habit(time), () => {
          lowest = Math.min(lowest, upright(state))
          lifted += state.airborne ? 1 : 0
        })
        assert.ok(lowest > 0.97, `${name} at ${kmh} km/h on ${surface} leaned to ${lowest.toFixed(3)}`)
        assert.equal(lifted, 0, `${name} at ${kmh} km/h left the ground`)
      }
    }
  }
})

test('the handbrake starts a drift that is easy to hold and to catch', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 90 / 3.6 })
  let widest = 0
  let calm = 0
  let smoke = 0
  run(4, (_car, time) => (time < 0.75 ? { steer: 1, handbrake: 1, throttle: 0.4 } : { throttle: 0.5 }), (time) => {
    const angle = Math.abs(degrees(vehicle.drift))
    widest = Math.max(widest, angle)
    smoke = Math.max(smoke, state.wheels[2].slip, state.wheels[3].slip)
    if (angle > 4 || Math.abs(vehicle.yawRate) > 0.15) calm = time
  })
  within(widest, 22, 50, 'drift degrees')
  within(Math.abs(degrees(heading(state))), 25, 95, 'degrees turned')
  within(calm, 0.75, 2.2, 'seconds until straight again')
  within(state.speed * 3.6, 50, 95, 'km/h left')
  assert.ok(smoke > 0.5, `rear wheels should slide, slip ${smoke}`)
})

test('a long handbrake slide spins no further than the player can save', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 90 / 3.6 })
  let widest = 0
  run(1.6, () => ({ steer: -1, handbrake: 1, throttle: 0.5 }), () => void (widest = Math.max(widest, Math.abs(degrees(vehicle.drift)))))
  within(widest, 45, 100, 'drift degrees')
  run(2.5, () => ({ throttle: 0.6 }))
  within(Math.abs(degrees(vehicle.drift)), 0, 6, 'drift after recovering')
  assert.ok(vehicle.speed > 8, 'it still points forward')
  assert.ok(upright(state) > 0.99)
})
