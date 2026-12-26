import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { APART, Fuses, FUSE, GONE, IDLE, LIT, relay, shiver, SHY, swell } from '../src/blast/fuses.ts'
import { CENTRE, seatsOf } from '../src/blast/name.ts'
import { boing, hopAt, landsAt, LETTER_LAST, LETTER_STEP, mayReturn, mayRise, POP } from '../src/blast/regrow.ts'
import { GIRTH, KINDS, problemsOf } from '../src/blast/rules.ts'
import { LASTS, latenessOf, sheet } from '../src/blast/sound.ts'
import { factsNear } from '../dev/blast.place.mjs'
import { render } from '../dev/blast.sound.mjs'

const DT = 1 / 60
const plan = JSON.parse(fs.readFileSync(new URL('../shared/blast.json', import.meta.url), 'utf8'))
const seats = plan.seats.map(([kind, x, y, z, yaw, set]) => ({ kind, x, y, z, yaw, set }))

const chain = (spots, radius, first = 0) => {
  const fuses = new Fuses(spots.length)
  const booms = []
  fuses.light(first)
  for (let i = 0; i < 1200 && fuses.lit; i++)
    fuses.step(DT, (index) => {
      booms.push({ index, at: (i + 1) * DT })
      fuses.spread(index, radius, (other) => Math.hypot(spots[other][0] - spots[index][0], spots[other][1] - spots[index][1]))
    })
  return { booms, fuses }
}

test('a touched bomb blows after its fuse', () => {
  const { booms } = chain([[0, 0]], 7)
  assert.equal(booms.length, 1)
  assert.ok(Math.abs(booms[0].at - FUSE) <= DT * 1.5)
})

test('touching a lit bomb again never delays it', () => {
  const fuses = new Fuses(1)
  assert.equal(fuses.light(0), true)
  let fired = 0
  for (let i = 0; i < 60; i++) {
    fuses.light(0)
    fuses.step(DT, () => (fired = (i + 1) * DT))
    if (fired) break
  }
  assert.ok(fired > 0 && fired <= FUSE + DT * 1.5)
  assert.equal(fuses.state[0], GONE)
  assert.equal(fuses.light(0), false)
})

test('a row goes off from the near end to the far end', () => {
  const { booms } = chain([[0, 0], [2.4, 0], [4.8, 0], [7.2, 0], [9.6, 0]], 6.5)
  assert.deepEqual(booms.map((boom) => boom.index), [0, 1, 2, 3, 4])
  for (let i = 1; i < booms.length; i++) assert.ok(booms[i].at - booms[i - 1].at >= APART - DT)
  assert.ok(booms.at(-1).at < 1.8)
})

test('a pile of ten is gone in under two seconds and never in one frame', () => {
  const spots = Array.from({ length: 10 }, (_, i) => [(i % 4) * 1.2, Math.floor(i / 4) * 1.2])
  const { booms } = chain(spots, 6.5)
  assert.equal(booms.length, 10)
  assert.equal(new Set(booms.map((boom) => boom.at)).size, 10)
  assert.ok(booms.at(-1).at < 2)
})

test('bombs out of reach stay asleep', () => {
  const { booms, fuses } = chain([[0, 0], [30, 0]], 7)
  assert.equal(booms.length, 1)
  assert.equal(fuses.state[1], IDLE)
})

test('nearer bombs burn shorter fuses', () => {
  assert.ok(relay(1, 7) < relay(5, 7))
  assert.ok(relay(50, 7) <= FUSE + 0.05)
})

test('a renewed bomb can be lit again', () => {
  const { fuses } = chain([[0, 0]], 7)
  fuses.renew(0)
  assert.equal(fuses.state[0], IDLE)
  assert.equal(fuses.light(0), true)
  assert.equal(fuses.state[0], LIT)
})

test('the body swells and blinks faster and faster', () => {
  const out = { wide: 1, tall: 1, heat: 0 }
  const peaks = [0, 0]
  let before = 0
  let rising = false
  for (let i = 0; i <= 400; i++) {
    const burnt = Math.max(1e-4, i / 400)
    const { heat, wide, tall } = swell(burnt, burnt * 1.6, out)
    assert.ok(wide > 0.7 && wide < 1.7 && tall > 0.6 && tall < 1.6)
    if (rising && heat < before) peaks[burnt < 0.5 ? 0 : 1]++
    rising = heat > before
    before = heat
  }
  assert.ok(peaks[1] > peaks[0])
  assert.ok(swell(1, 1.6, out).heat > 0.9)
})

test('an idle bomb trembles only when the car is near', () => {
  const out = { wide: 1, tall: 1, heat: 0 }
  assert.deepEqual({ ...shiver(SHY, 20, 3.3, out) }, { wide: 1, tall: 1, heat: 0 })
  let far = 0
  let near = 0
  for (let t = 0; t < 2; t += DT) {
    far = Math.max(far, Math.abs(shiver(11, 15, t, out).tall - 1))
    near = Math.max(near, Math.abs(shiver(2, 15, t, out).tall - 1))
  }
  assert.ok(near > far * 2 && near < 0.2)
})

test('bombs come back only after a while, far away and unseen', () => {
  assert.equal(mayReturn({ gone: 50, away: 100, seen: false }), true)
  assert.equal(mayReturn({ gone: 20, away: 100, seen: false }), false)
  assert.equal(mayReturn({ gone: 50, away: 30, seen: false }), false)
  assert.equal(mayReturn({ gone: 50, away: 100, seen: true }), false)
  assert.equal(mayReturn({ gone: 50, away: 260, seen: true }), true)
})

test('letters wait for silence and distance, then hop home', () => {
  assert.equal(mayRise(13, 41), true)
  assert.equal(mayRise(11, 80), false)
  assert.equal(mayRise(40, 20), false)
  for (const order of [0, 4, 8]) {
    const start = order * LETTER_STEP
    assert.deepEqual(hopAt(start, order), { share: 0, lift: 0, squash: 0 })
    assert.deepEqual(hopAt(start + LETTER_LAST + 1e-6, order), { share: 1, lift: 0, squash: 0 })
    assert.ok(landsAt(order) > start && landsAt(order) < start + LETTER_LAST)
    let last = hopAt(start, order)
    let top = 0
    for (let t = 0; t <= LETTER_LAST; t += 1 / 240) {
      const now = hopAt(start + t, order)
      assert.ok(now.share >= last.share && Math.abs(now.lift - last.lift) < 0.09 && Math.abs(now.squash - last.squash) < 0.09)
      top = Math.max(top, now.lift)
      last = now
    }
    assert.ok(top > 1)
  }
})

test('the repaired car springs back and settles at exactly one', () => {
  assert.ok(boing(0).tall < 0.1)
  let most = 0
  for (let t = 0; t < POP; t += DT) most = Math.max(most, boing(t).tall)
  assert.ok(most > 1.12 && most < 1.7)
  assert.deepEqual(boing(POP), { wide: 1, tall: 1 })
})

test('the name has nine letters, centred, without touching each other', () => {
  const wide = { L: 1.52, U: 1.75, C: 2.08, A: 2.09, S: 1.78, I: 0.49, M: 2.18 }
  const letters = seatsOf((char) => wide[char])
  assert.equal(letters.map((letter) => letter.char).join(''), 'LUCASLIMA')
  const gaps = letters.slice(1).map((letter, i) => Math.hypot(letter.x - letters[i].x, letter.z - letters[i].z) - (letter.wide + letters[i].wide) / 2)
  gaps.forEach((gap, i) => assert.ok(gap > 0.15, `${letters[i].char}${letters[i + 1].char} ${gap}`))
  assert.equal(gaps.indexOf(Math.max(...gaps)), 4)
  const [first, last] = [letters[0], letters.at(-1)]
  const long = Math.hypot(last.x - first.x, last.z - first.z) + (first.wide + last.wide) / 2
  assert.ok(long > 17 && long < 18.5, String(long))
  const slack = (first.wide - last.wide) / 4
  assert.ok(Math.hypot((first.x + last.x) / 2 - CENTRE.x, (first.z + last.z) / 2 - CENTRE.z) < Math.abs(slack) + 0.01)
})

test('about a hundred bombs of every kind in every biome', () => {
  assert.ok(seats.length >= 85 && seats.length <= 125, String(seats.length))
  for (const kind of KINDS) assert.ok(seats.some((seat) => seat.kind === kind), kind)
  const homes = { lucas: [0, 0], natal: [0, -330], praia: [20, 310], serra: [-318, 0] }
  for (const [name, [x, z]] of Object.entries(homes)) assert.ok(seats.filter((seat) => Math.hypot(seat.x - x, seat.z - z) < 170).length >= 8, name)
  assert.ok(seats.filter((seat) => ['bauble', 'snowman'].includes(seat.kind)).every((seat) => seat.z < -200))
  assert.ok(seats.filter((seat) => seat.kind === 'melon').every((seat) => seat.z > 200))
})

test('no bomb stands in a road, a wall, a tree, the water or by the spawn', () => {
  const wrong = seats.flatMap((seat, i) => problemsOf(seat, factsNear(seat.x, seat.z)).map((problem) => `${i} ${plan.sets[seat.set]} ${problem}`))
  assert.deepEqual(wrong, [])
})

test('bombs that share a floor do not overlap', () => {
  for (let i = 0; i < seats.length; i++)
    for (let k = i + 1; k < seats.length; k++) {
      const a = seats[i]
      const b = seats[k]
      const gap = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      assert.ok(gap > (GIRTH[a.kind].rest + GIRTH[b.kind].rest) * 0.93, `${i} ${k} ${gap}`)
    }
})

test('the sounds are loud, clean, deep and end in silence', () => {
  const rate = 24000
  for (const name of Object.keys(LASTS)) {
    const wave = render(name, rate, 2)
    assert.equal(wave.length, Math.round(LASTS[name] * rate))
    let peak = 0
    let jump = 0
    for (let i = 0; i < wave.length; i++) {
      assert.ok(Number.isFinite(wave[i]))
      peak = Math.max(peak, Math.abs(wave[i]))
      if (name === 'boom' && i) jump = Math.max(jump, Math.abs(wave[i] - wave[i - 1]))
    }
    assert.ok(peak > 0.7 && peak <= 0.96, `${name} ${peak}`)
    assert.ok(Math.abs(wave.at(-1)) < 1e-3)
    const power = (from, to) => wave.slice(from * wave.length, to * wave.length).reduce((sum, v) => sum + v * v, 0)
    if (name !== 'hiss') assert.ok(power(0, 0.4) > power(0.6, 1) * 4, name)
  }
  const { slots, seconds } = sheet()
  for (let i = 1; i < slots.length; i++) assert.ok(slots[i].start >= slots[i - 1].start + slots[i - 1].last)
  assert.ok(seconds < 9)
  const late = new Float32Array(rate)
  late.set(render('boom', rate, 1).slice(0, rate / 2), Math.round((slots[0].start + 0.05) * rate))
  assert.ok(Math.abs(latenessOf(late, rate) - 0.05) < 0.006)
  assert.notDeepEqual(render('boom', 8000, 1).slice(0, 400), render('boom', 8000, 2).slice(0, 400))
})
