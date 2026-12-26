export type SoundName = 'boom' | 'hiss' | 'clang' | 'boing'

export const LASTS: Record<SoundName, number> = { boom: 1.7, hiss: 0.5, clang: 1.3, boing: 0.95 }
export const TAKES: Record<SoundName, number> = { boom: 2, hiss: 1, clang: 1, boing: 1 }

const LEAD = 0.1
const GAP = 0.12
const LOUD = 0.12
const FILE = 'assets/blast/sounds.m4a'

export interface Slot {
  name: SoundName
  take: number
  start: number
  last: number
}

export const sheet = () => {
  const slots: Slot[] = []
  let at = LEAD
  for (const name of Object.keys(LASTS) as SoundName[])
    for (let take = 0; take < TAKES[name]; take++) {
      slots.push({ name, take, start: at, last: LASTS[name] })
      at += LASTS[name] + GAP
    }
  return { slots, seconds: at }
}

export const latenessOf = (wave: Float32Array, rate: number) => {
  const until = Math.min(wave.length, Math.round((LEAD + 0.4) * rate))
  for (let i = 0; i < until; i++) if (Math.abs(wave[i]) > LOUD) return Math.max(0, i / rate - LEAD)
  return 0
}

export interface Heard {
  x: number
  y: number
  z: number
}

export class Sounds {
  readonly #outlet: () => AudioNode | null | undefined
  readonly #slots = sheet().slots
  #buffer: AudioBuffer | null = null
  #late = 0
  #asked = false

  constructor(outlet: () => AudioNode | null | undefined) {
    this.#outlet = outlet
  }

  get ready() {
    return !!this.#buffer
  }

  prepare() {
    if (this.#asked) return
    const out = this.#outlet()
    if (!out) return
    this.#asked = true
    void this.#load(out.context)
  }

  async #load(context: BaseAudioContext) {
    try {
      const reply = await fetch(import.meta.env.BASE_URL + FILE)
      if (!reply.ok) return
      const buffer = await context.decodeAudioData(await reply.arrayBuffer())
      this.#late = latenessOf(buffer.getChannelData(0), buffer.sampleRate)
      this.#buffer = buffer
    } catch (error) {
      console.warn(`[blast] ${error}`)
    }
  }

  play(name: SoundName, at: Heard, { volume = 1, rate = 1, near = 12 } = {}) {
    const out = this.#outlet()
    if (!out || !this.#buffer || out.context.state !== 'running') return false
    const { context } = out
    const takes = this.#slots.filter((slot) => slot.name === name)
    const { start, last } = takes[Math.floor(Math.random() * takes.length)]
    const source = context.createBufferSource()
    source.buffer = this.#buffer
    source.playbackRate.value = rate
    const gain = context.createGain()
    gain.gain.value = volume
    const place = context.createPanner()
    place.panningModel = 'equalpower'
    place.distanceModel = 'inverse'
    place.refDistance = near
    place.maxDistance = 900
    place.positionX.value = at.x
    place.positionY.value = at.y
    place.positionZ.value = at.z
    source.connect(gain).connect(place).connect(out)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      place.disconnect()
    }
    source.start(0, start + this.#late, last)
    return true
  }
}
