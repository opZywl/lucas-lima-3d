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
  run(9, () => ({ throttle: 1 }), () => state.position.z < -50)
  assert.ok(state.position.z < -50, `stopped at z ${state.position.z}`)
  assert.ok(state.speed * 3.6 > 25, `only ${state.speed * 3.6} km/h at the top`)
  vehicle.respawn({ x: 0, z: -30 })
  run(1, () => ({ handbrake: 1 }))
  within(state.position.z, -30.05, -29.9, 'parked at')
  run(4, () => ({ throttle: 1 }))
  assert.ok(state.position.z < -42, `hill start reached z ${state.position.z}`)
})

test('ice is clearly slippery but drivable', async () => {
  let surface = 'ice'
  const { vehicle, state, run } = await createRig({ size: 1200, cell: 20, surface: () => surface })
  const stop = () => {
    vehicle.respawn({ x: 0, z: 0, speed: 50 / 3.6 })
    run(15, () => ({ brake: 1 }), () => state.speed < 0.2)
    return -state.position.z
  }
  const turn = () => {
    vehicle.respawn({ x: 0, z: 0, speed: 45 / 3.6 })
    run(2.5, (car) => ({ ...hold(car, 45), steer: 1 }))
    return Math.abs(degrees(Math.atan2(state.forward.x, -state.forward.z)))
  }
  const ice = { stop: stop(), turn: turn() }
  run(2, (car) => hold(car, 45))
  within(Math.abs(degrees(vehicle.drift)), 0, 6, 'drift after steering back on ice')
  vehicle.respawn({ x: 0, z: 0 })
  const start = run(14, () => ({ throttle: 1 }), () => state.speed * 3.6 > 45)
  within(start, 3.5, 11, 'seconds to 45 km/h on ice')
  surface = 'asphalt'
  const dry = { stop: stop(), turn: turn() }
  assert.ok(ice.stop > dry.stop * 2.8, `ice ${ice.stop} m, dry ${dry.stop} m`)
  within(ice.turn, 8, dry.turn * 0.5, 'degrees turned on ice')
})

test('every surface is drivable and they rank as expected', async () => {
  let surface = 'asphalt'
  const { vehicle, state, run } = await createRig({ size: 1200, cell: 20, surface: () => surface })
  const stops = {}
  for (surface of ['asphalt', 'stone', 'wood', 'metal', 'grass', 'dirt', 'mud', 'sand', 'wetsand', 'snow', 'ice', 'water']) {
    vehicle.respawn({ x: 0, z: 100 })
    const start = run(12, () => ({ throttle: 1 }), () => state.speed * 3.6 > 40)
    within(start, 1, 9, `${surface}: seconds to 40 km/h`)
    assert.equal(state.wheels[0].surface, surface)
    vehicle.respawn({ x: 0, z: 0, speed: 50 / 3.6 })
    run(15, () => ({ brake: 1 }), () => state.speed < 0.2)
    stops[surface] = -state.position.z
    within(Math.abs(state.position.x), 0, 0.5, `${surface}: metres sideways`)
  }
  for (const [better, worse] of [['asphalt', 'dirt'], ['dirt', 'grass'], ['grass', 'snow'], ['snow', 'ice'], ['wetsand', 'sand']])
    assert.ok(stops[better] < stops[worse], `${better} ${stops[better]} m should stop before ${worse} ${stops[worse]} m`)
})

test('lands a three metre drop without tunnelling or bouncing around', async () => {
  const { vehicle, state, run } = await createRig({ size: 400, cell: 4 })
  for (const kmh of [0, 60, 130]) {
    vehicle.respawn({ x: 0, z: 150, y: 3, speed: kmh / 3.6 })
    let touched = 0
    let lowest = 9
    let highest = 0
    let flying = 0
    run(3, undefined, (time) => {
      if (!touched && state.wheels.some((wheel) => wheel.contact)) touched = time
      if (!touched) return
      lowest = Math.min(lowest, state.position.y)
      if (time > touched + 0.25) highest = Math.max(highest, state.position.y)
      if (time > touched + 0.1 && state.airborne) flying++
      if (time > touched + 1.2) within(Math.abs(state.position.y), 0, 0.02, 'still moving, height')
    })
    within(touched, 0.6, 0.95, 'seconds of fall')
    within(lowest, -0.32, 0, 'lowest point')
    within(highest, -0.05, 0.12, 'rebound')
    assert.equal(flying, 0, 'left the ground again')
    assert.ok(upright(state) > 0.999)
  }
})

test('a jump off a ramp lands on the wheels', async () => {
  const ramp = { shape: 'hull', at: [0, 0, 0], points: [-3, -0.4, 0, 3, -0.4, 0, -3, 0, 0, 3, 0, 0, -3, -0.4, -9, 3, -0.4, -9, -3, 1.9, -9, 3, 1.9, -9], surface: 'wood' }
  const { physics, vehicle, state, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([ramp])
  for (const kmh of [45, 80, 120]) {
    vehicle.respawn({ x: 0, z: 25, speed: kmh / 3.6 })
    let top = 0
    let flights = 0
    let up = false
    let least = 1
    run(5, (car) => hold(car, kmh), () => {
      top = Math.max(top, state.position.y)
      least = Math.min(least, upright(state))
      if (state.airborne && !up) flights++
      up = state.airborne
    })
    within(top, 1.9, 7, `${kmh} km/h: height`)
    assert.equal(flights, 1, `${kmh} km/h: bounced into ${flights} flights`)
    assert.ok(least > 0.9, `${kmh} km/h: tilted to ${least}`)
    assert.ok(state.speed * 3.6 > kmh * 0.7)
  }
})

test('an 18 cm kerb is a thump, never a catapult', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([{ shape: 'box', at: [0, 0, -20], half: [4, 0.18, 10], surface: 'stone' }, { shape: 'box', at: [22, 0, -20], half: [2, 0.18, 10], surface: 'stone' }])
  for (const lane of [0, 20.4])
    for (const kmh of [20, 45, 80, 120]) {
      vehicle.respawn({ x: lane, z: -8 + kmh * 0.12, speed: kmh / 3.6 })
      let jolt = 0
      let least = 1
      let top = 0
      run(2.4, (car) => hold(car, kmh), () => {
        jolt = Math.max(jolt, state.velocity.y)
        least = Math.min(least, upright(state))
        top = Math.max(top, state.position.y)
      })
      const label = `${kmh} km/h ${lane ? 'one side' : 'square on'}`
      within(jolt, 0.1, 1.5, `${label}: upward speed`)
      within(top, 0.05, 0.36, `${label}: height`)
      assert.ok(least > 0.985, `${label}: tilted to ${least}`)
      assert.ok(state.speed * 3.6 > kmh * 0.8, `${label}: slowed to ${state.speed * 3.6}`)
    }
})

test('full throttle across rough ground stays on its wheels', async () => {
  const height = (x, z) => 0.34 * Math.sin(x * 0.72 + 1) * Math.cos(z * 0.63) + 0.2 * Math.sin(x * 1.31 - z * 0.9) + 0.22 * Math.sin(z * 1.1 + 2)
  const { vehicle, state, run } = await createRig({ size: 600, cell: 1, height, surface: () => 'grass' })
  vehicle.respawn({ x: 0, z: 250 })
  let least = 1
  let travelled = 0
  run(10, (_car, time) => ({ throttle: 1, steer: Math.sin(time * 1.3) * 0.5 }), () => {
    least = Math.min(least, upright(state))
    travelled += state.speed / 60
    assert.ok(state.position.y > height(state.position.x, state.position.z) - 0.6, 'sank into the ground')
  })
  assert.ok(least > 0.8, `tilted to ${least}`)
  assert.ok(travelled > 60, `only drove ${travelled} m`)
})

test('two hanging wheels do not strand it', async () => {
  const height = (x, z) => 0.62 * Math.sin((x * Math.PI) / 1.64) * Math.cos((z * Math.PI) / 2.6) + Math.max(0, -z) * 0.18
  const { vehicle, state, run } = await createRig({ size: 80, cell: 0.4, height, surface: () => 'dirt' })
  let hanging = 0
  for (const x of [0.82, -0.82, 0.3]) {
    vehicle.respawn({ x, z: -1.3 })
    const from = state.position.z
    run(6, () => ({ throttle: 1 }), () => {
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
      within(jolt, 0, 3, `${name}: jolt`)
      assert.ok(upright(state) > 0.6)
    }
  }
})

test('gets back on its wheels from the roof, the sides, the nose and the tail', async () => {
  const { vehicle, state, run } = await createRig({ size: 200, cell: 4, surface: () => 'dirt', height: (x) => x * 0.15 })
  const h = Math.SQRT1_2
  const poses = { roof: [0, 0, 1, 0], left: [0, 0, h, h], right: [0, 0, -h, h], nose: [-h, 0, 0, h], tail: [h, 0, 0, h] }
  for (const [name, [x, y, z, w]] of Object.entries(poses)) {
    vehicle.respawn({ x: 0, z: 0, y: 2.4 })
    vehicle.body.setRotation({ x, y, z, w }, true)
    assert.ok(upright(state) > 0.9)
    let least = 1
    run(5, undefined, () => void (least = Math.min(least, upright(state))))
    assert.ok(least < 0.6, `${name}: was not flipped, ${least}`)
    assert.ok(upright(state) > 0.95, `${name}: ended at ${upright(state)}`)
    assert.ok(state.wheels.every((wheel) => wheel.contact), `${name}: wheels off the ground`)
  }
})

test('floats low in the water, paddles back slowly and drives out', async () => {
  const height = (_x, z) => -4 * Math.min(1, Math.max(0, (10 - z) / 16))
  const { vehicle, state, events, run } = await createRig({ size: 300, cell: 1, height, surface: () => 'sand', water: (_x, z) => (z < 14 ? -0.6 : -Infinity) })
  const splashes = []
  events.on('splash', ({ force }) => splashes.push(force))
  vehicle.respawn({ x: 0, z: 34, speed: 12 })
  run(7, (car) => ({ ...hold(car, 45) }))
  assert.equal(splashes.length, 1)
  within(splashes[0], 0.35, 1, 'splash')
  within(state.submerged, 0.6, 1, 'submerged')
  assert.ok(upright(state) > 0.97)
  within(state.position.y, -2.2, -1, 'floating height')
  assert.ok(state.wheels.every((wheel) => !wheel.contact) && !state.airborne)
  within(state.rpm, 0.2, 0.75, 'engine speed with the wheels churning water')
  run(3, () => ({}))
  const from = state.position.z
  run(4, () => ({ brake: 1 }))
  within((state.position.z - from) / 4, 0.4, 2, 'metres per second paddling back')
  run(25, () => ({ brake: 1 }), () => state.submerged === 0 && state.position.y > -0.2)
  assert.equal(state.submerged, 0)
  assert.ok(vehicle.speed < -1, 'drives up the beach')
})

test('a thin wall stops it at any speed, square on or at an angle', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 600, cell: 10 })
  physics.addStatics([{ shape: 'box', at: [0, 1, -60], half: [60, 1, 0.06], surface: 'stone' }])
  let hits = 0
  events.on('impact', ({ kind, force }) => {
    if (kind === 'stone' && force > 0.4) hits++
  })
  for (const kmh of [30, 100, 175])
    for (const yaw of [0, 0.7]) {
      hits = 0
      vehicle.respawn({ x: 0, z: -40, yaw, speed: kmh / 3.6 })
      let past = 0
      run(2, () => ({ throttle: 1, boost: true }), () => void (past = Math.min(past, state.position.z)))
      assert.ok(past > -60, `${kmh} km/h went through to ${past}`)
      assert.ok(upright(state) > 0.95)
      assert.ok(hits > 0, `${kmh} km/h at ${yaw} made no sound`)
    }
})
