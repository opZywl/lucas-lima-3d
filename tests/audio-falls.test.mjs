import test from 'node:test'
import assert from 'node:assert/strict'
import { burnt } from '../src/audio/embers.ts'
import { Falls, poured } from '../src/audio/falls.ts'
import { blown } from '../src/audio/gusts.ts'

const param = (value = 0) => {
  const self = { value, setTargetAtTime: (next) => void (self.value = next), setValueAtTime: (next) => void (self.value = next) }
  return self
}
const node = (...names) => Object.assign({ connect: (next) => next, disconnect: () => {} }, Object.fromEntries(names.map((name) => [name, param()])))

const fake = () => {
  const context = { currentTime: 0, sources: [], gains: [], tones: [], places: [] }
  const keep = (list, item) => (list.push(item), item)
  return Object.assign(context, {
    createGain: () => keep(context.gains, node('gain')),
    createBiquadFilter: () => keep(context.tones, node('frequency', 'Q')),
    createPanner: () => keep(context.places, node('positionX', 'positionY', 'positionZ')),
    createBuffer: (_, length, rate) => ({ length, duration: length / rate, copyToChannel: () => {} }),
    createBufferSource: () => keep(context.sources, Object.assign(node('playbackRate'), { start: (_, turn) => (context.sources.at(-1).turn = turn), stop: () => {}, loop: false }))
  })
}
const rms = (data) => Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length)
const PLACES = [{ kind: 'river', at: [0, 15, 0], radius: 90 }, { kind: 'waterfall', at: [0, 15, 0], radius: 24 }, { kind: 'waterfall', at: [30, 15, 0], radius: 24 }, { kind: 'waterfall', at: [-900, 24, 0], radius: 60 }]

const loops = async (make, hiss) => {
  const loop = await make()
  assert.ok(loop.every((x) => Number.isFinite(x) && Math.abs(x) < 1.2))
  const steps = loop.map((x, i) => x - loop[(i + loop.length - 1) % loop.length])
  assert.ok(rms(steps) / rms(loop) < hiss, `${(rms(steps) / rms(loop)).toFixed(2)}`)
  assert.ok(Math.abs(steps[0]) < 4 * rms(steps))
  const size = 2400
  const levels = Array.from({ length: loop.length / size }, (_, i) => rms(loop.subarray(i * size, (i + 1) * size)))
  return Math.max(...levels) / Math.min(...levels)
}

test('falls: the water loops without a seam, dark rather than hissing, and never clips', async () => {
  assert.ok((await loops(poured, 0.55)) < 2.4)
})

test('falls: the wind loops too, darker than the water, and comes in gusts', async () => {
  const swing = await loops(blown, 0.2)
  assert.ok(swing > 3 && swing < 9, `${swing}`)
})

test('falls: a fire loops without a seam and crackles instead of hissing', async () => {
  await loops(burnt, 1)
  const fire = await burnt()
  const peaks = Array.from({ length: fire.length / 1200 }, (_, i) => fire.subarray(i * 1200, (i + 1) * 1200).reduce((most, x) => Math.max(most, Math.abs(x)), 0)).sort((a, b) => a - b)
  const loudest = peaks.at(-1)
  assert.ok(loudest / rms(fire) > 12, `${loudest / rms(fire)}`)
  assert.ok(peaks.at(-6) > loudest / 3, 'one pop alone would give the loop away')
  assert.ok(peaks[peaks.length >> 1] < loudest / 3)
})

test('falls: the wind of a tower stands on both sides and stays up there', async () => {
  const context = fake()
  const falls = new Falls(context, {}, [{ kind: 'wind', at: [100, 51, 0], radius: 26 }])
  const levels = async (x, y) => {
    falls.update({ x, y, z: 0 }, 1)
    for (let i = 0; i < 400 && y > 40 && !context.sources.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10))
      falls.update({ x, y, z: 0 }, 1)
    }
    return context.gains.map(({ gain }) => gain.value)
  }
  assert.deepEqual(await levels(100, 15), [])
  const [left, right] = await levels(105, 50)
  assert.ok(left > 0.15 && left === right)
  assert.deepEqual(context.places.map(({ positionX }) => Math.round(positionX.value)), [90, 110])
  assert.ok(context.sources[0].playbackRate.value !== context.sources[1].playbackRate.value)
  assert.deepEqual(await levels(100, 24), [0, 0])
  falls.dispose()
})

test('falls: silent and free of cost far away, louder and brighter close by, over when left behind', async () => {
  const context = fake()
  const falls = new Falls(context, {}, PLACES)
  const at = (x, z) => {
    falls.update({ x, y: 17, z }, 1)
    return { on: context.sources.length, level: context.gains[0]?.gain.value ?? 0, tone: context.tones[0]?.frequency.value ?? 0 }
  }
  assert.deepEqual(at(0, 400), { on: 0, level: 0, tone: 0 })
  for (let i = 0; i < 400 && !at(0, 90).on; i++) await new Promise((resolve) => setTimeout(resolve, 10))
  const far = at(0, 90)
  const near = at(0, 8)
  assert.equal(near.on, 2)
  assert.ok(context.sources.every((source) => source.loop) && context.sources[0].turn !== context.sources[1].turn)
  assert.ok(near.level > far.level && near.tone > far.tone * 1.8, JSON.stringify({ near, far }))
  falls.update({ x: 0, y: 17, z: 8 }, 1, 1)
  assert.ok(context.gains[0].gain.value < near.level * 0.4 && context.tones[0].frequency.value < near.tone * 0.2)
  assert.equal(at(0, 400).level, 0)
  assert.equal(at(0, 8).on, 4)
  falls.dispose()
  falls.update({ x: 0, y: 17, z: 8 }, 1)
  assert.equal(context.sources.length, 4)
})
