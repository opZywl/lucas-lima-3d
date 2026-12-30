import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { createCarState } from '../dev/fisica.rig.ts'
import { FLOOR, seatsOf } from '../src/blast/name.ts'
import { CameraRig } from '../src/camera/rig.ts'

const PHONES = { pixel: 412 / 839, short: 390 / 664, tall: 390 / 844, slim: 360 / 800 }
const START = { x: 0.2, z: 61, yaw: 0.02 }
const RACK = { high: 3.1, front: 0.9 }
const HALF = 1.17

const file = readFileSync(new URL('../public/assets/blast/letters.glb', import.meta.url))
const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
const sizes = new Map(nodes.map(({ name, extras }) => [name.replace('letter_', ''), extras]))
const letters = seatsOf((char) => sizes.get(char).wide).map((seat) => ({ ...seat, ...sizes.get(seat.char) }))

const arrive = (aspect, view = 'chase') => {
  const camera = new PerspectiveCamera(50, aspect, 0.2, 5200)
  const rig = new CameraRig(camera, { height: () => FLOOR, water: () => -50, normal: (x, z, out) => out.set(0, 1, 0) })
  const car = createCarState()
  car.position.set(START.x, FLOOR, START.z)
  car.quaternion.set(0, Math.sin(START.yaw / 2), 0, Math.cos(START.yaw / 2))
  car.forward.set(-Math.sin(START.yaw), 0, -Math.cos(START.yaw))
  car.velocity.set(0, 0, 0)
  rig.view = view
  rig.snap(car)
  const frame = { dt: 1 / 60, time: 0, real: 0, index: 0 }
  for (let i = 0; i < 180; i++) {
    frame.time += frame.dt
    rig.update(frame, car)
  }
  camera.updateMatrixWorld()
  const open = Math.tan((camera.fov * Math.PI) / 360)
  const at = new Vector3()
  const across = (x, y, z) => at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).x / -at.z / (open * aspect)
  return { camera, across, eye: camera.position }
}

test('held upright, the whole name fits the screen from the starting spot, with room on both sides', () => {
  for (const [phone, aspect] of Object.entries(PHONES)) {
    const { across } = arrive(aspect)
    let [left, right] = [1, -1]
    for (const { x, z, yaw, parts, tall } of letters)
      for (const { at, half } of parts)
        for (const side of [-1, 1])
          for (const face of [-1, 1]) {
            const along = at[0] + side * half[0]
            const deep = at[2] + face * half[2]
            const place = across(x + along * Math.cos(yaw) + deep * Math.sin(yaw), FLOOR + tall / 2 + at[1], z - along * Math.sin(yaw) + deep * Math.cos(yaw))
            left = Math.min(left, place)
            right = Math.max(right, place)
          }
    assert.ok(left > -0.96 && right < 0.96, `${phone}: the name goes from ${left.toFixed(3)} to ${right.toFixed(3)}`)
    assert.ok(right - left > 1.6, `${phone}: the name became small, ${((right - left) * 50).toFixed(0)}% of the width`)
  }
})

test('held upright, the car stays large and the lens looks over it at the name and the way ahead', () => {
  for (const [phone, aspect] of Object.entries(PHONES)) {
    const { across, eye } = arrive(aspect)
    const wide = (across(START.x + HALF, FLOOR + 1, START.z + 2) - across(START.x - HALF, FLOOR + 1, START.z + 2)) / 2
    assert.ok(wide > 0.25 && wide < 0.4, `${phone}: the car takes ${(wide * 100).toFixed(0)}% of the width`)
    for (const { char, x, z, tall } of letters) {
      const k = (eye.z - START.z + RACK.front) / (eye.z - z)
      const over = eye.y + (FLOOR + tall / 2 - eye.y) * k - FLOOR
      assert.ok(over > RACK.high, `${phone}: the letter ${char} at ${x.toFixed(1)} is behind the luggage, ${over.toFixed(2)} m`)
    }
  }
})

test('lying down and on a computer the view is the same as ever', () => {
  for (const aspect of [1, 844 / 390, 16 / 9, 21 / 9])
    for (const [view, far, high, fov] of [['chase', 7.7, 2.75, 49], ['close', 5.4, 1.95, 53]]) {
      const { camera, eye } = arrive(aspect, view)
      assert.ok(Math.abs(Math.hypot(eye.x - START.x, eye.z - START.z) - far) < 0.01, `${view} at ${aspect.toFixed(2)}: ${Math.hypot(eye.x - START.x, eye.z - START.z)} m`)
      assert.ok(Math.abs(eye.y - FLOOR - high) < 0.01, `${view} at ${aspect.toFixed(2)}: ${eye.y - FLOOR} m high`)
      assert.ok(Math.abs(camera.fov - fov) < 0.01, `${view} at ${aspect.toFixed(2)}: ${camera.fov} degrees`)
    }
})

test('held upright, the seat moves up to the windscreen, and the photo keeps the opening it had', () => {
  const flat = arrive(16 / 9, 'hood')
  assert.ok(Math.abs(flat.eye.z - START.z + 0.05) < 0.02 && Math.abs(flat.camera.fov - 64) < 0.01, 'on a computer the seat is where it was')
  for (const [phone, aspect] of Object.entries(PHONES)) {
    const { camera, eye } = arrive(aspect, 'hood')
    assert.ok(eye.z < START.z - 0.35, `${phone}: ${(START.z - eye.z).toFixed(2)} m ahead of the middle of the car`)
    assert.ok(camera.getWorldDirection(new Vector3()).y > -0.115, `${phone}: the eyes are on the road, not on the dashboard`)
  }
  const { camera } = arrive(PHONES.pixel, 'photo')
  assert.ok(Math.abs(camera.fov - 38 - (1 - PHONES.pixel) * 26) < 0.01, `photo: ${camera.fov} degrees`)
})
