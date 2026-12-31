import test from 'node:test'
import assert from 'node:assert/strict'
import { Reactions } from '../src/audio/reactions.ts'

const STEP = 1 / 60
const GRAVITY = 56.5

const land = (flight, carried = false) => {
  const heard = []
  const car = { airborne: true, velocity: { y: 0 }, position: { x: 0, y: 0, z: 0 } }
  const reactions = new Reactions({ on: () => () => {} }, { play() {}, onOpen() {}, car: () => car, front: null })
  const play = (name, { volume }) => heard.push([name, volume])
  for (const speed of flight) {
    car.velocity.y = speed
    reactions.update(car, STEP, play)
  }
  car.airborne = false
  for (let i = 0; i < 3; i++) reactions.update(car, STEP, play, carried)
  reactions.dispose()
  return heard
}
const frames = (seconds, speed) => Array.from({ length: Math.round(seconds / STEP) }, (_, i) => speed(i * STEP))
const hop = (seconds) => frames(seconds, (t) => GRAVITY * (seconds / 2 - t))

test('landing: a jump sounds once, and harder the longer it falls', () => {
  const [small, middle, big] = [0.16, 0.25, 0.5].map((seconds) => land(hop(seconds)))
  for (const heard of [small, middle, big]) assert.deepEqual(heard.map(([name]) => name), ['thump'])
  assert.ok(small[0][1] > 0.4 && small[0][1] < middle[0][1] && middle[0][1] < big[0][1])
  assert.equal(big[0][1], 1)
  assert.deepEqual(land(hop(0.08)), [])
})

test('landing: a car that sinks like a feather touches down like one, however long it was up', () => {
  const [[, soft]] = land(frames(6, (t) => (t < 1 ? 8 - 11 * t : t < 5 ? -3 : -1.8)))
  assert.ok(soft < 0.45, `${soft}`)
  assert.deepEqual(land(frames(5, (t) => 0.3 * Math.sin(t * 3))), [])
})

test('landing: the roof touching first does not swallow the sound', () => {
  assert.equal(land([...hop(0.5), 0, 0])[0][1], 1)
})

test('landing: a carpet or a mirror that catches the car in the air is not the ground', () => {
  assert.deepEqual(land(hop(0.5), true), [])
})
