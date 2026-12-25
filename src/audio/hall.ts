import { Dice } from './synth/parts.ts'

const COMBS = [
  [0.0256, 0.0317, 0.0382, 0.0434, 0.0502, 0.0601],
  [0.0268, 0.0291, 0.0358, 0.0424, 0.0552, 0.0652]
]
const RING = 1.6
const DARK = 2600
const DAMP = -1.6
const BLUR = 0.045
const LEVEL = 0.26
const EARLY = 0.6
const SEED = 149

const blur = (context: BaseAudioContext) => {
  const { sampleRate } = context
  const count = Math.round(BLUR * sampleRate)
  const buffer = context.createBuffer(2, count, sampleRate)
  for (let side = 0; side < 2; side++) {
    const dice = new Dice(SEED + side)
    const data = buffer.getChannelData(side)
    let energy = 0
    for (let i = 0; i < count; i++) {
      const t = i / count
      data[i] = dice.noise() * Math.min(1, t * 24) * Math.exp(-2.6 * t) * Math.min(1, (1 - t) * 8)
      energy += data[i] ** 2
    }
    const level = 1 / Math.sqrt(energy)
    for (let i = 0; i < count; i++) data[i] *= level
  }
  return buffer
}

export class Hall {
  input: ConvolverNode
  #mix: ChannelMergerNode
  #out: AudioNode
  #open = false
  #context: BaseAudioContext

  constructor(context: BaseAudioContext, out: AudioNode) {
    this.#context = context
    this.#out = out
    this.input = context.createConvolver()
    this.input.normalize = false
    this.input.buffer = blur(context)
    this.#mix = context.createChannelMerger(2)
    const split = context.createChannelSplitter(2)
    this.input.connect(split)
    COMBS.forEach((lengths, side) => {
      const sum = this.#gain(LEVEL)
      const against = this.#gain(-1)
      against.connect(sum)
      lengths.forEach((seconds, index) => this.#comb(split, side, seconds).connect(index % 2 ? against : sum))
      split.connect(this.#gain(EARLY), side).connect(sum)
      sum.connect(this.#mix, 0, side)
    })
  }

  set open(value: boolean) {
    if (value === this.#open) return
    this.#open = value
    if (value) this.#mix.connect(this.#out)
    else this.#mix.disconnect()
  }

  #gain(value: number) {
    const node = this.#context.createGain()
    node.gain.value = value
    return node
  }

  #comb(from: AudioNode, side: number, seconds: number) {
    const delay = this.#context.createDelay(0.1)
    delay.delayTime.value = seconds
    const dull = this.#context.createBiquadFilter()
    dull.type = 'highshelf'
    dull.frequency.value = DARK
    dull.gain.value = DAMP
    from.connect(delay, side)
    delay.connect(dull).connect(this.#gain(10 ** ((-3 * seconds) / RING))).connect(delay)
    return delay
  }
}
