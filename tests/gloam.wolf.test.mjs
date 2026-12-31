import test from 'node:test'
import assert from 'node:assert/strict'
import { drive, forest, setup } from '../dev/mata.ronda.mjs'

const DT = 1 / 60
const HAVEN = { x: 331, z: -82 }
const DEN = { x: 223, z: -176 }

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function seenFrom({ lens, fx, fz }, { x, y, z }) {
  const far = Math.hypot(x - lens.x, z - lens.z)
  return { far, off: Math.abs(wrap(Math.atan2(lens.x - x, lens.z - z) - Math.atan2(-fx, -fz))), up: Math.atan2(y + 2.2 - lens.y, far) }
}

function live(seed, minutes, watch) {
  const { wolf, car, heard } = setup(seed)
  let dice = seed * 7919
  const random = () => ((dice = (dice * 48271) % 2147483647) - 1) / 2147483646
  let s = 0
  let speed = 9
  let left = 10
  for (let t = 0; t < minutes * 60; t += DT) {
    left -= DT
    if (left < 0) {
      const kind = random()
      speed = kind < 0.35 ? 0 : (kind < 0.7 ? 7 + random() * 9 : -7 - random() * 6)
      left = speed ? 6 + random() * 16 : 8 + random() * 60
    }
    s += speed * DT
    if (s < 0 || s > forest.road.length) {
      s = Math.max(0, Math.min(forest.road.length, s))
      speed = -speed
    }
    drive(car, s, DT, speed < 0 ? -1 : 1)
    if (random() < DT / 25) {
      car.hush = 0
      wolf.honk(car)
    }
    wolf.step(DT, car)
    watch(wolf, car, t)
  }
  return heard
}

test('half an hour with the wolf: paws hold, the way is free, nobody is touched and he never gets stuck', () => {
  const seen = {}
  let slide = 0
  let tight = 9
  let close = 9
  let over = 9
  let longest = 0
  let worst = ''
  let spent = 0
  let count = 0
  const paw = new Float32Array(12)
  const songs = []
  const flights = { all: 0, seen: 0 }
  let same = false
  const heard = live(11, 30, (wolf, car, t) => {
    const { quad, act } = wolf
    if (!same || act !== same) {
      seen[act] = (seen[act] ?? 0) + 1
      same = act
    }
    if (act !== 'gone' && wolf.age > longest) {
      longest = wolf.age
      worst = act
    }
    if (act === 'perch' && wolf.face.jaw > 0.2 && !quad.sung) songs.push(seenFrom(car, quad))
    quad.sung = act === 'perch' && (quad.sung || wolf.face.jaw > 0.2)
    if (!wolf.here || wolf.veil > 0.9) return
    const { gait } = quad
    if (act === 'cross' && wolf.leap.on) {
      const { off, up } = seenFrom(car, quad)
      flights.all++
      if (off < 0.62 && up < 0.3) flights.seen++
    }
    if (!wolf.leap.on) {
      if (act !== 'perch') tight = Math.min(tight, forest.wild.room(quad.x, quad.z))
      for (let i = 0; i < 4; i++) if (!gait.air[i] && paw[i * 3 + 1] === gait.y[i]) slide = Math.max(slide, Math.hypot(gait.x[i] - paw[i * 3], gait.z[i] - paw[i * 3 + 2]))
      if (car.speed < 1) {
        const [dx, dz] = [quad.x - car.x, quad.z - car.z]
        close = Math.min(close, Math.max(Math.abs(dx * car.fx + dz * car.fz) - 2.1, Math.abs(dz * car.fx - dx * car.fz) - 1.05))
      }
    } else if (act === 'cross' && Math.hypot(quad.x - car.x, quad.z - car.z) < 3.4) over = Math.min(over, quad.y - car.y)
    for (let i = 0; i < 4; i++) {
      paw[i * 3] = gait.x[i]
      paw[i * 3 + 1] = gait.y[i]
      paw[i * 3 + 2] = gait.z[i]
    }
    assert.ok(Math.hypot(quad.x - HAVEN.x, quad.z - HAVEN.z) > 22, `inside the haven at ${t.toFixed(1)} s, ${act}`)
    assert.ok(Math.hypot(quad.x - DEN.x, quad.z - DEN.z) > 12, `inside the den at ${t.toFixed(1)} s, ${act}`)
    assert.ok(forest.inside(quad.x, quad.z) > -14, `out of the forest at ${t.toFixed(1)} s, ${act}`)
  })
  for (const act of ['perch', 'shadow', 'cross', 'come', 'near', 'circle', 'smell', 'stare', 'leave']) assert.ok(seen[act], `never did ${act}: ${JSON.stringify(seen)}`)
  for (const name of ['howl', 'howlFar', 'wolfGrowl', 'wolfBreath']) assert.ok(heard.includes(name), `never heard ${name}`)
  assert.ok(slide < 0.03, `a paw slid ${slide}`)
  assert.ok(tight > 0.45, `only ${tight} m from a trunk`)
  assert.ok(close > 0.7, `the middle of the wolf came to ${close} m from a standing car`)
  assert.ok(over > 2.2, `leapt ${over} m above the car`)
  assert.ok(longest < 40, `${longest} s in ${worst}`)
  assert.ok(songs.length > 4, `only ${songs.length} howls`)
  assert.ok(songs.filter(({ off, up, far }) => off < 0.6 && up < 0.48 && far < 80).length >= songs.length * 0.85, `howls out of the picture: ${JSON.stringify(songs)}`)
  assert.ok(flights.seen > flights.all * 0.75, `the leap was in the picture in ${flights.seen} of ${flights.all} steps`)
})
