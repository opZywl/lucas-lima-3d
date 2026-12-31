import test from 'node:test'
import assert from 'node:assert/strict'
import { GameAudio } from '../src/audio/audio.ts'
import bank from '../src/audio/bank.json' with { type: 'json' }
import { magic } from '../src/audio/magic.ts'
import book from '../src/audio/magic.json' with { type: 'json' }
import { Events } from '../src/core/events.ts'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class Param {
  constructor(value = 0) {
    this.value = value
  }
  setTargetAtTime(value) {
    this.value = value
  }
  setValueAtTime(value) {
    this.value = value
  }
  cancelScheduledValues() {}
}

class Piece {
  outs = []
  constructor(kind, params = {}) {
    this.kind = kind
    for (const [name, value] of Object.entries(params)) this[name] = new Param(value)
  }
  connect(next) {
    this.outs.push(next)
    return next
  }
  disconnect() {
    this.outs.length = 0
  }
}

class FakeContext extends EventTarget {
  static last = null
  sampleRate = 48000
  currentTime = 0
  state = 'suspended'
  destination = new Piece('out')
  halls = []
  listener = new Piece('listener', { positionX: 0, positionY: 0, positionZ: 0, forwardX: 0, forwardY: 0, forwardZ: 0, upX: 0, upY: 0, upZ: 0 })
  sources = []
  buffers = []
  constructor() {
    super()
    FakeContext.last = this
  }
  async resume() {
    this.state = 'running'
  }
  async suspend() {
    this.state = 'suspended'
  }
  async close() {
    this.state = 'closed'
  }
  createGain() {
    return new Piece('gain', { gain: 1 })
  }
  createBiquadFilter() {
    return new Piece('filter', { frequency: 350, Q: 1, gain: 0 })
  }
  createDynamicsCompressor() {
    return new Piece('limiter', { threshold: 0, knee: 0, ratio: 0, attack: 0, release: 0 })
  }
  createChannelSplitter() {
    return new Piece('split')
  }
  createChannelMerger() {
    return new Piece('merge')
  }
  createConvolver() {
    const hall = new Piece('hall')
    this.halls.push(hall)
    return hall
  }
  createDelay() {
    return new Piece('delay', { delayTime: 0 })
  }
  createPanner() {
    return new Piece('panner', { positionX: 0, positionY: 0, positionZ: 0 })
  }
  createScriptProcessor() {
    return (this.processor = new Piece('processor'))
  }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    const buffer = { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (i) => data[i], copyToChannel: (from, i) => data[i].set(from) }
    this.buffers.push(buffer)
    return buffer
  }
  createBufferSource() {
    const source = new Piece('source', { playbackRate: 1 })
    source.start = (when, offset, duration) => Object.assign(source, { started: true, when, offset, duration })
    source.stop = () => (source.stopped = true)
    this.sources.push(source)
    return source
  }
  async decodeAudioData(data) {
    return this.createBuffer(2, data.byteLength, 48000)
  }
}

const vector = (x = 0, y = 0, z = 0) => ({ x, y, z })
const createCar = () => ({
  position: vector(),
  velocity: vector(),
  forward: vector(0, 0, -1),
  speed: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  reverse: false,
  rpm: 0.12,
  gear: 1,
  load: 0,
  airborne: false,
  boost: false,
  submerged: 0,
  lights: false,
  wheels: Array.from({ length: 4 }, () => ({ contact: true, surface: 'asphalt', slip: 0 }))
})
const createClimate = () => ({ weights: { lucas: 1, natal: 0, praia: 0, serra: 0, mistico: 0 }, biome: 'lucas', night: 1, wet: 0 })
const camera = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 3, 9, 1] } }

const setup = async (load = async () => new ArrayBuffer(48000 * 2), hollows = [], woods = undefined, sounds = [], carried = undefined) => {
  globalThis.AudioContext = FakeContext
  const events = new Events()
  const audio = new GameAudio({ events, camera, load, hollows, woods, sounds, carried })
  const car = createCar()
  const climate = createClimate()
  await audio.unlock()
  const context = FakeContext.last
  const run = async (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      context.currentTime += 1 / 60
      audio.update({ dt: 1 / 60, time: context.currentTime }, car, climate)
      if (Math.round(t * 60) % 20 === 0) await pause(0)
    }
  }
  const shots = () => context.sources.filter((source) => !source.loop)
  return { events, audio, car, climate, context, run, shots }
}

test('without WebAudio everything is a quiet no-op', async () => {
  delete globalThis.AudioContext
  const events = new Events()
  const audio = new GameAudio({ events, camera })
  events.emit('start')
  await audio.unlock()
  audio.update({ dt: 1 / 60, time: 0 }, createCar(), createClimate())
  audio.play('horn')
  audio.setVolume('music', 0.4)
  audio.mute(true)
  assert.equal(audio.running, false)
  assert.equal(audio.monitor, null)
  audio.dispose()
})

test('nothing is fetched before the first gesture', async () => {
  globalThis.AudioContext = FakeContext
  const asked = []
  const events = new Events()
  const audio = new GameAudio({ events, camera, load: async (file) => (asked.push(file), new ArrayBuffer(96000)) })
  audio.update({ dt: 1 / 60, time: 0 }, createCar(), createClimate())
  assert.deepEqual(asked, [])
  events.emit('start')
  await audio.unlock()
  assert.deepEqual(asked.toSorted(), ['signal.m4a', 'world.m4a'])
  assert.equal(FakeContext.last.state, 'running')
  audio.update({ dt: 1 / 60, time: 0 }, createCar(), createClimate())
  await pause(5)
  assert.deepEqual(asked.toSorted(), ['air-lucas.m4a', 'lucas.m4a', 'signal.m4a', 'world.m4a'])
  audio.dispose()
})

test('a biome change keeps constant power and never goes silent while the next track loads', async () => {
  let release
  const gate = new Promise((resolve) => (release = resolve))
  const { audio, climate, run } = await setup(async (file) => {
    if (file.includes('natal')) await gate
    return new ArrayBuffer(96000)
  })
  await run(6)
  assert.ok(audio.levels.lucas > 0.98)
  Object.assign(climate.weights, { lucas: 0, natal: 1 })
  await run(4)
  assert.ok(audio.levels.lucas > 0.98 && audio.levels.natal === 0)
  release()
  await pause(5)
  let lowest = 1
  for (let i = 0; i < 40; i++) {
    await run(0.15)
    const { lucas, natal } = audio.levels
    lowest = Math.min(lowest, lucas * lucas + natal * natal)
  }
  assert.ok(lowest > 0.95, `power fell to ${lowest.toFixed(2)}`)
  assert.ok(audio.levels.natal > 0.98 && audio.levels.lucas < 0.12)
  audio.dispose()
})

test('panels duck once, even when the pause event follows', async () => {
  const { events, audio, run, shots } = await setup()
  await run(0.2)
  const before = shots().length
  events.emit('panel', { request: { kind: 'about' } })
  events.emit('pause', { open: true })
  assert.equal(shots().length, before + 1)
  events.emit('panel', { request: null })
  assert.equal(shots().length, before + 1)
  events.emit('pause', { open: false })
  assert.equal(shots().length, before + 2)
  audio.dispose()
})

test('impacts are limited in time and in voices', async () => {
  const { events, audio, run, shots } = await setup()
  await run(0.2)
  const position = vector(1, 0, 2)
  const hit = (kind) => events.emit('impact', { kind, force: 0.6, position })
  const before = shots().length
  for (let i = 0; i < 6; i++) hit('metal')
  assert.equal(shots().length, before + 1)
  hit('wood')
  assert.equal(shots().length, before + 2)
  for (let i = 0; i < 60; i++) {
    await run(0.06)
    hit(i % 2 ? 'metal' : 'stone')
  }
  assert.ok(shots().filter((source) => !source.stopped).length <= 14)
  audio.dispose()
})

test('the echo of a tunnel is built once and only runs inside', async () => {
  const points = [[0, 0, 0], [0, 0, -60]]
  const { audio, car, run, context } = await setup(undefined, [{ width: 9, points }])
  assert.equal(context.halls.length, 1)
  const reach = (node, seen = new Set()) => {
    if (seen.has(node)) return seen
    seen.add(node)
    for (const next of node.outs ?? []) reach(next, seen)
    return seen
  }
  await run(0.5)
  assert.ok(!reach(context.halls[0]).has(context.destination))
  for (let turn = 0; turn < 2; turn++) {
    car.position.z = -30
    await run(1)
    assert.equal(context.halls.length, 1)
    assert.ok(reach(context.halls[0]).has(context.destination))
    car.position.z = 40
    await run(3)
    assert.ok(!reach(context.halls[0]).has(context.destination))
  }
  audio.dispose()
})

test('the sounds of the mystic biome only come when somebody goes there', async () => {
  const asked = []
  const load = async (file) => (asked.push(file), new ArrayBuffer(48000 * 2))
  const { events, audio, car, climate, run, shots } = await setup(load)
  await run(0.3)
  assert.equal(magic.play('hoot'), false)
  assert.ok(!asked.includes('magic.m4a'))
  events.emit('travel', { biome: 'mistico' })
  await run(0.3)
  assert.equal(asked.filter((file) => file === 'magic.m4a').length, 1)
  Object.assign(climate.weights, { lucas: 0, mistico: 1 })
  Object.assign(car.position, { x: 193, z: 5 })
  await run(0.3)
  const before = shots().length
  assert.equal(magic.play('hoot', { take: 1 }), true)
  assert.equal(shots().length, before + 1)
  const [at, long] = book.clips.hoot[1]
  assert.ok(Math.abs(shots().at(-1).offset - at) < 0.05 && shots().at(-1).duration === long)
  assert.equal(shots().at(-1).playbackRate.value, book.pace.hoot)
  assert.equal(asked.filter((file) => file === 'magic.m4a').length, 1)
  audio.dispose()
  assert.equal(magic.play('hoot'), false)
})

test('the forest makes the music quieter and deeper, a safe place only softer, and both give it back outside', async () => {
  const { audio, car, run, context } = await setup(undefined, [], (x) => (x > 100 ? 40 : -40), [{ name: 'dome', at: [-331, 0, 0], radius: 27, height: 28 }])
  await run(0.5)
  const heard = () => {
    const music = context.sources.find((source) => source.loop).outs[0].outs[0]
    const [tone] = music.outs
    return { tone: tone.frequency.value, level: tone.outs[0].gain.value }
  }
  const outside = heard()
  assert.deepEqual(outside, { tone: 19000, level: 1 })
  car.position.x = 200
  await run(4)
  const inside = heard()
  assert.ok(inside.tone < 3000 && inside.level > 0.45 && inside.level < 0.7, JSON.stringify(inside))
  car.position.x = 0
  await run(6)
  const back = heard()
  assert.ok(back.tone > 18900 && back.level > 0.99, JSON.stringify(back))
  car.position.x = -331
  await run(4)
  const safe = heard()
  assert.ok(safe.tone > 5000 && safe.tone < 7500 && safe.level > 0.7 && safe.level < 0.85, JSON.stringify(safe))
  car.position.y = 29
  await run(6)
  assert.ok(heard().level > 0.99)
  audio.dispose()
})

test('a howl close by makes the music step back until it is over', async () => {
  const { events, audio, car, climate, run, context } = await setup()
  events.emit('travel', { biome: 'mistico' })
  Object.assign(climate.weights, { lucas: 0, mistico: 1 })
  Object.assign(car.position, { x: 193, z: 5 })
  await run(0.5)
  const level = () => context.sources.find((source) => source.loop).outs[0].outs[0].outs[0].outs[0].gain.value
  assert.equal(level(), 1)
  assert.equal(magic.play('howl', { take: 0 }), true)
  await run(0.2)
  assert.ok(Math.abs(level() - 0.62) < 0.01, `${level()}`)
  await run(magic.seconds('howl', 0))
  assert.equal(level(), 1)
  audio.dispose()
})

test('muting puts the context to sleep and unmuting wakes it', async () => {
  const { audio, context } = await setup()
  audio.mute(true)
  assert.equal(context.state, 'running')
  await pause(330)
  assert.equal(context.state, 'suspended')
  audio.mute(false)
  await pause(5)
  assert.equal(context.state, 'running')
  audio.dispose()
})

test('near a stage the music steps back for its tune, a muted game does not even compose it, and the music volume rules both', async () => {
  const { audio, run, context } = await setup(undefined, [], undefined, [{ name: 'sound', kind: 'music', region: 'natal', at: [0, 3, 0], radius: 26 }])
  const made = () => context.buffers.filter(({ sampleRate }) => sampleRate === 24000)
  const playing = (own) => context.sources.filter((source) => source.loop && (source.buffer.sampleRate === 24000) === own)
  const level = () => playing(false)[0].outs[0].outs[0].outs[0].outs[0].gain.value
  audio.mute(true)
  await pause(330)
  await run(1)
  await pause(300)
  await run(1)
  assert.equal(made().length, 0)
  audio.mute(false)
  await pause(5)
  for (let i = 0; i < 200 && !playing(true).length; i++) {
    await run(0.25)
    await pause(10)
  }
  await run(0.5)
  assert.equal(playing(true).length, 1)
  assert.ok(Math.abs(level() - 0.2) < 0.01, `${level()}`)
  const stage = playing(true)[0].outs[0].outs[0].outs[0].outs[0]
  assert.equal(stage.gain.value, 1)
  audio.setVolume('music', 0)
  assert.equal(stage.gain.value, 0)
  audio.setVolume('music', 1)
  assert.ok(stage.gain.value > 1.2 && stage.gain.value < 1.8)
  audio.setVolume('effects', 0)
  assert.equal(level(), 1, 'nobody hears the stage, so the music should stay')
  audio.dispose()
})

const listen = (context, stem = 0) => {
  const channels = Array.from({ length: 5 }, () => new Float32Array(1024))
  let energy = 0
  for (let i = 0; i < 24; i++) {
    context.processor.onaudioprocess({ outputBuffer: { getChannelData: (n) => channels[n] } })
    if (i >= 12) energy += channels[stem].reduce((sum, value) => sum + value * value, 0)
  }
  return Math.sqrt(energy / (12 * 1024))
}

test('sounds asked for while muted never pile up for later', async () => {
  const { events, audio, run, shots, context } = await setup()
  await run(0.2)
  audio.mute(true)
  await pause(330)
  assert.equal(context.state, 'suspended')
  const before = shots().length
  events.emit('start')
  for (let i = 0; i < 10; i++) {
    events.emit('impact', { kind: 'metal', force: 1, position: vector() })
    events.emit('horn')
    await run(0.1)
  }
  audio.mute(false)
  await pause(5)
  await run(0.2)
  assert.equal(shots().length, before)
  assert.ok(listen(context) > 0.005, 'the engine should already be running')
  events.emit('horn')
  assert.equal(shots().length, before + 1)
  audio.dispose()
})

test('without a gesture the engine waits instead of cranking in silence', async () => {
  const { events, audio, run, shots, context } = await setup()
  const resume = context.resume
  await context.suspend()
  context.resume = async () => {}
  events.emit('start')
  await run(2)
  assert.equal(shots().length, 0)
  context.resume = resume
  await audio.unlock()
  await pause(5)
  await run(0.3)
  assert.equal(shots().length, 1)
  audio.dispose()
})

test('the engine only starts after the start event and its crank', async () => {
  const { events, audio, run, context } = await setup()
  const level = () => listen(context)
  await run(1.5)
  assert.ok(level() < 1e-6)
  events.emit('start')
  await run(0.6)
  assert.ok(level() < 1e-6)
  await run(0.8)
  assert.ok(level() > 0.005)
  audio.dispose()
})

test('the car idles behind an open panel, even though its state is frozen at speed', async () => {
  const { events, audio, car, run, context } = await setup()
  events.emit('start')
  await run(1.6)
  Object.assign(car, { rpm: 0.85, load: 1, throttle: 1, gear: 3, speed: 28 })
  await run(0.5)
  const [engine, road] = [listen(context), listen(context, 2)]
  events.emit('pause', { open: true })
  await run(0.5)
  listen(context)
  assert.ok(listen(context) < engine * 0.45, 'engine kept revving')
  assert.ok(listen(context, 2) < road * 0.1, 'tyres kept rolling')
  events.emit('pause', { open: false })
  await run(0.5)
  listen(context)
  assert.ok(listen(context) > engine * 0.6, 'engine never came back')
  audio.dispose()
})

test('on a train or a carpet the tyres are silent and the wind is there', async () => {
  let ride = false
  const { events, audio, car, run, context } = await setup(undefined, [], undefined, [], () => ride)
  events.emit('start')
  await run(1.6)
  Object.assign(car, { speed: 19 })
  await run(0.5)
  const [road, wind] = [listen(context, 2), listen(context, 3)]
  ride = true
  await run(0.5)
  listen(context)
  assert.ok(listen(context, 2) < road * 0.05, 'tyres kept rolling in the air')
  assert.ok(listen(context, 3) > wind * 1.6, 'no wind up there')
  ride = false
  await run(0.5)
  listen(context)
  assert.ok(listen(context, 2) > road * 0.6, 'the road never came back')
  audio.dispose()
})

test('a press announced twice in the same frame sounds once', async () => {
  const { events, audio, run, shots } = await setup()
  await run(0.2)
  const before = shots().length
  events.emit('horn')
  events.emit('horn')
  assert.equal(shots().length, before + 1)
  events.emit('respawn')
  events.emit('respawn')
  assert.equal(shots().length, before + 2)
  await run(0.1)
  events.emit('horn')
  assert.equal(shots().length, before + 3)
  audio.dispose()
})

test('a race opens with its own call and every gate climbs the scale', async () => {
  const { events, audio, run, shots } = await setup()
  await run(0.2)
  const clips = bank.clips.signal.clips
  const heard = (name) => shots().filter((source) => Math.abs(source.offset - clips[name][0][0]) < 0.05)
  events.emit('gate', { passed: 0, total: 8 })
  assert.equal(heard('lapStart').length, 1)
  for (let passed = 1; passed <= 8; passed++) {
    events.emit('gate', { passed, total: 8 })
    await run(0.1)
  }
  const rates = heard('checkpoint').map((source) => source.playbackRate.value)
  assert.equal(rates.length, 8)
  assert.ok(rates.every((rate, i) => i === 0 || rate >= rates[i - 1]))
  assert.deepEqual([rates[0], rates[7]], [1, 2])
  events.emit('jump', { meters: 12, seconds: 1, record: false })
  assert.equal(heard('leap').length, 1)
  events.emit('jump', { meters: 30, seconds: 2, record: true })
  assert.equal(heard('lapBest').length, 1)
  audio.dispose()
})

test('a file that fails to load leaves the rest playing', async () => {
  const warn = console.warn
  console.warn = () => {}
  const { events, audio, run, shots } = await setup(async (file) => {
    if (file === 'lucas.m4a' || file === 'signal.m4a') throw new Error('HTTP 404')
    return new ArrayBuffer(96000)
  })
  await run(1)
  events.emit('collect', { id: 'a', found: 1, total: 3 })
  assert.equal(shots().length, 0)
  events.emit('horn')
  assert.equal(shots().length, 1)
  assert.equal(audio.levels.lucas, 0)
  audio.dispose()
  console.warn = warn
})

test('dispose closes the context and drops every listener', async () => {
  const { events, audio, context, run, shots } = await setup()
  await run(0.3)
  audio.dispose()
  const count = shots().length
  events.emit('horn')
  events.emit('start')
  events.emit('impact', { kind: 'metal', force: 1, position: vector() })
  await audio.unlock()
  await pause(5)
  assert.equal(shots().length, count)
  assert.equal(context.state, 'closed')
  audio.dispose()
})
