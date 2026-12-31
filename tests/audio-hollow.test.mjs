import test from 'node:test'
import assert from 'node:assert/strict'
import { boresOf, hallsOf, Hollows } from '../src/audio/hollow.ts'
import layout from '../shared/layout.json' with { type: 'json' }

const settle = (hollows, at, asked = 0) => {
  for (let i = 0; i < 300; i++) hollows.update(at, asked, 1 / 60)
  return hollows.depth
}
const spot = ([x, y, z], lift = 0.6) => ({ x, y: y + lift, z })

test('every tunnel of the island is felt in its middle and not outside its mouths', () => {
  assert.ok(layout.tunnels.length > 0)
  for (const { points, width } of layout.tunnels) {
    const hollows = new Hollows(layout.tunnels)
    const [first, last] = [points[0], points.at(-1)]
    const middle = points[Math.floor(points.length / 2)]
    assert.ok(settle(hollows, spot(middle)) > 0.98)
    assert.equal(settle(hollows, spot([first[0] * 2 - points[4][0], first[1], first[2] * 2 - points[4][2]])), 0)
    assert.equal(settle(hollows, spot([last[0] * 2 - points.at(-5)[0], last[1], last[2] * 2 - points.at(-5)[2]])), 0)
    assert.equal(settle(hollows, spot(middle, 14)), 0)
    assert.equal(settle(hollows, spot([middle[0] + width * 1.5, middle[1], middle[2]])), 0)
  }
})

test('driving through a tunnel swells once and fades out without steps', () => {
  const { points } = layout.tunnels[0]
  const hollows = new Hollows(layout.tunnels)
  const heard = []
  for (let i = 1; i < points.length; i++)
    for (let k = 0; k < 6; k++) {
      const t = k / 6
      heard.push(hollows.update(spot(points[i].map((value, axis) => points[i - 1][axis] + (value - points[i - 1][axis]) * t)), 0, 1 / 60))
    }
  const top = heard.indexOf(Math.max(...heard))
  assert.ok(heard[top] > 0.9)
  assert.ok(heard.every((value, i) => i === 0 || Math.abs(value - heard[i - 1]) < 0.07))
  assert.ok(heard.slice(0, top).every((value, i) => i === 0 || value >= heard[i - 1]))
  assert.ok(heard.slice(top).every((value, i, rest) => i === 0 || value <= rest[i - 1]))
})

test('a covered bridge can ask for less and a manual amount always counts', () => {
  const points = [[0, 0, 0], [0, 0, 40]]
  const hollows = new Hollows([{ width: 8, points, depth: 0.28 }])
  assert.ok(Math.abs(settle(hollows, { x: 0, y: 1, z: 20 }) - 0.28) < 0.01)
  assert.ok(Math.abs(settle(hollows, { x: 0, y: 1, z: 20 }, 0.7) - 0.7) < 0.01)
  assert.equal(settle(new Hollows(), { x: 0, y: 0, z: 0 }), 0)
})

test('the night train carries the visitor through two tunnels, and nobody on the ground above hears them', () => {
  const bores = boresOf(layout.rails)
  assert.equal(bores.length, 2)
  const hollows = new Hollows(bores)
  const { points } = layout.rails[0]
  const deep = points.filter((point) => hollows.at(spot(point, 2)) > 0.9).length * 1.5
  assert.ok(deep > 70 && deep < 115, `${deep} m`)
  for (const { from, to, kind } of layout.rails[0].stretches)
    if (kind !== 'bore') for (let i = from; i <= to; i++) assert.equal(hollows.at(spot(points[i % points.length], 2)), 0)
  for (const { points } of bores) assert.equal(hollows.at(spot(points[points.length >> 1], 6.5)), 0)
})

test('a great hall comes from one sound point: it echoes and shuts the night half out, without being a tunnel', () => {
  const hollows = new Hollows(hallsOf([{ kind: 'waterfall', at: [300, 31, 120], radius: 24 }, { kind: 'hall', at: [300, 31, 120], yaw: Math.PI / 2, radius: 20, width: 16, height: 14 }]))
  assert.equal(settle(hollows, { x: 300, y: 32, z: 120 }), 0)
  assert.ok(hollows.echo > 0.98 && hollows.shut > 0.5 && hollows.shut < 0.7)
  assert.ok(hollows.at({ x: 285, y: 32, z: 126 }) > 0.5)
  for (const [x, y, z] of [[321, 32, 120], [300, 32, 131], [300, 47, 120], [300, 25, 120]]) assert.equal(hollows.at({ x, y, z }), 0)
  settle(hollows, { x: 340, y: 32, z: 120 })
  assert.deepEqual([hollows.echo, hollows.shut], [0, 0])
})
