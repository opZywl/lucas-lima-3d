import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const post = (x, z) => ({ shape: 'box', half: [0.6, 1.2, 0.6], at: [x, 1.2, z], surface: 'stone' })
const crate = (id, x, z) => ({ id, shape: 'box', half: [0.5, 0.5, 0.5], at: [x, 0.5, z], mass: 20, impact: 'wood' })
const down = { x: 0, y: -1, z: 0 }

const land = async () => {
  const rig = await createRig({ size: 1200, cell: 10 })
  const statics = []
  const crates = []
  for (let z = -500; z <= 500; z += 20) {
    statics.push(post(14, z))
    crates.push(crate(`crate${z}`, -14, z))
  }
  rig.physics.addStatics(statics)
  rig.physics.addDynamics(crates)
  rig.vehicle.respawn({ x: 0, z: 0 })
  rig.run(1)
  return { ...rig, statics, crates }
}

test('only what is near the car takes part in the simulation, and it follows the car', async () => {
  const { physics, vehicle, run, statics, crates } = await land()
  const on = () => physics.dynamics.bodies.filter((body) => body.isEnabled()).length
  within(physics.scope.awake, 5, 12, 'posts in the simulation')
  within(on(), 5, 12, 'crates in the simulation')
  vehicle.respawn({ x: 0, z: 400 })
  run(1)
  within(physics.scope.awake, 5, 14, 'posts after the jump')
  within(on(), 5, 14, 'crates after the jump')
  vehicle.respawn({ x: 0, z: 0 })
  run(1)
  physics.dynamics.bodies.forEach((body, i) => {
    const { x, y, z } = body.translation()
    within(Math.hypot(x - crates[i].at[0], y - crates[i].at[1], z - crates[i].at[2]), 0, 0.02, `${crates[i].id} moved`)
  })
  assert.equal(statics.length, 51)
})

test('coming back to a place wakes nothing, however often, and a pile stands as it was left', async () => {
  const { physics, vehicle, run } = await land()
  const { dynamics } = physics
  const pile = []
  for (let level = 0; level < 4; level++) for (let i = 0; i < 4 - level; i++) pile.push({ ...crate(`pile${level}${i}`, 0, 0), at: [30, 0.5 + level * 1.001, (i - (3 - level) / 2) * 1.02] })
  physics.addDynamics(pile)
  run(0.5)
  for (let visit = 0; visit < 4; visit++) {
    vehicle.respawn({ x: 0, z: visit % 2 ? 0 : 300 })
    let most = 0
    run(0.6, () => ({}), () => {
      most = Math.max(most, dynamics.bodies.filter((body) => body.isEnabled() && !body.isSleeping()).length)
    })
    assert.equal(most, 0, `things awake after visit ${visit}`)
  }
  for (const { id, at } of pile) {
    const { x, y, z } = dynamics.bodies[dynamics.find(id)].translation()
    within(Math.hypot(x - at[0], y - at[1], z - at[2]), 0, 0.005, `${id} moved`)
  }
})

test('rays find what is far away as if nothing had been switched off', async () => {
  const { physics, statics } = await land()
  for (const { at } of statics) {
    const hit = physics.raycast({ x: at[0], y: 30, z: at[2] }, down, 40, 'solid')
    within(hit.distance, 27.55, 27.65, `post at ${at[2]}`)
    assert.equal(physics.surfaceOf(hit.collider), 'stone')
  }
  const long = physics.raycast({ x: 14, y: 1, z: 1000 }, { x: 0, y: 0, z: -1 }, 900, 'camera')
  within(long.distance, 499, 500, 'metres to the farthest post')
  assert.ok(physics.clearance({ x: 13, y: 1, z: 300 }, { x: 13, y: 1, z: 330 }, 'camera') === 1)
  assert.ok(physics.clearance({ x: 0, y: 1, z: 300 }, { x: 30, y: 1, z: 300 }, 'camera') < 0.5)
})

test('driving three hundred metres hits every post and every crate on the way', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 1200, cell: 10 })
  physics.addDynamics(Array.from({ length: 12 }, (_, i) => crate(`way${i}`, 0, -60 - i * 26)))
  physics.addStatics([{ shape: 'box', half: [6, 2, 0.5], at: [0, 2, -420], surface: 'stone' }])
  const crashes = []
  events.on('crash', ({ force, position }) => crashes.push([force, position.z]))
  vehicle.respawn({ x: 0, z: 0 })
  const time = run(20, () => ({ throttle: 1, steer: state.position.x > 0.2 ? -0.2 : state.position.x < -0.2 ? 0.2 : 0 }), () => state.position.z < -412)
  assert.ok(time < 20, `reached only ${state.position.z.toFixed(0)}`)
  run(1.2, () => ({ throttle: 1 }))
  assert.ok(state.position.z > -421, 'the wall far away stops it')
  assert.ok(crashes.some(([force, z]) => force > 0.3 && z < -410))
  physics.dynamics.bodies.forEach((body, i) => {
    const { x, y, z } = body.translation()
    assert.ok(Math.hypot(x, z + 60 + i * 26) > 1, `crate ${i} was driven through`)
    within(y, 0.1, 40, `height of crate ${i}`)
  })
})

test('a body somebody switched off stays off until they switch it on', async () => {
  const { physics, vehicle, run } = await land()
  const { bodies } = physics.dynamics
  const index = physics.dynamics.find('crate0')
  bodies[index].setEnabled(false)
  run(0.5)
  vehicle.respawn({ x: 0, z: 400 })
  run(0.5)
  vehicle.respawn({ x: 0, z: 0 })
  run(0.5)
  assert.equal(bodies[index].isEnabled(), false)
  bodies[index].setEnabled(true)
  run(0.5)
  assert.equal(bodies[index].isEnabled(), true)
})

test('a slow machine gets fewer and longer steps, and the car does not notice', async () => {
  const drive = async (dt, seconds = 3) => {
    const { physics, state, run } = await createRig({ size: 900, cell: 10 })
    let most = 0
    run(1, () => ({}), () => void 0, dt)
    run(seconds, () => ({ throttle: 1 }), () => void (most = Math.max(most, physics.steps)), dt)
    return { most, far: -state.position.z, step: physics.step }
  }
  const fine = await drive(1 / 60)
  const slow = await drive(1 / 24)
  within(fine.step, 1 / 121, 1 / 119, 'step at 60 frames per second')
  within(slow.step, 1 / 61, 1 / 59, 'step at 24 frames per second')
  assert.ok(fine.most <= 3 && slow.most <= 3, `${fine.most} and ${slow.most} steps in one frame`)
  within(slow.far / fine.far, 0.97, 1.03, 'distance at 24 against 60')
})

test('changing the step never makes the picture jump', async () => {
  const { physics, state, run } = await createRig({ size: 1200, cell: 10 })
  run(2, () => ({ throttle: 1 }))
  let last = state.position.z
  let pace = null
  const jumps = []
  const frame = (dt, frames) => {
    for (let i = 0; i < frames; i++) {
      physics.update(dt)
      const now = (last - state.position.z) / dt
      if (pace !== null) jumps.push(Math.abs(now - pace) / pace)
      pace = now
      last = state.position.z
    }
  }
  frame(1 / 60, 30)
  frame(1 / 24, 40)
  frame(1 / 60, 90)
  assert.equal(physics.step < 1 / 100, true)
  within(Math.max(...jumps), 0, 0.09, 'largest change of pace between two frames')
})

test('what is not drawn yet stops nobody, and it never appears around the car', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 1200, cell: 10 })
  const wall = (z) => ({ shape: 'box', half: [8, 2, 3], at: [0, 2, z], surface: 'stone' })
  const handles = physics.addStatics([wall(-40), wall(-300)])
  const solid = (handle) => physics.world.getCollider(handle).isEnabled()
  vehicle.respawn({ x: 0, z: 0 })
  run(0.5)
  assert.ok(solid(handles[0]), 'the near wall is there before it is hidden')
  physics.veil(handles)
  assert.ok(!solid(handles[0]))
  within(physics.raycast({ x: 0, y: 30, z: -300 }, down, 40, 'solid').distance, 25.95, 26.05, 'metres to the hidden wall seen from afar')
  run(20, () => ({ throttle: 0.6 }), () => state.position.z < -39)
  within(state.position.z, -46, -39, 'the car goes through what nobody sees')
  physics.reveal(handles)
  run(0.1)
  assert.ok(!solid(handles[0]), 'the wall waits while the car stands in it')
  const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z)
  within(speed, 0, 26, 'nothing threw the car')
  run(6, () => ({ throttle: 1 }), () => state.position.z < -70)
  run(1)
  assert.ok(solid(handles[0]), 'the wall is solid once the car has left')
  run(20, () => ({ throttle: 1 }), () => state.position.z < -293)
  run(1, () => ({ throttle: 1 }))
  assert.ok(state.position.z > -298.5, `the far wall stops the car, it reached ${state.position.z.toFixed(1)}`)
})
