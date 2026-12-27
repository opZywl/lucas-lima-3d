import bank from './bank.json' with { type: 'json' }
import { lateness, weld } from './weld.ts'

export type Load = (file: string) => Promise<ArrayBuffer>
export type ClipName = keyof typeof bank.clips.world.clips | keyof typeof bank.clips.signal.clips

export interface Sheet {
  file: string
  mark: number
  clips: Record<string, number[][]>
}

export interface Reel {
  buffer: AudioBuffer
  start: number
  end: number
}

export interface Clip {
  buffer: AudioBuffer
  takes: number[][]
  late: number
  last: number
}

export class Shelf {
  clips = new Map<ClipName, Clip>()
  #context: BaseAudioContext
  #load: Load
  #thrifty: boolean
  #reels = new Map<string, Promise<Reel | null>>()

  constructor(context: BaseAudioContext, load: Load, thrifty: boolean) {
    this.#context = context
    this.#load = load
    this.#thrifty = thrifty
  }

  reel(file: string, seconds: number) {
    const known = this.#reels.get(file)
    if (known) return known
    const job = this.#decode(file, this.#thrifty).then(
      (buffer): Reel => ({ buffer, ...weld(this.#channels(buffer), buffer.sampleRate, bank.lead, seconds) }),
      (error) => this.#failed(file, error)
    )
    this.#reels.set(file, job)
    return job
  }

  drop(file: string) {
    this.#reels.delete(file)
  }

  async sprites() {
    await Promise.all([this.sheet(bank.clips.signal), this.sheet(bank.clips.world)])
  }

  async sheet(sheet: Sheet) {
    try {
      const buffer = await this.#decode(sheet.file, false)
      const late = lateness(buffer.getChannelData(0), buffer.sampleRate, sheet.mark)
      for (const [name, takes] of Object.entries(sheet.clips)) this.clips.set(name as ClipName, { buffer, takes, late, last: -1 })
    } catch (error) {
      this.#failed(sheet.file, error)
    }
  }

  #failed(file: string, error: unknown) {
    console.warn(`[audio] ${file}: ${error instanceof Error ? error.message : error}`)
    this.#reels.delete(file)
    return null
  }

  #channels(buffer: AudioBuffer) {
    return Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  }

  async #decode(file: string, thrifty: boolean) {
    const data = await this.#load(file)
    if (!thrifty || this.#context.sampleRate <= 32000) return this.#context.decodeAudioData(data)
    const spare = data.slice(0)
    try {
      return await new OfflineAudioContext(2, 128, 32000).decodeAudioData(data)
    } catch {
      return this.#context.decodeAudioData(spare)
    }
  }
}
