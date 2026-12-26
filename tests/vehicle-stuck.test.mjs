import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIsland } from '../dev/fisica.island.ts'
import { upright } from '../dev/fisica.rig.ts'

const DT = 1 / 60
const PATIENCE = 0.8
const SEED = Number(process.env.SEED ?? 2024)
const island = await createIsland({ loose: true })
const { physics, vehicle, state, ground, statics, events } = island
const heard = []
for (const name of ['hop', 'turtle', 'wreck', 'respawn']) events.on(name, () => heard.push(name))

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const wheels = () => vehicle.wheels.reduce((sum, wheel) => sum + (wheel.contact ? 1 : 0), 0)
const home = () => vehicle.respawn({ x: 0, z: 62, y: ground.height(0, 62), yaw: 0 })

const places = (random, i) => {
  for (;;) {
    let x = (random() - 0.5) * 880
    let z = (random() - 0.5) * 880
    let y = ground.height(x, z) + random() * 3
    if (i % 4) {
      const spec = statics[Math.floor(random() * statics.length)]
      const at = spec.at ?? spec.points
      x = at[0] + (random() - 0.5) * 8
      z = at[2] + (random() - 0.5) * 8
      y = Math.max(ground.height(x, z), at[1] - 1) + random() * 4
    }
    const floor = ground.height(x, z)
    if (floor > 1 && ground.water(x, z) < floor) return { x, y, z }
  }
}

const drop = (random, { x, y, z }) => {
  const q = [0, 0, 0, 0].map(() => random() - 0.5)
  const size = Math.hypot(...q)
  const any = (most) => (random() - 0.5) * 2 * most
  home()
  const { body } = vehicle
  body.setTranslation({ x, y: y + 0.6, z }, true)
  body.setRotation({ x: q[0] / size, y: q[1] / size, z: q[2] / size, w: q[3] / size }, true)
  body.setLinvel({ x: any(3), y: -random() * 4, z: any(3) }, true)
  body.setAngvel({ x: any(3), y: any(3), z: any(3) }, true)
}

const wait = (steer) => {
  let way = 1
  let idle = 0
  let clock = 0
  let driving = 0
  const recent = []
  for (let t = 0; t < 12; t += DT) {
    idle = state.speed > 2.5 ? 0 : idle + DT
    if (idle > PATIENCE) {
      way = -way
      idle = 0
    }
    vehicle.setInput({ throttle: way > 0 ? 1 : 0, brake: way < 0 ? 1 : 0, steer, handbrake: 0, boost: false })
    physics.update(DT)
    const rolling = state.speed > 9 && state.velocity.y < -2.5
    if (!rolling) clock += DT
    const up = upright(state)
    driving = wheels() > 2 && up > 0.6 && state.speed > 4 ? driving + DT : 0
    recent.push(wheels() > 1 && up > 0.5 && state.speed > 3)
    if (recent.length > 30) recent.shift()
    const steady = recent.length === 30 && recent.filter(Boolean).length > 21
    const paddling = state.submerged > 0.2 && state.speed > 1.5
    if (driving > 0.25 || steady || paddling) return clock
  }
  return Infinity
}

test('two hundred random poses, and the car drives again within four seconds', () => {
  const random = dice(SEED)
  const slow = []
  const times = []
  for (let i = 0; i < 200; i++) {
    const place = places(random, i)
    drop(random, place)
    heard.length = 0
    const time = wait(Math.sin(i) * 0.5)
    times.push(time)
    if (time > 4) slow.push(`${i} at ${[place.x, place.y, place.z].map((v) => v.toFixed(1))} took ${time.toFixed(1)} s (${heard})`)
  }
  times.sort((a, b) => a - b)
  assert.ok(slow.length < 3, `${slow.length} of 200 need more than four seconds: ${slow.join(', ')}`)
  assert.ok(times.at(-1) < 6, `the slowest needs ${times.at(-1).toFixed(1)} s`)
  assert.ok(times[100] < 1.2, `half of them need ${times[100].toFixed(2)} s`)
})
