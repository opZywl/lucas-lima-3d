import type { Reel, Shelf } from './shelf.ts'

const REST = 25
const RETRY = 12000

export interface LoopOptions {
  file: string
  seconds: number
  out: AudioNode
  ease: number
  begin: number
}

export class Loop {
  level = 0
  #context: BaseAudioContext
  #shelf: Shelf
  #options: LoopOptions
  #gain: GainNode
  #source: AudioBufferSourceNode | null = null
  #reel: Reel | null = null
  #wanted = false
  #retry = 0
  #power = 0
  #heard = 0
  #sent = 0
  #at: number
  #since = 0
  #idle = 0

  constructor(context: BaseAudioContext, shelf: Shelf, options: LoopOptions) {
    this.#context = context
    this.#shelf = shelf
    this.#options = options
    this.#at = options.begin
    this.#gain = context.createGain()
    this.#gain.gain.value = 0
    this.#gain.connect(options.out)
  }

  get ready() {
    return this.#reel !== null
  }

  prepare() {
    this.#idle = 0
    if (this.#wanted || (this.#retry > 0 && performance.now() < this.#retry)) return
    this.#wanted = true
    void this.#fetch()
  }

  update(target: number, dt: number) {
    if (target > 0) this.prepare()
    if (!this.#reel) return
    const now = this.#context.currentTime
    this.#power += (target * target - this.#power) * (1 - Math.exp(-dt / this.#options.ease))
    if (target === 0 && this.#power < 1e-5) this.#power = 0
    this.level = Math.sqrt(this.#power)
    if (Math.abs(this.level - this.#sent) > 0.002 || (this.level === 0 && this.#sent > 0)) {
      this.#gain.gain.setTargetAtTime(this.level, now, 0.03)
      this.#sent = this.level
    }
    if (this.level > 0) {
      this.#heard = now
      if (!this.#source) this.#start(now)
    } else if (this.#source && now - this.#heard > 0.4) this.#stop(now)
    if (this.#source) this.#idle = 0
    else if ((this.#idle += dt) > REST) this.#release()
  }

  dispose() {
    if (this.#source) this.#stop(this.#context.currentTime)
    this.#release()
    this.#gain.disconnect()
  }

  async #fetch() {
    const { file, seconds } = this.#options
    const reel = await this.#shelf.reel(file, seconds)
    if (reel && this.#wanted) this.#reel = reel
    if (reel) return
    this.#wanted = false
    this.#retry = performance.now() + RETRY
  }

  #start(now: number) {
    const { buffer, start, end } = this.#reel!
    const source = this.#context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.loopStart = start
    source.loopEnd = end
    source.connect(this.#gain)
    source.start(now, start + this.#at)
    this.#source = source
    this.#since = now
  }

  #stop(now: number) {
    const { start, end } = this.#reel!
    this.#at = (this.#at + now - this.#since) % (end - start)
    this.#source!.stop()
    this.#source!.disconnect()
    this.#source = null
  }

  #release() {
    this.#reel = null
    this.#wanted = false
    this.#shelf.drop(this.#options.file)
  }
}
