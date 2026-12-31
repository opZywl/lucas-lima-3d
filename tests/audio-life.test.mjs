import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Life } from '../src/audio/life.ts'
import { magic } from '../src/audio/magic.ts'

const { meres } = JSON.parse(fs.readFileSync(new URL('../shared/layout.json', import.meta.url), 'utf8'))
const DAY = { lucas: 1, natal: 0, praia: 0, serra: 0, mistico: 0 }
const NIGHT = { ...DAY, lucas: 0, mistico: 1 }

const live = (seconds, { ear = { x: 193, y: 16, z: 5.4 }, weights = NIGHT, tunnel = 0, woods = 0, places = [], before = () => {}, during = () => {} } = {}) => {
  const heard = []
  const others = []
  let now = 0
  const stage = { play: (name, { position, ...rest }) => heard.push({ name, now, ...position, ...rest }) > 0, learn: () => {} }
  magic.bind(stage)
  magic.fetch()
  magic.update(ear, ear, weights, tunnel, woods, 60)
  before()
  heard.length = 0
  const life = new Life(meres[0], places)
  for (const dt = 0.1; now < seconds; now += dt) {
    magic.update(ear, ear, weights, tunnel, woods, dt)
    life.update(weights, tunnel, tunnel, woods, ear, dt, (name) => others.push(name))
    during(life, now, ear)
  }
  magic.leave(stage)
  return { heard, others, of: (name) => heard.filter((item) => item.name === name) }
}

test('life: at night owls hoot near and far, frogs sing on the shore of the lake', () => {
  const { heard, others, of } = live(1200)
  assert.deepEqual(new Set(heard.map(({ name }) => name)), new Set(['hoot', 'hootFar', 'frog']))
  assert.equal(others.length, 0)
  assert.ok(of('hoot').length > 28 && of('hoot').length < 85, `${of('hoot').length} hoots in 20 min`)
  assert.ok(of('hootFar').length > 10 && of('hootFar').length < 40, `${of('hootFar').length} far hoots`)
  assert.ok(of('frog').length > 100, `${of('frog').length} frogs`)
  for (const { x, y, z } of of('frog')) {
    assert.ok(meres[0].shore.some(([a, b]) => a === x && b === z) && Math.abs(y - meres[0].level) < 0.5)
    assert.ok(Math.hypot(x - 193, z - 5.4) <= 46)
  }
})

test('life: none of it outside the biome, in a tunnel, or far from the water', () => {
  assert.equal(live(300, { weights: DAY }).heard.length, 0)
  assert.equal(live(300, { tunnel: 1 }).heard.length, 0)
  const village = live(600, { ear: { x: 252, y: 40, z: -110 } })
  assert.equal(village.of('frog').length, 0)
  assert.ok(village.of('hoot').length > 0)
})

test('life: the forest is emptier, and everything holds its breath after a howl', () => {
  const open = live(3000).heard.length
  const deep = live(3000, { woods: 1 }).heard.length
  assert.ok(deep < open * 0.6, `${deep} against ${open}`)
  const { heard } = live(60, { before: () => assert.equal(magic.play('howl', { volume: 1 }), true) })
  assert.ok(heard.every(({ now }) => now > 13), JSON.stringify(heard[0]))
  assert.ok(heard.length > 0)
})

test('life: a cauldron bubbles for whoever stands close to it', () => {
  const places = [{ kind: 'wind', at: [200, 16, 5] }, { kind: 'cauldron', at: [205, 16, 5] }, { kind: 'cauldron', at: [180, 16, 5] }]
  const { of } = live(120, { places })
  assert.ok(of('bubbles').length > 25, `${of('bubbles').length}`)
  assert.ok(of('bubbles').every(({ x }) => x === 205))
  assert.equal(live(60, { places, ear: { x: 193, y: 16, z: 90 } }).of('bubbles').length, 0)
})

test('life: a house snores in its own rhythm, wakes up once at the horn and falls asleep again', () => {
  const places = [{ kind: 'snore', at: [205, 20, 5] }]
  const { of } = live(60, { places })
  assert.ok(of('houseSnore').length >= 10 && of('houseSnore').length <= 13, `${of('houseSnore').length}`)
  assert.ok(of('houseSnore').every(({ x, y }) => x === 205 && y === 20))
  const honked = live(60, { places, during: (life, now, ear) => now > 20 && now < 21 && life.startle(ear) })
  assert.equal(honked.of('houseHuff').length, 1)
  assert.ok(!honked.of('houseSnore').some(({ now }) => now > 20 && now < 29))
  assert.ok(honked.of('houseSnore').some(({ now }) => now > 29 && now < 36))
  const away = live(60, { places, ear: { x: 193, y: 16, z: 90 }, during: (life, now, ear) => life.startle(ear) })
  assert.equal(away.of('houseSnore').length + away.of('houseHuff').length, 0)
})
