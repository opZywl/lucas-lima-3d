import type { BiomeId } from '../types.ts'

export interface Choice {
  id: string
  biomes: readonly BiomeId[]
  weight?: number
}

export interface View {
  free: boolean
  biome: BiomeId
  allows?: (id: string) => boolean
}

export interface Pace {
  first: number
  low: number
  high: number
  retry: number
  memory: number
}

export const PACE: Pace = { first: 60, low: 90, high: 150, retry: 8, memory: 4 }

export class Director {
  busy = false
  driven = 0
  left: number
  readonly pace: Pace
  #choices: readonly Choice[]
  #random: () => number
  #recent: string[] = []
  #times = new Map<string, number>()

  constructor(choices: readonly Choice[], random: () => number = Math.random, pace: Partial<Pace> = {}) {
    this.#choices = choices
    this.#random = random
    this.pace = { ...PACE, ...pace }
    this.left = this.#draw()
  }

  get recent(): readonly string[] {
    return this.#recent
  }

  remember(seen: Record<string, number>) {
    for (const [id, times] of Object.entries(seen)) this.#times.set(id, times)
  }

  tick(dt: number, view: View): string | null {
    if (this.busy || !view.free) return null
    this.driven += dt
    this.left -= dt
    if (this.left > 0 || this.driven < this.pace.first) return null
    const id = this.pick(view.biome, view.allows)
    if (!id) this.left = this.pace.retry
    return id
  }

  pick(biome: BiomeId, allows: (id: string) => boolean = () => true): string | null {
    const local = this.#choices.filter(({ id, biomes }) => biomes.includes(biome) && allows(id))
    if (!local.length) return null
    let pool = local
    for (let keep = Math.min(this.pace.memory, this.#recent.length); keep > 0; keep--) {
      const stale = new Set(this.#recent.slice(-keep))
      const fresh = local.filter(({ id }) => !stale.has(id))
      if (!fresh.length) continue
      pool = fresh
      break
    }
    const heavy = (choice: Choice) => (choice.weight ?? 1) / (1 + 0.6 * (this.#times.get(choice.id) ?? 0))
    let left = this.#random() * pool.reduce((sum, choice) => sum + heavy(choice), 0)
    for (const choice of pool) if ((left -= heavy(choice)) <= 0) return choice.id
    return pool[pool.length - 1].id
  }

  open(id: string) {
    if (this.busy) return false
    this.busy = true
    this.#recent = [...this.#recent.filter((known) => known !== id), id].slice(-8)
    this.#times.set(id, (this.#times.get(id) ?? 0) + 1)
    return true
  }

  close() {
    this.busy = false
    this.left = this.#draw()
  }

  refuse(id: string) {
    this.close()
    this.#recent = this.#recent.filter((known) => known !== id)
    this.#times.set(id, Math.max(0, (this.#times.get(id) ?? 1) - 1))
  }

  #draw() {
    return this.pace.low + (this.pace.high - this.pace.low) * this.#random()
  }
}
