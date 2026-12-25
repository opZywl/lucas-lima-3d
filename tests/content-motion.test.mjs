import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { handAngle, localSeconds } from '../src/content/motion/clock.ts'
import { hang, swing } from '../src/content/motion/pendulum.ts'
import { poseTurn, writePose } from '../src/content/motion/pose.ts'
import { Track } from '../src/content/motion/track.ts'

test('a pose equals the matrix of three', () => {
  const out = new Float32Array(32)
  for (const [yaw, pitch, roll] of [[0.3, -0.2, 0.7], [-2.4, 0.9, -0.1], [3, 0, 0]]) {
    writePose(out, 16, 1, 2, 3, yaw, pitch, roll, 1.5)
    const turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'))
    const wanted = new Matrix4().compose(new Vector3(1, 2, 3), turn, new Vector3(1.5, 1.5, 1.5)).elements
    wanted.forEach((value, i) => assert.ok(Math.abs(value - out[16 + i]) < 1e-5))
    const mine = poseTurn(yaw, pitch, roll, { x: 0, y: 0, z: 0, w: 0 })
    assert.ok(Math.abs(Math.abs(mine.x * turn.x + mine.y * turn.y + mine.z * turn.z + mine.w * turn.w) - 1) < 1e-9)
  }
})

test('a closed track keeps a constant speed and meets itself', () => {
  const points = Array.from({ length: 14 }, (_, k) => [Math.cos((k / 14) * Math.PI * 2) * 20, k % 2, Math.sin((k / 14) * Math.PI * 2) * 12])
  const track = new Track([...points, points[0]])
  assert.equal(track.closed, true)
  assert.ok(track.length > 90 && track.length < 115)
  const a = [0, 0, 0]
  const b = [0, 0, 0]
  let least = Infinity
  let most = 0
  for (let d = 0; d < track.length; d += 0.1) {
    track.at(d, a)
    track.at(d + 0.1, b)
    const pace = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    least = Math.min(least, pace)
    most = Math.max(most, pace)
  }
  assert.ok(least > 0.094 && most < 0.106, `${least} ${most}`)
  track.at(0, a)
  track.at(track.length, b)
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3)
  track.at(-3, a)
  track.at(track.length - 3, b)
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3)
})

test('an open track goes through its ends and survives nonsense', () => {
  const track = new Track([[0, 0, 0], [10, 0, 0], [20, 5, 0], [30, 5, 10]])
  assert.equal(track.closed, false)
  const out = track.at(1e6, [0, 0, 0])
  assert.ok(Math.hypot(out[0] - 30, out[1] - 5, out[2] - 10) < 1e-3)
  for (const bad of [[], [[1, 2, 3]], [[0, 0, 0], [0, 0, 0]], [[NaN, 0, 0], [1, 1, 1], [2, 2, 2]]]) {
    const odd = new Track(bad)
    assert.ok(Number.isFinite(odd.at(0.5, [0, 0, 0])[0]))
  }
})

test('a hanging thing swings within its reach and never like a metronome', () => {
  for (const seed of [0.07, 0.31, 0.62, 0.94]) {
    const p = hang(0.2, 1.5, seed)
    let most = 0
    let square = 0
    let count = 0
    const peaks = []
    let last = 0
    let rising = false
    for (let time = 0; time < 400; time += 1 / 60) {
      swing(p, time, 1 / 60, 1, 0)
      most = Math.max(most, Math.abs(p.angle))
      square += p.angle * p.angle
      count++
      if (rising && p.angle < last) peaks.push(last)
      rising = p.angle > last
      last = p.angle
    }
    const usual = Math.sqrt(square / count) / 0.2
    assert.ok(most < 0.2 * 1.45, `largest ${most / 0.2}`)
    assert.ok(most > 0.2 * 0.55, `largest ${most / 0.2}`)
    assert.ok(usual > 0.18 && usual < 0.6, `usual ${usual}`)
    const mean = peaks.reduce((a, b) => a + b, 0) / peaks.length
    const spread = Math.sqrt(peaks.reduce((a, b) => a + (b - mean) ** 2, 0) / peaks.length)
    assert.ok(spread > 0.02, `spread ${spread}`)
  }
})

test('the swing does not depend on the frame rate and survives a long pause', () => {
  for (const rate of [30, 60, 144]) {
    const p = hang(0.3, 2, 0.4)
    for (let time = 0; time < 60; time += 1 / rate) swing(p, time, 1 / rate, 1.5, 0)
    swing(p, 60, 5, 1.5, 0)
    assert.ok(Math.abs(p.angle) < 0.6 && Number.isFinite(p.omega))
  }
})

test('clock hands show the local time', () => {
  const quarterPastThree = Date.UTC(2026, 11, 24, 15, 15, 0)
  const seconds = localSeconds(quarterPastThree, 0)
  assert.equal(seconds, 15.25 * 3600)
  assert.ok(Math.abs(handAngle(43200, seconds) - ((3.25 / 12) * Math.PI * 2)) < 1e-9)
  assert.ok(Math.abs(handAngle(3600, seconds) - Math.PI / 2) < 1e-9)
  assert.equal(localSeconds(quarterPastThree, 180), 12.25 * 3600)
  const late = handAngle(60, seconds + 30.9)
  assert.ok(Math.abs(late - Math.PI) < 1e-3)
})
