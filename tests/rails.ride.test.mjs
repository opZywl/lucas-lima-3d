import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { upright } from '../dev/fisica.rig.ts'
import { PACE } from '../src/physics/pace.ts'
import { Journey } from '../src/rails/journey.ts'
import { Line } from '../src/rails/line.ts'
import { inside, middleOf } from '../src/rails/pose.ts'
import { Run } from '../src/rails/run.ts'
import { DECK } from '../src/rails/timetable.ts'

const DT = 1 / 60
const HALT = { x: 242.827, y: 27.72, z: -93.139, yaw: 1.566 }
const line = new Line(layout.rails[0].points)
const { physics, vehicle, state, ground, events } = await createIsland()
const run = new Run(physics, vehicle, line)
physics.attach({ before: (sim) => run.step(sim / PACE), frame: (alpha) => run.blend(alpha) })
const spot = { x: 0, y: 0, z: 0 }
const wheels = () => vehicle.wheels.reduce((sum, wheel) => sum + (wheel.contact ? 1 : 0), 0)
const rest = (input = {}) => vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false, ...input })
const wait = (seconds, until = () => false) => {
  for (let t = 0; t < seconds; t += DT) {
    rest()
    physics.update(DT)
    if (until()) return true
  }
  return false
}
const platform = () => {
  run.held = false
  run.table.time = 6
  run.table.advance(0)
  run.settle()
  vehicle.respawn({ x: HALT.x, y: HALT.y, z: HALT.z, yaw: 0.4 })
  wait(1)
}
const board = () => {
  platform()
  const { body } = vehicle
  const journey = new Journey(physics, vehicle, run, HALT, body.translation(), body.rotation())
  assert.ok(vehicle.carry(journey))
  return journey
}
const told = (what) => {
  const at = vehicle.body.translation()
  line.at(line.near(at.x, at.z), spot)
  return `${what}: ended at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}, ${Math.hypot(spot.x - at.x, spot.z - at.z).toFixed(1)} m from the track, wheels ${wheels()}, afloat ${state.afloat}, upright ${upright(state).toFixed(2)}`
}
const sound = (what) => {
  assert.equal(vehicle.ride, null, told(what))
  assert.ok(upright(state) > 0.7, told(what))
  assert.ok(wheels() >= 3 || state.afloat, told(what))
}

test('the car stands level with the deck of the wagon on the platform', () => {
  platform()
  const { y } = vehicle.body.translation()
  assert.ok(Math.abs(y - HALT.y) < 0.12, `${y}`)
  sound('platform')
})

test('the lift puts the car on the wagon and the train waits for it', () => {
  const journey = board()
  assert.equal(journey.phase, 'lift')
  assert.ok(wait(4, () => journey.phase === 'sit'))
  assert.ok(run.table.waiting)
  wait(1)
  const { x, y, z } = vehicle.body.translation()
  inside(run.poses[2], x, y, z, spot)
  assert.ok(Math.abs(spot.x) < 0.1 && Math.abs(spot.z) < 0.1, `${spot.x} ${spot.z}`)
  assert.ok(Math.abs(spot.y - DECK) < 0.12, `${spot.y}`)
})

test('a whole lap ends on the platform, on four wheels', () => {
  const journey = board()
  let far = 0
  assert.ok(
    wait(130, () => {
      if (journey.phase === 'sit') {
        const { x, y, z } = vehicle.body.translation()
        inside(run.poses[2], x, y, z, spot)
        far = Math.max(far, Math.hypot(spot.x, spot.z))
      }
      return journey.phase === 'done'
    }),
    told('lap')
  )
  assert.ok(far < 0.35, `the car slid ${far} m on the deck`)
  wait(2)
  const { x, z } = vehicle.body.translation()
  assert.ok(Math.hypot(x - HALT.x, z - HALT.z) < 1, told('lap'))
  sound('lap')
  assert.equal(run.held, false)
})

test('hopping off at forty places of the lap ends on the wheels or afloat', () => {
  const count = 40
  for (let i = 0; i < count; i++) {
    const journey = board()
    assert.ok(wait(6, () => journey.phase === 'sit' && journey.time > 1))
    const s = (i * line.long) / count
    run.table.put(line.wrap(s + middleOf(2)))
    run.settle()
    wait(0.3)
    journey.want = i % 2 ? 1 : -1
    let flew = 0
    assert.ok(
      wait(40, () => {
        if (journey.phase === 'hop') flew += DT
        return journey.phase === 'done'
      }),
      told(`hop at ${s.toFixed(0)} never came`)
    )
    wait(3)
    const at = vehicle.body.translation()
    line.at(line.near(at.x, at.z), spot)
    const away = Math.hypot(spot.x - at.x, spot.z - at.z)
    sound(`hop at ${s.toFixed(0)}`)
    assert.ok(away > 3.4, told(`hop at ${s.toFixed(0)}`))
    assert.ok(flew < 3, `${flew}`)
    assert.ok(at.y > -1 && at.y > ground.height(at.x, at.z) - 0.5, told(`hop at ${s.toFixed(0)}`))
  }
})

test('respawning in the middle of the ride sets the car free and the train goes on', () => {
  const journey = board()
  wait(12)
  assert.equal(vehicle.ride, journey)
  events.emit('respawn')
  vehicle.respawn(vehicle.safe)
  assert.equal(vehicle.ride, null)
  run.held = false
  const s = run.table.s
  wait(5)
  sound('respawn')
  assert.ok(line.ahead(s, run.table.s) > 15 || run.table.waiting)
})

test('bombs do nothing to a car on the wagon', () => {
  const journey = board()
  wait(9)
  const { x, y, z } = vehicle.body.translation()
  physics.blast({ x: x + 1, y, z }, 9, 30)
  wait(1)
  assert.equal(vehicle.ride, journey)
  assert.equal(vehicle.wrecked, false)
  vehicle.respawn({ x: 0, z: 62, y: ground.height(0, 62), yaw: 0 })
})
