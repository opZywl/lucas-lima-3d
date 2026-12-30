import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeded } from '../src/happenings/ease.ts'
import { Beat, nextTile } from '../src/happenings/rules/beat.ts'
import { Chase } from '../src/happenings/rules/chase.ts'
import { Flock, ewe } from '../src/happenings/rules/flock.ts'
import { chute, glide, glideTime, loaded, pass } from '../src/happenings/rules/glide.ts'
import { Lives, aim } from '../src/happenings/rules/raid.ts'
import { FACING, SHELLS, Score, shell, volley } from '../src/happenings/rules/shells.ts'
import { SHOW, Sonar, heat, interval, word } from '../src/happenings/rules/sonar.ts'
import { Strike, zigzag } from '../src/happenings/rules/strike.ts'
import { Toll } from '../src/happenings/rules/toll.ts'
import { Scamper } from '../src/happenings/rules/scamper.ts'
import { trail } from '../src/happenings/rules/trail.ts'
import { GRAB, Stroll, Twister, girth, pull } from '../src/happenings/rules/twister.ts'

const DT = 1 / 60

test('bombs lead a moving car and scatter around a parked one', () => {
  const random = seeded(4)
  const spot = { x: 0, z: 0 }
  let ahead = 0
  let direct = 0
  for (let i = 0; i < 800; i++) {
    direct += aim({ x: 0, z: 0, vx: 7, vz: 0 }, 2.4, random, spot) ? 1 : 0
    ahead += spot.x
    assert.ok(Math.hypot(spot.x, spot.z) < 42)
  }
  assert.ok(ahead / 800 > 10 && ahead / 800 < 18)
  assert.ok(direct > 280 && direct < 460)
})

test('one blast takes one life even when the pieces keep falling', () => {
  const lives = new Lives(3)
  assert.equal(lives.text, '●●●')
  assert.ok(lives.hit())
  assert.ok(!lives.hit())
  assert.equal(lives.text, '●●○')
  for (let i = 0; i < 80; i++) lives.step(DT)
  assert.ok(lives.hit())
  for (let i = 0; i < 80; i++) lives.step(DT)
  assert.ok(lives.hit())
  assert.equal(lives.left, 0)
  for (let i = 0; i < 80; i++) lives.step(DT)
  assert.ok(!lives.hit())
})

test('the tornado grabs, carries, throws and then rests', () => {
  const twister = new Twister()
  assert.equal(twister.step(DT, 20), null)
  assert.equal(twister.step(DT, GRAB - 0.1), 'caught')
  let news = null
  let steps = 0
  while (!news && steps++ < 600) news = twister.step(DT, 1)
  assert.equal(news, 'thrown')
  assert.ok(steps * DT > 1.2 && steps * DT < 2.4)
  for (let i = 0; i < 60; i++) assert.equal(twister.step(DT, 1), null)
  for (let i = 0; i < 200; i++) news = twister.step(DT, 20)
  assert.equal(twister.grip, 'free')
  assert.ok(pull(3) > pull(9) && pull(9) > pull(16) && pull(30) === 0)
  assert.ok(girth(1) > girth(0.5) && girth(0) > 0.4)
})

test('the tornado never leaves its stretch of road and turns towards the car', () => {
  const walk = new Stroll(100, 50)
  for (let i = 0; i < 60 * 60; i++) {
    walk.step(DT, 4, i < 1800 ? 0 : 100)
    assert.ok(walk.at >= 0 && walk.at <= 100)
    if (i === 1500) assert.ok(walk.at < 30)
  }
  assert.ok(walk.at > 60)
})

test('lightning strikes once, after its warning', () => {
  const strike = new Strike()
  strike.start(1, 2, 3, 2)
  let hits = 0
  let over = 0
  for (let i = 0; i < 240; i++) {
    const news = strike.step(DT)
    if (news === 'hit') {
      hits++
      assert.ok(i * DT > 1.9)
    }
    if (news === 'over') over++
  }
  assert.deepEqual([hits, over, strike.live], [1, 1, false])
  const bolt = zigzag(6, 0.2, seeded(3))
  assert.deepEqual([bolt[0][0], bolt[0][1], bolt[6][0], bolt[6][1]], [0, 0, 0, 1])
  for (let i = 2; i < 6; i++) assert.ok(bolt[i][0] * bolt[i - 1][0] < 0)
})

test('every firework shape has the asked number of sparks and stays round', () => {
  for (const name of SHELLS) {
    for (const count of [26, 44, 72]) {
      const shape = shell(name, count)
      assert.equal(shape.length, count, name)
      for (const [x, y, z] of shape) {
        assert.ok([x, y, z].every(Number.isFinite), name)
        assert.ok(Math.hypot(x, y, z) < 1.4, name)
        if (FACING.has(name)) assert.equal(z, 0)
      }
    }
  }
  const braces = shell('braces', 60)
  assert.ok(Math.abs(braces.reduce((sum, [x]) => sum + x, 0)) < 0.5)
})

test('the firework show keeps going and answers each hit with three shells', () => {
  const score = new Score(0.5)
  let shells = 0
  let quiet = 0
  let longest = 0
  for (let i = 0; i < 60 * 30; i++) {
    const heads = score.step(DT)
    if (heads?.length) {
      shells += heads.length
      quiet = 0
    } else quiet += DT
    longest = Math.max(longest, quiet)
  }
  assert.ok(shells > 28 && shells < 50)
  assert.ok(longest < 1.6)
  for (let hit = 1; hit < 8; hit++) assert.equal(volley(hit).length, 3)
})

test('gifts leave the sleigh, sink under the parachute and land where the ring is', () => {
  const drop = { from: { x: 0, y: 30, z: 0 }, to: { x: 6, y: 5, z: -4 }, age: 0, wait: glideTime(25) }
  const at = { x: 0, y: 0, z: 0 }
  glide(drop, at)
  assert.deepEqual([at.x, at.y, at.z], [0, 30, 0])
  let before = 31
  for (; drop.age < drop.wait; drop.age += DT) {
    glide(drop, at)
    assert.ok(at.y <= before)
    before = at.y
  }
  drop.age = drop.wait
  glide(drop, at)
  assert.ok(Math.hypot(at.x - 6, at.y - 5, at.z + 4) < 1e-6)
  assert.ok(drop.wait > 4 && drop.wait < 9)
  assert.ok(chute(0) === 0 && chute(1.2) === 1)
  assert.equal(Array.from({ length: 16 }, (_, i) => loaded(i)).filter(Boolean).length, 4)
  const way = pass(10, 20, 0.7, 90, 0)
  assert.ok(Math.abs((way.from.x + way.to.x) / 2 - 10) < 1e-6 && Math.abs((way.from.z + way.to.z) / 2 - 20) < 1e-6)
})

test('lanterns lead home from any side without piling up', () => {
  for (let seed = 1; seed < 40; seed++) {
    const random = seeded(seed)
    const angle = random() * Math.PI * 2
    const start = { x: Math.cos(angle) * (20 + seed * 3), z: Math.sin(angle) * (20 + seed * 3) }
    const way = trail(start, { x: 0, y: 0, z: 0 }, 8, 21, (x, z) => (Math.abs(x % 17) < 4 && Math.abs(z % 19) < 4 ? NaN : 0), random)
    assert.ok(way.length >= 6 && way.length <= 8)
    const last = way.at(-1)
    assert.deepEqual([last.x, last.z], [0, 0])
    let { x, z } = start
    for (const spot of way) {
      const leg = Math.hypot(spot.x - x, spot.z - z)
      assert.ok(leg < 125, `leg ${leg}`)
      x = spot.x
      z = spot.z
    }
  }
})

test('the beeps speed up and the word warms up on the way to the chest', () => {
  assert.ok(heat(2) === 1 && heat(80) === 0)
  assert.ok(interval(1) < 0.2 && interval(0) > 1)
  assert.deepEqual([word(heat(4)).en, word(heat(16)).en, word(heat(30)).en, word(heat(60)).en], ['HERE', 'HOT', 'WARM', 'COLD'])
  const beeps = (warmth) => {
    const sonar = new Sonar()
    let count = 0
    for (let i = 0; i < 300; i++) if (sonar.step(DT, warmth)) count++
    return count
  }
  assert.ok(beeps(0.95) > beeps(0.5) && beeps(0.5) > beeps(0.05))
  assert.ok(SHOW > 6)
})

const race = (pace, lead = 22, goal = 229, hold = 0) => {
  const chase = new Chase(20 - lead, goal, hold)
  let car = 20
  for (let i = 0; i < 60 * 60; i++) {
    car += pace(i * DT) * DT
    const news = chase.step(DT, car, 0)
    if (news) return [news, i * DT]
  }
  return ['nothing', 60]
}

test('the boulder can be outrun without turbo, but not by stopping', () => {
  assert.equal(race((t) => Math.min(6.4, t * 5))[0], 'safe')
  assert.equal(race(() => 15)[0], 'safe')
  const [still, when] = race(() => 0)
  assert.ok(still === 'caught' && when > 5 && when < 8, `caught after ${when} s`)
  assert.equal(race((t) => (t < 4 ? 0 : Math.min(9, (t - 4) * 5)))[0], 'safe')
  assert.equal(race((t) => (t < 8 ? 6.4 : 0))[0], 'caught')
  assert.equal(race((t) => (t % 6 < 2.6 ? 0 : 6.4))[0], 'caught')
})

test('who is turned away when the boulder falls gets time to turn around', () => {
  const late = (t) => (t < 7 ? 0 : Math.min(9, (t - 7) * 5))
  assert.equal(race(late)[0], 'caught')
  assert.equal(race(late, 22, 229, 2.6)[0], 'safe')
  assert.equal(race(() => 0, 22, 229, 2.6)[0], 'caught')
})

test('the beat keeps time and the next tile is never the same nor under the car', () => {
  const beat = new Beat(120)
  let beats = 0
  for (let i = 0; i < 60 * 30; i++) if (beat.step(DT)) beats++
  assert.ok(Math.abs(beats - 60) <= 1)
  const random = seeded(9)
  const tiles = Array.from({ length: 12 }, (_, i) => ({ x: Math.cos(i) * (6 + i), y: 0, z: Math.sin(i) * (6 + i) }))
  let last = -1
  for (let i = 0; i < 200; i++) {
    const next = nextTile(tiles, [last], 0, 0, random)
    assert.notEqual(next, last)
    assert.ok(Math.hypot(tiles[next].x, tiles[next].z) >= 6)
    last = next
  }
})

const flat = () => 0
const stroll = (car, goal, pace) => {
  const long = Math.hypot(goal.x - car.x, goal.z - car.z) || 1
  const go = Math.min(long, pace * DT)
  car.x += ((goal.x - car.x) / long) * go
  car.z += ((goal.z - car.z) / long) * go
}
const roof = (car) => (seat, out) => Object.assign(out, { x: car.x + (seat % 3) - 1, y: 2.3 + Math.floor(seat / 3), z: car.z, yaw: 0 })

test('sheep near the car somersault onto its roof, six at most, and leap over the fence one by one', () => {
  const random = seeded(3)
  const pen = { x: 0, y: 0, z: -60, radius: 5.6 }
  const car = { x: -34, z: 14 }
  const flock = new Flock(Array.from({ length: 8 }, (_, i) => ewe(-20 + i * 6, 0, 10 + random() * 12, random)), pen, flat, roof(car))
  const told = []
  const landed = []
  for (let i = 0; i < 60 * 40 && flock.home < 8; i++) {
    const near = flock.riders.length < 6 && flock.all.filter(({ mood }) => mood === 'loose').sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z))[0]
    stroll(car, near || pen, 22)
    const before = flock.all.map(({ x, y, z }) => [x, y, z])
    flock.step(DT, car)
    assert.ok(flock.riders.length <= 6)
    for (const { kind } of flock.news) {
      told.push(kind)
      if (kind === 'land') landed.push(i * DT)
    }
    flock.all.forEach(({ x, y, z, mood }, k) => {
      assert.ok([x, y, z].every(Number.isFinite))
      assert.ok(Math.hypot(x - before[k][0], y - before[k][1], z - before[k][2]) < 1.4, `a jump of ${k} while ${mood}`)
    })
  }
  assert.equal(told.filter((kind) => kind === 'join').length, 8)
  assert.equal(flock.home, 8)
  for (let i = 1; i < landed.length; i++) assert.ok(landed[i] - landed[i - 1] > 0.05, 'they land one after the other')
  for (const { x, z, mood } of flock.all) assert.ok(mood === 'home' && Math.hypot(x - pen.x, z - pen.z) < pen.radius - 0.8)
})

test('riders jump to the horn, fall off a car on its back and can be picked up again', () => {
  const random = seeded(5)
  const car = { x: -4, z: 1 }
  const flock = new Flock(Array.from({ length: 5 }, (_, i) => ewe(i * 3, 0, 0, random)), { x: 500, y: 0, z: 0, radius: 5.6 }, flat, roof(car))
  for (let i = 0; i < 240; i++) (stroll(car, { x: 60, z: 1 }, 14), flock.step(DT, car))
  assert.equal(flock.riders.length, 5)
  flock.honk()
  let high = 0
  for (let i = 0; i < 60; i++) {
    flock.step(DT, car)
    high = Math.max(high, ...flock.all.map(({ air }) => air))
  }
  assert.ok(high > 1 && flock.all.every(({ air }) => air === 0), `${high}`)
  flock.scatter((who) => ({ x: car.x + 9 + who, z: car.z + 4 }))
  for (let i = 0; i < 90; i++) flock.step(DT, car)
  assert.equal(flock.riders.length, 0)
  for (const { mood, y } of flock.all) assert.ok(mood === 'loose' && y === 0)
  for (let i = 0; i < 120; i++) (stroll(car, { x: car.x + 9, z: car.z + 1 }, 14), flock.step(DT, car))
  assert.equal(flock.riders.length, 5)
})

test('the bell rings when the car goes under it, never flips over and falls quiet', () => {
  const toll = new Toll()
  let loud = 0
  let most = 0
  let rings = 0
  for (let i = 0; i < 60 * 40; i++) {
    const under = i > 10 && i < 45 ? 1 : 0
    const now = toll.step(DT, under, 17)
    loud = Math.max(loud, now)
    if (now > 0.12) rings++
    most = Math.max(most, Math.abs(toll.angle))
    if (under && i > 25) assert.ok(toll.angle > 0.2)
  }
  assert.ok(loud > 0.9)
  assert.ok(most < 1.75)
  assert.ok(rings > 3 && rings < 30)
  assert.ok(Math.abs(toll.angle) < 0.06)
})

test('the last chest runs from the car, keeps to free ground and gets tired enough to be caught', () => {
  const walls = (x, z) => (Math.abs(x) > 60 || Math.abs(z) > 24 || Math.hypot(x - 20, z - 4) < 5 || Math.hypot(x + 18, z + 8) < 6 ? NaN : 0)
  for (let seed = 1; seed < 30; seed++) {
    const random = seeded(seed)
    const runner = new Scamper()
    const car = { x: 0, z: 0 }
    runner.start({ x: 2, y: 0, z: random() * 2 - 1 }, car)
    let time = 0
    let most = 0
    let hops = 0
    while (time < 30) {
      time += 1 / 60
      if (runner.step(1 / 60, car, walls)) hops++
      const dx = runner.at.x - car.x
      const dz = runner.at.z - car.z
      const away = Math.hypot(dx, dz)
      most = Math.max(most, away)
      assert.ok(!Number.isNaN(walls(runner.at.x, runner.at.z)), `seed ${seed}: in a wall at ${runner.at.x.toFixed(1)}, ${runner.at.z.toFixed(1)}`)
      if (time > 1.5 && away < 2.4) break
      if (time < 1.2) continue
      car.x += (dx / away) * Math.min(away, 13 / 60)
      car.z += (dz / away) * Math.min(away, 13 / 60)
    }
    assert.ok(time < 20, `seed ${seed}: never caught`)
    assert.ok(most > 3, `seed ${seed}: it did not run`)
    assert.ok(hops > 3)
  }
})
