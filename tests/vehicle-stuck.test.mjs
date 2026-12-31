import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIsland, layout } from '../dev/fisica.island.ts'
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
  assert.ok(slow.length <= 4, `more than two in a hundred (${slow.length} of 200) need over four seconds: ${slow.join(', ')}`)
  assert.ok(times.at(-1) < 6, `the slowest needs ${times.at(-1).toFixed(1)} s`)
  assert.ok(times[100] < 1.2, `half of them need ${times[100].toFixed(2)} s`)
})

const lanes = Object.values(layout.roads).flatMap(({ points }) => points)
const offRoad = ({ position: p }) => Math.min(...lanes.map(([x, y, z]) => Math.hypot(x - p.x, y - p.y, z - p.z)))
const settle = (seconds) => {
  vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false })
  for (let t = 0; t < seconds; t += DT) physics.update(DT)
}

test('a ledge on the mountain is no place to come back to: the road is', () => {
  home()
  vehicle.respawn({ x: -385, y: 73.9, z: -60.9, yaw: 0 })
  assert.ok(offRoad(state) > 9, 'the ledge is far from every road')
  vehicle.body.setTranslation({ x: -392, y: 66, z: -66 }, true)
  physics.update(DT)
  vehicle.respawn(vehicle.safe)
  settle(0.5)
  assert.ok(offRoad(state) < 1.5, `${offRoad(state).toFixed(1)} m from the road`)
  assert.ok(upright(state) > 0.85, 'on its wheels')
})

test('asking twice brings the car to another piece of road', () => {
  home()
  vehicle.respawn({ x: -80, y: ground.height(-80, 95), z: 95, yaw: 0 })
  settle(0.3)
  vehicle.body.setTranslation({ x: -72, y: ground.height(-72, 90) + 0.4, z: 90 }, true)
  physics.update(DT)
  vehicle.respawn(vehicle.safe)
  const first = state.position.clone()
  vehicle.body.setTranslation({ x: first.x + 1.5, y: first.y + 0.3, z: first.z }, true)
  physics.update(DT)
  vehicle.respawn(vehicle.safe)
  settle(0.3)
  assert.ok(first.distanceTo(state.position) > 5, 'not the same place again')
  assert.ok(offRoad(state) < 1.5, `${offRoad(state).toFixed(1)} m from the road`)
})

test('stranded on a rock out at sea, the rescue puts the boat back on the water beside it', () => {
  const [x, z] = [-560, 130]
  const wall = (dx, dz, wide, long) => ({ shape: 'box', at: [x + dx, 1, z + dz], half: [wide, 4, long], surface: 'stone' })
  physics.addStatics([{ shape: 'box', at: [x, -0.4, z], half: [4, 0.6, 4], surface: 'stone' }, wall(-3.4, 0, 0.6, 4), wall(3.4, 0, 0.6, 4), wall(0, -4.2, 4, 0.6), wall(0, 4.2, 4, 0.6)])
  home()
  vehicle.respawn({ x: x - 20, y: 0.4, z, yaw: 0, afloat: true })
  settle(1)
  vehicle.body.setTranslation({ x, y: 0.9, z }, true)
  settle(1.4)
  assert.equal(state.afloat, false, 'it stands on the rock')
  let far = 0
  vehicle.setInput({ throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: false })
  for (let t = 0; t < 7; t += DT) {
    physics.update(DT)
    far = Math.max(far, Math.hypot(state.position.x - x, state.position.z - z))
  }
  assert.ok(far > 8, `still on the rock, ${far.toFixed(1)} m`)
  assert.ok(far < 140, `sent ${far.toFixed(0)} m away`)
  assert.equal(state.afloat, true)
})
