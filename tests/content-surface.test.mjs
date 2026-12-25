import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Vector3 } from 'three'
import { BRIGHT, Field, axesOf, sample } from '../src/content/surface/field.ts'

const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) < slack, `${a} is not ${b}`)

function board(field, { x, y, z, w, h, depth }) {
  const quad = (a, b, c, d) => {
    field.add([...a, ...b, ...c], null, 1, false)
    field.add([...a, ...c, ...d], null, 1, false)
  }
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2]
  quad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z])
  const back = z + depth
  quad([x0, y0, back], [x1, y0, back], [x1, y1, back], [x0, y1, back])
}

test('the axes follow the euler order and read from left to right', () => {
  for (const [yaw, pitch] of [[0, 0], [1.1, 0.4], [-2.2, -0.9], [Math.PI, -Math.PI / 2]]) {
    const { right, up, front } = axesOf(yaw, pitch)
    const turn = new Euler(pitch, yaw, 0, 'YXZ')
    const f = new Vector3(0, 0, -1).applyEuler(turn)
    const u = new Vector3(0, 1, 0).applyEuler(turn)
    f.toArray().forEach((value, k) => near(value, front[k]))
    u.toArray().forEach((value, k) => near(value, up[k]))
    new Vector3().crossVectors(u, f).toArray().forEach((value, k) => near(value, right[k]))
  }
})

test('a board looking north keeps the side and finds the surface', () => {
  const field = new Field({ at: [0, 2, -0.02], yaw: 0, pitch: 0, from: -1, to: 1, height: 0.5, cell: 0.1 })
  board(field, { x: 0, y: 2, z: 0, w: 3, h: 1, depth: 0.05 })
  const seat = field.settle()
  assert.equal(seat.found, true)
  assert.equal(seat.flipped, false)
  assert.equal(seat.matter, 'wood')
  near(seat.top, -0.02)
  near(seat.relief, 0, 1e-5)
})

test('a text on the wrong side is turned round', () => {
  const field = new Field({ at: [0, 2, 0], yaw: Math.PI, pitch: 0, from: -1, to: 1, height: 0.5, cell: 0.1 })
  board(field, { x: 0, y: 2, z: 0, w: 3, h: 1, depth: 0.05 })
  const seat = field.settle()
  assert.equal(seat.flipped, true)
  near(seat.axes.front[2], -1)
  near(seat.axes.right[0], -1)
  near(seat.top, 0)
})

test('nothing behind the text means it stays as it was', () => {
  const seat = new Field({ at: [0, 2, 0], yaw: 0.3, pitch: 0, from: -1, to: 1, height: 0.5, cell: 0.1 }).settle()
  assert.equal(seat.found, false)
  assert.equal(seat.flipped, false)
  assert.equal(seat.top, 0)
})

test('relief and light are kept and holes are filled', () => {
  const field = new Field({ at: [0, 0, 0], yaw: 0, pitch: 0, from: -1, to: 1, height: 1, cell: 0.1 })
  const tilt = (x) => 0.05 + x * 0.03
  const color = (x) => [0, 0, 0, 0.5 + x * 0.25]
  const vertex = (x, y) => [x, y, tilt(x)]
  const add = (a, b, c) => field.add([...vertex(...a), ...vertex(...b), ...vertex(...c)], [...color(a[0]), ...color(b[0]), ...color(c[0])], 2, true)
  add([-1.2, -0.6], [-1.2, 0.6], [0.4, 0.6])
  add([-1.2, -0.6], [0.4, 0.6], [0.4, -0.6])
  const seat = field.settle()
  assert.equal(seat.matter, 'stone')
  assert.equal(seat.baked, true)
  const out = new Float32Array(5)
  sample(seat, 0.5, 0, out)
  near(out[0], -tilt(-0.5), 2e-3)
  near(out[4], 0.375, 1e-2)
  assert.ok(seat.lift.every(Number.isFinite))
})

test('a left aligned text keeps its left edge when it is turned round', () => {
  const field = new Field({ at: [0.8, 2, 0], yaw: Math.PI, pitch: 0, from: 0, to: 1.6, height: 0.4, cell: 0.1 })
  board(field, { x: 0, y: 2, z: 0, w: 2, h: 1, depth: 0.05 })
  const seat = field.settle()
  assert.equal(seat.flipped, true)
  near(seat.axes.right[0], -1)
  assert.equal(seat.found, true)
})

test('the free width and the tone of a board are known', () => {
  const field = new Field({ at: [0.4, 2, -0.01], yaw: 0, pitch: 0, from: -1.5, to: 1.5, height: 0.4, cell: 0.05 })
  const [x0, x1, y0, y1] = [-1, 1, 1.5, 2.5]
  field.add([x0, y0, 0, x0, y1, 0, x1, y1, 0], null, 1 + BRIGHT, false)
  field.add([x0, y0, 0, x1, y1, 0, x1, y0, 0], null, 1 + BRIGHT, false)
  const seat = field.settle()
  assert.equal(seat.pale, true)
  assert.equal(seat.matter, 'wood')
  const [from, to] = seat.span
  near(from, -0.6, 0.08)
  near(to, 1.4, 0.08)
})
