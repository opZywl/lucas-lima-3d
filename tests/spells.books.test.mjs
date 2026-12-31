import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/happenings.hook.mjs'
import { withRegions } from '../dev/magia.points.mjs'
const { openStage, Player } = await import('../dev/happenings.rig.ts')
const { Chart, Stampede, landings } = await import('../src/happenings/rules/stampede.ts')

const DT = 1 / 60
const flat = () => 0
const dice = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

test('books: the survey asks for a few new cells per frame and never twice for the same one', () => {
  let asked = 0
  const chart = new Chart((x) => (asked++, x > 50 ? NaN : 0.3), flat)
  chart.left = 5
  const first = Array.from({ length: 12 }, (_, i) => chart.at(i * 3, 0))
  assert.equal(asked, 5)
  assert.equal(first.filter((y) => !Number.isNaN(y)).length, 5)
  chart.left = 100
  for (let i = 0; i < 12; i++) assert.equal(chart.at(i * 3, 0), 0.3)
  assert.equal(asked, 12)
  assert.ok(Number.isNaN(chart.at(60, 0)))
})

test('books: twenty landing places, apart from each other, none on a closed cell', () => {
  const spots = landings({ x: 0, y: 9, z: 0 }, 20, 8, 27, (x) => (x > 5 ? NaN : 0), dice(4))
  assert.equal(spots.length, 20)
  for (const [i, a] of spots.entries()) {
    assert.ok(a.x <= 5 && Math.hypot(a.x, a.z) >= 7.99 && Math.hypot(a.x, a.z) <= 27.01)
    for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2.6)
  }
})

const herd = (count = 6) => {
  const own = new Stampede(count, dice(11))
  own.open({ x: 0, y: 6, z: 0 }, Array.from({ length: count }, (_, i) => ({ x: 12 + i * 4, y: 0, z: 0 })))
  own.go()
  const far = { x: 0, z: 900 }
  for (let t = 0; t < 4; t += DT) own.step(DT, far, flat)
  return own
}

test('books: they leap down one after the other and stroll on the ground', () => {
  const own = herd()
  assert.ok(own.all.every(({ mood, at }) => mood === 'loose' && at.y === 0))
})

test('books: a chased one bolts, then stands still for breath long enough to be caught', () => {
  const own = herd(1)
  const [book] = own.all
  const car = { x: book.at.x + 8, z: book.at.z }
  own.step(DT, car, flat)
  assert.equal(book.mood, 'bolt')
  const start = book.at.x
  let still = 0
  for (let t = 0; t < 4 && book.mood !== 'loose'; t += DT) {
    own.step(DT, car, flat)
    if (book.mood === 'puffed') still += DT
  }
  assert.ok(start - book.at.x > 6, 'it ran away from the car')
  assert.ok(still > 1.5, `${still.toFixed(2)} s of rest`)
})

test('books: the horn makes those in earshot play dead, a taken one stays where it is, then they get up', () => {
  const own = herd()
  own.take(own.all[0])
  const heard = own.honk({ x: 12, z: 0 }, 14)
  assert.equal(heard, 3)
  const fallen = own.all.filter(({ mood }) => mood === 'dead')
  const places = fallen.map(({ at }) => at.x)
  for (let t = 0; t < 2; t += DT) own.step(DT, { x: 14, z: 0 }, flat)
  assert.deepEqual(fallen.map(({ at }) => at.x), places)
  for (let t = 0; t < 1.2; t += DT) own.step(DT, { x: 900, z: 0 }, flat)
  assert.ok(fallen.every(({ mood }) => mood === 'loose'))
  assert.equal(own.all[0].mood, 'taken')
  assert.equal(own.taken, 1)
})

const LEVEL = { x: 0, y: 0, z: 0, w: 1 }
const CORE = { x: 0.2, y: 0.25, z: 0.2 }
const STARTS = [[204, -8, 0], [246, -62, 90], [180, 8, 200], [220, 5, -90], [193, 5.4, -140]]

const spare = ({ marks }) => {
  const held = []
  for (let mark = marks.take(); mark; mark = marks.take()) held.push(mark)
  for (const mark of held) mark.free()
  return held.length
}

test('books: a plain driver gives them back on time, no book ends in a wall or in the water, nothing stays behind', { timeout: 240000 }, async () => {
  const games = []
  for (const [i, [x, z, yaw]] of STARTS.entries()) {
    const stage = await openStage({ biome: 'mistico', seed: i + 1, extra: withRegions })
    const { happenings, ground, state } = stage
    const { kit } = happenings
    stage.put(x, z, (yaw * Math.PI) / 180)
    const [before, marks] = [stage.count(), spare(kit)]
    assert.ok(await stage.start('books'), `it starts at ${x}, ${z}`)
    const me = new Player(stage)
    const dry = (to) => [0.2, 0.4, 0.6, 0.8].every((k) => {
      const [px, pz] = [state.position.x + (to.x - state.position.x) * k, state.position.z + (to.z - state.position.z) * k]
      return ground.water(px, pz) <= ground.height(px, pz)
    })
    const lost = new Set()
    for (let n = 0; n < 9000 && happenings.phase !== 'idle'; n++) {
      const { play, phase } = happenings
      const loose = phase === 'run' ? play.peek() : []
      const near = loose.filter(dry)
      me.drive(phase === 'run' ? me.nearest(near.length ? near : loose) : phase === 'soon' ? { ...play.place, stop: true } : null)
      stage.step()
      if (n % 30) continue
      for (const { x, y, z } of loose) if (ground.water(x, z) > y + 0.1 || stage.physics.occupied({ x, y: y + 1, z }, LEVEL, CORE)) lost.add(`${x.toFixed(1)} ${z.toFixed(1)}`)
    }
    assert.equal(happenings.phase, 'idle')
    assert.deepEqual([...lost], [])
    assert.deepEqual(stage.count(), before)
    assert.ok(spare(kit) >= marks - 1, 'every ring on the ground is given back, but for the one of a bell')
    games.push(stage.news.at(-1).split(' ')[1])
    if (games.filter((end) => end === 'won').length === 2) break
  }
  assert.ok(games.filter((end) => end === 'won').length >= 2, games.join(' '))
})
