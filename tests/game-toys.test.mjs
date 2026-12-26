import assert from 'node:assert/strict'
import test from 'node:test'
import { Keeper } from '../src/game/keeper.ts'
import { PinDeck } from '../src/game/pins.ts'
import { nearTurn, Spring } from '../src/game/spring.ts'

const leash = { far: 3, patience: 8, clear: 16, lost: 75, floor: 0.8 }
const at = (x, z, y = 2.7) => ({ x, y, z })

test('a spring overshoots, settles and gives the same curve at any frame rate', () => {
  const run = (fps) => {
    const spring = new Spring(0, 190, 13)
    let top = 0
    for (let i = 0; i < fps * 0.5; i++) top = Math.max(top, spring.step(1, 1 / fps))
    return { top, end: spring.value }
  }
  const slow = run(30)
  const fast = run(144)
  assert.ok(slow.top > 1.1 && fast.top > 1.1)
  assert.ok(Math.abs(slow.end - fast.end) < 0.001)
  const spring = new Spring(3)
  for (let i = 0; i < 300; i++) spring.step(0, 1 / 60)
  assert.ok(Math.abs(spring.value) < 1e-3)
})

test('a turn always takes the short way', () => {
  assert.ok(Math.abs(nearTurn(-3, 3) - (Math.PI * 2 - 3)) < 1e-9)
  assert.ok(Math.abs(nearTurn(0.2, Math.PI * 4) - (Math.PI * 4 + 0.2)) < 1e-9)
})

test('a ball left alone comes back only when the car is away', () => {
  const keeper = new Keeper(at(0, 0), leash)
  const count = (now, car, seconds) => {
    for (let t = 0; t < seconds; t += 0.1) if (keeper.update(0.1, now, car)) return t
    return -1
  }
  assert.equal(count(at(1, 0), at(40, 0), 30), -1)
  assert.equal(count(at(20, 0), at(25, 0), 30), -1)
  assert.ok(count(at(20, 0), at(60, 0), 30) >= 0)
  keeper.back()
  const wait = count(at(20, 0), at(60, 0), 30)
  assert.ok(wait > 7.5 && wait < 9)
  keeper.back()
  assert.equal(count(at(20, 0), at(2, 0), 30), -1)
  keeper.back()
  const sunk = count(at(20, 0, 0.3), at(22, 0), 30)
  assert.ok(sunk > 2 && sunk < 3.4)
})

test('a moving ball is given much more time', () => {
  const keeper = new Keeper(at(0, 0), leash)
  let seconds = 0
  for (let x = 4; x < 60 && !keeper.update(0.1, at(x, 0), at(-60, 0)); x += 0.2) seconds += 0.1
  assert.ok(seconds > 26)
})

test('pins knocked in a second throw are told apart and a clean deck never resets', () => {
  const homes = Array.from({ length: 10 }, (_, id) => ({ id, x: id, y: 0, z: 0 }))
  const state = homes.map((home) => ({ x: home.x, y: 0, z: 0, up: 1 }))
  const deck = new PinDeck(homes)
  const news = []
  const run = (seconds, away) => {
    for (let t = 0; t < seconds; t += 0.1) {
      const event = deck.update(0.1, (id) => state[id], away)
      if (event) news.push(event)
      if (event === 'reset') for (const pin of state) pin.up = 1
    }
  }
  run(20, 40)
  assert.deepEqual(news, [])
  assert.equal(deck.fresh, true)
  for (let i = 0; i < 7; i++) state[i].up = 0
  run(5, 6)
  for (let i = 7; i < 10; i++) state[i].up = 0
  run(3, 6)
  assert.deepEqual(news, [{ fallen: 7 }, { fallen: 10, again: true }])
  run(1, 40)
  assert.equal(news[2], 'reset')
  run(20, 40)
  assert.equal(news.length, 3)
})

test('ten pins down at once are told right away', () => {
  const homes = Array.from({ length: 10 }, (_, id) => ({ id, x: id, y: 0, z: 0 }))
  const deck = new PinDeck(homes)
  let told = -1
  for (let i = 0; i < 40 && told < 0; i++) if (deck.update(0.1, (id) => ({ x: id, y: 0, z: 0, up: 0 }), 5)) told = i * 0.1
  assert.ok(told > 0.3 && told < 1, `${told}`)
})

test('a nudge that fells nothing ends in silence', () => {
  const homes = [{ id: 0, x: 0, y: 0, z: 0 }]
  const state = { x: 0.1, y: 0, z: 0, up: 1 }
  const deck = new PinDeck(homes)
  const news = []
  for (let i = 0; i < 100; i++) {
    const event = deck.update(0.1, () => state, i < 40 ? 5 : 40)
    if (event) news.push(event)
    if (event === 'reset') state.x = 0
  }
  assert.deepEqual(news, ['reset'])
})
