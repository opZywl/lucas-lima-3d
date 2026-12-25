import { createPlace, move } from './place.ts'
import type { Clip, ClipName, Shelf } from './shelf.ts'

export interface Point {
  x: number
  y: number
  z: number
}

export interface PlayOptions {
  position?: Point
  volume?: number
  rate?: number
  take?: number
  tone?: number
  near?: number
  through?: AudioNode
}

const SPATIAL = 14
const FLAT = 6
const CLEAR = 20000
const CARRY = 2.2

class Voice {
  source: AudioBufferSourceNode | null = null
  gain: GainNode
  tone: BiquadFilterNode
  place: PannerNode | null
  born = 0
  #context: BaseAudioContext
  #out: AudioNode

  constructor(context: BaseAudioContext, out: AudioNode, spatial: boolean) {
    this.#context = context
    this.gain = context.createGain()
    this.tone = context.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = CLEAR
    this.tone.connect(this.gain)
    this.place = spatial ? createPlace(context, 9, out) : null
    this.#out = this.place ?? out
    this.gain.connect(this.#out)
  }

  start(clip: Clip, take: number[], { position, volume = 1, rate = 1, tone = CLEAR, near = 9, through }: PlayOptions) {
    const { currentTime: now } = this.#context
    const wait = this.source ? this.#cut(now) : 0
    const source = this.#context.createBufferSource()
    source.buffer = clip.buffer
    source.playbackRate.value = rate
    source.connect(this.tone)
    this.tone.frequency.setValueAtTime(tone, now + wait)
    this.gain.gain.setValueAtTime(this.place ? volume * CARRY : volume, now + wait)
    this.gain.disconnect()
    this.gain.connect(through ?? this.#out)
    if (this.place && position) {
      this.place.refDistance = near
      move(this.place, position.x, position.y, position.z)
    }
    source.onended = () => {
      source.disconnect()
      if (this.source === source) this.source = null
    }
    source.start(now + wait, take[0] + clip.late, take[1])
    this.source = source
    this.born = now
  }

  #cut(now: number) {
    this.gain.gain.cancelScheduledValues(now)
    this.gain.gain.setTargetAtTime(0, now, 0.004)
    this.source!.stop(now + 0.02)
    return 0.022
  }
}

export class Voices {
  #context: BaseAudioContext
  #shelf: Shelf
  #scene: AudioNode
  #signal: AudioNode
  #spatial: Voice[] = []
  #flat: Voice[] = []

  constructor(context: BaseAudioContext, shelf: Shelf, scene: AudioNode, signal: AudioNode) {
    this.#context = context
    this.#shelf = shelf
    this.#scene = scene
    this.#signal = signal
  }

  play(name: ClipName, options: PlayOptions = {}) {
    const clip = this.#shelf.clips.get(name)
    if (!clip || this.#context.state === 'closed') return false
    const spatial = !!(options.position || options.through)
    const voice = this.#pick(spatial ? this.#spatial : this.#flat, spatial)
    voice.start(clip, clip.takes[this.#take(clip, options.take)], options)
    return true
  }

  dispose() {
    for (const { source, gain, place } of [...this.#spatial, ...this.#flat]) {
      source?.stop()
      gain.disconnect()
      place?.disconnect()
    }
    this.#spatial.length = this.#flat.length = 0
  }

  #take(clip: Clip, wanted?: number) {
    const { takes, last } = clip
    if (wanted !== undefined) return Math.min(wanted, takes.length - 1)
    if (takes.length < 2) return 0
    const next = Math.floor(Math.random() * (takes.length - 1))
    clip.last = next >= last && last >= 0 ? next + 1 : next
    return clip.last
  }

  #pick(pool: Voice[], spatial: boolean) {
    let oldest = pool[0]
    for (const voice of pool) {
      if (!voice.source) return voice
      if (voice.born < oldest.born) oldest = voice
    }
    if (pool.length >= (spatial ? SPATIAL : FLAT)) return oldest
    const voice = new Voice(this.#context, spatial ? this.#scene : this.#signal, spatial)
    pool.push(voice)
    return voice
  }
}
