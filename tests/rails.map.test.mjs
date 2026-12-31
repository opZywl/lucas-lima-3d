import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { source } from '../tools/snapshot.mjs'
import { Line } from '../src/rails/line.ts'

const { Souls } = await source('world/travel/souls.ts')
const line = new Line(JSON.parse(readFileSync('shared/layout.json', 'utf8')).rails[0].points)
const worldOf = (rails) => ({ engine: { ctx: { events: { on() {} } } }, ui: { chart: {} }, rails })
const trainOf = ({ list }) => list.find(({ kin }) => kin === 'train')

test('the night train moves along the map once it runs', () => {
  const rails = { line, s: 100 }
  const souls = new Souls(worldOf(rails))
  souls.update()
  const train = trainOf(souls)
  assert.ok(train.on)
  const from = [train.x, train.z]
  rails.s = 160
  souls.update()
  const gone = Math.hypot(train.x - from[0], train.z - from[1])
  assert.ok(gone > 45 && gone < 61, `it moved ${gone.toFixed(1)} m`)
  const { x, z } = line.at(155, { x: 0, y: 0, z: 0 })
  assert.ok(Math.hypot(train.x - x, train.z - z) < 0.1)
})

test('without a train the map stays quiet', () => {
  const souls = new Souls(worldOf(null))
  souls.update()
  assert.ok(!trainOf(souls)?.on)
})
