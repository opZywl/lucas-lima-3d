import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { GameAudio } from '../src/audio/audio.ts'
import bank from '../src/audio/bank.json' with { type: 'json' }
import { Hall } from '../src/audio/hall.ts'
import { createLive } from '../src/audio/live.ts'
import { Shelf } from '../src/audio/shelf.ts'
import { DIALS, type Dial, STEMS } from '../src/audio/synth/car.ts'
import { assetUrl } from '../src/core/assets.ts'
import { Events } from '../src/core/events.ts'
import type { BiomeId, Climate, GameEvents, Surface } from '../src/types.ts'
import { createPedals, PretendCar } from './audio.car.ts'

const RATE = 48000
const TICK = 1 / 30

const load = async (file: string) => (await fetch(assetUrl(`audio/${file}`))).arrayBuffer()
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const pack = (channels: Float32Array[]) => {
  const count = channels[0].length
  const out = new Int16Array(count * channels.length)
  let peak = 0
  for (const data of channels) for (let i = 0; i < count; i += 1) peak = Math.max(peak, Math.abs(data[i]))
  const scale = peak > 1 ? 1 / peak : 1
  for (let i = 0; i < count; i++) for (let c = 0; c < channels.length; c++) out[i * channels.length + c] = Math.round(channels[c][i] * scale * 32767)
  const bytes = new Uint8Array(out.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { rate: RATE, channels: channels.length, scale, pcm: btoa(text) }
}

const channelsOf = (buffer: AudioBuffer) => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))

export const createClimate = (biome: BiomeId = 'lucas'): Climate => {
  const weights: Record<BiomeId, number> = { lucas: 0, natal: 0, praia: 0, serra: 0, mistico: 0 }
  weights[biome] = 1
  return { weights, biome, night: 1, wind: new Vector3(0.8, 0, 0.3), wet: 0.35 }
}

const engine = async (rpm: number, load01: number, seconds: number) => {
  const context = new OfflineAudioContext(STEMS, RATE * seconds, RATE)
  const live = await createLive(context)
  const set = (dial: Dial, value: number) => live.set(DIALS.indexOf(dial), value)
  set('rpm', rpm)
  set('load', load01)
  set('throttle', load01)
  set('gear', 1)
  set('power', 1)
  live.node.connect(context.destination)
  const [rear, front] = channelsOf(await context.startRendering())
  return pack([rear, front])
}

const hall = async (seconds = 4) => {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE)
  const clap = new AudioBuffer({ length: 1, sampleRate: RATE })
  clap.getChannelData(0)[0] = 1
  const source = new AudioBufferSourceNode(context, { buffer: clap })
  const room = new Hall(context, context.destination)
  room.open = true
  source.connect(room.input)
  source.start()
  return pack(channelsOf(await context.startRendering()))
}

const seam = async (file: string, seconds: number) => {
  const context = new OfflineAudioContext(2, RATE * 6, RATE)
  const reel = await new Shelf(context, load, false).reel(file, seconds)
  if (!reel) throw new Error(file)
  const source = new AudioBufferSourceNode(context, { buffer: reel.buffer, loop: true, loopStart: reel.start, loopEnd: reel.end })
  source.connect(context.destination)
  source.start(0, reel.end - 3)
  return pack(channelsOf(await context.startRendering()))
}

type Cue = [number, () => void]

const drive = async (biomes: BiomeId[], surface: Surface[], seconds: number, setup: { music?: number; effects?: number; tunnel?: number } = {}) => {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE)
  const events = new Events()
  const camera = new PerspectiveCamera()
  const audio = new GameAudio({ events, camera, context })
  audio.tunnel = setup.tunnel ?? 0
  audio.setVolume('music', setup.music ?? 0.6)
  audio.setVolume('effects', setup.effects ?? 0.8)
  const car = new PretendCar()
  const pedals = createPedals()
  const climate = createClimate(biomes[0])
  await audio.unlock()
  const frame = { dt: TICK, time: 0 }
  const look = () => {
    const { position: p } = car.state
    camera.position.set(p.x + 1.5, p.y + 3.4, p.z + 9)
    camera.lookAt(p.x, p.y + 1, p.z)
    camera.updateMatrixWorld()
  }
  for (const id of biomes) events.emit('travel', { biome: id })
  look()
  for (let i = 0; i < 600 && audio.levels[biomes[0]] < 0.98; i++) {
    audio.update(frame, car.state, climate)
    await sleep(15)
  }
  const near = () => car.state.position.clone().add(new Vector3(0, 0, -2))
  const emit = <K extends keyof GameEvents>(name: K, ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]) => events.emit(name, ...payload)
  const cues: Cue[] = [
    [0.5, () => emit('start')],
    [3, () => (pedals.throttle = 1)],
    [11, () => (pedals.throttle = 0)],
    [12.5, () => emit('horn')],
    [13.5, () => Object.assign(pedals, { throttle: 0.6, slip: 0.8 })],
    [15, () => Object.assign(pedals, { slip: 0 })],
    [15.5, () => emit('impact', { kind: 'metal', force: 0.8, position: near() })],
    [16.3, () => emit('impact', { kind: 'wood', force: 0.5, position: near() })],
    [17, () => emit('collect', { id: 'a', found: 1, total: 12 })],
    [18, () => emit('collect', { id: 'b', found: 2, total: 12 })],
    [19, () => Object.assign(pedals, { throttle: 1, boost: true })],
    [22, () => Object.assign(pedals, { throttle: 0, boost: false, brake: 0.7 })],
    [23, () => emit('splash', { force: 0.9, position: near() })],
    [25, () => emit('panel', { request: { kind: 'about' } })],
    [27.5, () => emit('panel', { request: null })],
    [28.5, () => emit('lap', { seconds: 50, best: 50 })]
  ]
  let next = 0
  const step = (time: number) => {
    while (next < cues.length && cues[next][0] <= time) cues[next++][1]()
    car.update(TICK, pedals)
    pedals.surface = surface[Math.min(surface.length - 1, Math.floor((time / seconds) * surface.length))]
    if (biomes.length > 1) {
      const place = Math.min(0.9999, time / seconds) * (biomes.length - 1)
      const from = Math.floor(place)
      const t = Math.min(1, Math.max(0, (place - from - 0.35) / 0.3))
      for (const id of biomes) climate.weights[id] = 0
      climate.weights[biomes[from]] = 1 - t
      climate.weights[biomes[from + 1]] = t
    }
    look()
    frame.time = time
    audio.update(frame, car.state, climate)
  }
  for (let time = 0; time < seconds - 0.01; time += TICK)
    void context.suspend(time).then(() => {
      step(time)
      return context.resume()
    })
  const buffer = await context.startRendering()
  audio.dispose()
  return pack(channelsOf(buffer))
}

const calm = (biome: BiomeId) => drive([biome], ['asphalt'], 3)

const crossing = async (path: BiomeId[], seconds: number) => {
  const events = new Events()
  const camera = new PerspectiveCamera()
  const audio = new GameAudio({ events, camera })
  const car = new PretendCar()
  const pedals = createPedals()
  const climate = createClimate(path[0])
  const frame = { dt: 1 / 60, time: 0 }
  const log: number[][] = []
  let before = performance.now()
  const run = async (length: number, each: (t: number) => void) => {
    const start = performance.now()
    let shown = 0
    while (performance.now() - start < length * 1000) {
      const now = performance.now()
      frame.dt = Math.min(0.1, (now - before) / 1000)
      before = now
      each((now - start) / (length * 1000))
      car.update(frame.dt, pedals)
      audio.update(frame, car.state, climate)
      if (now - shown > 150) {
        shown = now
        log.push(path.map((id) => Math.round(audio.levels[id] * 100) / 100))
      }
      await sleep(12)
    }
  }
  events.emit('start')
  await run(4, () => {})
  for (let i = 1; i < path.length; i++)
    await run(seconds, (t) => {
      for (const id of path) climate.weights[id] = 0
      climate.weights[path[i - 1]] = 1 - Math.min(1, t * 1.6)
      climate.weights[path[i]] += Math.min(1, t * 1.6)
    })
  audio.dispose()
  const power = log.slice(20).map((row) => Math.sqrt(row.reduce((sum, v) => sum + v * v, 0)))
  return { lowest: Math.min(...power), highest: Math.max(...power), log: log.map((row) => row.join('/')).join(' ') }
}

const files = async () => {
  const context = new OfflineAudioContext(2, 128, RATE)
  const shelf = new Shelf(context, load, false)
  await shelf.sprites()
  const late: Record<string, number> = {}
  for (const name of ['metal', 'collect'] as const) late[name] = (shelf.clips.get(name)?.late ?? 9) * 1000
  return { clips: shelf.clips.size, lateMs: late, rate: context.sampleRate }
}

export const checks = { engine, hall, seam, drive, calm, crossing, files, music: Object.entries(bank.music), air: Object.entries(bank.air) }
