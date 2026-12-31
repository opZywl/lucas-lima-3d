import { rest } from '../core/rest.ts'
import { burnt } from './embers.ts'
import { blown } from './gusts.ts'
import { createPlace, move, WALL, type Place } from './place.ts'
import type { Scene } from './scenes/drops.ts'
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
  make: (region?: string) => Promise<Scene>
  loud: number
  bright: number
  carry: number
  near: number
  sides: readonly number[]
  gap?: readonly [number, number]
  sung?: boolean
}

interface Flow {
  stream: Stream
  key: string
  region?: string
  heart: Place['at']
  at: Place['at']
  radius: number
  due: number
  last: number
}

interface Sound {
  bed: AudioBuffer
  asides: AudioBuffer[]
}

const alone = (make: () => Promise<Scene['bed']>) => async () => ({ bed: await make() })
const scene = (kind: 'river' | 'waves' | 'cafe' | 'crowd' | 'music') => async (region?: string) => (await import('./scenes.ts'))[kind](region)

const STREAMS: Record<string, Stream> = {
  waterfall: { make: alone(poured), loud: 0.5, bright: 9000, carry: 5, near: 0.4, sides: [0] },
  wind: { make: alone(blown), loud: 0.26, bright: 16000, carry: 1, near: 1, sides: [-0.4, 0.4] },
  fire: { make: alone(burnt), loud: 1.3, bright: 14000, carry: 1.8, near: 0.22, sides: [-0.07, 0.07] },
  river: { make: scene('river'), loud: 0.5, bright: 9000, carry: 1.6, near: 0.3, sides: [0] },
  waves: { make: scene('waves'), loud: 0.42, bright: 8000, carry: 1.5, near: 0.3, sides: [0], gap: [6, 11] },
  cafe: { make: scene('cafe'), loud: 0.75, bright: 12000, carry: 1.6, near: 0.25, sides: [0], gap: [2.2, 7] },
  crowd: { make: scene('crowd'), loud: 0.42, bright: 9000, carry: 1.7, near: 0.3, sides: [0], gap: [9, 24] },
  music: { make: scene('music'), loud: 0.5, bright: 10000, carry: 1.6, near: 0.3, sides: [0], sung: true }
}

const flowsOf = (places: Place[]): Flow[] =>
  places.flatMap(({ at, kind, region, radius = GRAND }) => {
    const stream = STREAMS[String(kind)]
    const key = stream?.sung ? `${kind} ${region}` : String(kind)
    return stream ? stream.sides.map((side) => ({ stream, key, region, heart: at, radius, at: [at[0] + side * radius, at[1], at[2]] as const, due: 0, last: -1 })) : []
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

  flow(loop: AudioBuffer, level: number, tone: number, turn: number, exact = false) {
    const { currentTime: now } = this.#context
    if (!this.#source) {
      this.#source = this.#context.createBufferSource()
      this.#source.buffer = loop
      this.#source.loop = true
      this.#source.playbackRate.value = exact ? 1 : 0.94 + 0.12 * turn
      this.#source.connect(this.#tone)
      this.#source.start(now, exact ? 0 : turn * loop.duration)
      this.#tone.frequency.setValueAtTime(tone, now)
    }
    this.#tone.frequency.setTargetAtTime(tone, now, EASE)
    this.#gain.gain.setTargetAtTime(level, now, EASE)
  }

  say(sound: AudioBuffer, rate: number) {
    const source = this.#context.createBufferSource()
    source.buffer = sound
    source.playbackRate.value = rate
    source.connect(this.#tone)
    source.start()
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
  tune = 0
  #context: BaseAudioContext
  #out: AudioNode
  #stage: AudioNode
  #flows: Flow[]
  #curtains: (Curtain | null)[]
  #sounds = new Map<string, Sound | null>()
  #dice = new Dice(Math.random() * 1e9)
  #since = LOOK

  constructor(context: BaseAudioContext, out: AudioNode, places: Place[] = [], stage = out) {
    this.#context = context
    this.#out = out
    this.#stage = stage
    this.#flows = flowsOf(places)
    for (const flow of this.#flows) flow.due = this.#wait(flow.stream, 0)
    this.#curtains = this.#flows.map(() => null)
  }

  update({ x, y, z }: Point, dt: number, tunnel = 0, still = false) {
    this.#since += dt
    if (this.#since < LOOK) return
    const passed = this.#since
    this.#since = 0
    this.tune = 0
    for (let i = 0; i < this.#flows.length; i++) {
      const flow = this.#flows[i]
      const { stream, heart, at, radius } = flow
      const away = Math.hypot(heart[0] - x, heart[1] - y, heart[2] - z)
      const left = 1 - away / (radius * stream.carry)
      if (left <= 0) {
        this.#curtains[i]?.stop()
        continue
      }
      const sound = this.#sounds.get(flow.key)
      if (!sound) {
        void this.#record(flow)
        continue
      }
      const curtain = (this.#curtains[i] ??= new Curtain(this.#context, stream.sung ? this.#stage : this.#out, at, radius * stream.near))
      const reach = Math.min(1, left * 2.5) * (1 - WALL.level * tunnel)
      curtain.flow(sound.bed, stream.loud * (radius / GRAND) ** 0.25 * reach, (stream.bright / (1 + (away / (radius * 1.6)) ** 1.3)) * (1 - WALL.tone * tunnel), (i * 0.37) % 1, stream.sung)
      if (stream.sung) this.tune = Math.max(this.tune, reach)
      if (still || !sound.asides.length || (flow.due -= passed) > 0) continue
      flow.due = this.#wait(stream)
      flow.last = (flow.last + 1 + Math.floor(this.#dice.unit() * (sound.asides.length - 1))) % sound.asides.length
      curtain.say(sound.asides[flow.last], 0.95 + 0.1 * this.#dice.unit())
    }
  }

  dispose() {
    for (const curtain of this.#curtains) curtain?.dispose()
    this.#curtains.fill(null)
    this.#flows = []
  }

  #wait({ gap = [0, 0] }: Stream, least = gap[0]) {
    return least + (gap[1] - least) * this.#dice.unit()
  }

  async #record({ stream, key, region }: Flow) {
    if (this.#sounds.has(key)) return
    this.#sounds.set(key, null)
    try {
      const { bed, asides = [] } = await stream.make(region)
      if (this.#flows.length) this.#sounds.set(key, { bed: this.#press(bed), asides: asides.map((data) => this.#press(data)) })
    } catch (error) {
      console.warn(`[audio] ${error}`)
    }
  }

  #press(data: Scene['bed']) {
    const pressed = this.#context.createBuffer(1, data.length, RATE)
    pressed.copyToChannel(data, 0)
    return pressed
  }
}
