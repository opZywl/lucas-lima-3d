import { rest } from '../core/rest.ts'
import { burnt } from './embers.ts'
import { blown } from './gusts.ts'
import { createPlace, move, WALL, type Place } from './place.ts'
import { clamp, Dice, TAU, wave } from './synth/parts.ts'
import type { Point } from './voices.ts'

const RATE = 24000
const SECONDS = 6
const WARM = 9600
const SLICE = 12000
const DROPS = 66
const GRAND = 60
const EASE = 0.18
const LOOK = 0.2

export const poured = async () => {
  const count = RATE * SECONDS
  const dice = new Dice(11)
  const white = new Float32Array(count)
  const out = new Float32Array(count)
  dice.fill(white, count)
  const pole = (hz: number) => 1 - Math.exp((-TAU * hz) / RATE)
  const [deep, low, high, fine] = [pole(110), pole(210), pole(950), pole(2300)]
  const [slow, quick] = [pole(5), pole(22)]
  const [heave, chop] = [slow, quick].map((step) => 1 / Math.sqrt(step / (2 - step) / 3))
  let [a, b, c, d, e, f, g] = [0, 0, 0, 0, 0, 0, 0]
  for (let i = -WARM; i < count; i++) {
    const x = white[(i + count) % count]
    const y = white[(i + count + count / 3) % count]
    a += (x - a) * deep
    b += (x - b) * low
    c += (x - c) * high
    d += (c - d) * fine
    e += (x - e) * fine
    f += (y - f) * slow
    g += (y - g) * quick
    if (i < 0) continue
    const churn = clamp(1 + 0.2 * f * heave + 0.22 * g * chop, 0.35, 2)
    out[i] = a * 1.1 + (d - b) * 1.25 * churn + (x - e) * 0.012 * churn
    if (i % SLICE) continue
    const pause = rest()
    if (pause) await pause
  }
  for (let k = 0; k < DROPS * SECONDS; k++) {
    const from = Math.floor(dice.unit() * count)
    const long = Math.floor(RATE * (0.012 + 0.03 * dice.unit()))
    const pitch = (360 + 1300 * dice.unit() ** 1.6) / RATE
    const loud = 0.05 + 0.42 * dice.unit() ** 4
    for (let i = 0; i < long; i++) out[(from + i) % count] += wave(pitch * i * (1 + (0.25 * i) / long)) * loud * (1 - i / long) ** 2 * Math.min(1, i / 24)
    if (k % 40) continue
    const pause = rest()
    if (pause) await pause
  }
  return out
}

interface Stream {
  make: () => Promise<Float32Array<ArrayBuffer>>
  loud: number
  bright: number
  carry: number
  near: number
  sides: readonly number[]
}

interface Flow {
  stream: Stream
  heart: Place['at']
  at: Place['at']
  radius: number
}

const STREAMS: Record<string, Stream> = {
  waterfall: { make: poured, loud: 0.5, bright: 9000, carry: 5, near: 0.4, sides: [0] },
  wind: { make: blown, loud: 0.26, bright: 16000, carry: 1, near: 1, sides: [-0.4, 0.4] },
  fire: { make: burnt, loud: 1.3, bright: 14000, carry: 1.8, near: 0.22, sides: [-0.07, 0.07] }
}

const flowsOf = (places: Place[]): Flow[] =>
  places.flatMap(({ at, kind, radius = GRAND }) => {
    const stream = STREAMS[String(kind)]
    return stream ? stream.sides.map((side) => ({ stream, heart: at, radius, at: [at[0] + side * radius, at[1], at[2]] as const })) : []
  })

class Curtain {
  #context: BaseAudioContext
  #tone: BiquadFilterNode
  #gain: GainNode
  #place: PannerNode
  #source: AudioBufferSourceNode | null = null

  constructor(context: BaseAudioContext, out: AudioNode, [x, y, z]: Place['at'], near: number) {
    this.#context = context
    this.#place = createPlace(context, near, out)
    move(this.#place, x, y, z)
    this.#gain = context.createGain()
    this.#gain.gain.value = 0
    this.#gain.connect(this.#place)
    this.#tone = context.createBiquadFilter()
    this.#tone.type = 'lowpass'
    this.#tone.Q.value = 0.4
    this.#tone.connect(this.#gain)
  }

  flow(loop: AudioBuffer, level: number, tone: number, turn: number) {
    const { currentTime: now } = this.#context
    if (!this.#source) {
      this.#source = this.#context.createBufferSource()
      this.#source.buffer = loop
      this.#source.loop = true
      this.#source.playbackRate.value = 0.94 + 0.12 * turn
      this.#source.connect(this.#tone)
      this.#source.start(now, turn * loop.duration)
      this.#tone.frequency.setValueAtTime(tone, now)
    }
    this.#tone.frequency.setTargetAtTime(tone, now, EASE)
    this.#gain.gain.setTargetAtTime(level, now, EASE)
  }

  stop() {
    if (!this.#source) return
    this.#gain.gain.setTargetAtTime(0, this.#context.currentTime, EASE)
    this.#source.stop(this.#context.currentTime + EASE * 6)
    this.#source = null
  }

  dispose() {
    this.#source?.stop()
    this.#source = null
    this.#place.disconnect()
  }
}

export class Falls {
  #context: BaseAudioContext
  #out: AudioNode
  #flows: Flow[]
  #curtains: (Curtain | null)[]
  #loops = new Map<Stream, AudioBuffer | null>()
  #clock = 0

  constructor(context: BaseAudioContext, out: AudioNode, places: Place[] = []) {
    this.#context = context
    this.#out = out
    this.#flows = flowsOf(places)
    this.#curtains = this.#flows.map(() => null)
  }

  update({ x, y, z }: Point, dt: number, tunnel = 0) {
    this.#clock -= dt
    if (this.#clock > 0) return
    this.#clock = LOOK
    for (let i = 0; i < this.#flows.length; i++) {
      const { stream, heart, at, radius } = this.#flows[i]
      const away = Math.hypot(heart[0] - x, heart[1] - y, heart[2] - z)
      const left = 1 - away / (radius * stream.carry)
      if (left <= 0) {
        this.#curtains[i]?.stop()
        continue
      }
      const loop = this.#loops.get(stream)
      if (!loop) {
        void this.#record(stream)
        continue
      }
      const curtain = (this.#curtains[i] ??= new Curtain(this.#context, this.#out, at, radius * stream.near))
      const level = stream.loud * (radius / GRAND) ** 0.25 * Math.min(1, left * 2.5) * (1 - WALL.level * tunnel)
      curtain.flow(loop, level, (stream.bright / (1 + (away / (radius * 1.6)) ** 1.3)) * (1 - WALL.tone * tunnel), (i * 0.37) % 1)
    }
  }

  dispose() {
    for (const curtain of this.#curtains) curtain?.dispose()
    this.#curtains.fill(null)
    this.#flows = []
  }

  async #record(stream: Stream) {
    if (this.#loops.has(stream)) return
    this.#loops.set(stream, null)
    const data = await stream.make()
    if (!this.#flows.length) return
    const loop = this.#context.createBuffer(1, data.length, RATE)
    loop.copyToChannel(data, 0)
    this.#loops.set(stream, loop)
  }
}
