import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Quaternion, Vector3, WebGLCoordinateSystem, WebGPUCoordinateSystem } from 'three/webgpu'
import { createRig } from '../dev/fisica.rig.ts'
import { bulkOf, slant } from '../src/camera/cut.ts'
import { CameraRig } from '../src/camera/rig.ts'
import { CELL, LOW, SIDE, Veils, packVeil, readVeil } from '../src/camera/veil.ts'
import { Beat } from '../src/car/beat.ts'
import { Chassis } from '../src/car/chassis.ts'
import { HOME, fitTo } from '../src/car/fit.ts'
import { Rig } from '../src/car/rig.ts'
import { waveHeight } from '../src/water/waves.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(4)} is outside ${low}..${high}`)
const degrees = (radians) => (radians * 180) / Math.PI

const film = async (options = {}, spot = { x: 0, z: 0 }) => {
  const stage = await createRig({ size: 1600, cell: 5, ...options })
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 3000)
  const rig = new CameraRig(camera, stage.ground)
  rig.obstacle = (from, to) => stage.physics.clearance(from, to, 'camera')
  let time = 0
  const frame = { dt: 0, time: 0, real: 0, index: 0 }
  const shoot = (seconds, driver, each, rate = 60) => {
    const pace = typeof rate === 'function' ? rate : () => 1 / rate
    for (let spent = 0; spent < seconds; ) {
      const dt = pace()
      const input = driver?.(stage.vehicle, spent)
      if (input) stage.vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
      stage.physics.update(dt)
      time += dt
      spent += dt
      frame.dt = dt
      frame.time = time
      rig.update(frame, stage.state)
      camera.updateMatrixWorld()
      each?.(spent, dt)
    }
  }
  stage.vehicle.respawn(spot)
  stage.run(0.5)
  rig.snap(stage.state)
  return { ...stage, camera, rig, shoot }
}

const drawn = (camera, x, y, z) => {
  const m = camera.projectionMatrix.elements
  const at = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
  return (m[2] + m[3]) * at.x + (m[6] + m[7]) * at.y + (m[10] + m[11]) * at.z + m[14] + m[15]
}

const covered = ({ camera, state, physics, rig }) => {
  const eye = camera.position
  const head = state.position.clone()
  head.y += 1.3
  const own = drawn(camera, head.x, head.y, head.z)
  const cut = own / (own - drawn(camera, eye.x, eye.y, eye.z)) - 0.03
  return physics.clearance(head, eye, 'camera') < cut || rig.veils.meets(head.x, head.y, head.z, eye.x, eye.y, eye.z, 0.2, cut) < 1
}

const steadiness = (stage, seconds, driver, rate, from = 1) => {
  const at = new Vector3()
  const past = [new Vector3(), new Vector3()]
  const pace = [0, 0]
  let seen = 0
  let worst = 0
  stage.shoot(seconds, driver, (spent, dt) => {
    at.copy(stage.state.position).project(stage.camera)
    if (spent > from && seen > 1) {
      const now = (at.y - past[0].y) / dt
      const before = (past[0].y - past[1].y) / pace[0]
      const across = (at.x - past[0].x) / dt
      const earlier = (past[0].x - past[1].x) / pace[0]
      worst = Math.max(worst, Math.abs(now - before) * dt, Math.abs(across - earlier) * dt)
    }
    past[1].copy(past[0])
    past[0].copy(at)
    pace[0] = dt
    seen++
  }, rate)
  return worst
}

test('the views follow each other: chase, close, diorama, hood', async () => {
  const { rig } = await film()
  const views = [rig.view]
  for (let i = 0; i < 4; i++) {
    rig.cycle()
    views.push(rig.view)
  }
  assert.deepEqual(views, ['chase', 'close', 'diorama', 'hood', 'chase'])
})

test('the car stays still on the screen at any frame rate, in a straight line and in a drift', async () => {
  let seed = 7
  const uneven = () => {
    seed = (seed * 16807) % 2147483647
    return (0.6 + (seed / 2147483647) * 0.9) / 60
  }
  for (const [name, rate] of [['30', 30], ['60', 60], ['144', 144], ['uneven', uneven]]) {
    const stage = await film({}, { x: 0, z: 700 })
    const straight = steadiness(stage, 4, () => ({ throttle: 1 }), rate, 1.5)
    within(straight, 0, 0.004, `straight at ${name}, screen units`)
    const bend = steadiness(stage, 3, (car, spent) => ({ throttle: 1, steer: 1, handbrake: spent < 1.6 ? 1 : 0 }), rate, 0.1)
    within(bend, 0, 0.03, `drift at ${name}, screen units`)
  }
})

test('speed and boost open the field of view', async () => {
  const stage = await film({}, { x: 0, z: 700 })
  const rest = stage.camera.fov
  stage.shoot(3, () => ({ throttle: 1 }))
  const cruise = stage.camera.fov
  stage.shoot(2, () => ({ throttle: 1, boost: true }))
  within(cruise - rest, 6, 12, 'degrees wider when cruising')
  within(stage.camera.fov - cruise, 6, 16, 'more degrees with boost')
})

test('the eye never goes under the ground or into a wall', async () => {
  const height = (x, z) => 9 * Math.sin(x * 0.05) * Math.cos(z * 0.06)
  for (const view of ['chase', 'close', 'diorama']) {
    const stage = await film({ height, cell: 2, size: 800 }, { x: 0, z: 200 })
    stage.physics.addStatics([-14, 14].map((x) => ({ shape: 'box', half: [1, 14, 60], at: [x, 8, 60], surface: 'stone' })))
    stage.rig.view = view
    let low = 100
    let blocked = 0
    let hidden = 0
    let frames = 0
    stage.shoot(9, (car, spent) => ({ throttle: 0.8, steer: Math.sin(spent * 1.4) * 0.5, boost: spent > 4 && spent < 5 }), () => {
      const { x, y, z } = stage.camera.position
      low = Math.min(low, y - stage.ground.height(x, z))
      frames++
      if (Math.abs(Math.abs(x) - 14) < 1 && Math.abs(z - 60) < 60 && y < 22) blocked++
      if (covered(stage)) hidden++
    })
    within(low, 0.5, 100, `${view}: metres above the ground`)
    assert.equal(blocked, 0, `${view}: frames inside a wall`)
    within(hidden / frames, 0, view === 'diorama' ? 0.35 : 0.06, `${view}: share of frames with the car hidden`)
  }
})

const strides = (stage, seconds, driver, rate = 60) => {
  const rel = new Vector3()
  const past = new Vector3()
  let seen = 0
  const worst = { step: 0, near: 100, low: 100, hidden: 0 }
  let fetched = false
  const off = stage.events.on('respawn', () => (fetched = true))
  stage.shoot(seconds, driver, (_, dt) => {
    const { x, y, z } = stage.camera.position
    worst.low = Math.min(worst.low, y - stage.ground.height(x, z))
    if (covered(stage)) worst.hidden += dt
    rel.copy(stage.camera.position).sub(stage.state.position)
    if (seen++ && !fetched) worst.step = Math.max(worst.step, rel.distanceTo(past) / dt)
    worst.near = Math.min(worst.near, rel.length())
    past.copy(rel)
    fetched = false
  }, rate)
  off()
  return worst
}

test('with a wall at its back the wall opens and the car stays in the picture', async () => {
  for (const view of ['chase', 'close']) {
    const stage = await film()
    stage.physics.addStatics([{ shape: 'box', half: [30, 12, 1], at: [0, 12, 5], surface: 'stone' }])
    stage.rig.view = view
    stage.shoot(0.2)
    stage.rig.snap(stage.state)
    stage.camera.updateMatrixWorld()
    const { position } = stage.camera
    assert.equal(covered(stage), false, `${view}: the car right after a cut`)
    within(position.distanceTo(stage.state.position), 3.2, 9, `${view}: metres to the car`)
    within(position.y - stage.state.position.y, 1, 5, `${view}: metres above the car`)
    const { near, step, hidden } = strides(stage, 4, () => ({ throttle: 1 }))
    within(near, 3.2, 9, `${view}: nearest`)
    within(step, 0, 25, `${view}: metres per second around the car`)
    within(hidden, 0, 0.1, `${view}: seconds without the car`)
    within(position.y - stage.state.position.y, 1, 5, `${view}: metres above the car while it leaves`)
  }
})

test('cliffs, ridges and turns on the spot never make the picture jump', async () => {
  const height = (x, z) => (x > 6 ? Math.min(26, (x - 6) * 4) : 0) + 5 * Math.max(0, Math.sin(z * 0.09))
  for (const rate of [30, 60, 144]) {
    const stage = await film({ height, cell: 2, size: 800 }, { x: 0, z: 200 })
    const { near, step, low } = strides(stage, 9, (car, spent) => ({ throttle: 1, steer: Math.sin(spent * 1.9) * 0.7, handbrake: spent % 3 > 2.4 ? 1 : 0, boost: spent > 4 }), rate)
    within(near, 3.2, 20, `${rate} fps: nearest`)
    within(step, 0, 75, `${rate} fps: metres per second around the car`)
    within(low, 0.15, 100, `${rate} fps: metres above the ground`)
  }
})

test('a drive off a cliff never shows the inside of the mountain', async () => {
  for (const rate of [30, 60, 144])
    for (const speed of [9, 30]) {
      const height = (x, z) => (z > 100 ? 24 : z > 94 ? (z - 94) * 4 : 0)
      const stage = await film({ height, cell: 2, size: 800 }, { x: 0, z: 130 })
      stage.vehicle.respawn({ x: 0, z: 118, speed })
      const { low, step } = strides(stage, 4, () => ({ throttle: 0.4 }), rate)
      within(low, 0.15, 100, `${rate} fps, ${speed} m/s: metres above the ground`)
      within(step, 0, 75, `${rate} fps, ${speed} m/s: metres per second around the car`)
    }
})

test('under a low deck the eye stays below it', async () => {
  for (const view of ['chase', 'close']) {
    const stage = await film()
    stage.physics.addStatics([
      { shape: 'box', half: [14, 0.3, 40], at: [0, 3.7, -30], surface: 'wood' },
      { shape: 'box', half: [14, 1.7, 0.5], at: [0, 1.7, 5], surface: 'stone' }
    ])
    stage.rig.view = view
    stage.shoot(0.2)
    stage.rig.snap(stage.state)
    let high = 0
    const { hidden } = strides(stage, 3, (car, spent) => {
      high = Math.max(high, stage.camera.position.y)
      return { throttle: spent > 1 ? 0.6 : 0 }
    })
    within(high, 1, 3.4, `${view}: height of the eye`)
    within(hidden, 0, 0.05, `${view}: seconds without the car`)
  }
})

test('a wreck pulls the picture back without a cut', async () => {
  const stage = await film({}, { x: 0, z: 0, speed: 8 })
  stage.shoot(0.6, () => ({ throttle: 0.4 }))
  const place = new Vector3(NaN)
  stage.events.on('wreck', ({ position }) => void place.copy(position))
  const near = stage.camera.position.distanceTo(stage.state.position)
  const { x, y, z } = stage.state.position
  for (let i = 0; i < 2; i++) stage.physics.blast({ x: x + 0.4, y: y + 0.4, z: z - 0.6 }, 7, 22)
  const past = stage.camera.position.clone()
  let fastest = 0
  stage.shoot(1.2, () => ({}), (_, dt) => {
    fastest = Math.max(fastest, stage.camera.position.distanceTo(past) / dt)
    past.copy(stage.camera.position)
  })
  within(fastest, 5, 100, 'metres per second of the eye')
  within(past.distanceTo(place) / near, 1.15, 1.8, 'share of the distance before')
})

test('landings dip, explosions roll the picture, both stay quiet with reduced motion', async () => {
  const heights = []
  for (const still of [true, false]) {
    const stage = await film()
    stage.rig.still = still
    const tilt = () => Math.abs(degrees(Math.asin(new Vector3(1, 0, 0).applyQuaternion(stage.camera.quaternion).y)))
    let roll = 0
    stage.shoot(0.5)
    stage.rig.kick(0.75)
    stage.shoot(0.5, null, () => {
      roll = Math.max(roll, tilt())
    })
    stage.shoot(1)
    within(tilt(), 0, 0.2, 'degrees of roll left after a second and a half')
    const track = []
    stage.shoot(0.1, () => ({ hop: 1 }), () => track.push(stage.camera.position.y))
    stage.shoot(1.8, () => ({}), () => track.push(stage.camera.position.y))
    heights.push(track)
    if (still) within(roll, 0, 0.01, 'degrees of roll with reduced motion')
    else within(roll, 2, 9, 'degrees of roll next to an explosion')
  }
  const dip = heights[0].map((height, i) => height - heights[1][i])
  within(Math.max(...dip), 0.06, 0.6, 'metres of dip after a landing')
  within(Math.abs(dip.at(-1)), 0, 0.02, 'metres of dip left at the end')
})

test('the driver sits in the visible cabin: it never swings away or into the eye', async () => {
  const ride = async (seated, still = false) => {
    const stage = await film()
    const { rig, state, camera } = stage
    const beat = new Beat(state, fitTo(HOME))
    const chassis = new Chassis()
    const bones = new Rig()
    const calm = new Vector3()
    const look = rig.update
    rig.update = (frame, car) => {
      beat.begin(frame.dt, frame.time, calm)
      chassis.step(bones, beat)
      look.call(rig, frame, car)
    }
    rig.view = 'hood'
    rig.still = still
    if (seated) rig.cabin = beat.body
    const eye = new Vector3()
    const gaze = new Vector3()
    const back = new Quaternion()
    const inside = new Matrix4()
    const rest = new Vector3()
    let astray = 0
    let turned = 0
    stage.shoot(1)
    const measure = () => {
      back.copy(state.quaternion).invert()
      inside.copy(beat.body).invert()
      eye.copy(camera.position).sub(state.position).applyQuaternion(back).applyMatrix4(inside)
      camera.getWorldDirection(gaze).applyQuaternion(back).transformDirection(inside)
    }
    measure()
    rest.copy(eye)
    const ahead = gaze.clone()
    stage.shoot(8, (_, t) => (t < 2 ? { throttle: 1, boost: true } : t < 3 ? { brake: 1 } : t < 6 ? { throttle: 1, steer: Math.sin(t * 4) } : t < 6.1 ? { throttle: 1, hop: 1 } : { throttle: 1 }), () => {
      measure()
      astray = Math.max(astray, eye.distanceTo(rest))
      turned = Math.max(turned, degrees(gaze.angleTo(ahead)))
    })
    return { astray, turned }
  }
  const [loose, seated, level] = [await ride(false), await ride(true), await ride(true, true)]
  within(loose.astray, 0.1, 1, 'metres the cabin swings around an eye that rides the physics body')
  within(seated.astray, 0, 0.002, 'metres the cabin swings around the driver')
  within(seated.turned, 0.5, 12, 'degrees the cabin leans in the picture')
  within(level.astray, 0, 0.002, 'metres the cabin swings with less motion asked for')
})

test('a teleport cuts, a wreck is watched from outside, even from the bonnet', async () => {
  const stage = await film()
  stage.rig.view = 'hood'
  stage.shoot(0.5)
  within(stage.camera.position.distanceTo(stage.state.position), 0.5, 2.5, 'metres to the bonnet')
  stage.physics.blast({ x: 0.4, y: 0.4, z: 0 }, 7, 22)
  stage.shoot(0.6)
  within(stage.camera.position.distanceTo(stage.state.position), 5, 20, 'metres while the car flies in pieces')
  stage.shoot(3)
  within(stage.camera.position.distanceTo(stage.state.position), 0.5, 2.5, 'metres to the bonnet again')
  stage.rig.view = 'chase'
  stage.vehicle.respawn({ x: 300, z: 300 })
  stage.shoot(0.05)
  within(stage.camera.position.distanceTo(stage.state.position), 5, 12, 'metres right after a jump across the map')
})

test('the place of a wreck stays in the middle of the picture until the car is back', async () => {
  for (const view of ['chase', 'close', 'hood']) {
    const stage = await film({}, { x: 0, z: 0, speed: 12 })
    stage.rig.view = view
    stage.shoot(0.4, () => ({ throttle: 1 }))
    const place = new Vector3(NaN)
    let back = false
    stage.events.on('wreck', ({ position }) => void place.copy(position))
    stage.events.on('repaired', () => void (back = true))
    const { x, y, z } = stage.state.position
    for (let i = 0; i < 2; i++) stage.physics.blast({ x: x + 0.4, y: y + 0.4, z: z - 0.6 }, 7, 22)
    const seen = new Vector3()
    let worst = 0
    let checked = 0
    stage.shoot(2.6, () => ({}), (spent) => {
      if (back || spent < 0.35) return
      seen.copy(place).project(stage.camera)
      worst = Math.max(worst, Math.abs(seen.x), Math.abs(seen.y))
      checked++
    })
    assert.ok(checked > 60, `${view}: only ${checked} frames of the wreck`)
    within(worst, 0, 0.45, `${view}: how far the wreck leaves the middle`)
    assert.ok(back, `${view}: the car came back`)
  }
})

test('the diorama looks from a fixed direction, high and far, and comes down again', async () => {
  const stage = await film({}, { x: 0, z: 300 })
  stage.rig.view = 'diorama'
  const direction = () => {
    const way = stage.rig.eye.clone().sub(stage.rig.target)
    return [degrees(Math.atan2(way.x, way.z)), degrees(Math.asin(way.y / way.length())), way.length()]
  }
  stage.shoot(1, () => ({ throttle: 1 }))
  const first = direction()
  stage.shoot(3, () => ({ throttle: 1, steer: 1 }))
  const second = direction()
  within(Math.abs(first[0] - second[0]), 0, 0.01, 'degrees the camera turned with the car')
  within(first[1], 30, 40, 'degrees above the horizon')
  within(first[2], 28, 45, 'metres away')
  within(stage.camera.fov, 18, 34, 'degrees of view')
})

test('the diorama comes down before a tunnel under a hill and rises after it', async () => {
  for (const speed of [12, 26]) {
    const height = (x, z) => (Math.abs(z - 200) < 44 ? Math.min(40, Math.max(0, Math.abs(x) - 4.4) * 30) : 0)
    const stage = await film({ height, cell: 1, size: 700 }, { x: 0, z: 300 })
    stage.physics.addStatics([{ shape: 'box', half: [8, 5, 42], at: [0, 11.5, 200], surface: 'stone' }])
    stage.rig.view = 'diorama'
    stage.vehicle.respawn({ x: 0, z: 240 + speed * 1.6, speed })
    stage.rig.snap(stage.state)
    const { near, hidden } = strides(stage, 1.6 + 85 / speed, () => ({ throttle: speed > 20 ? 0.8 : 0.3 }))
    within(near, 3.2, 12, `${speed} m/s: metres to the car in the tunnel`)
    within(hidden, 0, 0.12, `${speed} m/s: seconds without the car`)
    stage.shoot(2.5, () => ({ throttle: 0.5 }))
    within(stage.camera.position.distanceTo(stage.state.position), 24, 60, `${speed} m/s: metres to the car behind it`)
  }
})

test('the diorama stays up over a narrow bridge', async () => {
  const stage = await film({}, { x: 0, z: 300 })
  stage.physics.addStatics([{ shape: 'box', half: [30, 0.5, 2.5], at: [0, 7, 240], surface: 'stone' }])
  stage.rig.view = 'diorama'
  stage.vehicle.respawn({ x: 0, z: 275, speed: 25 })
  stage.rig.snap(stage.state)
  const { near } = strides(stage, 3, () => ({ throttle: 0.7 }))
  within(near, 24, 60, 'nearest')
})

test('a cut to the foot of a cliff never starts the diorama inside the mountain', async () => {
  for (const tall of [24, 60]) {
    const height = (x, z) => Math.min(tall, Math.max(0, x + z - 14) * 4)
    const stage = await film({ height, cell: 2, size: 800 }, { x: -200, z: -200 })
    stage.rig.view = 'diorama'
    stage.shoot(0.5)
    stage.vehicle.respawn({ x: 0, z: 0 })
    let low = 100
    stage.shoot(1.5, () => ({ throttle: 0.5 }), () => {
      const { x, y, z } = stage.camera.position
      low = Math.min(low, y - stage.ground.height(x, z))
    })
    within(low, 0.15, 200, `${tall} m cliff: metres above the ground`)
  }
})

const placeOf = (x, z) => Math.floor(z / CELL + SIDE / 2) * SIDE + Math.floor(x / CELL + SIDE / 2)
const roof = (x0, x1, z0, z1, y, floor = 0) => {
  const columns = []
  for (let z = z0; z < z1; z += CELL) for (let x = x0; x < x1; x += CELL) columns.push([placeOf(x, z), floor, 1 << (Math.floor(y / CELL) - floor - LOW)])
  return columns.sort((a, b) => a[0] - b[0])
}

test('what the occluder file holds comes out as it went in, heights below zero too', () => {
  const columns = [[5, -7, 1], [6, 40, 2 ** 28 - 1], [placeOf(-200, 300), 3, 5], [placeOf(410.2, 410.9), -12, 2 ** 27]].sort((a, b) => a[0] - b[0])
  const back = []
  readVeil(packVeil(columns), (...column) => back.push(column))
  assert.deepEqual(back, columns)
})

test('an awning without a body hides the car from above it, not from below', () => {
  const veils = new Veils()
  const car = new Vector3(0, 1.3, 0)
  assert.equal(veils.clearance(car, new Vector3(0, 6, 8)), 1, 'nothing loaded yet')
  veils.add(packVeil(roof(-3, 3, 3, 6, 3.6)))
  veils.add(packVeil(roof(-3, 3, 40, 43, 3.6)))
  within(veils.clearance(car, new Vector3(0, 6, 8)), 0.3, 0.7, 'share of the way that is free')
  assert.equal(veils.clearance(car, new Vector3(0, 2.6, 8)), 1, 'under the awning')
  assert.equal(veils.clearance(car, new Vector3(0, 6, -8)), 1, 'on the other side')
  assert.equal(veils.clearance(car, new Vector3(0, 40, 4)), 1, 'steep, over its edge')
  assert.ok(veils.clearance(new Vector3(0, 1.3, 37), new Vector3(0, 6, 45)) < 1, 'the second region counts as well')
  veils.add(packVeil(roof(-3, 3, 3, 6, 9, 10)))
  assert.ok(veils.clearance(car, new Vector3(0, 6, 8)) < 1, 'two regions on one spot keep both heights')
  assert.ok(veils.clearance(new Vector3(0, 7, 0), new Vector3(0, 10, 8)) < 1)
})

test('with an awning behind the car the eye finds a place that sees it', async () => {
  const stage = await film({}, { x: 0, z: 0 })
  const { rig, state, shoot, camera } = stage
  rig.veils.add(packVeil(roof(-4, 4, 3, 12, 3)))
  rig.snap(state)
  const from = new Vector3()
  const seen = () => rig.veils.clearance(from.copy(state.position).setY(state.position.y + 1.3), camera.position)
  assert.equal(seen(), 1, 'after a cut')
  let hidden = 0
  shoot(2, () => ({ throttle: 0.2 }), (spent) => {
    if (spent > 0.4 && seen() < 1) hidden++
  })
  assert.equal(hidden, 0)
})

test('what is no roof only counts for the cut, not for the high view, also with a lower floor', () => {
  const veils = new Veils()
  const post = (x, z, floor, mask) => packVeil([[placeOf(x, z), floor, mask]])
  const meets = (y) => veils.meets(0, y, 0, 0, y, 8, 0, 1)
  veils.add(post(0, 4, -1, 0b11111), true)
  within(meets(1), 0.5, 0.57, 'share of the way to the post')
  assert.equal(meets(4), 1, 'over the post')
  assert.equal(veils.clearance(new Vector3(0, 1.2, 0), new Vector3(0, 1.2, 8)), 1, 'the high view does not care')
  veils.add(post(0, 4, 0, 1 << 6))
  assert.ok(meets(1) < 1 && meets(4.2) < 1 && meets(3.4) === 1, 'post and roof share a column')
  assert.ok(veils.clearance(new Vector3(0, 4.2, 0), new Vector3(0, 4.2, 8)) < 1)
  veils.add(post(0, 4, -3, 1), true)
  assert.ok(meets(-0.4) < 1 && meets(1) < 1 && meets(4.2) < 1 && meets(3.4) === 1, 'a lower floor moves nothing')
  assert.ok(veils.maps(0, 4) && !veils.maps(60, 4))
})

test('the leaning cut starts where it is asked to, in both kinds of depth', () => {
  for (const system of [WebGLCoordinateSystem, WebGPUCoordinateSystem]) {
    const camera = new PerspectiveCamera(49, 16 / 9, 0.2, 5200)
    camera.coordinateSystem = system
    camera.position.set(3, 4, 5)
    camera.lookAt(0, 1, -4)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    const way = new Vector3(-3, 0, -9).normalize().multiplyScalar(Math.cos(0.5)).setY(-Math.sin(0.5))
    slant(camera, way.x, way.y, way.z, 3)
    const depth = (far, across) => new Vector3(across, 0, 0).addScaledVector(way, far).add(camera.position).project(camera).z
    const first = system === WebGLCoordinateSystem ? -1 : 0
    for (const across of [-1, 0, 1]) {
      const own = 3 - across * way.x
      assert.ok(Math.abs(depth(own, across) - first) < 1e-5, 'the plane itself')
      assert.ok(depth(own - 0.1, across) < first && depth(own + 0.1, across) > first, 'nearer goes, farther stays')
      within(depth(400, across), first, 1, 'far things stay in the picture')
    }
    const back = camera.projectionMatrix.clone().multiply(camera.projectionMatrixInverse)
    assert.ok(back.elements.every((value, i) => Math.abs(value - (i % 5 ? 0 : 1)) < 1e-6), 'the inverse follows')
  }
})

test('the outline of the car follows its turns and grows with the floats', () => {
  const level = new Quaternion()
  within(-bulkOf(level, 0, 0, -1), 2.04, 2.3, 'metres to the back of the car')
  within(-bulkOf(level, 1, 0, 0), 1.17, 1.4, 'metres to its side')
  within(-bulkOf(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2), 0, 0, -1), 1.17, 1.4, 'metres to its side when it stands across')
  within(-bulkOf(level, 0, -1, 0), 3.1, 3.3, 'metres to the top')
  within(-bulkOf(level, 0, 0, -1, true), 3.25, 3.5, 'metres to the motor behind the floats')
})

test('posts, awnings and hills: the cut opens them and never touches the car or the ground in view', async () => {
  const height = (x, z) => 1.6 * Math.sin(x * 0.07) * Math.cos(z * 0.05)
  const stage = await film({ height, cell: 2, size: 800 }, { x: 0, z: 180 })
  const { rig, camera, state, ground } = stage
  const posts = Array.from({ length: 50 }, (_, k) => [1.8 * Math.sin(k * 2.4), 172 - k * 7])
  rig.veils.add(packVeil(posts.map(([x, z]) => [placeOf(x, z), Math.floor(height(x, z) / CELL) - 1, 0b1111111111]).sort((a, b) => a[0] - b[0])), true)
  rig.veils.add(packVeil(roof(-6, 6, 60, 64, 4.4)))
  const corners = [[1.06, -0.3, 2.04], [1.06, 1.3, 2.04], [1.06, -0.3, -2.04], [1.06, 1.3, -2.04], [0.75, 2.85, 1.98], [0.75, 2.85, -0.9], [1.17, 3.1, 1.07]].flatMap(([x, y, z]) => [new Vector3(x, y, z), new Vector3(-x, y, z)])
  const at = new Vector3()
  let sliced = 0
  let torn = 0
  let opened = 0
  let frames = 0
  const pace = new Vector3()
  const past = new Vector3()
  let hidden = 0
  let longest = 0
  let step = 0
  const weave = () => {
    const { x, z } = state.position
    const want = 3 * Math.sin(z * 0.11)
    return { throttle: state.speed < 14 ? 0.8 : 0, steer: Math.max(-0.6, Math.min(0.6, (want - x) * 0.2 - state.forward.x * 1.4)) }
  }
  stage.shoot(14, weave, (_, dt) => {
    for (const corner of corners) {
      at.copy(corner).applyQuaternion(state.quaternion).add(state.position)
      if (drawn(camera, at.x, at.y, at.z) < 0) sliced++
    }
    const e = camera.matrixWorld.elements
    const tall = Math.tan((camera.fov * Math.PI) / 360)
    for (const side of [-0.98, -0.5, 0, 0.5, 0.98]) {
      at.set(e[0] * side * tall * camera.aspect - e[4] * tall * 0.98 - e[8], e[1] * side * tall * camera.aspect - e[5] * tall * 0.98 - e[9], e[2] * side * tall * camera.aspect - e[6] * tall * 0.98 - e[10])
      for (let far = 0; far < 14; far += 0.05) {
        const { x, y, z } = camera.position
        if (y + at.y * far > ground.height(x + at.x * far, z + at.z * far)) continue
        if (drawn(camera, x + at.x * far, y + at.y * far, z + at.z * far) < 0) torn++
        break
      }
    }
    if (drawn(camera, ...camera.position.clone().lerp(state.position, 0.3).toArray()) < 0) opened++
    pace.copy(camera.position).sub(state.position)
    if (frames++) step = Math.max(step, pace.distanceTo(past) / dt)
    past.copy(pace)
    hidden = covered(stage) ? hidden + dt : 0
    longest = Math.max(longest, hidden)
  })
  assert.equal(sliced, 0, 'corners of the car cut off')
  assert.equal(torn, 0, 'holes in the ground')
  within(opened / frames, 0.3, 0.9, 'share of the frames with the cut wide open')
  within(longest, 0, 0.25, 'seconds a post stays in front of the car')
  within(step, 0, 20, 'metres per second around the car')
})

test('a steep bank beside the road does not keep the posts in front of the car', async () => {
  const stage = await film({ height: (x) => Math.min(7, Math.max(0, x - 2.6) * 1.7), cell: 1, size: 400 }, { x: 0, z: 120 })
  const { rig, state } = stage
  rig.veils.add(packVeil(Array.from({ length: 24 }, (_, k) => [placeOf(0, 110 - k * 9), -1, 0b1111111111]).sort((a, b) => a[0] - b[0])), true)
  let hidden = 0
  let longest = 0
  stage.shoot(12, () => ({ throttle: state.speed < 12 ? 0.7 : 0, steer: Math.max(-0.6, Math.min(0.6, state.position.x * -0.2 - state.forward.x * 1.4)) }), (_, dt) => {
    hidden = covered(stage) ? hidden + dt : 0
    longest = Math.max(longest, hidden)
  })
  assert.ok(state.position.z < 20, 'the car went past a dozen posts')
  within(longest, 0, 0.25, 'seconds a post stays in front of the car')
})

const ROOFS = {
  awnings: [240, 230, 220, 210, 200].map((z) => [z, z - 4]),
  halls: [[240, 216], [206, 186]]
}

test('the diorama takes the roofs off over the car, stays where it is and puts them back', async () => {
  for (const [name, roofs] of Object.entries(ROOFS)) {
    const stage = await film({}, { x: 0, z: 300 })
    const { rig, state, vehicle, camera } = stage
    for (const [from, to] of roofs) rig.veils.add(packVeil(roof(-8, 8, to, from, 4)))
    rig.view = 'diorama'
    vehicle.respawn({ x: 0, z: 262, speed: 14 })
    rig.snap(state)
    const at = new Vector3()
    const before = drawn(camera, ...at.copy(camera.position).lerp(state.position, 0.5).toArray())
    assert.ok(before > 0, `${name}: nothing is cut half way to the car on the open road`)
    let hidden = 0
    let longest = 0
    let steep = 0
    let near = 100
    let open = 0
    stage.shoot(6, () => ({ throttle: state.speed < 14 ? 0.5 : 0 }), (_, dt) => {
      hidden = covered(stage) ? hidden + dt : 0
      longest = Math.max(longest, hidden)
      const way = at.copy(camera.position).sub(state.position)
      steep = Math.max(steep, degrees(Math.asin(way.y / way.length())))
      near = Math.min(near, way.length())
      if (drawn(camera, ...at.copy(camera.position).lerp(state.position, 0.5).toArray()) < 0) open += dt
    })
    assert.ok(state.position.z < 186, `${name}: the car went under all of them`)
    within(longest, 0, 0.2, `${name}: seconds without the car`)
    within(steep, 30, 41, `${name}: degrees above the horizon`)
    within(near, 26, 60, `${name}: nearest`)
    within(open, 2, 5.6, `${name}: seconds with a roof off`)
    stage.shoot(3, () => ({ throttle: 0.3 }))
    assert.ok(drawn(camera, ...at.copy(camera.position).lerp(state.position, 0.5).toArray()) > 0, `${name}: whole again`)
  }
})

test('the open roof never cuts the car, never tears the ground and never stirs the camera', async () => {
  const height = (x, z) => 3 * Math.sin(x * 0.06) * Math.cos(z * 0.05) + Math.min(9, Math.max(0, x - 9) * 0.9)
  for (const aspect of [16 / 9, 0.49]) {
    const stage = await film({ height, cell: 2, size: 800 }, { x: 0, z: 180 })
    const { rig, camera, state, ground } = stage
    camera.aspect = aspect
    const slabs = [[-7, 7, 140, 150], [-7, 7, 118, 130], [-3, 7, 84, 100], [-7, 7, 50, 74]]
    for (const [x0, x1, z0, z1] of slabs) rig.veils.add(packVeil(roof(x0, x1, z0, z1, height(0, (z0 + z1) / 2) + 6)))
    rig.view = 'diorama'
    rig.snap(state)
    const at = new Vector3()
    const way = new Vector3()
    const past = [new Vector3(), new Vector3()]
    let torn = 0
    let sliced = 0
    let frames = 0
    let stir = 0
    const weave = () => ({ throttle: state.speed < 13 ? 0.8 : 0, steer: Math.max(-0.6, Math.min(0.6, state.position.x * -0.15 - state.forward.x * 1.4)) })
    stage.shoot(12, weave, (_, dt) => {
      for (const [x, y, z] of [[1.06, 0, 2.04], [1.06, 1.3, -2.04], [0.75, 2.85, 1.98], [1.17, 3.1, 1.07]]) for (const side of [1, -1]) {
        at.set(x * side, y, z).applyQuaternion(state.quaternion).add(state.position)
        if (drawn(camera, at.x, at.y, at.z) < 0) sliced++
      }
      if (frames % 4 === 0) for (const across of [-0.96, -0.5, 0, 0.5, 0.96]) for (const up of [-0.96, -0.6, -0.2, 0.3, 0.9]) {
        way.set(across, up, 0.5).unproject(camera).sub(camera.position).normalize()
        for (let far = 2; far < 110; far += 0.25) {
          const [x, y, z] = [camera.position.x + way.x * far, camera.position.y + way.y * far, camera.position.z + way.z * far]
          if (y > ground.height(x, z)) continue
          if (drawn(camera, x, y, z) < 0) torn++
          break
        }
      }
      at.copy(camera.position).sub(state.position)
      if (frames++ > 1) stir = Math.max(stir, (Math.hypot(...[0, 1, 2].map((k) => at.getComponent(k) - 2 * past[0].getComponent(k) + past[1].getComponent(k)))) / dt / dt)
      past[1].copy(past[0])
      past[0].copy(at)
    })
    assert.ok(state.position.z < 50, 'the car went under all of them')
    assert.equal(sliced, 0, `${aspect}: corners of the car cut off`)
    assert.equal(torn, 0, `${aspect}: holes in the ground`)
    within(stir, 0, aspect > 1 ? 200 : 320, `${aspect}: metres per second squared around the car`)
  }
})

test('arriving at the lake the camera shows the castle and the moon over the car, then looks at the road again', async () => {
  const arrival = { x: 193, z: 5.4, yaw: -2.443 }
  const tower = new Vector3(289.4, 95, 120.3)
  const arrive = async (aspect, spot = arrival, still = false) => {
    const stage = await film({ height: () => 16.2 }, spot)
    stage.camera.aspect = aspect
    stage.rig.still = still
    stage.rig.snap(stage.state)
    const at = new Vector3()
    const high = (point) => at.copy(point).project(stage.camera).y
    const wheels = () => high(at.set(1, 0, 2.3).applyQuaternion(stage.state.quaternion).add(stage.state.position))
    const gaze = () => degrees(Math.asin(stage.camera.getWorldDirection(at).y))
    return { ...stage, high, wheels, gaze }
  }
  for (const aspect of [16 / 9, 844 / 390, 390 / 664, 0.49]) {
    const stage = await arrive(aspect)
    for (const seconds of [0.1, 5.4]) {
      stage.shoot(seconds)
      within(stage.high(tower), 0.7, 0.92, `${aspect}: height of the highest tower in the picture`)
      within(stage.wheels(), -0.92, -0.2, `${aspect}: height of the wheels`)
    }
    const { gaze } = await arrive(aspect, { ...arrival, yaw: 0.6 })
    let before = stage.gaze()
    let fastest = 0
    stage.shoot(3.5, undefined, (_, dt) => {
      const now = stage.gaze()
      fastest = Math.max(fastest, Math.abs(now - before) / dt)
      before = now
    })
    within(stage.gaze() - gaze(), -0.6, 0.6, `${aspect}: degrees from the usual view afterwards`)
    within(fastest, 1, 24, `${aspect}: degrees per second on the way down`)
  }
  const elsewhere = { x: 0, z: 200, yaw: 0.6 }
  const usual = (await arrive(16 / 9, elsewhere)).gaze()
  const [eager, other] = await Promise.all([arrival, elsewhere].map((spot) => arrive(16 / 9, spot)))
  for (const stage of [eager, other]) {
    stage.shoot(0.5)
    stage.shoot(2.8, () => ({ throttle: 0.6 }))
  }
  within(eager.gaze() - other.gaze(), -0.6, 0.6, 'degrees from the usual view while driving off')
  const curious = await arrive(16 / 9)
  curious.rig.look(0.01, 0, 1, 0)
  curious.shoot(2.2)
  within(curious.gaze() - usual, -0.8, 0.8, 'degrees from the usual view after a look around')
  within((await arrive(16 / 9, arrival, true)).gaze() - usual, -0.6, 0.6, 'degrees from the usual view with reduced motion')
})

test('a glide that starts in motion goes on with the speed the camera had', async () => {
  const stage = await film({}, { x: 0, z: 300 })
  const { rig, camera, state } = stage
  rig.view = 'diorama'
  rig.snap(state)
  const past = new Vector3()
  const now = new Vector3()
  let speed = 0
  const follow = (_, dt) => {
    now.copy(camera.position).sub(state.position)
    speed = now.distanceTo(past) / dt
    past.copy(now)
  }
  rig.view = 'chase'
  rig.glide(0.8)
  stage.shoot(0.4, () => ({ throttle: 0.6 }), follow)
  const before = speed
  within(before, 15, 200, 'metres per second half way down')
  rig.glide(0.8)
  stage.shoot(1 / 60, () => ({ throttle: 0.6 }), follow)
  within(speed / before, 0.7, 1.3, 'share of that speed one frame after a new glide')
  stage.shoot(1.5, () => ({ throttle: 0.6 }), follow)
  within(now.length(), 4, 14, 'metres to the car in the end')
})

test('the picture shakes with the blows the car takes, not with those of loose things', async () => {
  const stage = await film({}, { x: 0, z: 0 })
  const { physics, vehicle, events, rig, camera, shoot } = stage
  events.on('impact', ({ force }) => rig.kick(Math.min(0.8, force * 0.7)))
  const crate = (id, x, y, z, mass) => ({ id, shape: 'box', half: [0.6, 0.6, 0.6], at: [x, y, z], mass, impact: 'wood', friction: 0.6, sleeping: false })
  physics.addDynamics([crate('a', 14, 12, -20, 60), crate('b', -14, 9, -18, 400), crate('c', 10, 15, -26, 20)])
  physics.addStatics([{ shape: 'box', half: [30, 4, 1], at: [0, 4, -90], surface: 'stone' }])
  let hits = 0
  events.on('impact', () => hits++)
  const quiet = camera.quaternion.clone()
  let swing = 0
  shoot(2.5, () => ({}), () => (swing = Math.max(swing, camera.quaternion.angleTo(quiet))))
  assert.ok(hits > 2, 'the crates did fall')
  within(swing, 0, 0.0005, 'radians while crates fall twenty metres away')
  vehicle.respawn({ x: 0, z: -50, speed: 26 })
  rig.snap(stage.state)
  const last = camera.quaternion.clone()
  let jolt = 0
  shoot(1.6, () => ({ throttle: 1 }), () => {
    jolt = Math.max(jolt, camera.quaternion.angleTo(last))
    last.copy(camera.quaternion)
  })
  assert.ok(jolt > 0.008, `a wall at 26 m/s is felt, ${jolt.toFixed(4)} radians in one frame`)
})

test('a crest never covers the camera, even when the player looks from right above the water', async () => {
  for (const view of ['chase', 'photo']) {
    const stage = await film({ size: 1600, height: () => -20, water: () => 0 })
    let now = 0
    stage.physics.setWaves((x, z) => waveHeight(x, z, now, 1))
    stage.rig.tide = (x, z) => stage.physics.water.height(x, z)
    stage.rig.view = view
    let least = Infinity
    stage.shoot(40, (_, time) => ({ throttle: time % 20 < 10 ? 1 : 0.2, steer: Math.sin(time * 0.7) * 0.6 }), (spent, dt) => {
      now += dt
      stage.rig.look(0.004, 0.02, 0, spent)
      const { x, y, z } = stage.camera.position
      if (spent > 1) least = Math.min(least, y - stage.physics.water.height(x, z))
    })
    assert.ok(stage.state.afloat, 'afloat')
    assert.ok(least > 0.2, `${view}: camera ${least.toFixed(2)} m above the water at the worst moment`)
  }
})

test('leaving photo mode gives back the distance and the angle the driver had', async () => {
  const stage = await film()
  const { rig, camera, state } = stage
  rig.look(0, 0, 1.3, 0)
  stage.shoot(1.5)
  const own = camera.position.clone().sub(state.position)
  for (const [turn, rise, zoom] of [[1.2, -0.6, 0.3], [-2.4, -0.4, 5]]) {
    rig.view = 'photo'
    rig.glide(0.7)
    stage.shoot(0.2)
    rig.look(turn, rise, zoom, 2)
    stage.shoot(1.5)
    const far = camera.position.distanceTo(state.position)
    assert.ok(zoom < 1 ? far < 5 : far > 12, `the picture is taken from ${far.toFixed(1)} m`)
    rig.view = 'chase'
    rig.glide(0.7)
    stage.shoot(2)
    within(camera.position.clone().sub(state.position).distanceTo(own), 0, 0.1, 'metres away from where the driver had the camera')
  }
})

test('in the seat a drag turns the head and a pinch narrows the view, and the other views know nothing of it', async () => {
  const stage = await film()
  const { rig, camera, state } = stage
  stage.shoot(1.5)
  const own = camera.position.clone().sub(state.position)
  const ahead = new Vector3()
  const seen = new Vector3()
  rig.view = 'hood'
  stage.shoot(1)
  camera.getWorldDirection(ahead)
  const { fov } = camera
  rig.look(-0.8, 0, 0.7, 3)
  stage.shoot(1)
  camera.getWorldDirection(seen)
  within(degrees(ahead.angleTo(seen)), 42, 48, 'degrees the head turned')
  assert.ok(seen.x > 0.5, 'to the right')
  within(camera.fov / fov, 0.69, 0.71, 'share of the opening left')
  rig.look(-9, -9, 1, 4)
  stage.shoot(1)
  camera.getWorldDirection(seen)
  within(degrees(ahead.angleTo(seen)), 80, 110, 'degrees at most')
  rig.cycle()
  stage.shoot(2)
  within(camera.position.clone().sub(state.position).distanceTo(own), 0, 0.1, 'metres away from the usual view')
  rig.view = 'free'
  rig.look(1, 0.4, 2, 9)
  rig.view = 'chase'
  stage.shoot(1)
  within(camera.position.clone().sub(state.position).distanceTo(own), 0, 0.1, 'metres away after a pinch during a ride')
})

test('the camera glances up at something in the sky, keeps the car in view and comes back', async () => {
  const stage = await film()
  const way = new Vector3()
  const pitch = () => Math.asin(stage.camera.getWorldDirection(way).y)
  stage.shoot(1)
  const flat = pitch()
  const { position, forward } = stage.state
  const above = { x: position.x + forward.x * 45, y: position.y + 16, z: position.z + forward.z * 45 }
  let lowest = 1
  stage.shoot(2, null, () => {
    stage.rig.heed(above)
    lowest = Math.min(lowest, new Vector3().copy(stage.state.position).project(stage.camera).y)
  })
  within(degrees(pitch() - flat), 4, 12, 'glance')
  assert.ok(lowest > -0.92, `car at ${lowest.toFixed(2)}`)
  assert.ok(Math.abs(new Vector3(above.x, above.y, above.z).project(stage.camera).y) < 0.9)
  stage.shoot(3)
  within(degrees(pitch() - flat), -0.6, 0.6, 'after')
  stage.shoot(1.5, null, () => stage.rig.heed({ x: position.x - forward.x * 45, y: position.y + 16, z: position.z - forward.z * 45 }))
  within(degrees(pitch() - flat), -0.6, 0.6, 'behind')
  const others = [{ x: position.x - forward.x * 300, y: position.y + 80, z: position.z - forward.z * 300 }, { x: position.x + forward.x * 400, y: position.y + 20, z: position.z + forward.z * 400 }]
  for (const all of [[above, ...others], [...others, above]]) {
    stage.shoot(3)
    stage.shoot(2, null, () => all.forEach((one) => stage.rig.heed(one)))
    within(degrees(pitch() - flat), 4, 12, 'the nearest one ahead')
  }
})

test('a scene lifts the camera over the car and shows both, and lets go when the player looks around', async () => {
  const stage = await film()
  const shown = (spot) => new Vector3(spot.x, spot.y, spot.z).project(stage.camera)
  stage.shoot(1)
  const { position, forward } = stage.state
  const rest = stage.camera.position.clone().sub(position)
  const scene = { x: position.x + forward.x * 16, y: position.y + 2, z: position.z + forward.z * 16 }
  let [last, jump] = [stage.camera.position.clone(), 0]
  const survey = (high, aside) => (_, dt) => {
    stage.rig.survey(scene, high, aside, dt)
    jump = Math.max(jump, stage.camera.position.distanceTo(last) / dt)
    last.copy(stage.camera.position)
  }
  stage.shoot(4, null, survey(2.6, 3))
  const lifted = stage.camera.position.clone().sub(position)
  within(lifted.y - rest.y, 2.3, 2.7, 'lift')
  within(Math.hypot(lifted.x - rest.x, lifted.z - rest.z), 2.6, 3.2, 'aside')
  assert.ok(jump < 5, `the eye runs at ${jump.toFixed(1)} m/s`)
  for (const spot of [position, scene]) for (const axis of ['x', 'y']) within(shown(spot)[axis], -0.9, 0.9, axis)
  const roof = shown({ x: position.x, y: position.y + 3.3, z: position.z })
  assert.ok(shown(scene).y > roof.y, 'the load of the car covers the scene')
  scene.y = position.y + 40
  scene.x = position.x + forward.x * 70
  scene.z = position.z + forward.z * 70
  stage.shoot(4, null, survey(-1.2, 0))
  within(shown(scene).y, 0, 0.98, 'high above')
  assert.ok(shown(position).y > -0.95, 'the car left the picture')
  stage.rig.look(0.4, 0, 1, 1e9)
  stage.shoot(4, null, survey(2.6, 3))
  within(stage.camera.position.y - position.y - rest.y, -0.3, 0.3, 'refused')
  stage.shoot(4)
  stage.rig.snap(stage.state)
  within(stage.camera.position.clone().sub(position).distanceTo(rest), 0, 0.1, 'after')
})

test('while the car flies backwards the camera turns to what it flies away from', async () => {
  const stage = await film()
  stage.shoot(1)
  const { position, forward } = stage.state
  const from = { x: position.x - forward.x * 12, y: position.y + 4, z: position.z - forward.z * 12 }
  const at = { x: position.x, y: position.y, z: position.z }
  const [fx, fz] = [forward.x, forward.z]
  let flown = 0
  stage.vehicle.carry({
    hang: true,
    leave: { x: 0, y: 0, z: 0 },
    carry(real, spot) {
      flown += real
      spot.x = at.x + fx * flown * 18
      spot.y = at.y + 6
      spot.z = at.z + fz * flown * 18
      return flown < 3
    }
  })
  stage.shoot(2.6, null, (_, dt) => stage.rig.survey(from, 1, 0, dt, true))
  const way = stage.camera.getWorldDirection(new Vector3())
  assert.ok(way.x * fx + way.z * fz < -0.8, 'it still looks ahead')
  within(new Vector3(from.x, from.y, from.z).project(stage.camera).x, -0.6, 0.6, 'what it left')
})
