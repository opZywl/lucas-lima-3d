import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const degrees = (radians) => (radians * 180) / Math.PI
const hold = (car, kmh) => ({ throttle: Math.min(1, Math.max(0, (kmh - car.speed * 3.6) * 0.15)) })
const slope = (angle, from = -12) => {
  const rise = Math.tan((angle * Math.PI) / 180)
  return (_x, z) => Math.max(0, from - z) * rise
}

test('climbs a 32 degree dirt slope, with a run-up and from a standstill', async () => {
  const height = slope(32)
  const { vehicle, state, run } = await createRig({ size: 200, cell: 1, surface: () => 'dirt', height })
  vehicle.respawn({ x: 0, z: 10 })
  run(6, () => ({ throttle: 1 }), () => state.position.z < -50)
  assert.ok(state.position.z < -50, `stopped at z ${state.position.z}`)
  assert.ok(state.speed * 3.6 > 25, `only ${state.speed * 3.6} km/h at the top`)
  vehicle.respawn({ x: 0, z: -30 })
  run(1, () => ({ handbrake: 1 }))
  within(state.position.z, -30.1, -29.8, 'parked at')
  run(3, () => ({ throttle: 1 }))
  assert.ok(state.position.z < -42, `hill start reached z ${state.position.z}`)
})

test('ice is clearly slippery but drivable', async () => {
  let surface = 'ice'
  const { vehicle, state, run } = await createRig({ size: 1200, cell: 20, surface: () => surface })
  const stop = () => {
    vehicle.respawn({ x: 0, z: 0, speed: 26 })
    run(6, () => ({ brake: 1 }), () => state.speed < 0.6)
    return -state.position.z
  }
  const turn = () => {
    vehicle.respawn({ x: 0, z: 0, speed: 20 })
    run(1, (car) => ({ ...hold(car, 72), steer: 1 }))
    return Math.abs(degrees(Math.atan2(state.forward.x, -state.forward.z)))
  }
  const ice = { stop: stop(), turn: turn() }
  run(1, (car) => hold(car, 60))
  within(Math.abs(degrees(vehicle.drift)), 0, 8, 'drift after steering back on ice')
  vehicle.respawn({ x: 0, z: 0 })
  const start = run(8, () => ({ throttle: 1 }), () => state.speed * 3.6 > 72)
  surface = 'asphalt'
  vehicle.respawn({ x: 0, z: 0 })
  const dryStart = run(8, () => ({ throttle: 1 }), () => state.speed * 3.6 > 72)
  within(start, dryStart * 1.02, 4, 'seconds to 72 km/h on ice')
  const dry = { stop: stop(), turn: turn() }
  assert.ok(ice.stop > dry.stop * 1.5, `ice ${ice.stop} m, dry ${dry.stop} m`)
  within(ice.turn, 8, dry.turn * 0.75, 'degrees turned on ice')
})

test('every surface is fun: they rank as expected and none is a swamp', async () => {
  let surface = 'asphalt'
  const { vehicle, state, run } = await createRig({ size: 1200, cell: 20, surface: () => surface })
  const cruise = {}
  const bend = {}
  for (surface of ['asphalt', 'stone', 'wood', 'metal', 'grass', 'dirt', 'mud', 'sand', 'wetsand', 'snow', 'ice', 'water']) {
    vehicle.respawn({ x: 0, z: 100 })
    const start = run(6, () => ({ throttle: 1 }), () => state.speed * 3.6 > 60)
    within(start, 0.2, 1.2, `${surface}: seconds to 60 km/h`)
    assert.equal(state.wheels[0].surface, surface)
    run(3, () => ({ throttle: 1 }))
    cruise[surface] = state.speed * 3.6
    within(cruise[surface], 92, 126, `${surface}: cruising km/h`)
    vehicle.respawn({ x: 0, z: 0, speed: 24 })
    run(0.7, () => ({ throttle: 1, steer: 1 }))
    bend[surface] = Math.abs(degrees(Math.atan2(state.forward.x, -state.forward.z)))
  }
  for (const [better, worse] of [['asphalt', 'grass'], ['grass', 'sand'], ['sand', 'mud'], ['wetsand', 'sand']]) assert.ok(cruise[better] > cruise[worse], `${better} should be faster than ${worse}`)
  for (const [better, worse] of [['asphalt', 'grass'], ['grass', 'snow'], ['snow', 'ice']]) assert.ok(bend[better] > bend[worse], `${better} should grip better than ${worse}`)
})

test('lands a drop at any speed without tunnelling or bouncing around', async () => {
  const { vehicle, state, run } = await createRig({ size: 1600, cell: 16 })
  for (const kmh of [0, 60, 130, 200]) {
    vehicle.respawn({ x: 0, z: 150, y: 3, speed: kmh / 3.6 })
    let touched = 0
    let lowest = 9
    let highest = 0
    let flying = 0
    run(2, undefined, (time) => {
      if (!touched && state.wheels.some((wheel) => wheel.contact)) touched = time
      if (!touched) return
      lowest = Math.min(lowest, state.position.y)
      if (time > touched + 0.15) highest = Math.max(highest, state.position.y)
      if (time > touched + 0.05 && state.airborne) flying++
      if (time > touched + 0.8) within(Math.abs(state.position.y), 0, 0.03, 'still moving, height')
    })
    within(touched, 0.25, 0.42, 'seconds of fall')
    within(lowest, -0.34, 0, 'lowest point')
    within(highest, -0.08, 0.16, 'rebound')
    assert.equal(flying, 0, 'left the ground again')
    assert.ok(upright(state) > 0.98)
  }
})

test('a jump off a ramp lands on the wheels', async () => {
  const ramp = { shape: 'hull', at: [0, 0, 0], points: [-3, -0.4, 0, 3, -0.4, 0, -3, 0, 0, 3, 0, 0, -3, -0.4, -9, 3, -0.4, -9, -3, 1.9, -9, 3, 1.9, -9], surface: 'wood' }
  const { physics, vehicle, state, run } = await createRig({ size: 1600, cell: 20 })
  physics.addStatics([ramp])
  for (const [speed, boost] of [[12, false], [28, false], [52, true]]) {
    vehicle.respawn({ x: 0, z: 25, speed })
    let top = 0
    let flights = 0
    let up = false
    let least = 1
    run(3, () => ({ throttle: 1, boost }), () => {
      top = Math.max(top, state.position.y)
      least = Math.min(least, upright(state))
      if (state.airborne && !up) flights++
      up = state.airborne
    })
    within(top, 1.8, 7, `${speed} m/s: height`)
    assert.ok(flights >= 1 && flights <= 2, `${speed} m/s: ${flights} flights`)
    assert.ok(least > 0.7 && upright(state) > 0.99, `${speed} m/s: tilted to ${least}`)
    assert.ok(state.speed > 24)
  }
})

test('an 18 cm kerb is a thump, never a catapult', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([{ shape: 'box', at: [0, 0, -20], half: [4, 0.18, 10], surface: 'stone' }, { shape: 'box', at: [22, 0, -20], half: [2, 0.18, 10], surface: 'stone' }])
  for (const lane of [0, 20.4])
    for (const kmh of [30, 70, 115]) {
      vehicle.respawn({ x: lane, z: -6 + kmh * 0.02, speed: kmh / 3.6 })
      let least = 1
      let top = 0
      run(0.9, () => ({ throttle: 1 }), () => {
        least = Math.min(least, upright(state))
        top = Math.max(top, state.position.y)
      })
      const label = `${kmh} km/h ${lane ? 'one side' : 'square on'}`
      within(top, 0.05, 0.75, `${label}: height`)
      assert.ok(least > 0.93, `${label}: tilted to ${least}`)
      assert.ok(state.speed * 3.6 > kmh * 0.8, `${label}: slowed to ${state.speed * 3.6}`)
    }
})

test('full throttle and boost across rough ground stay on the wheels', async () => {
  const height = (x, z) => 0.34 * Math.sin(x * 0.72 + 1) * Math.cos(z * 0.63) + 0.2 * Math.sin(x * 1.31 - z * 0.9) + 0.22 * Math.sin(z * 1.1 + 2)
  const { vehicle, state, run } = await createRig({ size: 1000, cell: 1, height, surface: () => 'grass' })
  for (const boost of [false, true]) {
    vehicle.respawn({ x: 0, z: 400 })
    let least = 1
    let travelled = 0
    run(8, (_car, time) => ({ throttle: 1, boost, steer: Math.sin(time * 1.3) * 0.5 }), () => {
      least = Math.min(least, upright(state))
      travelled += state.speed / 60
      assert.ok(state.position.y > height(state.position.x, state.position.z) - 0.9, 'sank into the ground')
    })
    assert.ok(least > 0.6, `tilted to ${least}`)
    assert.ok(travelled > 110, `only drove ${travelled} m`)
  }
})

test('two hanging wheels do not strand it', async () => {
  const height = (x, z) => 0.62 * Math.sin((x * Math.PI) / 1.64) * Math.cos((z * Math.PI) / 2.6) + Math.max(0, -z) * 0.18
  const { vehicle, state, run } = await createRig({ size: 80, cell: 0.4, height, surface: () => 'dirt' })
  let hanging = 0
  for (const x of [0.82, -0.82, 0.3]) {
    vehicle.respawn({ x, z: -1.3 })
    const from = state.position.z
    run(4, (_car, time) => ({ throttle: 1, hop: time % 1.5 > 1.3 ? 1 : 0 }), () => {
      if (state.wheels.filter((wheel) => !wheel.contact).length >= 1) hanging++
    })
    assert.ok(from - state.position.z > 8, `x ${x}: only moved ${(from - state.position.z).toFixed(2)} m`)
  }
  assert.ok(hanging > 5, 'the ground should lift wheels')
})

test('a car beached on its belly tips over naturally and can be driven off', async () => {
  const grounds = {
    'ridge across': (_x, z) => 0.95 * Math.exp(-((z / 0.55) ** 2)),
    'ridge along': (x) => 0.95 * Math.exp(-((x / 0.35) ** 2)),
    mound: (x, z) => 1.05 * Math.exp(-((x * x + z * z) / 0.5))
  }
  for (const [name, height] of Object.entries(grounds)) {
    const { vehicle, state, run } = await createRig({ size: 60, cell: 0.25, height, surface: () => 'dirt' })
    for (const [pedal, way] of [['throttle', -1], ['brake', 1]]) {
      vehicle.respawn({ x: 0, z: 0, y: 1.5 })
      run(2, () => ({}))
      assert.ok(!state.airborne, `${name}: resting on the belly is not flying`)
      let jolt = 0
      const time = run(7, () => ({ [pedal]: 1 }), () => {
        jolt = Math.max(jolt, state.velocity.y)
        return state.position.z * way > 3
      })
      assert.ok(time < 7, `${name}: still there with the ${pedal}`)
      within(jolt, 0, 9, `${name}: jolt`)
      assert.ok(upright(state) > 0.6)
    }
  }
})

test('opens the ring when it reaches deep water, backs up slowly and drives out', async () => {
  const height = (_x, z) => -4 * Math.min(1, Math.max(0, (10 - z) / 16))
  const { vehicle, state, events, run } = await createRig({ size: 300, cell: 1, height, surface: () => 'sand', water: (_x, z) => (z < 14 ? -0.6 : -Infinity) })
  const splashes = []
  events.on('splash', ({ force }) => splashes.push(force))
  vehicle.respawn({ x: 0, z: 34, speed: 12 })
  run(7, (car) => ({ ...hold(car, 45) }))
  assert.equal(splashes.length, 1)
  within(splashes[0], 0.35, 1, 'splash')
  assert.equal(state.afloat, true)
  within(state.submerged, 0.25, 0.6, 'submerged')
  assert.ok(upright(state) > 0.97)
  within(state.position.y, -1.5, -0.8, 'floating height')
  assert.ok(state.wheels.every((wheel) => !wheel.contact) && !state.airborne)
  within(state.rpm, 0.2, 1, 'engine speed with the wheels churning water')
  run(3, () => ({}))
  const from = state.position.z
  run(1.2, () => ({ brake: 1 }))
  within((state.position.z - from) / 1.2, 1, 8, 'metres per second backing up')
  run(25, () => ({ brake: 1 }), () => state.submerged === 0 && state.position.y > -0.2)
  assert.equal(state.submerged, 0)
  assert.equal(state.afloat, false)
  assert.ok(vehicle.speed < -1, 'drives up the beach')
})

test('a thin wall stops it at any speed, square on or at an angle', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([{ shape: 'box', at: [0, 1, -60], half: [60, 1, 0.06], surface: 'stone' }])
  let hits = 0
  events.on('impact', ({ kind, force }) => {
    if (kind === 'stone' && force > 0.4) hits++
  })
  for (const kmh of [30, 100, 205])
    for (const yaw of [0, 0.7]) {
      hits = 0
      vehicle.respawn({ x: 0, z: -40, yaw, speed: kmh / 3.6 })
      let past = 0
      run(2, () => ({ throttle: 1, boost: true }), () => void (past = Math.min(past, state.position.z)))
      assert.ok(past > -60, `${kmh} km/h went through to ${past}`)
      assert.ok(hits > 0, `${kmh} km/h at ${yaw} made no sound`)
    }
})
