import test from 'node:test'
import assert from 'node:assert/strict'
import { Pace } from '../src/world/pace.ts'

const phone = (speed, quality = {}) => {
  const engine = { average: 1 / 60, work: 0.004, ratio: 1, quality: { mobile: true, pixelRatio: 1.5, tier: 'medium', ...quality } }
  const pace = new Pace(engine)
  const seen = [engine.ratio]
  const drive = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) {
      engine.average = 1 / speed(engine.ratio * engine.quality.pixelRatio)
      pace.update(0.05)
      if (seen.at(-1) !== engine.ratio) seen.push(engine.ratio)
    }
    return Number((engine.ratio * engine.quality.pixelRatio).toFixed(3))
  }
  return { engine, seen, drive }
}

test('a phone starts at one dot per point, whatever its screen, and a computer at its full picture', () => {
  assert.ok(Math.abs(phone(() => 60).engine.ratio * 1.5 - 1.05) < 0.01)
  assert.equal(phone(() => 60, { pixelRatio: 1 }).engine.ratio, 1)
  assert.ok(phone(() => 60, { tier: 'high' }).engine.ratio * 1.5 > 1.2)
  assert.equal(phone(() => 60, { mobile: false, pixelRatio: 1.25, tier: 'high' }).engine.ratio, 1)
})

test('a phone with room to spare grows sharper by itself and stays there', () => {
  const { drive, seen } = phone(() => 60)
  assert.equal(drive(8), 1.05)
  assert.equal(drive(60), 1.5)
  assert.equal(seen.length, 3)
})

test('a phone that cannot hold the sharper picture goes back and does not keep trying', () => {
  const { drive, seen } = phone((dots) => (dots > 1.1 ? 48 : 60))
  drive(600)
  assert.equal(seen.at(-1), 0.7)
  assert.ok(seen.length <= 6, `changed ${seen.length} times`)
})

test('a slow phone gives up sharpness step by step until it runs well', () => {
  const { drive } = phone((dots) => Math.min(60, 40 / dots))
  const dots = drive(60)
  assert.ok(dots < 0.95 && dots > 0.6, String(dots))
})

test('a battery saver that holds the screen at 30 does not blur the picture', () => {
  const { drive, seen } = phone(() => 30)
  drive(12)
  assert.equal(seen.at(-1), 0.7)
  const changes = seen.length
  drive(300)
  assert.equal(seen.length, changes)
})

test('a phone held at 30 by its own drawing is not taken for a battery saver', () => {
  const { drive } = phone((dots) => (dots > 0.8 ? 30 : 60))
  const dots = drive(240)
  assert.ok(dots < 0.8 && dots > 0.6, String(dots))
})

test('a busy processor is not answered with a blurry picture', () => {
  const { engine, drive } = phone(() => 32)
  engine.work = 0.028
  assert.equal(drive(60), 1.05)
})

test('a computer keeps its old manners', () => {
  const { drive, seen } = phone((dots) => (dots > 1 ? 38 : 60), { mobile: false, pixelRatio: 1.25, tier: 'high' })
  drive(600)
  assert.ok(seen.at(-1) < 0.81 && seen.length <= 8, seen.join(' '))
})
