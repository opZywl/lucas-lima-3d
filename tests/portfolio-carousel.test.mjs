import test from 'node:test'
import assert from 'node:assert/strict'
import { source } from '../tools/snapshot.mjs'

const { Carousel } = await source('portfolio/carousel.ts')

const round = (slots, total, turns) => {
  const wheel = new Carousel()
  wheel.slots = slots
  wheel.total = total
  const seen = new Set()
  for (let turn = 0; turn < turns; turn++) {
    for (let slot = 0; slot < slots; slot++) seen.add(wheel.at(slot))
    while (!wheel.step(1) && total > slots);
  }
  return seen
}

test('with enough screens nothing ever turns', () => {
  const wheel = new Carousel()
  wheel.slots = 15
  wheel.total = 12
  for (let i = 0; i < 100; i++) assert.equal(wheel.step(1), false)
  assert.equal(wheel.at(7), 7)
})

test('every project gets its time on a screen', () => {
  for (const [slots, total] of [[15, 18], [15, 30], [15, 47], [4, 9]]) {
    const seen = round(slots, total, Math.ceil(total / slots))
    assert.equal(seen.size, total)
    assert.ok([...seen].every((index) => index < total))
  }
})

test('a screen somebody is reading waits', () => {
  const wheel = new Carousel()
  wheel.slots = 2
  wheel.total = 3
  wheel.held = true
  for (let i = 0; i < 100; i++) assert.equal(wheel.step(1), false)
})
