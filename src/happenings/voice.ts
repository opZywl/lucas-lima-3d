import bank from '../audio/bank.json'
import type { ClipName, PlayOptions } from '../audio/audio'
import type { World } from '../world/world'

const KNOWN = new Set([...Object.keys(bank.clips.world.clips), ...Object.keys(bank.clips.signal.clips)])

interface Wish {
  names: string[]
  volume: number
  rate: number
}

const WISHES = {
  pop: { names: ['pop', 'tick'], volume: 0.9, rate: 1 },
  bell: { names: ['bell', 'gate'], volume: 1, rate: 0.62 },
  beep: { names: ['beep', 'tick'], volume: 0.8, rate: 1.4 },
  count: { names: ['tick'], volume: 0.7, rate: 0.9 },
  start: { names: ['happening', 'lapStart'], volume: 0.75, rate: 1 },
  won: { names: ['won', 'lapBest'], volume: 0.9, rate: 1 },
  lost: { names: ['lost', 'close'], volume: 0.8, rate: 0.55 },
  gift: { names: ['gift'], volume: 0.8, rate: 1.1 },
  star: { names: ['star', 'collect'], volume: 0.75, rate: 1 },
  thud: { names: ['thud', 'thump'], volume: 0.9, rate: 0.75 },
  whoosh: { names: ['whoosh', 'leap'], volume: 0.5, rate: 0.7 },
  thunder: { names: ['thunder', 'thump'], volume: 1, rate: 0.42 },
  zap: { names: ['zap', 'glass'], volume: 0.8, rate: 0.7 },
  burst: { names: ['firework', 'thump'], volume: 0.7, rate: 1.5 },
  crackle: { names: ['crackle', 'glass'], volume: 0.35, rate: 1.7 },
  note: { names: ['note', 'checkpoint'], volume: 0.6, rate: 1 },
  smash: { names: ['smash', 'wood'], volume: 0.9, rate: 1.1 },
  dig: { names: ['dig', 'sand'], volume: 0.9, rate: 0.9 },
  roll: { names: ['roll', 'stone'], volume: 0.7, rate: 0.5 },
  bleat: { names: ['sheep', 'soft'], volume: 0.7, rate: 1.4 }
} satisfies Record<string, Wish>

export type SoundName = keyof typeof WISHES

export const semitone = (steps: number) => 2 ** (steps / 12)

export class Voice {
  #world: World

  constructor(world: World) {
    this.#world = world
  }

  say(name: SoundName, options: PlayOptions = {}) {
    const wish = WISHES[name]
    const clip = wish.names.find((item) => KNOWN.has(item))
    if (!clip) return
    this.#world.audio.play(clip as ClipName, { ...options, volume: (options.volume ?? 1) * wish.volume, rate: (options.rate ?? 1) * (clip === wish.names[0] ? 1 : wish.rate) })
  }
}
