import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { appetite } from '../dev/apetite.mjs'
import '../dev/dragoes.hook.mjs'

const { openPack } = await import('../src/ether/pack.ts')
const { Field, HALF, PULL, REST, SIGN, linked } = await import('../src/ether/rain/field.ts')
const { Stag } = await import('../src/ether/stag/stag.ts')
const { entryOf } = await import('../src/happenings/roster.ts')
const { clamp, seeded, wrapAngle } = await import('../src/wings/math.ts')

const DT = 1 / 60
const ROOM = 40
const { goal, seconds } = entryOf('ether')
const flat = () => 0

const low = ({ mood }) => mood === 'fall' || mood === 'hover'

const aim = (field, car, pace, eyes) => {
  let best = Infinity
  let goal = null
  for (const drop of field.drops) {
    if (!low(drop)) continue
    const [dx, dz] = [drop.midX - car.x, drop.midZ - car.z]
    const far = Math.hypot(dx, dz)
    if (far > eyes) continue
    const eta = far / pace + Math.abs(wrapAngle(Math.atan2(dx, dz) - car.yaw)) * 0.9
    const cost = eta + Math.max(0, drop.y - eta * drop.pace - drop.rest - 2.4) * 0.8
    if (cost >= best) continue
    best = cost
    goal = drop
  }
  return goal
}

const drive = (seed, { pace = 13, steer = 1, eyes = 45, lazy = 0.4, holes = 0 } = {}, each = () => {}) => {
  const dice = seeded(seed)
  const field = new Field(ROOM, () => (dice() < holes ? NaN : 0), dice)
  const car = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: dice() * 6 }
  let aimed = null
  let think = 0
  let won = Infinity
  field.reset()
  field.open = true
  for (let t = -4; t < seconds; t += DT) {
    think -= DT
    if (think < 0) {
      think = lazy
      aimed = aim(field, car, pace, eyes)
    }
    if (aimed) car.yaw += clamp(wrapAngle(Math.atan2(aimed.midX - car.x, aimed.midZ - car.z) - car.yaw) * 3, -steer, steer) * DT
    const run = t < 0 ? pace * 0.5 : pace
    car.vx = Math.sin(car.yaw) * run
    car.vz = Math.cos(car.yaw) * run
    car.x += car.vx * DT
    car.z += car.vz * DT
    field.step(DT, car, t >= 0)
    each(field, car, t)
    if (field.caught.length >= goal) won = Math.min(won, t)
  }
  return { field, won }
}

test('rain: a calm driver fills the sign in time, whatever the dice, and nobody wins standing still', () => {
  const share = (options) => {
    let won = 0
    for (let seed = 1; seed <= 100; seed++) if (drive(seed, options).won < seconds) won++
    return won
  }
  const [good, slow, dreamy, boat] = [share({}), share({ pace: 8 }), share({ lazy: 1.4, eyes: 28, steer: 0.7 }), share({ pace: 9, steer: 0.6, holes: 0.3 })]
  if (process.env.SHOW) console.log({ good, slow, dreamy, boat })
  assert.ok(good > 97 && slow > 85 && dreamy > 75 && boat > 80, JSON.stringify({ good, slow, dreamy, boat }))
  assert.ok(share({ pace: 0.01 }) === 0)
})

test('rain: every star comes down softly, waits, and either is caught or goes back up', () => {
  const was = new Map()
  let rested = 0
  let quick = 0
  const { field } = drive(5, { steer: 0 }, ({ drops }) => {
    for (const drop of drops) {
      const { mood, x, y, z, size, rest } = drop
      assert.ok(Number.isFinite(x + y + z + size) && size >= 0 && size <= 1.0001, `${mood} ${x} ${y} ${z} ${size}`)
      if (low(drop)) assert.ok(y > rest - 0.2, `${mood} sinks to ${y - rest}`)
      const old = was.get(drop)
      if (old && old.mood === mood && low(drop) && size > 0.05) quick = Math.max(quick, Math.hypot(x - old.x, y - old.y, z - old.z) / DT)
      if (old?.mood === 'fall' && mood === 'hover') rested++
      was.set(drop, { mood, x, y, z })
    }
  })
  assert.ok(rested > 30, `${rested} came to rest`)
  assert.ok(quick < 6, `a star drifts at ${quick.toFixed(1)} m/s`)
  field.leave()
  for (const drop of [...field.caught]) field.release(drop, 'back')
  const car = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }
  let time = 0
  while (!field.empty && time < 6) time += (field.step(DT, car, true), DT)
  assert.ok(field.empty, 'stars left behind')
})

test('rain: a star within reach flies to the car, however fast it goes', () => {
  for (const pace of [0, 6, 14, 28]) {
    const field = new Field(ROOM, flat, seeded(2))
    const car = { x: 0, y: 0, z: 0, vx: 0, vz: pace }
    assert.ok(field.sow({ ...car, vz: 0 }, 0.1))
    const drop = field.drops.find(low)
    drop.midX = drop.x = PULL * 0.6
    drop.midZ = drop.z = pace * 0.5
    drop.y = drop.rest = REST
    let taken = 0
    for (let t = 0; t < 2.4; t += DT) {
      car.z += car.vz * DT
      taken += field.step(DT, car, true)
    }
    assert.equal(taken, 1, `${pace} m/s`)
    assert.equal(drop.mood, 'mine')
  }
})

test('rain: the sign has a seat for every star and never takes one more', () => {
  assert.equal(SIGN.length, goal)
  assert.deepEqual(SIGN.map((_, i) => i).filter((i) => !linked(i)), [0, HALF.length, HALF.length + 1])
  for (const [i, [x, y]] of SIGN.entries()) assert.ok(SIGN.some(([a, b]) => a === -x && b === y) || (!x && !y), `seat ${i} has no twin`)
  for (let seed = 1; seed < 30; seed++) assert.ok(drive(seed, { pace: 19 }).field.caught.length <= goal)
})

test('rain: the guardian lifts his head from the water and answers the call before the stars land', () => {
  const raw = readFileSync('public/assets/ether/stag.bin')
  return openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)).then(({ bones }) => {
    for (let after = 0.5; after < 18; after += 1.5) {
      const stag = new Stag(bones)
      let sung = 0
      stag.cue = (cue) => (sung += cue === 'call' ? 1 : 0)
      for (let i = 0; i < 900; i++) stag.step(DT)
      stag.force('drink')
      for (let t = 0; t < after; t += DT) stag.step(DT)
      stag.festive = 1
      let time = 0
      while (!sung && time < 20) {
        if (stag.act !== 'sing' && !stag.answer('sing')) stag.hurry()
        stag.step(DT)
        time += DT
      }
      assert.ok(time < 11.5, `drinking for ${after} s: he calls after ${time.toFixed(1)} s`)
      for (let i = 0; i < 300; i++) stag.step(DT)
      assert.ok(stag.flare > 0.85, `his antlers shine only ${stag.flare.toFixed(2)}`)
    }
  })
})

test('rain: a frame of it is quick and leaves nothing behind', () => {
  const field = new Field(ROOM, flat, seeded(9))
  const car = { x: 0, y: 0, z: 0, vx: 3, vz: 9 }
  field.open = true
  const step = () => {
    car.x += car.vx * DT
    car.z += car.vz * DT
    field.step(DT, car, true)
    if (field.caught.length >= goal) field.reset(), (field.open = true)
  }
  let each = Infinity
  for (let round = 0; round < 6; round++) {
    const from = performance.now()
    for (let i = 0; i < 1500; i++) step()
    each = Math.min(each, (performance.now() - from) / 1500)
  }
  const grown = appetite(step, 1200, 3000)
  if (process.env.SHOW) console.log(each.toFixed(4), 'ms', grown.toFixed(0), 'bytes')
  assert.ok(each < 0.3, `${each.toFixed(3)} ms`)
  assert.ok(grown < 3000, `${grown.toFixed(0)} bytes a frame`)
})
