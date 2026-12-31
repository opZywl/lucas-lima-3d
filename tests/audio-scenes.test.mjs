import test from 'node:test'
import assert from 'node:assert/strict'
import { babbled } from '../src/audio/scenes/brook.ts'
import { served } from '../src/audio/scenes/cafe.ts'
import { chattered } from '../src/audio/scenes/crowd.ts'
import { rolled } from '../src/audio/scenes/surf.ts'
import { played, STEPS, TUNES } from '../src/audio/scenes/tunes.ts'
import { Dice, Filter } from '../src/audio/synth/parts.ts'

const RATE = 24000
const rms = (data) => Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length)
const peak = (data) => data.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length
const band = (data, hz, q = 1.4) => {
  const one = new Filter(RATE, hz, q)
  return data.map((x) => (one.step(x), one.band))
}
const levels = (data, size = 240) => Array.from({ length: Math.floor(data.length / size) }, (_, i) => rms(data.subarray(i * size, (i + 1) * size)))
const swing = (data) => {
  const list = levels(data)
  const middle = mean(list)
  return Math.sqrt(mean(list.map((x) => (x - middle) ** 2))) / middle
}
const tone = (list, turns) => {
  let [a, b] = [0, 0]
  list.forEach((x, i) => {
    a += x * Math.cos(2 * Math.PI * turns * i)
    b += x * Math.sin(2 * Math.PI * turns * i)
  })
  return Math.hypot(a, b)
}
const hiss = new Float32Array(RATE * 8)
new Dice(5).fill(hiss, hiss.length)

const sound = ({ bed, asides = [] }) => {
  for (const data of [bed, ...asides]) assert.ok(data.every((x) => Number.isFinite(x) && Math.abs(x) < 1), `${peak(data)}`)
  const at = (i) => bed[(i + bed.length) % bed.length]
  const bend = (i) => Math.abs(at(i) - 2 * at(i - 1) + at(i - 2))
  const around = Array.from({ length: 4800 }, (_, i) => bend(i - 2400)).toSorted((x, y) => x - y)
  assert.ok(Math.max(bend(0), bend(1)) < 2 * around[4560], 'a click where the loop closes')
  for (const data of asides) assert.ok(Math.abs(data[0]) < 0.02 && peak(data.subarray(-240)) < 0.02, 'a click at an end')
}

test('scenes: the river is made of drops, dark and restless, not of television noise', async () => {
  const scene = await babbled()
  sound(scene)
  const { bed } = scene
  assert.ok(rms(band(bed, 4000)) < rms(band(bed, 500)) * 0.3)
  for (const hz of [500, 1000, 2000]) {
    const [water, plain] = [swing(band(bed, hz)), swing(band(hiss, hz))]
    assert.ok(water > plain * 1.5, `${hz}: ${water} against ${plain}`)
  }
})

test('scenes: a wave swells, breaks and runs back, and no two are alike', async () => {
  const scene = await rolled()
  sound(scene)
  assert.equal(scene.asides.length, 3)
  assert.ok(rms(band(scene.bed, 4000)) < rms(band(scene.bed, 250)) * 0.3)
  const crests = scene.asides.map((wave) => {
    const list = levels(wave, 2400)
    const top = list.indexOf(Math.max(...list))
    assert.ok(top > 15 && top < 40, `breaks after ${top / 10} s`)
    assert.ok(mean(list.slice(0, 5)) < list[top] * 0.05 && mean(list.slice(-5)) < list[top] * 0.1)
    assert.ok(mean(list.slice(top + 8, top + 18)) > list[top] * 0.12, 'the foam should stay a while')
    return list[top]
  })
  assert.ok(Math.max(...crests) / Math.min(...crests) > 1.2)
})

test('scenes: the crowd babbles at the pace of speech and laughs in pulses', async () => {
  const scene = await chattered()
  sound(scene)
  const { bed, asides } = scene
  const pace = (data) => {
    const list = levels(data)
    const middle = mean(list)
    const even = list.map((x) => x - middle)
    const [slow, quick] = [[2, 8], [8, 24]].map(([from, to]) => mean(Array.from({ length: (to - from) * 10 }, (_, i) => tone(even, (from + i / 10) / 100) ** 2)))
    return slow / quick
  }
  assert.ok(pace(bed) > 5 * pace(hiss), `${pace(bed)} against ${pace(hiss)}`)
  assert.ok(rms(band(bed, 500)) > 3 * rms(band(bed, 4000)))
  assert.equal(asides.length, 3)
  for (const laugh of asides) {
    const list = levels(laugh, 960)
    const top = Math.max(...list)
    const beats = list.filter((x, i) => x > top * 0.2 && x > (list[i - 1] ?? 0) && x >= (list[i + 1] ?? 0) && x > 1.4 * Math.min(...list.slice(Math.max(0, i - 3), i + 4))).length
    assert.ok(beats >= 4 && beats <= 9, `${beats} pulses`)
  }
})

test('scenes: cups and spoons ring above a low murmur and die away at once', async () => {
  const scene = await served()
  sound(scene)
  assert.ok(rms(band(scene.bed, 2000)) < rms(band(scene.bed, 500)) * 0.35)
  const ringing = scene.asides.filter((data) => rms(band(data, 2000)) > 3 * rms(band(data, 250)))
  assert.ok(ringing.length >= 4)
  for (const data of ringing) assert.ok(peak(data) > 5 * rms(scene.bed) && peak(data) / rms(data) > 6)
})

test('scenes: each land has its own tune, whole bars long, and every note of it sounds', async () => {
  const seen = new Set()
  for (const [region, tune] of Object.entries(TUNES)) {
    const beats = tune.lead.reduce((sum, [long]) => sum + long, 0)
    assert.ok(Number.isInteger(beats) && beats <= tune.bar * (tune.bars - 1), 'no rest before it starts again')
    const scene = await played(region)
    sound(scene)
    assert.ok(Math.abs(scene.bed.length / RATE - tune.step * tune.bar * tune.bars) < 0.01)
    const clear = []
    let at = 0
    for (const [long, degree] of tune.lead) {
      if (degree >= 0) {
        const from = Math.floor((at * tune.step + 0.05) * RATE)
        const cut = Array.from(scene.bed.subarray(from, from + RATE * 0.16), (x, i) => x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (RATE * 0.16))))
        const strength = (more) => tone(cut, (tune.root * tune.sound[0][0] * 2 ** ((STEPS[degree % 5] + 12 * Math.floor(degree / 5) + more) / 12)) / RATE)
        clear.push(strength(0) > 1.6 * strength(1.5) && strength(0) > 1.6 * strength(-1.5))
      }
      at += long
    }
    const good = clear.filter(Boolean).length
    assert.ok(good > clear.length * 0.85, `${region}: ${good} of ${clear.length} notes`)
    seen.add(tune.lead.map(([, degree]) => degree).join())
  }
  assert.equal(seen.size, 3)
})
