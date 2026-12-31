import { Hall } from './hall.ts'

export type Channel = 'music' | 'effects'

const OPEN_TONE = 19000
const DEEP_TONE = 2300
const LEVELS = { music: 1, air: 0.5, scene: 1, signal: 1 }
const USUAL = { music: 0.6, effects: 0.8 }
const LOUDEST = 1.6
const ASIDE = 0.8

const curve = (value: number) => Math.min(1, Math.max(0, value)) ** 2

export class Mixer {
  music: GainNode
  air: GainNode
  scene: GainNode
  stage: GainNode
  signal: GainNode
  #context: BaseAudioContext
  #musicTone: BiquadFilterNode
  #sceneTone: BiquadFilterNode
  #musicDuck: GainNode
  #sceneDuck: GainNode
  #musicVolume: GainNode
  #effectsVolume: GainNode
  #signalVolume: GainNode
  #send: GainNode
  #hall: Hall | null = null
  #master: GainNode
  #limiter: DynamicsCompressorNode
  #wet = 0
  #open = false
  #calm = 0
  #told = 0
  #given = 0
  #heard = 1
  #monitor: AnalyserNode | null = null

  constructor(context: BaseAudioContext) {
    this.#context = context
    const gain = (value: number, out: AudioNode) => {
      const node = context.createGain()
      node.gain.value = value
      node.connect(out)
      return node
    }
    const tone = (out: AudioNode) => {
      const node = context.createBiquadFilter()
      node.type = 'lowpass'
      node.frequency.value = OPEN_TONE
      node.Q.value = 0.5
      node.connect(out)
      return node
    }
    this.#limiter = context.createDynamicsCompressor()
    this.#limiter.threshold.value = -8
    this.#limiter.knee.value = 8
    this.#limiter.ratio.value = 16
    this.#limiter.attack.value = 0.003
    this.#limiter.release.value = 0.2
    this.#limiter.connect(context.destination)
    this.#master = gain(1, this.#limiter)
    this.#musicVolume = gain(curve(USUAL.music), this.#master)
    this.#effectsVolume = gain(curve(USUAL.effects), this.#master)
    this.#signalVolume = gain(curve(USUAL.effects), this.#master)
    this.#musicDuck = gain(1, this.#musicVolume)
    this.#sceneDuck = gain(1, this.#effectsVolume)
    this.#musicTone = tone(this.#musicDuck)
    this.#sceneTone = tone(this.#sceneDuck)
    this.music = gain(LEVELS.music, this.#musicTone)
    this.scene = gain(LEVELS.scene, this.#sceneTone)
    this.stage = gain(LEVELS.scene, this.#sceneTone)
    const clean = context.createBiquadFilter()
    clean.type = 'highpass'
    clean.frequency.value = 80
    clean.connect(this.#sceneTone)
    this.air = gain(LEVELS.air, clean)
    this.signal = gain(LEVELS.signal, this.#signalVolume)
    this.#send = context.createGain()
    this.#send.gain.value = 0
    this.scene.connect(this.#send)
  }

  get monitor() {
    if (!this.#monitor) this.#limiter.connect((this.#monitor = this.#context.createAnalyser()))
    return this.#monitor
  }

  setVolume(channel: Channel, value: number) {
    if (channel === 'music') {
      this.#glide(this.#musicVolume.gain, curve(value), 0.03)
      return this.#glide(this.stage.gain, LEVELS.scene * Math.min(LOUDEST, curve(value) / curve(USUAL.music)), 0.03)
    }
    this.#glide(this.#effectsVolume.gain, curve(value), 0.03)
    this.#glide(this.#signalVolume.gain, curve(value), 0.03)
    this.#heard = Math.min(1, value / USUAL.effects)
    this.#lay(0.1)
  }

  mute(value: boolean) {
    this.#glide(this.#master.gain, value ? 0 : 1, value ? 0.025 : 0.08)
  }

  duck(open: boolean) {
    this.#open = open
    this.#glide(this.#sceneDuck.gain, open ? 0.16 : 1, open ? 0.12 : 0.35)
    this.#glide(this.#sceneTone.frequency, open ? 700 : OPEN_TONE, open ? 0.12 : 0.3)
    this.#lay(open ? 0.12 : 0.32)
  }

  hush(amount: number) {
    if (Math.abs(amount - this.#calm) < 0.01 && (amount > 0 || this.#calm === 0)) return
    this.#calm = amount
    this.#lay(0.15)
  }

  heed(amount: number) {
    if (Math.abs(amount - this.#told) < 0.01) return
    const rising = amount > this.#told
    this.#told = amount
    this.#lay(rising ? 0.12 : 0.6)
  }

  defer(amount: number) {
    if (Math.abs(amount - this.#given) < 0.01 && (amount > 0 || this.#given === 0)) return
    this.#given = amount
    this.#lay(0.7)
  }

  prepareTunnel() {
    if (this.#hall) return
    this.#hall = new Hall(this.#context, this.#sceneTone)
    this.#send.connect(this.#hall.input)
  }

  tunnel(amount: number) {
    if (Math.abs(amount - this.#wet) < 0.01 && (amount > 0 || this.#wet === 0)) return
    if (amount > 0) this.prepareTunnel()
    if (this.#hall) this.#hall.open = amount > 0
    this.#wet = amount
    this.#glide(this.#send.gain, amount * 0.5, 0.1)
  }

  dispose() {
    this.#limiter.disconnect()
    this.#master.disconnect()
  }

  #lay(time: number) {
    const calm = this.#calm
    this.#glide(this.#musicDuck.gain, (this.#open ? 0.5 : 1) * (1 - 0.42 * calm) * (1 - 0.38 * this.#told) * (1 - ASIDE * this.#given * this.#heard), time)
    this.#glide(this.#musicTone.frequency, this.#open ? 1100 : OPEN_TONE * (DEEP_TONE / OPEN_TONE) ** calm, time)
    this.#glide(this.air.gain, LEVELS.air * (1 - 0.25 * calm), time)
  }

  #glide(param: AudioParam, value: number, time: number) {
    param.setTargetAtTime(value, this.#context.currentTime, time)
  }
}
