import assert from 'node:assert/strict'
import test from 'node:test'
import { openTrip, plan, upright } from '../dev/voo.viagem.mjs'
import { openAir } from '../dev/voo.air.mjs'

const { FINE, blinds, bumps } = await import('../dev/voo.ride.mjs')
const { Course, FROM, RIDES } = await import('../src/skies/carpets/course.ts')
const { sizeOf, weave } = await import('../src/skies/carpets/loom.ts')

const BAKE = 'run: node --experimental-strip-types --no-warnings dev/voo.field.mjs'
const trip = await openTrip()
const { taxi, step, put, press, wheels, state, vehicle, physics, rig, log, camera, scene } = trip
const docks = Object.keys(FROM)

const until = (done, limit, input = {}) => {
  for (let t = 0; t < limit; t += 1 / 60) {
    if (done()) return true
    step(input)
  }
  return done()
}

const call = (dock) => {
  const [x, y, z, yaw] = plan.docks[dock]
  vehicle.respawn({ x: x + Math.cos(yaw) * 8, y: y + 0.3, z: z - Math.sin(yaw) * 8, yaw })
  for (let i = 0; i < 20; i++) step({ handbrake: 1 })
  assert.ok(until(() => taxi.mood === 'rest' && taxi.dock === dock && taxi.ready(dock), 60, { handbrake: 1 }), `the carpet never came to ${dock}, it is ${taxi.mood} at ${taxi.dock}`)
}

const board = (dock, pose = {}) => {
  call(dock)
  put(dock, pose)
  assert.ok(until(() => taxi.mood === 'ride', 5), `standing on it at ${dock} ${JSON.stringify(pose)} does nothing`)
  return taxi.flight
}

const skip = (flight, time) => {
  until(() => flight.phase === 'fly', 4)
  flight.time = time
}

const safe = (dock, why) => {
  const [x, y, z] = plan.docks[dock]
  for (let i = 0; i < 100; i++) step({ handbrake: 1 })
  const { position } = state
  assert.ok(Math.hypot(position.x - x, position.z - z) < 1.4 && Math.abs(position.y - y) < 0.5, `${why}: ends at ${position.x.toFixed(1)},${position.y.toFixed(1)},${position.z.toFixed(1)}, not at ${dock}`)
  assert.equal(wheels(), 4, `${why}: ${wheels()} wheels on the floor`)
  assert.ok(upright(state) > 0.93, `${why}: not upright`)
  assert.equal(rig.view, 'chase', `${why}: the camera did not come back`)
}

test('the three rides of the carpet are free from dock to dock and the lens never enters a wall', async () => {
  const air = await openAir({ fine: [...FINE, ...docks.map((id) => [plan.docks[id][0], plan.docks[id][2], 7])] })
  for (const id of RIDES) {
    const course = new Course(id)
    const bad = bumps(air, course)
    assert.equal(bad.length, 0, `${id} touches ${bad[0]?.kind} at ${bad[0]?.at.map((v) => v.toFixed(0))}, ${BAKE}`)
    const { bad: shut, turn } = blinds(air, course)
    assert.ok(shut.length < 4, `${id}: the lens is shut for ${shut.length / 10} s, first at ${shut[0]?.time.toFixed(1)} s`)
    assert.ok(turn < 40, `${id}: the lens runs at ${turn.toFixed(0)} m/s`)
    assert.ok(course.time > 20 && course.time < 46, `${id} takes ${course.time.toFixed(0)} s`)
  }
  assert.ok(new Course('up').time > 35)
})

test('it takes the car from every side of every dock and always sets it down on four wheels', () => {
  for (const dock of docks) for (const pose of [{}, { side: 1.5, along: 1, turn: 0.7 }, { side: -1.4, along: -1.2, turn: -2 }, { along: 1.7, turn: 3.1 }]) {
    const flight = board(dock, pose)
    skip(flight, flight.course.time - 2.4)
    const why = `from ${dock} ${JSON.stringify(pose)}`
    assert.ok(until(() => !taxi.flight, 8), `${why}: never lands`)
    safe(flight.course.to, why)
  }
})

test('a whole ride: the car sits on the cloth, the lens keeps it in the picture, nobody is stuck in the sky', () => {
  const wonders = log.wonders.length
  const flight = board('shore', { side: 0.5, along: 0.4, turn: 0.2 })
  const ahead = { x: 0, y: 0, z: 0 }
  let high = 0
  let time = 0
  while (taxi.flight && time < 60) {
    step()
    time += 1 / 60
    const { x, y, z } = state.position
    high = Math.max(high, y)
    if (flight.phase !== 'fly' || flight.age < 1.5) continue
    const gap = Math.hypot(x - taxi.rug.x, y - taxi.rug.y, z - taxi.rug.z)
    assert.ok(gap < 0.5, `${gap.toFixed(2)} m between car and carpet at ${time.toFixed(1)} s`)
    assert.ok(upright(state) > 0.72, `the car leans to ${upright(state).toFixed(2)} at ${time.toFixed(1)} s`)
    const { elements: m } = camera.matrixWorld
    const [dx, dy, dz] = [x - m[12], y + 0.9 - m[13], z - m[14]]
    ahead.x = dx * m[0] + dy * m[1] + dz * m[2]
    ahead.y = dx * m[4] + dy * m[5] + dz * m[6]
    ahead.z = -(dx * m[8] + dy * m[9] + dz * m[10])
    const half = Math.tan((camera.fov * Math.PI) / 360)
    assert.ok(ahead.z > 2 && Math.abs(ahead.x) < ahead.z * half * camera.aspect * 0.7 && Math.abs(ahead.y) < ahead.z * half * 0.7, `the car leaves the picture at ${time.toFixed(1)} s`)
  }
  assert.ok(time > 35 && time < 50, `${time.toFixed(0)} s`)
  assert.ok(high > 75, `only ${high.toFixed(0)} m high`)
  assert.equal(log.wonders.length, wonders + 1)
  safe('terrace', 'after the whole ride')
})

test('the hand brake jumps only over the lake, the car floats and the carpet comes back', () => {
  assert.ok(taxi.courses.up.drops.length >= 2, 'nowhere to jump')
  const lakes = RIDES.flatMap((id) => taxi.courses[id].drops.flatMap((_, i) => [[id, i, 0.05], [id, i, 0.6]]))
  for (const [id, i, share] of lakes) {
    const dock = taxi.courses[id].from
    const flight = board(dock)
    const [from, to] = flight.course.drops[i]
    skip(flight, 1)
    for (let i = 0; i < 40; i++) step()
    if (!flight.course.open(flight.way)) {
      for (let i = 0; i < 40; i++) step({ handbrake: 1 })
      assert.equal(taxi.flight, flight, 'the brake throws the car off over land')
      assert.equal(flight.jumped, false)
      step()
    }
    let time = 0
    while (flight.course.way(time) < from + (to - from) * share) time += 0.05
    flight.time = time
    for (let i = 0; i < 4; i++) step()
    assert.ok(until(() => flight.jumped, 1.5, { handbrake: 1 }), `no jump at ${share} of lake ${i} from ${dock}`)
    for (let i = 0; i < 7 * 60; i++) step()
    const { x, z } = state.position
    assert.ok(physics.ground.water(x, z) > physics.ground.height(x, z), `lands on the shore at ${x.toFixed(0)},${z.toFixed(0)}`)
    assert.ok(upright(state) > 0.9, `floats on its side: ${upright(state).toFixed(2)}`)
    assert.equal(rig.view, 'chase')
    assert.ok(until(() => taxi.mood === 'rest', 60), 'the empty carpet never lands')
  }
})

test('whatever breaks the ride, the carpet finishes alone and can be taken again', () => {
  for (const time of [0.2, 6, 22, 40]) {
    const flight = board('shore')
    if (time > 1) skip(flight, time)
    step()
    vehicle.respawn({ x: 193, y: undefined, z: 5.4, yaw: -2.443 })
    for (let i = 0; i < 30; i++) step()
    assert.equal(rig.view, 'chase', `the camera stays on the carpet after ${time} s`)
    assert.notEqual(taxi.mood, 'ride')
    assert.ok(until(() => taxi.mood === 'rest', 60), `stuck ${taxi.mood}`)
  }
  const flight = board('shore')
  skip(flight, flight.course.time - 1.5)
  assert.ok(until(() => !taxi.flight, 6))
  safe('terrace', 'after four broken rides')
})

test('it does not take the car away twice in a row, nor when somebody only drives over it', () => {
  const flight = board('shore')
  skip(flight, flight.course.time - 1.5)
  until(() => !taxi.flight, 6)
  assert.equal(until(() => taxi.mood === 'ride', 8), false, 'it leaves again without asking')
  press()
  assert.equal(taxi.mood, 'ride', 'the button does nothing')
  skip(taxi.flight, taxi.flight.course.time - 1.5)
  until(() => !taxi.flight, 6)
  call('shore')
  put('shore', { along: 9, speed: 34 })
  let far = 0
  for (let i = 0; i < 100; i++) {
    step({ throttle: 1 })
    far = Math.max(far, Math.hypot(state.position.x - taxi.rug.x, state.position.z - taxi.rug.z))
  }
  assert.ok(far > 6 && taxi.mood === 'rest', `${taxi.mood} after ${far.toFixed(0)} m`)
})

test('the cloth is light and a frame of flight leaves no rubbish', () => {
  for (const name of ['stars', 'moons', 'zigzag', 'braces', 'comets', 'paws', 'taxi']) {
    const [near, far] = [weave(name, false), weave(name, true)].map((shape) => shape.index.count / 3)
    const { wide, long } = sizeOf(name)
    assert.ok(near < (name === 'taxi' ? 6400 : 3700) && far < near * 0.45, `${name} ${wide} x ${long}: ${near} and ${far} triangles`)
  }
  const flight = board('shore')
  skip(flight, 4)
  const [at, turn] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }]
  const frame = () => {
    flight.carry(1 / 60, at, turn)
    taxi.update(1 / 60, scene)
  }
  for (let i = 0; i < 600; i++) frame()
  const rubbish = Array.from({ length: 14 }, () => {
    globalThis.gc?.()
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < 130; i++) frame()
    return (process.memoryUsage().heapUsed - before) / 130
  })
  const each = Math.min(...rubbish.filter((bytes) => bytes > 0))
  assert.ok(each < 5000, `${each.toFixed(0)} bytes per frame`)
  vehicle.respawn({ x: 193, y: undefined, z: 5.4, yaw: 0 })
  step()
})
