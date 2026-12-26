import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRig } from '../dev/fisica.rig.ts'
import { sizeOf } from '../src/physics/shapes.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(2)} is outside ${low}..${high}`)
const folder = new URL('../public/assets/biomes/', import.meta.url)
const things = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => {
    const { bodies = {}, loose = [] } = JSON.parse(readFileSync(new URL(name, folder)).toString())
    return Object.entries(bodies)
      .filter(([proto]) => loose.some((row) => row.proto === proto))
      .map(([proto, body]) => [`${name.replace('.json', '')}/${proto}`, body])
  })

const lowest = (part) => (part.at?.[1] ?? 0) - (part.quat ? part.radius : part.shape === 'box' ? part.half[1] : part.shape === 'ball' ? part.radius : part.height / 2)

const strike = async (body, speed, { yaw = 0, dt = 1 / 60, seconds = 4 } = {}) => {
  const { impact = 'wood', friction, restitution, mass } = body
  const parts = body.parts?.length ? body.parts : [body]
  const { physics, vehicle, state, run } = await createRig({ size: 700, cell: 10 })
  physics.addDynamics([{ id: 'thing', mass, impact, at: [0.2, -Math.min(...parts.map(lowest)), -12], yaw, parts, friction, restitution }])
  const [thing] = physics.dynamics.bodies
  vehicle.respawn({ x: 0, z: 0, speed })
  let slowest = speed
  let high = 0
  const from = thing.translation().y
  run(seconds, (_car, time) => (time < 1.2 ? { throttle: 1 } : {}), (time) => {
    if (time < 1.2) slowest = Math.min(slowest, state.speed)
    high = Math.max(high, thing.translation().y - from)
  }, dt)
  const { x, y, z } = thing.translation()
  return { far: Math.hypot(x, z + 12), kept: slowest / speed, high, y }
}

test('everything loose on the island flies like a toy and never stops the car', async () => {
  assert.ok(things.length > 30, `${things.length} kinds of things`)
  let popped = 0
  for (const [index, [name, body]] of things.entries()) {
    const speed = [12, 25, 40, 56][index % 4]
    for (const yaw of [0, 1.2]) {
      const { far, kept, high, y } = await strike(body, speed, { yaw })
      const label = `${name} at ${speed} m/s turned ${yaw}:`
      within(far, 7, 260, `${label} metres`)
      within(kept, 0.6, 1.01, `${label} share of the speed the car kept`)
      within(y, -0.2, 6, `${label} height at the end`)
      if (high > 0.5) popped++
    }
  }
  within(popped / things.length / 2, 0.7, 1, 'share of the things that leave the ground')
})

test('the faster the hit, the farther it goes, also with long steps', async () => {
  const crate = { shape: 'box', half: [0.5, 0.5, 0.5], mass: 20 }
  for (const dt of [1 / 60, 1 / 24]) {
    const slow = await strike(crate, 10, { dt })
    const fast = await strike(crate, 56, { dt })
    within(fast.far / slow.far, 1.5, 12, `boost against walking pace at ${Math.round(1 / dt)} frames per second`)
  }
})

test('a heavy log on its side is shoved away, the car neither climbs it nor stops', async () => {
  const lying = { shape: 'cylinder', at: [0, 0, 0], radius: 0.33, height: 3.5, quat: [0, 0, Math.SQRT1_2, Math.SQRT1_2] }
  const { height, width } = sizeOf([lying])
  within(height, 0.5, 0.67, 'metres a lying log is tall')
  within(width, 0.5, 0.67, 'metres a lying log is thick')
  const standing = sizeOf([{ ...lying, quat: undefined }])
  within(standing.height, 3.4, 3.6, 'metres a standing log is tall')
  const log = { mass: 150, impact: 'wood', friction: 0.75, restitution: 0.05, parts: [lying] }
  for (const speed of [12, 25, 40])
    for (const yaw of [0, 0.6, 1.2]) {
      const { kept, far } = await strike(log, speed, { yaw, seconds: 2.5 })
      within(kept, 0.82, 1.01, `share of ${speed} m/s kept, log turned ${yaw}`)
      within(far, 8, 200, `metres the log goes at ${speed} m/s`)
    }
})
