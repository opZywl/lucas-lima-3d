export type PrizeKind = 'unlock' | 'reward' | 'place' | 'step'

export interface Prize {
  kind?: string
  key?: string
}

export interface Bundle<T> {
  kind: 'unlock' | 'reward'
  list: T[]
}

const RANK: Record<string, number> = { unlock: 0, reward: 1, place: 2, step: 3 }
const STALE = 14
const MANY: Record<'unlock' | 'reward', number> = { unlock: 3, reward: 2 }
const BREATH = 0.9

export class Shelf<T extends Prize> {
  held = false
  #rows: { prize: T; born: number }[] = []
  #ready = 0

  get length() {
    return this.#rows.length
  }

  hold(on: boolean, now: number) {
    if (this.held && !on) this.#ready = now + BREATH
    this.held = on
  }

  rest(now: number) {
    this.#ready = Math.max(this.#ready, now)
  }

  push(prize: T, now: number) {
    const row = { prize, born: now }
    const known = prize.key ? this.#rows.findIndex((other) => other.prize.key === prize.key) : -1
    if (known >= 0) this.#rows.splice(known, 1)
    const rank = this.#rank(prize)
    const at = this.#rows.findIndex((other) => this.#rank(other.prize) > rank)
    this.#rows.splice(at < 0 ? this.#rows.length : at, 0, row)
  }

  take(now: number): T | Bundle<T> | null {
    this.#rows = this.#rows.filter(({ prize, born }) => this.#rank(prize) < 2 || now - born < STALE)
    if (this.held || now < this.#ready || !this.#rows.length) return null
    for (const kind of ['unlock', 'reward'] as const) {
      const list = this.#rows.filter(({ prize }) => prize.kind === kind).map(({ prize }) => prize)
      if (list.length < MANY[kind]) continue
      this.#rows = this.#rows.filter(({ prize }) => prize.kind !== kind)
      return { kind, list }
    }
    return this.#rows.shift()!.prize
  }

  #rank({ kind }: Prize) {
    return RANK[kind ?? 'step'] ?? 3
  }
}
