import test from 'node:test'
import assert from 'node:assert/strict'
import { SURFACE_FEEL } from '../src/audio/surfaces.ts'
import { CarSynth, DIALS } from '../src/audio/synth/car.ts'
import { EngineSynth } from '../src/audio/synth/engine.ts'
import { FEEL } from '../src/audio/synth/feel.ts'
import { wave } from '../src/audio/synth/parts.ts'
import { RoadSynth } from '../src/audio/synth/road.ts'

const RATE = 48000

const render = (synth, seconds, wide, drive = () => {}) => {
  const count = Math.round((seconds * RATE) / 128) * 128
  const out = Array.from({ length: wide }, () => new Float32Array(count))
  for (let at = 0; at < count; at += 128) {
    drive(synth, at / RATE)
    synth.render(...out.map((channel) => channel.subarray(at, at + 128)))
  }
  return out
}
const steady = (dials, seconds = 3) => render(Object.assign(new EngineSynth(RATE), { power: 1, throttle: dials.load, ...dials }), seconds, 2)
const rms = (x, from = 0, to = x.length) => Math.sqrt(x.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from))
const db = (value) => 20 * Math.log10(value + 1e-12)
const sound = (x) => x.every(Number.isFinite)

const lineAt = (x, hz, cycles) => {
  const size = Math.round((cycles * RATE) / hz)
  const w = (2 * Math.PI * hz) / RATE
  let power = 0
  let count = 0
  for (let from = 0; from + size <= x.length; from += size) {
    let re = 0
    let im = 0
    for (let i = 0; i < size; i++) {
      const shade = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
      re += x[from + i] * shade * Math.cos(w * i)
      im += x[from + i] * shade * Math.sin(w * i)
    }
    power += (re * re + im * im) * (4 / size) ** 2
    count++
  }
  return 10 * Math.log10(power / count + 1e-14)
}

for (const [rpm, load] of [[780, 0], [3000, 0.7], [6000, 1]])
  test(`engine at ${rpm} rpm: the exhaust lines sit on the firing frequency`, () => {
    const [rear, front] = steady({ rpm, load }, 6)
    const tail = rear.subarray(RATE)
    const firing = rpm / 30
    assert.ok(sound(rear) && sound(front))
    for (const k of [1, 2, 3]) {
      const on = Math.max(...[0.98, 0.985, 0.99, 0.995, 1, 1.005, 1.01, 1.015, 1.02].map((bend) => lineAt(tail, firing * k * bend, 12 * k)))
      const beside = Math.max(...[-0.34, 0.34].map((shift) => lineAt(tail, firing * (k + shift), Math.round(12 * (k + shift)))))
      assert.ok(on > beside + 6, `harmonic ${k}: ${on.toFixed(1)} dB on the line, ${beside.toFixed(1)} beside it`)
    }
    const offset = tail.reduce((sum, v) => sum + v, 0) / tail.length
    assert.ok(Math.abs(offset) < 0.01, `offset ${offset}`)
  })

test('engine: louder with load and revs, and calm when left idling', () => {
  const idle = steady({ rpm: 780, load: 0 }, 9)[0]
  const pull = steady({ rpm: 5000, load: 1 })[0]
  assert.ok(db(rms(pull, RATE)) - db(rms(idle, 7 * RATE)) > 12)
  assert.ok(rms(idle, 7.5 * RATE) < rms(idle, RATE, 2.5 * RATE) * 0.85)
  assert.ok(steady({ rpm: 3000, load: 1, power: 0 })[0].every((v) => Math.abs(v) < 1e-6))
})

test('engine: a gear change dips and lifting off vents the turbo', () => {
  const shifted = render(new EngineSynth(RATE), 4, 2, (s, t) => Object.assign(s, { power: 1, rpm: t < 3 ? 5600 : 4300, load: t > 3 && t < 3.15 ? 0 : 1, throttle: 1, gear: t < 3 ? 2 : 3 }))[0]
  assert.ok(rms(shifted, 3.02 * RATE, 3.12 * RATE) < rms(shifted, 2.8 * RATE, 2.95 * RATE) * 0.65)
  const lifted = render(new EngineSynth(RATE), 4, 2, (s, t) => Object.assign(s, { power: 1, rpm: 5600 - Math.max(0, t - 3) * 900, load: t < 3 ? 1 : 0, throttle: t < 3 ? 1 : 0, gear: 4 }))[1]
  assert.ok(rms(lifted, 3.08 * RATE, 3.2 * RATE) > rms(lifted, 3.7 * RATE, 3.9 * RATE) * 4)
})

test('wave: a sine for any turn, also a hair below zero', () => {
  for (const turns of [-1e-17, 0, 0.25, 0.9999999, 1, 7.5, -3.75]) assert.ok(Math.abs(wave(turns) - Math.sin(2 * Math.PI * turns)) < 1e-4, `${turns}`)
})

test('road: silent when parked, rising with speed, finite on every surface', () => {
  for (const [name, feel] of Object.entries(SURFACE_FEEL)) {
    const at = (speed) => render(Object.assign(new RoadSynth(RATE), feel, { speed, wind: speed / 46 }), 1.2, 3)
    const [parked, slow, fast] = [at(0), at(4), at(22)].map(([road]) => road)
    assert.ok(sound(fast), name)
    assert.ok(rms(parked, RATE / 2) < 1e-3, `${name} parked`)
    assert.ok(rms(slow, RATE / 2) > rms(parked, RATE / 2), `${name} slow`)
    assert.ok(rms(fast, RATE / 2) > rms(slow, RATE / 2) * 1.2, `${name} fast`)
    assert.ok(rms(fast, RATE / 2) < 0.6, `${name} level`)
  }
})

test('road: tyres squeal on tarmac and scrape on gravel', () => {
  const skid = (extra) => render(Object.assign(new RoadSynth(RATE), { speed: 10, ...extra }), 1.2, 3)[0].subarray(RATE / 2)
  const [quiet, squeal, scrape] = [skid({}), skid({ squeal: 0.9 }), skid({ scrape: 0.9 })]
  assert.ok(rms(quiet) < 1e-3)
  assert.ok(rms(squeal) > 0.05 && rms(scrape) > 0.03)
  const band = (x) => Math.max(...[850, 880, 910, 940, 970, 1000].map((hz) => lineAt(x, hz, 60)))
  assert.ok(band(squeal) > band(scrape) + 6)
})

test('car: every dial reaches the engine or the road', () => {
  const car = new CarSynth(RATE)
  DIALS.forEach((name, index) => car.set(index, index + 0.5))
  DIALS.forEach((name, index) => assert.equal(car.engine[name] ?? car.road[name], index + 0.5, name))
  for (const name of FEEL) assert.ok(DIALS.includes(name), name)
})
