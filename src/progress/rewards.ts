import type { Text } from '../types'
import { readStore, writeStore } from '../ui/storage.ts'
import type { Board } from './board.ts'
import type { GroupId } from './catalogue.ts'

export type Pattern = 'plain' | 'two' | 'stripes' | 'spots' | 'cow' | 'checks' | 'paper'
export type RewardKind = 'paint' | 'hat'

export interface Reward {
  id: string
  kind: RewardKind
  name: Text
  group: GroupId | 'total' | null
  need: number
  colors?: [string, string]
  pattern?: Pattern
}

const both = (en: string, pt: string): Text => ({ en, pt })

export const rewards: Reward[] = [
  { id: 'factory', kind: 'paint', name: both('FACTORY.', 'DE FÁBRICA.'), group: null, need: 0, colors: ['#fff4e4', '#8a36ff'], pattern: 'plain' },
  { id: 'tomato', kind: 'paint', name: both('TOMATO.', 'TOMATE.'), group: 'drive', need: 2, colors: ['#ff4a3d', '#fff4e6'], pattern: 'plain' },
  { id: 'lagoon', kind: 'paint', name: both('SWIMMING POOL.', 'PISCINA.'), group: 'beach', need: 2, colors: ['#27c7d9', '#fff4e6'], pattern: 'two' },
  { id: 'mint', kind: 'paint', name: both('TOOTHPASTE.', 'PASTA DE DENTE.'), group: 'winter', need: 2, colors: ['#8ff0cf', '#ffffff'], pattern: 'stripes' },
  { id: 'grape', kind: 'paint', name: both('GRAPE JUICE.', 'SUCO DE UVA.'), group: 'folio', need: 3, colors: ['#9a5cff', '#ffe9fb'], pattern: 'two' },
  { id: 'highlighter', kind: 'paint', name: both('HIGHLIGHTER.', 'MARCA-TEXTO.'), group: 'havoc', need: 4, colors: ['#dcff2e', '#2b2740'], pattern: 'stripes' },
  { id: 'ladybird', kind: 'paint', name: both('LADYBUG.', 'JOANINHA.'), group: 'peaks', need: 3, colors: ['#ff5340', '#2b2740'], pattern: 'spots' },
  { id: 'cab', kind: 'paint', name: both('TAXI.', 'TÁXI.'), group: 'explore', need: 4, colors: ['#ffc83a', '#2b2740'], pattern: 'checks' },
  { id: 'moonless', kind: 'paint', name: both('MOONLESS.', 'SEM LUA.'), group: 'dragons', need: 4, colors: ['#1c1530', '#8f7bff'], pattern: 'plain' },
  { id: 'cow', kind: 'paint', name: both('COW.', 'VACA.'), group: 'secrets', need: 2, colors: ['#fffaf2', '#3a3350'], pattern: 'cow' },
  { id: 'paper', kind: 'paint', name: both('CONFETTI.', 'CONFETE.'), group: 'total', need: 40, colors: ['#ffffff', '#ff8fc8'], pattern: 'paper' },

  { id: 'bare', kind: 'hat', name: both('NOTHING.', 'NADA.'), group: null, need: 0 },
  { id: 'cone', kind: 'hat', name: both('TRAFFIC CONE.', 'CONE DE TRÂNSITO.'), group: 'drive', need: 6 },
  { id: 'propeller', kind: 'hat', name: both('PROPELLER CAP.', 'BONÉ DE HÉLICE.'), group: 'stunts', need: 5 },
  { id: 'pot', kind: 'hat', name: both('SOUP POT.', 'PANELA.'), group: 'havoc', need: 7 },
  { id: 'scholar', kind: 'hat', name: both('GRADUATION CAP.', 'CAPELO.'), group: 'folio', need: 6 },
  { id: 'beanie', kind: 'hat', name: both('WOOL HAT.', 'GORRO DE LÃ.'), group: 'winter', need: 4 },
  { id: 'straw', kind: 'hat', name: both('STRAW HAT.', 'CHAPÉU DE PALHA.'), group: 'beach', need: 4 },
  { id: 'egg', kind: 'hat', name: both('FRIED EGG.', 'OVO FRITO.'), group: 'events', need: 2 },
  { id: 'duck', kind: 'hat', name: both('DUCK.', 'PATO.'), group: 'explore', need: 6 },
  { id: 'cub', kind: 'hat', name: both('NAPPING CUB.', 'FILHOTE DORMINDO.'), group: 'dragons', need: 7 }
]

interface Worn {
  paint: string
  hat: string
}

const FIRST: Worn = { paint: 'factory', hat: 'bare' }
const GONE: Record<string, GroupId> = { fold: 'dragons', bigcat: 'dragons', snowbath: 'dragons' }

export class Wardrobe {
  onWear: (reward: Reward) => void = () => {}
  onUnlock: (reward: Reward) => void = () => {}
  readonly list = rewards
  readonly worn: Worn
  #board: Board
  #open: Set<string>

  constructor(board: Board) {
    this.#board = board
    const saved = readStore<Partial<Worn>>('wardrobe') ?? {}
    this.#open = new Set(rewards.filter((reward) => this.#earned(reward)).map((reward) => reward.id))
    this.worn = { ...FIRST }
    for (const kind of ['paint', 'hat'] as const) {
      const id = saved[kind]
      if (id && this.get(id)?.kind === kind && this.#open.has(id)) this.worn[kind] = id
    }
  }

  get(id: string) {
    return rewards.find((reward) => reward.id === id) ?? null
  }

  open(id: string) {
    return this.#open.has(id)
  }

  count({ group }: Reward) {
    if (group === null) return 0
    const past = this.#board.ledger.done.filter((id) => GONE[id] && (group === 'total' || GONE[id] === group)).length
    return past + (group === 'total' ? this.#board.done : this.#board.doneIn(group))
  }

  wear(id: string) {
    const reward = this.get(id)
    if (!reward || !this.#open.has(id) || this.worn[reward.kind] === id) return false
    this.worn[reward.kind] = id
    writeStore('wardrobe', this.worn)
    this.onWear(reward)
    return true
  }

  review() {
    for (const reward of rewards) {
      const earned = this.#earned(reward)
      if (earned && !this.#open.has(reward.id)) {
        this.#open.add(reward.id)
        this.onUnlock(reward)
      }
      if (!earned && this.#open.delete(reward.id) && this.worn[reward.kind] === reward.id) this.wear(FIRST[reward.kind])
    }
  }

  #earned(reward: Reward) {
    return this.count(reward) >= reward.need
  }
}
