import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { Director } from '../src/happenings/director.ts'
import { ROSTER, entryOf, wordsOf } from '../src/happenings/roster.ts'
import { Trophies } from '../src/happenings/trophies.ts'
import { Path, onward, stretch, blankStep } from '../src/happenings/path.ts'
import { gapToCar } from '../src/happenings/reach.ts'
import { Drizzle, blankFall, stepFall } from '../src/happenings/rules/fall.ts'
import { Streak, slalom } from '../src/happenings/rules/slalom.ts'

const BIOMES = ['lucas', 'natal', 'praia', 'serra', 'mistico']
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const free = (biome = 'lucas') => ({ free: true, biome })

const drive = (director, seconds, view = free(), dt = 0.5) => {
  const opened = []
  for (let t = 0; t < seconds; t += dt) {
    const id = director.tick(dt, view)
    if (!id) continue
    opened.push({ id, at: t })
    director.open(id)
    director.close()
  }
  return opened
}

test('every entry has both languages, biomes, a goal and a length between 30 and 90 seconds', () => {
  const ids = new Set()
  for (const entry of ROSTER) {
    ids.add(entry.id)
    assert.ok(entry.biomes.length && entry.biomes.every((id) => BIOMES.includes(id)), entry.id)
    assert.ok(entry.seconds >= 30 && entry.seconds <= 90, entry.id)
    assert.ok(entry.goal >= 1)
    for (const biome of entry.biomes) {
      const { name, task } = wordsOf(entry, biome)
      for (const text of [name, task]) for (const lang of ['en', 'pt']) assert.ok(text[lang].length > 3, `${entry.id} ${lang}`)
      for (const lang of ['en', 'pt']) {
        assert.ok(name[lang].endsWith('.') && name[lang] === name[lang].toUpperCase(), name[lang])
        assert.ok(task[lang].length <= 46, `${task[lang]} is long`)
      }
    }
  }
  assert.equal(ids.size, 14)
  assert.equal(entryOf('nothing'), null)
  for (const biome of BIOMES) assert.ok(ROSTER.filter(({ biomes }) => biomes.includes(biome)).length >= 5, biome)
})

test('the announcement asks for the number that really counts', () => {
  assert.match(wordsOf(entryOf('blizzard'), 'natal', 7).task.pt, /\b7 lanternas/)
  assert.match(wordsOf(entryOf('balloons'), 'praia', 16).task.en, /\b16\b/)
  for (const entry of ROSTER) for (const biome of entry.biomes) assert.deepEqual(wordsOf(entry, biome, entry.goal), wordsOf(entry, biome))
})

test('nothing starts in the first minute and the pauses last 90 to 150 seconds', () => {
  for (let seed = 1; seed < 12; seed++) {
    const opened = drive(new Director(ROSTER, dice(seed)), 1800)
    assert.ok(opened.length >= 11 && opened.length <= 20, `${opened.length}`)
    assert.ok(opened[0].at >= 60)
    for (let i = 1; i < opened.length; i++) {
      const gap = opened[i].at - opened[i - 1].at
      assert.ok(gap >= 89 && gap <= 151, `${gap}`)
    }
  }
})

test('the clock only runs during free driving', () => {
  const director = new Director(ROSTER, dice(3))
  assert.deepEqual(drive(director, 5000, { free: false, biome: 'lucas' }), [])
  assert.equal(director.driven, 0)
  assert.ok(drive(director, 200).length >= 1)
})

test('only one happening at a time', () => {
  const director = new Director(ROSTER, dice(5))
  assert.equal(director.open('balloons'), true)
  assert.equal(director.open('meteors'), false)
  assert.deepEqual(Array.from({ length: 900 }, () => director.tick(1, free())).filter(Boolean), [])
  director.close()
  assert.ok(director.left >= 90)
  assert.equal(director.open('meteors'), true)
})

test('a biome gets its own happenings and never the same one twice in a row', () => {
  for (const biome of BIOMES) {
    const opened = drive(new Director(ROSTER, dice(11)), 6000, free(biome)).map(({ id }) => id)
    for (const id of opened) assert.ok(entryOf(id).biomes.includes(biome), `${id} in ${biome}`)
    for (let i = 1; i < opened.length; i++) {
      assert.notEqual(opened[i], opened[i - 1])
      assert.ok(!opened.slice(Math.max(0, i - 3), i).includes(opened[i]), `${biome}: ${opened.slice(i - 3, i + 1)}`)
    }
    const local = ROSTER.filter(({ biomes }) => biomes.includes(biome)).length
    assert.equal(new Set(opened).size, local, `${biome} shows all ${local}`)
  }
})

test('an event that found no room is forgotten and leaves the turn to another', () => {
  const director = new Director(ROSTER, dice(4))
  const first = director.pick('serra')
  assert.ok(director.open(first))
  director.refuse(first)
  assert.equal(director.busy, false)
  assert.ok(!director.recent.includes(first))
  assert.notEqual(director.pick('serra', (id) => id !== first), first)
})

test('a refused place is skipped and tried again soon', () => {
  const director = new Director([{ id: 'a', biomes: ['serra'] }], dice(2))
  let asked = 0
  const view = { free: true, biome: 'serra', allows: () => (asked++, false) }
  for (let t = 0; t < 200; t++) assert.equal(director.tick(1, view), null)
  assert.ok(asked > 3)
  assert.equal(director.pick('lucas'), null)
})

test('what was seen often comes less', () => {
  const pool = [{ id: 'old', biomes: ['lucas'] }, { id: 'new', biomes: ['lucas'] }]
  const director = new Director(pool, dice(9), { memory: 0 })
  director.remember({ old: 12 })
  let fresh = 0
  for (let i = 0; i < 400; i++) if (director.pick('lucas') === 'new') fresh++
  assert.ok(fresh > 320, `${fresh}`)
})

test('trophies survive bad data and count wins', () => {
  const trophies = new Trophies({ won: { balloons: 2, meteors: 'x', bombs: -1 }, seen: 'no' })
  assert.equal(trophies.won('balloons'), 2)
  assert.equal(trophies.won('meteors'), 0)
  assert.equal(trophies.wins, 1)
  assert.equal(trophies.win('meteors'), 1)
  assert.equal(trophies.wins, 2)
  trophies.watch('storm')
  assert.deepEqual(trophies.seen, { storm: 1 })
  trophies.erase()
  assert.equal(trophies.wins, 0)
})

const line = (n = 50, step = 4) => new Path(Array.from({ length: n + 1 }, (_, i) => [0, 1, -i * step]))

test('a path samples by distance, finds the nearest point and gives a stretch ahead of the car', () => {
  const path = line()
  assert.equal(path.length, 200)
  const step = path.sample(50, blankStep())
  assert.deepEqual([step.x, step.y, step.z, step.dz], [0, 1, -50, -1])
  const near = path.nearest(6, -80)
  assert.ok(Math.abs(near.at - 80) < 1e-6 && Math.abs(near.gap - 6) < 1e-6)
  const ahead = stretch(path, 40, 0, -1, 20, 100)
  assert.ok(Math.abs(ahead.sample(0, blankStep()).z + 60) < 1e-6 && Math.abs(ahead.length - 100) < 1e-6)
  const back = stretch(path, 180, 0, 1, 20, 100)
  assert.ok(Math.abs(back.sample(0, blankStep()).z + 160) < 1e-6)
  const turned = stretch(path, 190, 0, -1, 20, 100)
  assert.ok(turned.sample(0, blankStep()).z > -180)
  assert.equal(stretch(line(5), 0, 0, -1, 10, 100), null)
})

test('an event on the road starts in front of the car, even when a lane behind is closer', () => {
  const lanes = [{ name: 'behind', path: new Path([[-90, 0, 10], [0, 0, 10], [90, 0, 10], [180, 0, 10]]) }, { name: 'ahead', path: line() }]
  const first = (run) => run.sample(0, blankStep())
  assert.ok(first(onward(lanes, 0, 0, 0, -1, 20, 100, 100)).z < -15)
  assert.equal(first(onward(lanes, 0, 4, 0, 1, 20, 100, 100)).z, 10)
  assert.equal(onward(lanes, 0, 400, 0, -1, 20, 100, 100), null)
})

test('on the real roads almost every event starts ahead, even near a crossing', () => {
  const read = (name) => JSON.parse(fs.readFileSync(new URL(`../shared/${name}.json`, import.meta.url), 'utf8'))
  const lanes = [...Object.entries(read('layout').roads).map(([name, { points }]) => ({ name, path: new Path(points) })), ...read('happenings').lines.map(({ name, points }) => ({ name, path: new Path(points) }))]
  const from = blankStep()
  const first = blankStep()
  let all = 0
  let good = 0
  for (const { path } of lanes)
    for (let at = 5; at < path.length; at += 19)
      for (const way of [1, -1]) {
        path.sample(at, from)
        const run = onward(lanes, from.x, from.z, from.dx * way, from.dz * way, 24, 165, 130)
        all++
        if (!run) continue
        run.sample(0, first)
        if (((first.x - from.x) * from.dx + (first.z - from.z) * from.dz) * way > 0.3 * Math.hypot(first.x - from.x, first.z - from.z)) good++
      }
  assert.ok(good / all > 0.94, `${good} de ${all}`)
})

test('the distance to the car box is zero inside, right outside and follows the yaw', () => {
  const car = (yaw) => ({ position: { x: 10, y: 5, z: 0 }, quaternion: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } })
  assert.equal(gapToCar(car(0), 10, 6, 0), 0)
  assert.ok(Math.abs(gapToCar(car(0), 10, 6, -3.12) - 1) < 1e-6)
  assert.ok(Math.abs(gapToCar(car(0), 11.95, 6, 0) - 1) < 1e-6)
  assert.ok(Math.abs(gapToCar(car(Math.PI / 2), 13.12, 6, 0) - 1) < 1e-6)
})

test('balloons follow the road, swing to both sides and avoid what is blocked', () => {
  const seats = slalom(line(), 24, 2.7, (_x, _z, y) => y)
  assert.equal(seats.length, 24)
  assert.ok(Math.max(...seats.map(({ x }) => x)) > 2 && Math.min(...seats.map(({ x }) => x)) < -2)
  assert.ok(seats.every(({ x }) => Math.abs(x) <= 2.71))
  const half = slalom(line(), 24, 2.7, (x, _z, y) => (x > 0.5 ? NaN : y))
  assert.equal(half.length, 24)
  assert.ok(half.every(({ x }) => x <= 0.5))
  assert.equal(slalom(line(), 24, 2.7, () => NaN).length, 0)
})

test('a balloon changes side when a wall stands between it and the one before, and stays when every side is shut', () => {
  const wall = (from, to) => !(from.x > 0.5 && to.x < -0.5) && !(from.x < -0.5 && to.x > 0.5)
  const free = slalom(line(), 24, 2.7, (_x, _z, y) => y)
  const seats = slalom(line(), 24, 2.7, (_x, _z, y) => y, wall)
  assert.ok(free.some((seat, i) => i && !wall(free[i - 1], seat)))
  assert.ok(seats.every((seat, i) => !i || wall(seats[i - 1], seat)))
  assert.equal(seats.length, 24)
  assert.deepEqual(slalom(line(), 24, 2.7, (_x, _z, y) => y, () => false), free)
})

test('the two halves of the plaza ring meet at both ends', () => {
  const { lines } = JSON.parse(fs.readFileSync(new URL('../shared/happenings.json', import.meta.url), 'utf8'))
  const [south, north] = ['lucas south', 'lucas north'].map((name) => lines.find((line) => line.name === name).points)
  assert.deepEqual(south.at(-1), north[0])
  assert.deepEqual(north.at(-1), south[0])
})

test('a streak climbs while the hits are close and starts again after a pause', () => {
  const streak = new Streak(1)
  assert.deepEqual([streak.hit(), streak.hit(), streak.hit()], [1, 2, 3])
  streak.step(1.1)
  assert.equal(streak.hit(), 1)
})

test('a falling thing lands, stays and fades exactly once', () => {
  const fall = { ...blankFall(), state: 'falling', wait: 1, stay: 2 }
  const news = []
  for (let t = 0; t < 60; t++) news.push(stepFall(fall, 0.1))
  assert.deepEqual(news.filter(Boolean), ['landed', 'faded'])
  assert.equal(fall.state, 'gone')
})

test('the rain gets thicker', () => {
  const rain = new Drizzle(2, 0.5, 20)
  const drops = []
  for (let t = 0; t < 40; t += 0.05) if (rain.step(0.05)) drops.push(t)
  const early = drops.filter((t) => t < 10).length
  const late = drops.filter((t) => t > 30).length
  assert.ok(late > early * 2, `${early} ${late}`)
})

test('the places file is complete', () => {
  const places = JSON.parse(fs.readFileSync(new URL('../shared/happenings.json', import.meta.url), 'utf8'))
  assert.deepEqual(Object.keys(places.bells).sort(), [...BIOMES].sort())
  for (const { points } of places.lines) assert.ok(new Path(points).length > 100)
})
