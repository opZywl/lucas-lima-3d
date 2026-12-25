import type { Lang, Tier } from '../types'
import { readStore, writeStore } from './storage'

export type CameraDistance = 'near' | 'normal' | 'far'
export type Motion = 'auto' | 'full' | 'reduced'

export interface Settings {
  lang: Lang
  music: number
  effects: number
  muted: boolean
  quality: 'auto' | Tier
  camera: CameraDistance
  motion: Motion
}

type Handler = (settings: Readonly<Settings>, changed: keyof Settings) => void

const choices = {
  lang: ['en', 'pt'],
  quality: ['auto', 'low', 'medium', 'high', 'ultra'],
  camera: ['near', 'normal', 'far'],
  motion: ['auto', 'full', 'reduced']
} as const

const level = (value: unknown, fallback: number) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback)

export class SettingsStore {
  readonly values: Settings
  #handlers = new Set<Handler>()
  #calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(lang: Lang) {
    const saved = readStore<Record<string, unknown>>('settings') ?? {}
    const pick = <K extends keyof typeof choices>(name: K, fallback: (typeof choices)[K][number]) => ((choices[name] as readonly unknown[]).includes(saved[name]) ? (saved[name] as (typeof choices)[K][number]) : fallback)
    this.values = {
      lang,
      music: level(saved.music, 0.6),
      effects: level(saved.effects, 0.8),
      muted: saved.muted === true,
      quality: pick('quality', 'auto'),
      camera: pick('camera', 'normal'),
      motion: pick('motion', 'auto')
    }
    this.#calm.addEventListener('change', () => {
      if (this.values.motion === 'auto') this.#tell('motion')
    })
  }

  get reduced() {
    return this.values.motion === 'reduced' || (this.values.motion === 'auto' && this.#calm.matches)
  }

  set<K extends keyof Settings>(name: K, value: Settings[K]) {
    if (this.values[name] === value) return
    this.values[name] = value
    writeStore('settings', this.values)
    this.#tell(name)
  }

  on(handler: Handler) {
    this.#handlers.add(handler)
    return () => {
      this.#handlers.delete(handler)
    }
  }

  #tell(name: keyof Settings) {
    for (const handler of this.#handlers) handler(this.values, name)
  }
}
