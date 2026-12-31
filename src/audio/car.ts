import type { CarState, Climate, WheelState } from '../types.ts'
import { Footing } from './footing.ts'
import { createLive, type Live } from './live.ts'
import { createPlace, move } from './place.ts'
import { DIALS, type Dial, STEMS } from './synth/car.ts'
import { FEEL } from './synth/feel.ts'

const REDLINE = 6500
const IDLE = 780
const LEVELS = { rear: 0.3, front: 0.28, road: 0.32, wind: 0.3 }
const CLOSE = 11
const PARKED = { rpm: IDLE / REDLINE, load: 0, throttle: 0, boost: false, gear: 1, reverse: false, speed: 0, submerged: 0, wheels: [] as WheelState[] }

const at = Object.fromEntries(DIALS.map((name, index) => [name, index])) as Record<Dial, number>
const feelAt = FEEL.map((name) => at[name])

export class CarVoice {
  running = false
  resting = false
  carried = false
  footing = new Footing()
  front: PannerNode
  #rear: PannerNode
  #road: PannerNode
  #bath: BiquadFilterNode
  #split: ChannelSplitterNode
  #live: Live | null = null
  #gone = false
  #context: BaseAudioContext
  #soaked = 0

  constructor(context: BaseAudioContext, out: AudioNode) {
    this.#context = context
    this.#bath = context.createBiquadFilter()
    this.#bath.type = 'lowpass'
    this.#bath.frequency.value = 20000
    this.#bath.connect(out)
    this.#split = context.createChannelSplitter(STEMS)
    this.#rear = createPlace(context, CLOSE, this.#bath)
    this.front = createPlace(context, CLOSE, this.#bath)
    this.#road = createPlace(context, CLOSE, this.#bath)
    this.#stem(0, LEVELS.rear, this.#rear)
    this.#stem(1, LEVELS.front, this.front)
    this.#stem(2, LEVELS.road, this.#road)
    const pair = context.createChannelMerger(2)
    const wind = context.createGain()
    wind.gain.value = LEVELS.wind
    this.#split.connect(pair, 3, 0)
    this.#split.connect(pair, 4, 1)
    pair.connect(wind).connect(out)
  }

  async load() {
    const live = await createLive(this.#context)
    if (this.#gone) return live.stop()
    live.node.connect(this.#split)
    this.#live = live
  }

  update(car: CarState, climate: Climate) {
    const { position: p, forward: f } = car
    move(this.#rear, p.x - f.x * 1.9, p.y - f.y * 1.9, p.z - f.z * 1.9)
    move(this.front, p.x + f.x * 1.6, p.y + 0.5 + f.y * 1.6, p.z + f.z * 1.6)
    move(this.#road, p.x, p.y - 0.4, p.z)
    const soaked = car.submerged > 0.75 ? 1 : 0
    if (soaked !== this.#soaked) {
      this.#soaked = soaked
      this.#bath.frequency.setTargetAtTime(soaked ? 620 : 20000, this.#context.currentTime, 0.12)
    }
    const live = this.#live
    if (!live) return
    const { footing } = this
    const { rpm, load, throttle, boost, gear, reverse } = this.resting ? PARKED : car
    footing.read(this.resting ? PARKED : car, climate, this.carried)
    live.set(at.rpm, Math.min(7200, Math.max(IDLE * 0.9, rpm > 2 ? rpm : rpm * REDLINE)))
    live.set(at.load, load)
    live.set(at.throttle, throttle)
    live.set(at.boost, boost ? 1 : 0)
    live.set(at.gear, reverse ? -1 : gear)
    live.set(at.power, this.running ? 1 : 0)
    live.set(at.speed, footing.speed)
    live.set(at.spin, footing.spin)
    live.set(at.squeal, footing.squeal)
    live.set(at.scrape, footing.scrape)
    live.set(at.wind, footing.wind)
    for (let i = 0; i < FEEL.length; i++) live.set(feelAt[i], footing.feel[FEEL[i]])
  }

  dispose() {
    this.#gone = true
    this.#live?.stop()
    this.#live = null
    this.#bath.disconnect()
  }

  #stem(channel: number, level: number, out: AudioNode) {
    const gain = this.#context.createGain()
    gain.gain.value = level
    this.#split.connect(gain, channel)
    gain.connect(out)
  }
}
