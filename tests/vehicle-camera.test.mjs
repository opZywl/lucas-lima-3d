import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { createRig } from '../dev/fisica.rig.ts'
import { CameraRig } from '../src/camera/rig.ts'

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
  within(cruise - rest, 8, 18, 'degrees wider when cruising')
  within(stage.camera.fov - cruise, 8, 24, 'more degrees with boost')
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
      const head = stage.state.position.clone()
      head.y += 1.3
      if (stage.physics.clearance(head, stage.camera.position, 'camera') < 0.97) hidden++
    })
    within(low, 0.5, 100, `${view}: metres above the ground`)
    assert.equal(blocked, 0, `${view}: frames inside a wall`)
    within(hidden / frames, 0, view === 'diorama' ? 0.35 : 0.06, `${view}: share of frames with the car hidden`)
  }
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
