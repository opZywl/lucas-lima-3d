import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { crossing } from '../src/game/gate.ts'
import { Course } from '../src/game/course.ts'
import { Jump } from '../src/game/jump.ts'
import { Lead } from '../src/game/lead.ts'
import { PinDeck } from '../src/game/pins.ts'
import { Ways, cellOf } from '../src/ui/map/ways.ts'

const gate = (x, z, yaw = 0, width = 10) => ({ at: { x, y: 0, z }, yaw, width, height: 6 })
const at = (x, z, y = 0) => ({ x, y, z })

test('a gate tells the side it was crossed from and ignores a miss', () => {
  const north = gate(0, 0)
  assert.equal(crossing(north, at(0, 2), at(0, -2)), 1)
  assert.equal(crossing(north, at(0, -2), at(0, 2)), -1)
  assert.equal(crossing(north, at(9, 2), at(9, -2)), 0)
  assert.equal(crossing(north, at(0, 5), at(0, 2)), 0)
  assert.equal(crossing(north, at(0, 2, 9), at(0, -2, 9)), 0)
  const west = gate(0, 0, Math.PI / 2)
  assert.equal(crossing(west, at(2, 0), at(-2, 0)), 1)
  assert.equal(crossing(west, at(2, 4.9), at(-2, 4.9)), 1)
  assert.equal(crossing(west, at(2, 5.1), at(-2, 5.1)), 0)
})

const drive = (course, path, dt = 0.1) => {
  const news = []
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]
    const [bx, bz] = path[i]
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2))
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const event = course.update(dt, at(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps))
      if (event) news.push(event)
    }
  }
  return news
}

const square = () => new Course(gate(0, 0), [gate(0, -40), gate(40, -60, -Math.PI / 2), gate(60, 0, Math.PI), gate(30, 40, Math.PI / 2)])
const lap = [[0, 10], [0, -60], [60, -60], [60, 40], [0, 40], [0, -10]]

test('a full lap runs every gate in order and times it', () => {
  const course = square()
  assert.deepEqual(drive(course, lap), ['start', 'gate', 'gate', 'gate', 'gate', 'finish'])
  assert.ok(course.seconds > 10)
  assert.equal(course.running, false)
})

test('the lap also works the other way round', () => {
  const course = square()
  assert.deepEqual(drive(course, [...lap].reverse()), ['start', 'gate', 'gate', 'gate', 'gate', 'finish'])
})

test('skipping a gate never finishes and patience ends the lap', () => {
  const course = square()
  const news = drive(course, [[0, 10], [0, -60], [20, -60], [20, 40], [0, 40], [0, -10]])
  assert.deepEqual(news, ['start', 'gate'])
  let last = null
  for (let i = 0; i < 1100 && !last; i++) last = course.update(0.1, at(0, -12))
  assert.equal(last, 'lost')
  assert.equal(course.running, false)
})

test('a teleport is not a crossing', () => {
  const course = square()
  course.update(0.1, at(0, 300))
  assert.equal(course.update(0.1, at(0, -300)), null)
  assert.equal(course.running, false)
})

test('only real jumps count', () => {
  const jump = new Jump()
  for (let i = 0; i < 5; i++) assert.equal(jump.update(0.1, true, at(0, -i * 2)), null)
  assert.equal(jump.update(0.1, false, at(0, -10)), null)
  for (let i = 0; i < 12; i++) jump.update(0.1, true, at(0, -i * 2))
  const leap = jump.update(0.1, false, at(0, -24))
  assert.ok(leap && Math.abs(leap.meters - 24) < 1e-9 && Math.abs(leap.seconds - 1.2) < 1e-9)
  assert.equal(jump.update(0.1, false, at(0, -24)), null)
})

test('pins are counted once they settle and stand up again when the car is gone', () => {
  const homes = Array.from({ length: 10 }, (_, id) => ({ id, x: id, y: 0, z: 0 }))
  const state = homes.map((home) => ({ x: home.x, y: 0, z: 0, up: 1 }))
  const deck = new PinDeck(homes)
  const read = (id) => state[id]
  assert.equal(deck.update(0.1, read, 5), null)
  for (let i = 0; i < 7; i++) state[i].up = 0
  const news = []
  for (let i = 0; i < 80; i++) {
    const event = deck.update(0.1, read, i < 50 ? 5 : 30)
    if (event) news.push(event)
    if (event === 'reset') for (const pin of state) pin.up = 1
  }
  assert.deepEqual(news, [{ fallen: 7 }, 'reset'])
})

test('the race arrow follows the road: who drives where it points passes all gates in both directions and never meets a wall', () => {
  const root = new URL('../', import.meta.url)
  const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
  const points = ['lucas', 'natal', 'praia', 'serra', 'caminhos'].flatMap((name) => read(`public/assets/biomes/${name}.json`).points)
  const gate = ({ at, yaw, width }) => ({ at: { x: at[0], y: at[1], z: at[2] }, yaw: yaw ?? 0, width: width ?? 11, height: 9 })
  const start = gate(points.find(({ name }) => name === 'start'))
  const gates = points.filter(({ name }) => name === 'ring').sort((a, b) => a.index - b.index).map(gate)
  const { legs } = read('shared/course.json')
  assert.equal(legs.length, gates.length + 1)
  const ways = new Ways(readFileSync(new URL('public/assets/terrain/map_ways.bin', root)))
  for (const way of [1, -1]) {
    const course = new Course(start, gates)
    const lead = new Lead(legs)
    const ahead = { x: -Math.sin(start.yaw) * way, z: -Math.cos(start.yaw) * way }
    const car = { x: start.at.x - ahead.x * 9, y: start.at.y, z: start.at.z - ahead.z * 9 }
    let turn = Math.atan2(ahead.x, ahead.z)
    let news = null
    let shut = 0
    let time = 0
    for (; time < 200 && news !== 'finish'; time += 1 / 30) {
      news = course.update(1 / 30, car)
      const aim = course.running ? lead.aim(course.passed, course.way, course.next.at, car) : { x: car.x + ahead.x * 20, z: car.z + ahead.z * 20 }
      const wish = Math.atan2(aim.x - car.x, aim.z - car.z)
      const bend = Math.atan2(Math.sin(wish - turn), Math.cos(wish - turn))
      turn += Math.max(-1.6 / 30, Math.min(1.6 / 30, bend))
      car.x += (Math.sin(turn) * 22) / 30
      car.z += (Math.cos(turn) * 22) / 30
      car.y = course.next.at.y
      if (!ways.loose(cellOf(car.x, car.z))) shut++
    }
    assert.equal(news, 'finish', `way ${way}: lost after ${course.passed} gates at ${car.x.toFixed(0)}, ${car.z.toFixed(0)}`)
    assert.ok(shut < 30, `way ${way}: ${shut} steps inside something`)
  }
})
