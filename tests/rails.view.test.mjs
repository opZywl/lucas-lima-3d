import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { Line } from '../src/rails/line.ts'
import { SHOTS, shotAt, swing } from '../src/rails/shots.ts'

const line = new Line(layout.rails[0].points)
const { physics } = await createIsland()
const BORES = [[166, 270], [580, 636]]
const roofed = (s) => BORES.some(([a, b]) => s > a && s < b)
const shape = [0, 0, 0, 0, 0, 0]
const eye = { x: 0, y: 0, z: 0 }
const look = { x: 0, y: 0, z: 0 }
const place = (s, narrow = 1) => {
  shotAt(s, line.long, shape)
  const { x, y, z } = line.at(s, { x: 0, y: 0, z: 0 })
  swing(x, y, z, line.yaw(s), (shape[1] * Math.PI) / 180, shape[2], shape[3] / narrow, shape[4], eye, look)
}

test('the ride camera moves without jumps and closes the lap', () => {
  assert.ok(SHOTS.every(([s], i) => !i || s > SHOTS[i - 1][0]))
  const old = { x: 0, y: 0, z: 0 }
  place(line.long - 0.5)
  Object.assign(old, eye)
  for (let s = 0; s < line.long; s += 0.5) {
    place(s)
    const step = Math.hypot(eye.x - old.x, eye.y - old.y, eye.z - old.z)
    assert.ok(step < 1.3, `the eye jumps ${step.toFixed(2)} m at s ${s}`)
    Object.assign(old, eye)
  }
})

test('no wall stands between the ride camera and the car', () => {
  for (let s = 0; s < line.long; s += 1) {
    if (roofed(s)) continue
    place(s)
    const free = physics.clearance(look, eye, 'camera')
    assert.ok(free > 0.85, `only ${free.toFixed(2)} of the way is free at s ${s}`)
  }
})

test('the whole car stays in the frame, below the middle, on wide and narrow screens', () => {
  for (const [aspect, sides] of [[16 / 9, [18, 84]], [0.46, [-4, 104]]]) {
    const camera = new PerspectiveCamera(50, aspect, 0.1, 500)
    const point = new Vector3()
    for (let s = 0; s < line.long; s += 3) {
      if (roofed(s)) continue
      place(s, Math.max(0.62, Math.min(1, aspect)))
      camera.fov = shape[5]
      camera.updateProjectionMatrix()
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(look.x, look.y, look.z)
      camera.updateMatrixWorld()
      const at = line.at(s, { x: 0, y: 0, z: 0 })
      const c = Math.cos(line.yaw(s))
      const n = Math.sin(line.yaw(s))
      let [left, right, top, low] = [1e9, -1e9, 1e9, -1e9]
      for (const x of [-1.1, 1.1]) for (const y of [1.1, 3.4]) for (const z of [-2.1, 2.3]) {
        point.set(at.x + x * c + z * n, at.y + y, at.z - x * n + z * c).project(camera)
        left = Math.min(left, (point.x + 1) * 50)
        right = Math.max(right, (point.x + 1) * 50)
        top = Math.min(top, (1 - point.y) * 50)
        low = Math.max(low, (1 - point.y) * 50)
      }
      const told = `s ${s}, screen ${aspect.toFixed(2)}: x ${left.toFixed(0)} to ${right.toFixed(0)}, y ${top.toFixed(0)} to ${low.toFixed(0)}`
      assert.ok(left > sides[0] && right < sides[1], told)
      assert.ok(low < 94 && (top + low) / 2 > 54, told)
    }
  }
})
