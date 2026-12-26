import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const degrees = (radians) => (radians * 180) / Math.PI
const heading = (state) => Math.atan2(-state.forward.x, -state.forward.z)
const road = (options) => createRig({ size: 3600, cell: 40, ...options })
const hold = (car, kmh) => ({ throttle: Math.min(1, Math.max(0, (kmh - car.speed * 3.6) * 0.15)) })

test('it jumps off the line like the old toy car', async () => {
  const { vehicle, state, run } = await road()
  const after = (seconds, boost) => {
    vehicle.respawn({ x: 0, z: 1600 })
    run(seconds, () => ({ throttle: 1, boost }))
    return state.speed
  }
  within(after(0.25, false), 10, 12.2, 'm/s after a quarter of a second')
  within(after(0.5, false), 17, 20.7, 'm/s after half a second')
  within(after(1, false), 21.2, 25.9, 'm/s after one second')
  within(after(0.25, true), 16.7, 20.4, 'boosted m/s after a quarter of a second')
  within(after(0.5, true), 32.6, 39.8, 'boosted m/s after half a second')
})

test('cruises at about 115 km/h and boosts to about 205', async () => {
  const { vehicle, state, run } = await road()
  const settle = (kmh, boost) => {
    vehicle.respawn({ x: 0, z: 1700, speed: kmh / 3.6 })
    run(7, () => ({ throttle: 1, boost }))
    return state.speed * 3.6
  }
  within(settle(0, false), 110, 126, 'cruising km/h')
  within(settle(160, false), 110, 128, 'km/h after letting go of the boost')
  within(settle(60, true), 195, 220, 'boosted km/h')
})

test('stops within a few car lengths, on a straight line, with the tail up', async () => {
  const { vehicle, state, run } = await road()
  const stop = (kmh, input) => {
    vehicle.respawn({ x: 0, z: 0, speed: kmh / 3.6 })
    run(0.2, (car) => hold(car, kmh))
    const from = state.position.z
    let tail = 0
    const time = run(6, () => input, () => {
      tail = Math.max(tail, degrees(Math.asin(-state.forward.y)))
      return state.speed < 0.4
    })
    within(Math.abs(state.position.x), 0, 0.3, 'sideways metres')
    within(Math.abs(degrees(heading(state))), 0, 1, 'degrees turned')
    return { metres: from - state.position.z, time, tail }
  }
  const hard = stop(100, { handbrake: 1 })
  within(hard.metres, 3, 5, 'metres with the hard brake')
  within(hard.time, 0.25, 0.8, 'seconds with the hard brake')
  within(hard.tail, 34, 62, 'degrees of tail lift')
  const soft = stop(100, { brake: 1 })
  within(soft.metres, 4, 9, 'metres with the pedal')
  within(soft.tail, 0, 14, 'the pedal keeps it flat, degrees')
})

test('the handbrake is the one of the old world: short, on its nose, and back on its wheels by itself', async () => {
  const { vehicle, state, run } = await road()
  for (const [speed, metres, dive] of [[14, 1.53, 13], [20, 2.1, 24], [26, 3.51, 48], [32, 5.29, 67]])
    for (const throttle of [0, 1]) {
      vehicle.respawn({ x: 0, z: 0, speed })
      run(0.1, (car) => hold(car, speed * 3.6))
      const from = state.position.z
      let deepest = 0
      run(2, () => ({ handbrake: 1, throttle }), () => {
        deepest = Math.max(deepest, degrees(Math.asin(-state.forward.y)))
        return state.speed < 0.4
      })
      const name = `from ${speed} m/s${throttle ? ' with the throttle still down' : ''}`
      const way = from - state.position.z
      within(way, metres - 0.4 - metres * 0.18, metres + 0.4 + metres * 0.18, `metres ${name}`)
      within(deepest, dive - 16, dive + 14, `degrees on its nose ${name}`)
      run(1, () => ({ handbrake: 1, throttle }))
      assert.equal(vehicle.wheels.filter((wheel) => wheel.contact).length, 4, `all wheels down again ${name}`)
      within(upright(state), 0.99, 1, `upright again ${name}`)
      within(state.speed, 0, 0.5, `standing still ${name}`)
    }
})

test('gears go up one by one and come back down', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 1600 })
  const climbed = [state.gear]
  let highest = 0
  run(8, (_car, time) => ({ throttle: 1, boost: time > 3 }), () => {
    if (state.gear !== climbed.at(-1)) climbed.push(state.gear)
    highest = Math.max(highest, state.rpm)
  })
  assert.deepEqual(climbed, climbed.map((_, index) => index + 1))
  assert.ok(climbed.length >= 4, `only reached gear ${climbed.length}`)
  within(highest, 0.7, 1, 'highest rpm')
  run(3, () => ({ brake: 0.6 }), () => state.speed < 1)
  run(2, () => ({}))
  assert.equal(state.gear, 1)
  within(state.rpm, 0.08, 0.16, 'idle rpm')
})

test('letting go stops it soon, it never glides away', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 104 / 3.6 })
  within(run(5, () => ({}), () => state.speed < 0.4), 1, 1.6, 'seconds')
  within(-state.position.z, 14, 22, 'metres')
})

test('holding the brake stops and then reverses, the throttle takes over again', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 50 / 3.6 })
  let turned = 0
  let stopped = 0
  run(2, () => ({ brake: 1 }), (time) => {
    if (!stopped && state.speed < 1.5) stopped = time
    if (!turned && state.reverse && vehicle.speed < -1) turned = time
  })
  within(stopped, 0.1, 0.5, 'seconds to stop')
  within(turned - stopped, 0, 0.2, 'seconds before reversing')
  assert.ok(state.reverse && vehicle.speed < -15)
  run(1, () => ({ throttle: 1 }))
  assert.ok(!state.reverse && vehicle.speed > 10)
})

test('positive steer turns right, negative turns left, in both directions', async () => {
  const { vehicle, state, run } = await road()
  for (const steer of [1, -1]) {
    vehicle.respawn({ x: 0, z: 0, speed: 10 })
    run(0.5, (car) => ({ ...hold(car, 50), steer }))
    assert.ok(state.position.x * steer > 1, `steer ${steer} went to x ${state.position.x}`)
    assert.ok(heading(state) * steer < -0.4)
    assert.ok(state.steer * steer < 0 && state.wheels[0].steer * steer < 0 && state.wheels[2].steer === 0)
    vehicle.respawn({ x: 0, z: 0 })
    run(0.6, () => ({ brake: 1, steer }))
    assert.ok(state.position.x * steer > 0.5 && state.position.z > 1, 'backs towards the side it steers to')
  }
})

test('turns as tight as the old one at walking pace, cruising and boosting', async () => {
  const { vehicle, state, run } = await road()
  const turn = (throttle, boost, speed) => {
    vehicle.respawn({ x: 0, z: 0, speed })
    let last = null
    let swept = 0
    let way = 0
    run(2.5, () => ({ throttle, boost, steer: 1 }), (time) => {
      const now = heading(state)
      if (last !== null && time > 1) {
        swept += Math.atan2(Math.sin(now - last), Math.cos(now - last))
        way += state.speed / 60
      }
      last = now
    })
    return way / Math.abs(swept)
  }
  within(turn(0.35, false, 8), 7.2, 9, 'metres of radius, slow')
  within(turn(1, false, 26), 9.8, 12.6, 'metres of radius, cruising')
  within(turn(1, true, 45), 30, 66, 'metres of radius, boosting')
})

test('no steering, brake or throttle habit flips it on flat ground', async () => {
  let surface = 'asphalt'
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 40, surface: () => surface })
  const habits = {
    lock: () => ({ throttle: 1, steer: 1 }),
    slalom: (time) => ({ throttle: 1, steer: Math.sin(time * 5) }),
    whip: (time) => ({ throttle: 1, steer: Math.sign(Math.sin(time * 9)) }),
    brakeTurn: (time) => ({ throttle: time < 1 ? 1 : 0, brake: time < 1 ? 0 : 1, steer: -1 }),
    driftWhip: (time) => ({ throttle: 1, steer: Math.sign(Math.sin(time * 3)), handbrake: Math.sin(time * 6) > 0 }),
    boosted: (time) => ({ throttle: 1, boost: true, steer: Math.sign(Math.sin(time * 2)) }),
    stamping: (time) => ({ throttle: 1, handbrake: Math.sin(time * 7) > 0.4 })
  }
  for (surface of ['asphalt', 'snow'])
    for (const [name, habit] of Object.entries(habits))
      for (const kmh of [60, 110]) {
        vehicle.respawn({ x: 0, z: 0, speed: kmh / 3.6 })
        let lowest = 1
        run(3, (_car, time) => habit(time), () => void (lowest = Math.min(lowest, upright(state))))
        assert.ok(lowest > (name === 'stamping' ? 0.45 : 0.85), `${name} at ${kmh} km/h on ${surface} leaned to ${lowest.toFixed(3)}`)
      }
})

test('brake and steer spins it round, with the throttle it holds a long drift', async () => {
  const { vehicle, state, run } = await road()
  vehicle.respawn({ x: 0, z: 0, speed: 26 })
  let turned = 0
  let last = 0
  const time = run(3, () => ({ steer: 1, handbrake: 1 }), () => {
    const now = heading(state)
    turned += Math.atan2(Math.sin(now - last), Math.cos(now - last))
    last = now
    return state.speed < 0.6
  })
  within(time, 0.3, 0.7, 'seconds to spin to a stop')
  within(Math.abs(degrees(turned)), 75, 125, 'degrees of the spin')
  within(Math.hypot(state.position.x, state.position.z), 4.4, 7.2, 'metres of the spin')

  vehicle.respawn({ x: 0, z: 0, speed: 28 })
  let widest = 0
  let smoke = 0
  let calmest = 99
  run(2, () => ({ throttle: 1, steer: 1, handbrake: 1 }), (now) => {
    const angle = Math.abs(degrees(vehicle.drift))
    widest = Math.max(widest, angle)
    if (now > 0.5) calmest = Math.min(calmest, angle)
    smoke = Math.max(smoke, state.wheels[2].slip, state.wheels[3].slip)
  })
  within(widest, 38, 66, 'widest drift degrees')
  within(calmest, 30, 62, 'the drift holds at degrees')
  within(state.speed * 3.6, 45, 100, 'km/h after two seconds of drift')
  assert.ok(smoke > 0.5, `rear wheels should slide, slip ${smoke}`)
  run(0.6, () => ({ throttle: 1 }))
  within(Math.abs(degrees(vehicle.drift)), 0, 5, 'drift after letting go')
  assert.ok(vehicle.speed > 14, 'and shoots out forwards')
})

test('drives the same at 30, 60 and 144 frames per second', async () => {
  const ends = []
  for (const rate of [30, 60, 144]) {
    const { vehicle, state, run } = await road()
    vehicle.respawn({ x: 0, z: 0 })
    run(3, (_car, time) => ({ throttle: 1, steer: time > 1 && time < 1.5 ? 1 : 0, boost: time > 2 }), undefined, 1 / rate)
    ends.push([state.position.x, state.position.z, state.speed])
  }
  for (const end of ends) {
    assert.ok(Math.hypot(end[0] - ends[1][0], end[1] - ends[1][1]) < 3.2, `ended ${JSON.stringify(ends)}`)
    assert.ok(Math.abs(end[2] - ends[1][2]) < 1.2)
  }
})
