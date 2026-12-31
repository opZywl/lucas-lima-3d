import assert from 'node:assert/strict'
import test from 'node:test'
import { SWIM_BONES, Swimmer } from '../src/wings/sea/swimmer.ts'
import { Whale } from '../src/wings/sea/whale.ts'
import { Route } from '../src/hunt/sea/route.ts'
import routes from '../src/hunt/data/routes.json' with { type: 'json' }

const HOME = [14, 518, 34]
const HALF = 7
const THICK = 1.7
const BEAM = 3.05
const KEEL = 1.8
const quiet = { share: 0, near: () => false, ring() {}, puff() {}, drop() {}, burst() {}, crown() {} }

const sail = (steer, minutes, ships = []) => {
  const car = { position: { x: HOME[0] - 90, y: 0, z: HOME[1] } }
  const camera = { position: { x: car.position.x, y: 5, z: car.position.z + 8 } }
  const bones = Object.fromEntries(SWIM_BONES.map((name, i) => [name, i]))
  const whale = new Whale({ car, camera }, new Swimmer('whale', bones, 0), HOME, quiet, () => 0)
  whale.ships = ships
  const { body } = whale
  const acts = new Set()
  let least = Infinity
  let hull = Infinity
  let high = -Infinity
  for (let i = 0; i < minutes * 60 * 30; i++) {
    steer(car.position, body, 1 / 30)
    camera.position.x = car.position.x
    camera.position.z = car.position.z + 8
    whale.update(1 / 30)
    acts.add(whale.act)
    high = Math.max(high, body.y)
    const [fx, fz, rise] = [-Math.sin(body.yaw) * Math.cos(body.pitch), -Math.cos(body.yaw) * Math.cos(body.pitch), Math.sin(body.pitch)]
    const reach = Math.min(HALF, Math.max(-HALF, (car.position.x - body.x) * fx + (car.position.z - body.z) * fz))
    least = Math.min(least, Math.hypot(car.position.x - body.x - fx * reach, body.y + rise * reach, car.position.z - body.z - fz * reach))
    for (const ship of ships) {
      const [s, c] = [Math.sin(ship.yaw), Math.cos(ship.yaw)]
      for (const nose of [-HALF, 0, HALF]) {
        const [px, pz] = [body.x + fx * nose, body.z + fz * nose]
        const along = Math.min(ship.radius, Math.max(-ship.radius, (ship.x - px) * s + (ship.z - pz) * c))
        const side = Math.max(0, Math.hypot(px - ship.x + s * along, pz - ship.z + c * along) - BEAM - THICK)
        hull = Math.min(hull, Math.hypot(side, Math.max(0, -KEEL - body.y - rise * nose - THICK)))
      }
    }
  }
  return { least, high, acts, hull }
}

test('the whale never goes through a boat that waits in the middle of its lap', () => {
  const { least, high, acts } = sail((spot) => {
    spot.x += (HOME[0] - spot.x) * 0.01
    spot.z += (HOME[1] - spot.z) * 0.01
  }, 12)
  assert.ok(least > 5, `it came within ${least.toFixed(1)} m`)
  assert.ok(high > 3, 'it stopped jumping')
  assert.deepEqual([...acts].sort(), ['breach', 'dive', 'roam', 'roll'])
})

test('the whale passes under a boat that hunts it', () => {
  const { least, high } = sail((spot, body, dt) => {
    const [dx, dz] = [body.x - spot.x, body.z - spot.z]
    const gap = Math.hypot(dx, dz) || 1
    const pace = Math.min(gap, 9 * dt)
    spot.x += (dx / gap) * pace
    spot.z += (dz / gap) * pace
  }, 12)
  assert.ok(least > 2.6, `it came within ${least.toFixed(1)} m`)
  assert.ok(high > 3, 'it stopped jumping')
})

const patrol = (points, closed, pace) => {
  const route = new Route(points, closed)
  const ship = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, radius: 9 }
  let s = 0
  const step = (dt) => {
    route.at((s += pace * dt) % route.length, ship)
    ship.vx = -Math.sin(ship.yaw) * pace
    ship.vz = -Math.cos(ship.yaw) * pace
  }
  return { ship, step }
}

test('the whale and the ship that sails around it never touch, and it still leaps', () => {
  const { ship, step } = patrol(routes.wind, true, 4.4)
  step(0)
  const { hull, high, acts } = sail((spot, _, dt) => {
    spot.x = -60
    spot.z = 380
    step(dt)
  }, 40, [ship])
  assert.ok(hull > 0.5, `the hull came within ${hull.toFixed(1)} m`)
  assert.ok(high > 3, 'it stopped jumping')
  assert.deepEqual([...acts].sort(), ['breach', 'dive', 'roam', 'roll'])
})

test('the whale goes deep and holds its leap when a chase cuts through its ring', () => {
  const { ship, step } = patrol([[-60, 518], [14, 520], [90, 518], [14, 500]], true, 8)
  step(0)
  const { hull } = sail((spot, _, dt) => {
    spot.x = -60
    spot.z = 380
    step(dt)
  }, 40, [ship])
  assert.ok(hull > 0.3, `the hull came within ${hull.toFixed(1)} m`)
})
