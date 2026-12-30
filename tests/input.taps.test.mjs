import assert from 'node:assert/strict'
import test from 'node:test'
import { Taps } from '../src/input/taps.ts'

const LEFT = (x, y) => x < 190 && y > 400
const on = () => new Taps(LEFT)

test('a short touch on a sign card uses the sign, with the other thumb on the gas too', () => {
  const taps = on()
  taps.press(4, 'card', 90, 700, 1000)
  assert.equal(taps.slide(4, 96, 704), null, 'a finger always trembles a little')
  assert.equal(taps.lift(4, 1090), 'card')
  assert.equal(taps.lift(4, 1200), null, 'one touch, one tap')
})

test('a thumb that slides from the card takes the stick and never opens the sign', () => {
  const taps = on()
  taps.press(2, 'card', 90, 700, 0)
  const press = taps.slide(2, 118, 702)
  assert.deepEqual([press.node, press.x, press.y], ['card', 90, 700])
  assert.equal(taps.slide(2, 150, 702), null)
  assert.equal(taps.lift(2, 200), null)
})

test('a thumb that rests on the card is steering, not reading', () => {
  const taps = on()
  taps.press(1, 'card', 90, 700, 0)
  assert.equal(taps.lift(1, 1800), null)
})

test('away from the stick a button waits for slow fingers and a slide does nothing', () => {
  const taps = on()
  taps.press(1, 'menu', 380, 30, 0)
  assert.equal(taps.lift(1, 1800), 'menu')
  taps.press(1, 'menu', 380, 30, 2000)
  assert.equal(taps.slide(1, 340, 30), null)
  assert.equal(taps.lift(1, 2100), null)
})

test('two fingers are two stories, and a lost one is forgotten', () => {
  const taps = on()
  taps.press(1, 'card', 90, 700, 0)
  taps.press(2, 'map', 330, 30, 10)
  taps.drop(1)
  assert.equal(taps.lift(1, 60), null)
  assert.equal(taps.lift(2, 70), 'map')
})
