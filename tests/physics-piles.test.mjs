import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(2)} is outside ${low}..${high}`)
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length
const leaning = (body) => {
  const { x, z } = body.rotation()
  return 1 - 2 * (x * x + z * z)
}

const CRATE = { mass: 20, impact: 'wood', parts: [{ shape: 'box', half: [0.6, 0.6, 0.6] }] }
const DOMINOES = {
  stone: { gap: 2.3, spec: { mass: 40, impact: 'wood', friction: 0.55, parts: [{ shape: 'box', at: [0, 1.8, 0], half: [0.95, 1.8, 0.3] }] } },
  board: {
    gap: 1.4,
    spec: {
      mass: 18,
      impact: 'wood',
      friction: 0.6,
      parts: [
        { shape: 'box', at: [0, 0.11, 0], half: [0.43, 0.11, 0.17] },
        { shape: 'box', at: [0, 1.5, 0], half: [0.37, 1.38, 0.06] }
      ]
    }
  }
}

test('one push at the first domino and the whole row goes down', async () => {
  const count = 16
  for (const [name, { gap, spec }] of Object.entries(DOMINOES))
    for (const [speed, dt] of [[6, 1 / 60], [10, 1 / 30], [16, 1 / 60]]) {
      const { physics, vehicle, run } = await createRig({ size: 400, cell: 10 })
      physics.addDynamics(Array.from({ length: count }, (_, i) => ({ id: `${i}`, at: [0, 0, -9 - i * gap], sleeping: true, ...spec })))
      vehicle.respawn({ x: 0.2, z: 0, speed })
      const push = 0.4 + 5 / speed
      run(8, (_car, time) => (time < push ? { throttle: 0.4 } : { handbrake: 1 }), undefined, dt)
      const { bodies } = physics.dynamics
      const label = `${name} dominoes at ${speed} m/s and ${Math.round(1 / dt)} pictures per second:`
      within(bodies.filter((body) => leaning(body) < 0.9).length, count - 4, count, `${label} tipped over`)
      within(leaning(bodies.at(-1)), -0.2, 0.3, `${label} the last one lies flat,`)
    }
})

const wall = async (speed, dt = 1 / 60) => {
  const { physics, vehicle, state, run } = await createRig({ size: 700, cell: 10 })
  const specs = []
  for (let level = 0; level < 3; level++) for (let i = -1; i < 2; i++) specs.push({ id: `${level}${i}`, at: [i * 1.22, 0.602 + level * 1.203, -30], sleeping: true, ...CRATE })
  physics.addDynamics(specs)
  const { bodies } = physics.dynamics
  vehicle.respawn({ x: 0.1, z: -30 + speed * 0.35 + 3, speed })
  const from = bodies.map((body) => body.translation().y)
  const high = bodies.map(() => 0)
  let kept = 1
  run(3.5, (_car, time) => (time < 0.7 ? { throttle: 1, boost: speed > 32 } : {}), (time) => {
    bodies.forEach((body, i) => (high[i] = Math.max(high[i], body.translation().y - from[i])))
    if (time < 0.7) kept = Math.min(kept, state.speed / speed)
  }, dt)
  const levels = [0, 1, 2].map((level) => mean(high.slice(level * 3, level * 3 + 3)))
  const moved = bodies.filter((body, i) => Math.hypot(body.translation().x - specs[i].at[0], body.translation().z - specs[i].at[2]) > 2).length
  return { levels, moved, kept, ends: Math.max(...bodies.map((body) => body.translation().y)) }
}

test('at full boost a wall of crates bursts, the upper ones fly highest, and it comes to rest', async () => {
  for (const dt of [1 / 60, 1 / 30]) {
    const { levels, moved, kept, ends } = await wall(54, dt)
    assert.equal(moved, 9, 'crates that left their place')
    within(levels[2], 0.7, 4, 'metres the top row rises')
    within(kept, 0.6, 1.02, 'share of the speed the car keeps')
    within(ends, 0, 4, 'highest crate at the end')
  }
})

test('at town speed the same wall tumbles, nothing is shot into the sky', async () => {
  const { levels, moved } = await wall(14)
  within(moved, 4, 9, 'crates that left their place')
  within(Math.max(...levels), 0, 1.6, 'mean metres of the highest row')
})

test('a bomb throws a crate as high as the old world did, and nothing beyond its reach', async () => {
  const { physics, vehicle, run } = await createRig({ size: 400, cell: 10 })
  vehicle.respawn({ x: 80, z: 80 })
  const aways = [1, 3, 6, 9]
  physics.addDynamics(aways.map((away, i) => ({ id: `${away}`, at: [i * 40, 0.61, -20], ...CRATE })))
  run(1, () => ({}))
  const { bodies } = physics.dynamics
  const from = bodies.map((body) => body.translation().y)
  const high = bodies.map(() => 0)
  aways.forEach((away, i) => physics.blast({ x: i * 40, y: 0.5, z: -20 + away }, 7.5, 9.5))
  run(2, () => ({}), () => bodies.forEach((body, i) => (high[i] = Math.max(high[i], body.translation().y - from[i]))))
  within(high[0], 3, 4.1, 'metres at one metre from the bomb')
  within(high[1], 1.6, 2.3, 'metres at three metres')
  within(high[2], 0.05, 0.6, 'metres at six metres')
  within(high[3], 0, 0.02, 'metres at nine metres')
})

const PIN = { mass: 11, impact: 'snow', friction: 0.5, restitution: 0.2, parts: [{ shape: 'cylinder', at: [0, 0.36, 0], radius: 0.4, height: 0.72 }, { shape: 'ball', at: [0, 1, 0], radius: 0.3 }] }
const BALL = { mass: 260, impact: 'snow', friction: 0.4, restitution: 0.25, parts: [{ shape: 'ball', at: [0, 0.72, 0], radius: 0.72 }] }
const alley = async () => {
  const stage = await createRig({ size: 400, cell: 10, surface: () => 'snow' })
  const specs = []
  for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) specs.push({ id: `pin${row}${i}`, at: [(i - row / 2) * 0.98, 0, -20 - row * 0.9], sleeping: true, ...PIN })
  stage.physics.addDynamics([...specs, { id: 'ball', at: [30, 0, 0], sleeping: true, ...BALL }])
  const { bodies } = stage.physics.dynamics
  return { ...stage, bodies, down: () => bodies.slice(0, 10).filter((body) => leaning(body) < 0.75).length }
}

test('ten pins go down under the ball and under the car, and stand still when it only drives by', async () => {
  const thrown = []
  for (const aside of [-0.5, 0, 0.5]) {
    const { bodies, run, down } = await alley()
    bodies[10].setTranslation({ x: aside, y: 0.05, z: -9 }, true)
    bodies[10].setLinvel({ x: 0, y: 0, z: -9 }, true)
    bodies[10].setAngvel({ x: -12, y: 0, z: 0 }, true)
    run(4)
    thrown.push(down())
  }
  within(mean(thrown), 6, 10, 'pins under the ball')
  for (const speed of [14, 24]) {
    const { vehicle, state, run, down } = await alley()
    vehicle.respawn({ x: 0.2, z: -6, speed })
    run(3, () => ({ throttle: state.speed < speed ? 1 : 0 }))
    within(down(), 7, 10, `pins under the car at ${speed} m/s`)
  }
  const { vehicle, run, down } = await alley()
  vehicle.respawn({ x: 4.6, z: 0, speed: 30 })
  run(2.5, () => ({ throttle: 1 }))
  assert.equal(down(), 0, 'pins beside the road')
})
