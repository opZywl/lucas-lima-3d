import assert from 'node:assert/strict'
import test from 'node:test'
import { SWIM_BONES, Swimmer } from '../src/wings/sea/swimmer.ts'
import { Whale } from '../src/wings/sea/whale.ts'

const HOME = [14, 518, 34]
const HALF = 7
const quiet = { share: 0, near: () => false, ring() {}, puff() {}, drop() {}, burst() {}, crown() {} }

const sail = (steer, minutes) => {
  const car = { position: { x: HOME[0] - 90, y: 0, z: HOME[1] } }
  const camera = { position: { x: car.position.x, y: 5, z: car.position.z + 8 } }
  const bones = Object.fromEntries(SWIM_BONES.map((name, i) => [name, i]))
  const whale = new Whale({ car, camera }, new Swimmer('whale', bones, 0), HOME, quiet, () => 0)
  const { body } = whale
  const acts = new Set()
  let least = Infinity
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
  }
  return { least, high, acts }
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
