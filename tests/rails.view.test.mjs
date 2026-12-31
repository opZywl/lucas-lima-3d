import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { faults, judge, line, sail } from '../dev/trilhos.lens.mjs'
import { Orbit } from '../src/rails/orbit.ts'
import { blankSight, roomFor } from '../src/rails/plume.ts'
import { blankPose } from '../src/rails/pose.ts'
import { SHOTS, shotAt, swing, widen } from '../src/rails/shots.ts'

const WIDE = 16 / 9
const TALL = 390 / 844
const BORES = [[166, 270], [580, 636]]
const roofed = (s) => BORES.some(([a, b]) => s > a && s < b)
const shape = [0, 0, 0, 0, 0, 0]
const eye = { x: 0, y: 0, z: 0 }
const look = { x: 0, y: 0, z: 0 }
const place = (s, aspect = WIDE) => {
  shotAt(s, line.long, shape)
  const { x, y, z } = line.at(s, { x: 0, y: 0, z: 0 })
  swing(x, y, z, line.yaw(s), (shape[1] * Math.PI) / 180, shape[2], widen(shape[3], shape[1], aspect), shape[4], eye, look)
}
const told = (list) => list.map(({ kind, from, to, seconds, who }) => `s ${from}-${to} ${kind} ${who.join(', ')} for ${seconds} s`).join('\n')
const clean = (rows, what, patience = 0.75) => {
  const list = faults(rows)
  assert.equal(told(list.filter(({ kind }) => kind === 'goes through')), '', what)
  assert.equal(told(list.filter(({ kind, seconds }) => kind !== 'touches' && kind !== 'car out of frame' && seconds > patience)), '', what)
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

test('the whole car stays in the frame, below the middle, on wide and narrow screens', () => {
  for (const [aspect, sides] of [[WIDE, [18, 84]], [TALL, [-6, 106]]]) {
    const camera = new PerspectiveCamera(50, aspect, 0.1, 500)
    const point = new Vector3()
    for (let s = 0; s < line.long; s += 3) {
      if (roofed(s)) continue
      place(s, aspect)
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
      const say = `s ${s}, screen ${aspect.toFixed(2)}: x ${left.toFixed(0)} to ${right.toFixed(0)}, y ${top.toFixed(0)} to ${low.toFixed(0)}`
      assert.ok(left > sides[0] && right < sides[1], say)
      assert.ok(low < 94 && (top + low) / 2 > 52, say)
    }
  }
})

test('the lens goes through nothing anybody can see and no smoke hides the car, on the whole lap', () => {
  for (const [what, options] of [['wide screen', { aspect: WIDE }], ['phone', { aspect: TALL }], ['steady seat', { aspect: WIDE, shot: 2 }], ['night express', { aspect: WIDE, lap: 3 }]]) {
    const rows = judge(sail({ fps: 10, smoke: true, ...options }))
    clean(rows, what)
    assert.ok(rows.some(({ clouds }) => clouds.length > 4), `${what}: the engine smokes`)
    const veiled = rows.filter(({ fog, mist }) => fog > 2 || mist > 0.25)
    assert.equal(veiled.map(({ s }) => s.toFixed(0)).join(' '), '', `${what}: smoke in front of the car`)
  }
})

test('boarding and landing swing around the car, never through the station', () => {
  for (const aspect of [WIDE, TALL]) {
    for (const heading of [-1, 1]) clean(judge(sail({ aspect, heading, seconds: 5, fps: 30 })), `boarding ${heading}`, 0.3)
    const landing = sail({ aspect, start: 505, land: 1.5, seconds: 24, fps: 30 })
    assert.ok(landing.out.at(-1).eye.distanceTo(landing.out.at(-9).eye) < 0.2)
    clean(judge(landing), 'landing', 0.3)
  }
})

test('a swing starts at the old picture, ends at the new one and takes the free side', () => {
  const pose = { ...blankPose(), x: 10, y: 5, z: -3, yaw: 0.7 }
  const at = (angle, far) => ({ x: 10 + Math.sin(angle) * far, y: 9, z: -3 + Math.cos(angle) * far })
  const heart = { x: 10, y: 6, z: -3 }
  const fly = (free) => {
    const orbit = new Orbit()
    orbit.begin(pose, at(0.2, 9), heart, 50)
    const way = []
    let guard = 0
    while (orbit.live && guard++ < 400) {
      const to = at(2.6, 12)
      const aim = { ...heart }
      orbit.mix(pose, to, aim, 1 / 60, free)
      way.push(to)
    }
    return { way, orbit }
  }
  const open = fly(() => 1)
  const first = open.way[0]
  const last = open.way[open.way.length - 1]
  assert.ok(Math.hypot(first.x - at(0.2, 9).x, first.z - at(0.2, 9).z) < 0.05)
  assert.ok(Math.hypot(last.x - at(2.6, 12).x, last.y - 9, last.z - at(2.6, 12).z) < 0.05)
  assert.ok(open.orbit.sweep > 0)
  for (const { x, z } of open.way) assert.ok(Math.hypot(x - heart.x, z - heart.z) > 5)
  const shut = fly((from, to) => (to.x > 16 ? 0.4 : 1))
  assert.ok(shut.orbit.sweep < 0)
})

test('smoke that would cross the picture is seen coming', () => {
  const sight = blankSight()
  const speed = 11.8
  sight.lens.forEach((eye, i) => Object.assign(eye, { x: 0, y: 6, z: -16 - speed * 0.1 * (i + 1) }))
  sight.car.forEach((car, i) => Object.assign(car, { x: 0, y: 2.3, z: -speed * 0.1 * (i + 1) }))
  const funnel = { x: 0, y: 4.4, z: -21 }
  const straight = roomFor(funnel, 0, 2, 0, 0.8, 2.8, sight)
  const aside = roomFor(funnel, 14, 2, 0, 0.8, 2.8, sight)
  assert.ok(straight < 0 && aside > 0.06, `${straight.toFixed(2)} ${aside.toFixed(2)}`)
})
