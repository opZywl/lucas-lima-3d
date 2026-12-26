import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'
import { PACE } from '../src/physics/pace.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(4)} is outside ${low}..${high}`)
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const speedOf = (body) => {
  const v = body.linvel()
  return Math.hypot(v.x, v.y, v.z)
}
const energyOf = (body) => {
  const { y } = body.translation()
  const spin = body.angvel()
  return body.mass() * (9.81 * y + speedOf(body) ** 2 / 2) + 0.05 * body.mass() * (spin.x ** 2 + spin.y ** 2 + spin.z ** 2)
}

test('200 random crates tumble down and settle, nothing explodes', async () => {
  const { physics, run } = await createRig({ size: 120, cell: 1, car: false })
  const random = dice(41)
  const crates = Array.from({ length: 200 }, (_, i) => {
    const half = 0.25 + random() * 0.3
    const turn = [random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5]
    const size = Math.hypot(...turn)
    return { id: `crate-${i}`, shape: 'box', half: [half, half, half], at: [(random() - 0.5) * 9, 1 + random() * 9, (random() - 0.5) * 9], quat: turn.map((part) => part / size), mass: 8 + random() * 40, impact: 'wood', sleeping: false }
  })
  physics.addDynamics(crates)
  const { bodies } = physics.dynamics
  const total = () => bodies.reduce((sum, body) => sum + energyOf(body), 0)
  const start = total()
  let last = start
  let fastest = 0
  run(6, undefined, (time) => {
    if (Math.round(time * 60) % 6) return
    const now = total()
    assert.ok(now < last + start * 0.004, `gained ${now - last} J at ${time} s`)
    last = now
    for (const body of bodies) fastest = Math.max(fastest, speedOf(body))
  })
  within(fastest, 5, 16, 'fastest crate')
  for (const body of bodies) {
    const { x, y, z } = body.translation()
    within(y, 0.15, 6, 'height')
    within(Math.hypot(x, z), 0, 16, 'metres from the middle')
    within(speedOf(body), 0, 0.6, 'speed at the end')
  }
})

test('stacks sleep until touched and stay standing after a nudge', async () => {
  const { physics, run } = await createRig({ size: 60, cell: 1, car: false })
  const tower = Array.from({ length: 10 }, (_, i) => ({ id: `level-${i}`, shape: 'box', half: [0.4, 0.4, 0.4], at: [0, 0.4 + i * 0.8, 0], mass: 20, impact: 'wood' }))
  physics.addDynamics(tower)
  assert.equal(physics.raycast({ x: 0, y: 20, z: 0 }, { x: 0, y: -1, z: 0 }, 30, 'dynamic').dynamic, 9)
  run(1)
  assert.equal(physics.dynamics.awake, 0)
  assert.ok(physics.dynamics.bodies.every((body, i) => Math.abs(body.translation().y - tower[i].at[1]) < 1e-3), 'a ray before the first step must not disturb them')
  physics.kick('level-9', 3, 0, 0)
  run(0.1)
  assert.ok(physics.dynamics.awake > 0)
  run(8)
  const spot = { x: 0, y: 0, z: 0 }
  tower.forEach(({ id, at }) => {
    physics.positionOf(id, spot)
    within(Math.hypot(spot.x - at[0], spot.y - at[1], spot.z - at[2]), 0, 0.12, `${id} moved`)
  })
  assert.equal(physics.dynamics.awake, 0, 'back to sleep')
})

test('a bouncy ball loses height with every bounce', async () => {
  const { physics, run } = await createRig({ size: 60, cell: 1, car: false })
  physics.addDynamics([{ id: 'ball', shape: 'ball', radius: 0.3, at: [0, 4, 0], mass: 1, impact: 'ball', restitution: 0.8, sleeping: false }])
  const [body] = physics.dynamics.bodies
  const tops = []
  let rising = false
  run(6, undefined, () => {
    const { y } = body.linvel()
    if (rising && y <= 0) tops.push(body.translation().y)
    rising = y > 0
  })
  assert.ok(tops.length >= 4, `${tops.length} bounces`)
  within(tops[0], 1.8, 3, 'first bounce')
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] < tops[i - 1] + 1e-3)
})

test('the car ploughs through a pile and crates fly at a believable speed', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 300, cell: 5 })
  const pile = []
  for (let level = 0; level < 5; level++) for (let i = 0; i < 5 - level; i++) pile.push({ id: `${level}-${i}`, shape: 'box', half: [0.4, 0.4, 0.4], at: [(i - (4 - level) / 2) * 0.82, 0.4 + level * 0.8, -30], mass: 22, impact: 'wood' })
  physics.addDynamics(pile)
  vehicle.respawn({ x: 0, z: 0, speed: 70 / 3.6 })
  let fastest = 0
  let least = 1
  let before = 0
  run(4, () => ({ throttle: 0.4 }), () => {
    if (state.position.z > -26) before = state.speed
    for (const body of physics.dynamics.bodies) fastest = Math.max(fastest, speedOf(body) * PACE)
    least = Math.min(least, upright(state))
  })
  assert.ok(state.position.z < -45, `the car stopped at ${state.position.z}`)
  within(fastest / before, 0.8, 2.2, 'fastest crate against the car')
  assert.ok(least > 0.94, `tilted to ${least}`)
  for (const body of physics.dynamics.bodies) within(body.translation().y, 0.35, 3, 'crate height')
})

test('thousands of statics and hundreds of sleeping objects stay cheap', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 1024, cell: 2 })
  const random = dice(5)
  const spot = () => [(random() - 0.5) * 900, 0.5, (random() - 0.5) * 900]
  physics.addStatics(Array.from({ length: 3000 }, (_, i) => (i % 2 ? { shape: 'cylinder', at: spot(), radius: 0.25, height: 3, surface: 'wood', slender: true } : { shape: 'box', at: spot(), half: [1, 0.5, 0.4], yaw: random() * 6, surface: 'stone' })))
  physics.addDynamics(Array.from({ length: 400 }, (_, i) => ({ id: `thing-${i}`, shape: 'box', half: [0.4, 0.4, 0.4], at: spot().map((v, axis) => (axis === 1 ? 0.4 : v)), mass: 20, impact: 'wood' })))
  vehicle.respawn({ x: 0, z: 0 })
  run(1)
  within(physics.dynamics.awake, 0, 4, 'awake objects')
  const times = []
  for (let i = 0; i < 400; i++) {
    vehicle.setInput({ throttle: 1, steer: 0.6 })
    const start = performance.now()
    physics.update(1 / 60)
    times.push(performance.now() - start)
  }
  assert.ok(Number.isFinite(state.position.x))
  times.sort((a, b) => a - b)
  within(times[200], 0, 4, 'median milliseconds per frame')
})
